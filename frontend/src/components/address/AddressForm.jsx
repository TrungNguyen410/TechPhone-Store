import { findWardsOf, useAdministrativeUnits } from '../../utils/vnAddress';

export const EMPTY_ADDRESS = {
  label: '',
  fullName: '',
  phone: '',
  address: '',
  province: '',
  ward: '',
};

/**
 * Ô nhập địa chỉ theo mô hình hành chính 2 cấp mới: Tỉnh/thành phố → Phường/xã/đặc khu → số nhà, đường.
 */
export default function AddressForm({
  value,
  onChange,
  errors = {},
  idPrefix = 'address',
  showLabel = false,
  showContact = true,
}) {
  const { provinces, loading, error } = useAdministrativeUnits();
  const wards = findWardsOf(provinces, value.province);
  const errorProps = (key) => ({
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `${idPrefix}-${key}-error` : undefined,
  });
  const errorText = (key) => errors[key] && <small id={`${idPrefix}-${key}-error`}>{errors[key]}</small>;

  return (
    <div className="form-grid address-form">
      {showContact && (
        <>
          <label className="form-field">
            <span>Họ và tên người nhận *</span>
            <input {...errorProps('fullName')} autoComplete="name" value={value.fullName} onChange={(event) => onChange('fullName', event.target.value)} />
            {errorText('fullName')}
          </label>
          <label className="form-field">
            <span>Số điện thoại *</span>
            <input {...errorProps('phone')} inputMode="tel" autoComplete="tel" value={value.phone} onChange={(event) => onChange('phone', event.target.value)} />
            {errorText('phone')}
          </label>
        </>
      )}
      <label className="form-field">
        <span>Tỉnh/thành phố *</span>
        <select
          {...errorProps('province')}
          value={value.province}
          onChange={(event) => {
            onChange('province', event.target.value);
            onChange('ward', '');
          }}
        >
          <option value="">Chọn tỉnh/thành phố</option>
          {provinces.map((province) => <option key={province.name} value={province.name}>{province.name}</option>)}
        </select>
        {errorText('province')}
      </label>
      <label className="form-field">
        <span>Phường/xã/đặc khu *</span>
        <select
          {...errorProps('ward')}
          value={value.ward}
          disabled={!value.province || loading}
          onChange={(event) => onChange('ward', event.target.value)}
        >
          <option value="">
            {!value.province ? 'Chọn tỉnh/thành trước' : loading ? 'Đang tải phường/xã…' : `Chọn phường/xã (${wards.length})`}
          </option>
          {wards.map((ward) => <option key={ward.code} value={ward.name}>{ward.name}</option>)}
        </select>
        {errorText('ward')}
        {error && <small role="alert">{error}</small>}
      </label>
      <label className="form-field full">
        <span>Số nhà, tên đường *</span>
        <input
          {...errorProps('address')}
          autoComplete="street-address"
          value={value.address}
          placeholder="Ví dụ: 12 Lê Lợi"
          onChange={(event) => onChange('address', event.target.value)}
        />
        {errorText('address')}
        <small className="address-form-hint">Địa chỉ theo đơn vị hành chính mới từ 01/07/2025 (không còn cấp quận/huyện).</small>
      </label>
      {showLabel && (
        <label className="form-field full">
          <span>Tên gợi nhớ</span>
          <input value={value.label || ''} maxLength={40} placeholder="Ví dụ: Nhà riêng, Công ty" onChange={(event) => onChange('label', event.target.value)} />
        </label>
      )}
    </div>
  );
}
