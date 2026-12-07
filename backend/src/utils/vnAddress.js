const units = require('../data/vietnamAdministrativeUnits.json');

// Đơn vị hành chính 2 cấp (tỉnh/thành phố → phường/xã/đặc khu) áp dụng từ 01/07/2025.
const stripDiacritics = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd')
  .replace(/Đ/g, 'D');

const collapse = (value) => String(value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const PROVINCE_PREFIX = /^(tinh|thanh pho|tp\.?)\s+/;
const WARD_PREFIX = /^(phuong|xa|dac khu)\s+/;
const PROVINCE_PREFIX_VI = /^(tỉnh|thành phố|tp\.?)\s+/;
const WARD_PREFIX_VI = /^(phường|xã|đặc khu)\s+/;

const plainKey = (value, prefix) => collapse(stripDiacritics(value)).replace(prefix, '').replace(/[.,]/g, '').trim();
const accentedKey = (value, prefix) => collapse(value).replace(prefix, '').trim();

const findUnique = (items, predicate) => {
  const matches = items.filter(predicate);
  return matches.length === 1 ? matches[0] : null;
};

const provinceAliases = new Map([
  ['hcm', 'TP. Hồ Chí Minh'],
  ['tphcm', 'TP. Hồ Chí Minh'],
  ['sai gon', 'TP. Hồ Chí Minh'],
  ['hn', 'Hà Nội'],
]);

const findProvince = (value) => {
  const input = collapse(value);
  if (!input) return null;
  const exact = units.find((province) => (
    collapse(province.name) === input || collapse(province.fullName) === input
  ));
  if (exact) return exact;
  const accented = accentedKey(value, PROVINCE_PREFIX_VI);
  const byAccent = units.find((province) => accentedKey(province.name, PROVINCE_PREFIX_VI) === accented);
  if (byAccent) return byAccent;
  const plain = plainKey(value, PROVINCE_PREFIX);
  const alias = provinceAliases.get(plain) || provinceAliases.get(plain.replace(/\s+/g, ''));
  if (alias) return units.find((province) => province.name === alias);
  return findUnique(units, (province) => plainKey(province.name, PROVINCE_PREFIX) === plain);
};

const findWard = (province, value) => {
  const input = collapse(value);
  if (!province || !input) return null;
  const wards = province.wards.map(([code, name]) => ({ code, name }));
  const exact = wards.find((ward) => collapse(ward.name) === input);
  if (exact) return exact;
  const accented = accentedKey(value, WARD_PREFIX_VI);
  const byAccent = findUnique(wards, (ward) => accentedKey(ward.name, WARD_PREFIX_VI) === accented);
  if (byAccent) return byAccent;
  const plain = plainKey(value, WARD_PREFIX);
  return findUnique(wards, (ward) => plainKey(ward.name, WARD_PREFIX) === plain);
};

/**
 * Chuẩn hóa tỉnh + phường/xã về tên chính thức. Trả về null khi không khớp danh mục mới.
 */
const resolveAddressUnits = ({ province, ward } = {}) => {
  const matchedProvince = findProvince(province);
  if (!matchedProvince) return null;
  const matchedWard = findWard(matchedProvince, ward);
  if (!matchedWard) return null;
  return {
    province: matchedProvince.name,
    provinceCode: matchedProvince.code,
    ward: matchedWard.name,
    wardCode: matchedWard.code,
  };
};

module.exports = {
  provinces: units,
  findProvince,
  findWard,
  resolveAddressUnits,
};
