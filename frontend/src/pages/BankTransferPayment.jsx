import { useCallback, useEffect, useState } from 'react';
import { FiCheckCircle, FiClock, FiRefreshCw } from 'react-icons/fi';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { paymentApi } from '../api/paymentApi';
import Loading from '../components/common/Loading';
import LoadError from '../components/common/LoadError';
import BankTransferPanel from '../components/payment/BankTransferPanel';
import { USE_MOCK } from '../utils/constants';
import { formatCurrency } from '../utils/formatCurrency';

const POLL_INTERVAL_MS = 3000;
const isSettled = (payment) => ['paid', 'refund_required', 'refunded'].includes(payment?.order?.paymentStatus);

export default function BankTransferPayment() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [simulating, setSimulating] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await paymentApi.getBankPayment(orderId);
      setPayment(next);
      setError('');
      return next;
    } catch (requestError) {
      setError(requestError.friendlyMessage || requestError.message);
      return null;
    }
  }, [orderId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const paid = isSettled(payment);
  const cancelled = payment?.order?.status === 'cancelled';
  const autoConfirm = Boolean(payment?.autoConfirm);

  // SePay báo tiền vào qua webhook; trang hỏi lại trạng thái đơn mỗi vài giây, kể cả khi khách đang ở
  // tab khác. Trình duyệt có thể tạm dừng hẹn giờ của trang ẩn, nên hỏi lại ngay khi khách quay về.
  useEffect(() => {
    if (!autoConfirm || paid || cancelled) return undefined;
    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [autoConfirm, cancelled, paid, refresh]);

  useEffect(() => {
    if (!paid) return undefined;
    toast.success('Đã nhận được thanh toán. Cảm ơn bạn!');
    const timer = setTimeout(() => navigate(`/order-success/${orderId}`, { replace: true }), 2500);
    return () => clearTimeout(timer);
  }, [navigate, orderId, paid]);

  const simulate = async () => {
    setSimulating(true);
    try {
      setPayment(await paymentApi.simulateBankTransfer(orderId));
    } catch (requestError) {
      toast.error(requestError.message);
    } finally {
      setSimulating(false);
    }
  };

  if (!payment && error) {
    return <main className="page-shell"><div className="container narrow-page"><LoadError message={error} onRetry={refresh} /></div></main>;
  }
  if (!payment) return <Loading text="Đang tạo mã thanh toán..." />;

  const waiting = !paid && !cancelled;

  return (
    <main className="page-shell sepay-payment-page">
      <div className="container narrow-page">
        <div className="page-hero small">
          <div><span>Đơn hàng {payment.order.orderNumber}</span><h1>Thanh toán chuyển khoản</h1></div>
          <p>
            Quét mã bằng ứng dụng ngân hàng bất kỳ.
            {autoConfirm ? ' Hệ thống tự xác nhận khi nhận được tiền.' : ' Cửa hàng sẽ xác nhận sau khi nhận được tiền.'}
          </p>
        </div>
        <section className="panel sepay-panel">
          {paid ? (
            <div className="sepay-status success" role="status">
              <FiCheckCircle aria-hidden="true" />
              <div><strong>Thanh toán thành công</strong><small>Đang chuyển đến trang đơn hàng…</small></div>
            </div>
          ) : cancelled ? (
            <div className="sepay-status cancelled" role="status">
              <strong>Đơn hàng đã bị hủy</strong>
              <small>Nếu bạn đã chuyển khoản, vui lòng liên hệ cửa hàng để được hoàn tiền.</small>
            </div>
          ) : (
            <div className="sepay-status waiting" role="status" aria-live="polite">
              <FiClock aria-hidden="true" />
              <div>
                <strong>Đang chờ thanh toán…</strong>
                <small>
                  {autoConfirm
                    ? 'Trang tự cập nhật mỗi vài giây, bạn không cần tải lại.'
                    : 'Sau khi chuyển khoản, nhân viên TechPhone sẽ đối soát và xác nhận đơn.'}
                </small>
              </div>
            </div>
          )}

          {waiting && (
            <>
              <BankTransferPanel
                bank={payment.bank}
                amount={payment.remainingAmount}
                content={payment.transferContent}
                orderNumber={payment.order.orderNumber}
              />
              {payment.paidAmount > 0 && (
                <p className="sepay-partial">Đã nhận {formatCurrency(payment.paidAmount)}, vui lòng chuyển thêm phần còn lại.</p>
              )}
              <p className="bank-transfer-note">
                Giữ nguyên nội dung <strong>{payment.transferContent}</strong> để đơn được xác nhận đúng.
                Đơn hàng vẫn được giữ trong mục <Link to="/account?tab=orders">Đơn hàng của tôi</Link> nếu bạn thanh toán sau.
              </p>
              <div className="sepay-actions">
                <button type="button" className="btn btn-light" onClick={refresh}><FiRefreshCw /> Kiểm tra lại</button>
                {USE_MOCK && (
                  <button type="button" className="btn btn-primary" disabled={simulating} onClick={simulate}>
                    {simulating ? 'Đang giả lập…' : 'Giả lập đã chuyển khoản (demo)'}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
