const AppError = require('../utils/AppError');
const { provinces } = require('../utils/vnAddress');

class LocationService {
  listProvinces() {
    return provinces.map(({ code, name, fullName }) => ({ code, name, fullName }));
  }

  listWards(provinceCode) {
    const province = provinces.find(({ code }) => String(code) === String(provinceCode));
    if (!province) throw new AppError('Không tìm thấy tỉnh/thành phố', 404);
    return province.wards.map(([code, name]) => ({ code, name }));
  }
}

module.exports = new LocationService();
