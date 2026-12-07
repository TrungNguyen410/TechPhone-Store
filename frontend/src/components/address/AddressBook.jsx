import { useCallback, useEffect, useState } from 'react';
import { FiEdit2, FiPlus, FiStar, FiTrash2 } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { addressApi } from '../../api/addressApi';
import ConfirmModal from '../common/ConfirmModal';
import EmptyState from '../common/EmptyState';
import Loading from '../common/Loading';
import LoadError from '../common/LoadError';
import { isValidVietnamesePhone, validateRequired } from '../../utils/validators';
import AddressForm, { EMPTY_ADDRESS } from './AddressForm';
import SavedAddressList from './SavedAddressList';

const MAX_ADDRESSES = 10;

export default function AddressBook({ user }) {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(EMPTY_ADDRESS);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError('');
    return addressApi.list()
      .then((items) => setAddresses(Array.isArray(items) ? items : []))
      .catch((error) => setLoadError(error.friendlyMessage || error.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const openNew = () => {
    setEditing('new');
    setDraft({ ...EMPTY_ADDRESS, fullName: user?.fullName || '', phone: user?.phone || '' });
    setErrors({});
  };
  const openEdit = (address) => {
    setEditing(address.id);
    setDraft({ ...EMPTY_ADDRESS, ...address });
    setErrors({});
  };
  const update = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  };

  const run = async (action, successMessage) => {
    setSaving(true);
    try {
      setAddresses(await action());
      toast.success(successMessage);
      return true;
    } catch (error) {
      toast.error(error.friendlyMessage || error.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = validateRequired({
      fullName: draft.fullName,
      phone: draft.phone,
      province: draft.province,
      ward: draft.ward,
      address: draft.address,
    });
    if (draft.phone && !isValidVietnamesePhone(draft.phone)) nextErrors.phone = 'Số điện thoại Việt Nam phải có 10 số';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const payload = {
      label: draft.label.trim(),
      fullName: draft.fullName.trim(),
      phone: draft.phone.trim(),
      address: draft.address.trim(),
      province: draft.province,
      ward: draft.ward,
    };
    const ok = await run(
      () => (editing === 'new' ? addressApi.create(payload) : addressApi.update(editing, payload)),
      editing === 'new' ? 'Đã thêm địa chỉ' : 'Đã cập nhật địa chỉ',
    );
    if (ok) setEditing(null);
  };

  if (loading) return <Loading />;
  if (loadError) return <LoadError message={loadError} onRetry={load} />;

  return (
    <div className="address-book">
      <div className="content-heading">
        <h2>Sổ địa chỉ</h2>
        <p>Lưu tối đa {MAX_ADDRESSES} địa chỉ. Địa chỉ mặc định được chọn sẵn khi thanh toán.</p>
      </div>

      {editing ? (
        <form className="address-book-form" onSubmit={submit}>
          <h3>{editing === 'new' ? 'Thêm địa chỉ mới' : 'Sửa địa chỉ'}</h3>
          <AddressForm idPrefix="address-book" value={draft} errors={errors} onChange={update} showLabel />
          <div className="address-book-form-actions">
            <button type="button" className="btn btn-light" onClick={() => setEditing(null)} disabled={saving}>Hủy</button>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu địa chỉ'}</button>
          </div>
        </form>
      ) : (
        <>
          {addresses.length === 0 ? (
            <EmptyState title="Bạn chưa lưu địa chỉ nào" description="Địa chỉ của lần mua đầu tiên sẽ tự được lưu tại đây." />
          ) : (
            <SavedAddressList
              addresses={addresses}
              renderActions={(address) => (
                <>
                  {!address.isDefault && (
                    <button type="button" disabled={saving} onClick={() => run(() => addressApi.setDefault(address.id), 'Đã đặt làm địa chỉ mặc định')}>
                      <FiStar /> Đặt mặc định
                    </button>
                  )}
                  <button type="button" disabled={saving} onClick={() => openEdit(address)}><FiEdit2 /> Sửa</button>
                  <button type="button" className="danger" disabled={saving} onClick={() => setDeleteId(address.id)}><FiTrash2 /> Xóa</button>
                </>
              )}
            />
          )}
          <button type="button" className="btn btn-primary address-book-add" disabled={addresses.length >= MAX_ADDRESSES} onClick={openNew}>
            <FiPlus /> Thêm địa chỉ mới
          </button>
        </>
      )}

      <ConfirmModal
        open={Boolean(deleteId)}
        title="Xóa địa chỉ?"
        message="Địa chỉ này sẽ bị xóa khỏi sổ địa chỉ. Đơn hàng cũ không bị ảnh hưởng."
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          const id = deleteId;
          setDeleteId(null);
          await run(() => addressApi.remove(id), 'Đã xóa địa chỉ');
        }}
      />
    </div>
  );
}
