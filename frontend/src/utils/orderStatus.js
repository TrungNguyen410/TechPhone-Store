export const ORDER_STATUS_MAP = {
  pending: { label: 'Chờ xác nhận', className: 'status-pending' },
  confirmed: { label: 'Đã xác nhận', className: 'status-confirmed' },
  shipping: { label: 'Đang giao hàng', className: 'status-shipping' },
  delivered: { label: 'Đã giao hàng', className: 'status-delivered' },
  completed: { label: 'Hoàn thành', className: 'status-completed' },
  cancelled: { label: 'Đã hủy', className: 'status-cancelled' },
};

export const getOrderStatus = (status) => ORDER_STATUS_MAP[status] || ORDER_STATUS_MAP.pending;

const PAYMENT_STATUS_MAP = {
  pending: { label: 'Chưa thanh toán', className: 'status-pending' },
  failed: { label: 'Thanh toán thất bại', className: 'status-cancelled' },
  paid: { label: 'Đã thanh toán', className: 'status-completed' },
  refund_required: { label: 'Chờ hoàn tiền', className: 'status-pending' },
  refunded: { label: 'Đã hoàn tiền', className: 'status-confirmed' },
};

export const getPaymentStatus = (order) => {
  if (order.paymentMethod === 'cod' && (order.paymentStatus || 'pending') === 'pending') {
    return { label: 'Trả tiền khi nhận hàng', className: 'status-pending' };
  }
  return PAYMENT_STATUS_MAP[order.paymentStatus] || PAYMENT_STATUS_MAP.pending;
};

/** Đơn chuyển khoản còn chờ tiền: khách có thể mở lại trang mã QR. */
export const canPayByBankTransfer = (order) => order.paymentMethod === 'bank'
  && order.status !== 'cancelled'
  && ['pending', 'failed'].includes(order.paymentStatus || 'pending');

export const ORDER_STATUS_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['delivered', 'completed'],
  delivered: ['completed'],
  completed: [],
  cancelled: [],
};

export const getNextOrderStatuses = (status) => ORDER_STATUS_TRANSITIONS[status] || [];

export const ORDER_TIMELINE = ['pending', 'confirmed', 'shipping', 'delivered', 'completed'];
