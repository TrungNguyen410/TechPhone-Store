import { useEffect, useState } from 'react';
import { SHIPPING_PROVINCES } from './shipping';

// Danh mục hành chính 2 cấp (tỉnh/thành phố → phường/xã/đặc khu) áp dụng từ 01/07/2025:
// 34 tỉnh/thành và 3.321 phường/xã. Tách thành chunk riêng, chỉ tải khi cần nhập địa chỉ.
let unitsPromise = null;
let unitsCache = null;

export const loadAdministrativeUnits = () => {
  if (unitsCache) return Promise.resolve(unitsCache);
  if (!unitsPromise) {
    unitsPromise = import('../data/vietnamAdministrativeUnits.json')
      .then((module) => {
        unitsCache = (module.default || module).map((province) => ({
          code: province.code,
          name: province.name,
          fullName: province.fullName,
          wards: province.wards.map(([code, name]) => ({ code, name })),
        })).sort((left, right) => left.name.localeCompare(right.name, 'vi'));
        return unitsCache;
      })
      .catch((error) => {
        unitsPromise = null;
        throw error;
      });
  }
  return unitsPromise;
};

export function useAdministrativeUnits() {
  const [units, setUnits] = useState(unitsCache);
  const [error, setError] = useState('');

  useEffect(() => {
    if (unitsCache) return undefined;
    let active = true;
    loadAdministrativeUnits()
      .then((data) => { if (active) setUnits(data); })
      .catch(() => { if (active) setError('Không tải được danh sách phường/xã. Vui lòng tải lại trang.'); });
    return () => { active = false; };
  }, []);

  return {
    provinces: units || SHIPPING_PROVINCES.map((name) => ({ name, wards: [] })),
    loading: !units && !error,
    error,
  };
}

export const findWardsOf = (provinces, provinceName) =>
  provinces.find((province) => province.name === provinceName)?.wards || [];

export const formatAddress = (address = {}) =>
  [address.address, address.ward, address.district, address.province].filter(Boolean).join(', ');
