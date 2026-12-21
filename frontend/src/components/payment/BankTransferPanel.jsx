import { QRCodeSVG } from 'qrcode.react';
import { FiCopy } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { formatCurrency } from '../../utils/formatCurrency';
import { buildVietQrPayload } from '../../utils/vietQr';

const copyText = async (value, label) => {
  try {
    await navigator.clipboard.writeText(String(value));
    toast.success(`Đã sao chép ${label}`);
  } catch {
    toast.error('Trình duyệt không cho phép sao chép');
  }
};

function CopyButton({ value, label }) {
  return (
    <button type="button" className="icon-button" aria-label={`Sao chép ${label}`} onClick={() => copyText(value, label)}>
      <FiCopy />
    </button>
  );
}

/**
 * Thông tin chuyển khoản cho một đơn hàng: mã VietQR, tài khoản nhận, số tiền và nội dung (mã đơn).
 */
export default function BankTransferPanel({ bank, amount, content, orderNumber }) {
  if (!bank?.bankBin || !bank?.accountNumber) {
    return <p className="bank-transfer-note">Cửa hàng chưa cấu hình tài khoản nhận chuyển khoản.</p>;
  }
  const qrPayload = buildVietQrPayload({ ...bank, amount, content });

  return (
    <div className="bank-transfer-grid">
      <div className="bank-qr-card">
        <QRCodeSVG
          value={qrPayload}
          size={205}
          level="M"
          marginSize={2}
          title={`Mã VietQR thanh toán đơn ${orderNumber || content}`}
        />
      </div>
      <div className="bank-transfer-info">
        <span>Quét mã QR hoặc chuyển khoản thủ công</span>
        <h3>{bank.bankName}</h3>
        <div>
          <small>Số tài khoản</small>
          <strong>{bank.accountNumber}</strong>
          <CopyButton value={bank.accountNumber} label="số tài khoản" />
        </div>
        <div><small>Chủ tài khoản</small><strong>{bank.accountName}</strong></div>
        <div>
          <small>Số tiền</small>
          <strong>{formatCurrency(amount)}</strong>
          <CopyButton value={amount} label="số tiền" />
        </div>
        <div>
          <small>Nội dung chuyển khoản (bắt buộc)</small>
          <strong>{content}</strong>
          <CopyButton value={content} label="nội dung" />
        </div>
      </div>
    </div>
  );
}
