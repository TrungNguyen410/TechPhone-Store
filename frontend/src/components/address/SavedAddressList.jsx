import { FiMapPin, FiPhone, FiUser } from 'react-icons/fi';
import { formatAddress } from '../../utils/vnAddress';

export const addressTitle = (address, index) =>
  address.label ? `Địa chỉ ${index + 1} · ${address.label}` : `Địa chỉ ${index + 1}`;

/**
 * Danh sách địa chỉ đã lưu (Địa chỉ 1, 2, 3…). Dùng ở trang thanh toán (chọn) và sổ địa chỉ (quản lý).
 */
export default function SavedAddressList({ addresses, selectedId, onSelect, renderActions, name = 'saved-address' }) {
  return (
    <div className="saved-address-list" role={onSelect ? 'radiogroup' : 'list'}>
      {addresses.map((address, index) => {
        const content = (
          <>
            <span className="saved-address-title">
              <strong>{addressTitle(address, index)}</strong>
              {address.isDefault && <span className="saved-address-badge">Mặc định</span>}
            </span>
            <span><FiUser aria-hidden="true" /> {address.fullName}</span>
            <span><FiPhone aria-hidden="true" /> {address.phone}</span>
            <span><FiMapPin aria-hidden="true" /> {formatAddress(address)}</span>
          </>
        );
        return onSelect ? (
          <label key={address.id} className={`saved-address-card ${selectedId === address.id ? 'active' : ''}`}>
            <input
              type="radio"
              name={name}
              value={address.id}
              checked={selectedId === address.id}
              onChange={() => onSelect(address.id)}
            />
            <span className="saved-address-body">{content}</span>
          </label>
        ) : (
          <article key={address.id} className="saved-address-card" role="listitem">
            <span className="saved-address-body">{content}</span>
            {renderActions && <div className="saved-address-actions">{renderActions(address)}</div>}
          </article>
        );
      })}
    </div>
  );
}
