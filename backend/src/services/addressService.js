const AppError = require('../utils/AppError');
const userRepository = require('../repositories/userRepository');
const { createId } = require('../utils/id');
const { normalizeVietnamesePhone } = require('../utils/phone');
const { resolveAddressUnits } = require('../utils/vnAddress');

const text = (value, max) => String(value || '').trim().replace(/\s+/g, ' ').slice(0, max);
const sameAddressKey = (item) => [
  item.fullName,
  item.phone,
  item.address,
  item.ward,
  item.province,
].map((value) => String(value || '').trim().toLowerCase()).join('|');

class AddressService {
  /**
   * Kiểm tra và chuẩn hóa một địa chỉ giao hàng theo danh mục hành chính 2 cấp mới.
   */
  normalize(payload = {}) {
    const phone = normalizeVietnamesePhone(payload.phone);
    if (!phone) throw new AppError('Số điện thoại người nhận không hợp lệ', 422);
    const units = resolveAddressUnits({ province: payload.province, ward: payload.ward });
    if (!units) {
      throw new AppError('Tỉnh/thành phố hoặc phường/xã không đúng danh mục hành chính mới', 422);
    }
    const fullName = text(payload.fullName, 120);
    const address = text(payload.address, 255);
    if (!fullName) throw new AppError('Họ tên người nhận là bắt buộc', 422);
    if (!address) throw new AppError('Số nhà, tên đường là bắt buộc', 422);
    return {
      label: text(payload.label, 40),
      fullName,
      phone,
      email: text(payload.email, 160).toLowerCase(),
      address,
      province: units.province,
      ward: units.ward,
    };
  }

  async list(userId) {
    const addresses = await userRepository.getAddresses(userId);
    if (!addresses) throw new AppError('Không tìm thấy người dùng', 404);
    return this.sorted(addresses);
  }

  sorted(addresses) {
    return [...addresses].sort((left, right) => Number(right.isDefault) - Number(left.isDefault));
  }

  withSingleDefault(addresses, defaultId) {
    const targetId = defaultId
      || addresses.find((item) => item.isDefault)?.id
      || addresses[0]?.id;
    return addresses.map((item) => ({ ...item, isDefault: item.id === targetId }));
  }

  async save(userId, addresses, defaultId) {
    const saved = await userRepository.replaceAddresses(
      userId,
      this.withSingleDefault(addresses, defaultId),
    );
    if (!saved) throw new AppError('Không tìm thấy người dùng', 404);
    return this.sorted(saved);
  }

  async create(userId, payload) {
    const address = this.normalize(payload);
    const addresses = await this.list(userId);
    const duplicate = addresses.find((item) => sameAddressKey(item) === sameAddressKey(address));
    if (duplicate) {
      return payload.isDefault ? this.save(userId, addresses, duplicate.id) : addresses;
    }
    if (addresses.length >= userRepository.maxSavedAddresses) {
      throw new AppError(`Chỉ được lưu tối đa ${userRepository.maxSavedAddresses} địa chỉ`, 422);
    }
    const created = { ...address, id: createId(), isDefault: false };
    const makeDefault = Boolean(payload.isDefault) || addresses.length === 0;
    return this.save(userId, [...addresses, created], makeDefault ? created.id : undefined);
  }

  async update(userId, addressId, payload) {
    const addresses = await this.list(userId);
    const current = addresses.find((item) => item.id === addressId);
    if (!current) throw new AppError('Không tìm thấy địa chỉ', 404);
    const next = this.normalize({ ...current, ...payload });
    return this.save(
      userId,
      addresses.map((item) => (item.id === addressId ? { ...item, ...next } : item)),
      payload.isDefault ? addressId : undefined,
    );
  }

  async remove(userId, addressId) {
    const addresses = await this.list(userId);
    if (!addresses.some((item) => item.id === addressId)) {
      throw new AppError('Không tìm thấy địa chỉ', 404);
    }
    return this.save(userId, addresses.filter((item) => item.id !== addressId));
  }

  async setDefault(userId, addressId) {
    const addresses = await this.list(userId);
    if (!addresses.some((item) => item.id === addressId)) {
      throw new AppError('Không tìm thấy địa chỉ', 404);
    }
    return this.save(userId, addresses, addressId);
  }

  /**
   * Sau khi đặt hàng: lần mua đầu tiên luôn lưu địa chỉ làm mặc định để lần sau không phải nhập lại;
   * các lần sau chỉ lưu khi khách chọn "Lưu địa chỉ này".
   */
  async rememberFromOrder(userId, customer, { save = false } = {}) {
    if (!userId || !customer) return null;
    const addresses = await userRepository.getAddresses(userId);
    if (!addresses) return null;
    if (addresses.length && !save) return addresses;
    return this.create(userId, { ...customer, isDefault: addresses.length === 0 });
  }
}

module.exports = new AddressService();
