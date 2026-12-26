const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const orderRepository = require('../repositories/orderRepository');
const paymentTransactionRepository = require('../repositories/paymentTransactionRepository');
const orderService = require('./orderService');
const vnpayProvider = require('./paymentProviders/vnpayProvider');
const sepayProvider = require('./paymentProviders/sepayProvider');
const withTransaction = require('../utils/withTransaction');

const PAYMENT_URL_TTL_MS = 15 * 60 * 1000;

class PaymentService {
  getVnpayConfig() {
    return {
      ...env.vnpay,
      tmnCode: String(env.vnpay.tmnCode || '').trim(),
      hashSecret: String(env.vnpay.hashSecret || '').trim(),
    };
  }

  getConfig() {
    const bank = {
      name: String(env.bank.name || '').trim(),
      bin: String(env.bank.bin || '').trim(),
      accountNumber: String(env.bank.accountNumber || '').trim(),
      accountName: String(env.bank.accountName || '').trim(),
    };
    const momo = {
      phone: String(env.momo.phone || '').trim(),
      accountName: String(env.momo.accountName || '').trim(),
    };
    const bankEnabled = Boolean(
      bank.name && bank.bin && bank.accountNumber && bank.accountName,
    );
    const momoEnabled = Boolean(momo.phone && momo.accountName);
    // Có SEPAY_WEBHOOK_API_KEY thì đơn chuyển khoản được SePay tự xác nhận khi tiền vào.
    const autoConfirm = bankEnabled && Boolean(this.getSepayWebhookKey());
    return {
      providers: {
        cod: { enabled: true },
        bank: {
          enabled: bankEnabled,
          autoConfirm,
          ...(bankEnabled
            ? {
                display: {
                  bankName: bank.name,
                  bankBin: bank.bin,
                  accountNumber: bank.accountNumber,
                  accountName: bank.accountName,
                },
              }
            : {}),
        },
        momo: {
          enabled: momoEnabled,
          ...(momoEnabled
            ? { display: { phone: momo.phone, accountName: momo.accountName } }
            : {}),
        },
        vnpay: {
          enabled: Boolean(
            this.getVnpayConfig().tmnCode && this.getVnpayConfig().hashSecret,
          ),
          mode: env.nodeEnv === 'production' ? 'production' : 'sandbox',
        },
      },
    };
  }

  getSepayWebhookKey() {
    return String(env.sepay?.webhookApiKey || '').trim();
  }

  getBankAccountNumber() {
    return String(env.bank?.accountNumber || '').trim();
  }

  /** Thông tin để khách chuyển khoản một đơn `bank` và theo dõi tiền đã nhận. */
  async getBankPayment(orderId, user) {
    const order = await orderService.getById(orderId, user);
    if (order.paymentMethod !== 'bank') {
      throw new AppError('Đơn hàng không dùng thanh toán chuyển khoản', 409);
    }
    const { bank } = this.getConfig().providers;
    const paidAmount = await paymentTransactionRepository.sumPaidAmount(order.id, 'sepay');
    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        total: order.total,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        overpaidAmount: order.overpaidAmount || 0,
      },
      paidAmount,
      remainingAmount: order.paymentStatus === 'paid' ? 0 : Math.max(0, order.total - paidAmount),
      transferContent: order.orderNumber,
      autoConfirm: Boolean(bank.autoConfirm),
      bank: bank.display || null,
    };
  }

  /**
   * Webhook SePay: ghi nhận mỗi giao dịch tiền vào (idempotent theo id giao dịch SePay),
   * khớp mã đơn trong nội dung chuyển khoản, cộng dồn và tự xác nhận đơn khi đã nhận đủ tiền.
   * Tiền chuyển dư được ghi vào overpaidAmount; tiền vào đơn đã hủy → refund_required.
   */
  async processSepayWebhook(authorization, payload = {}) {
    const apiKey = this.getSepayWebhookKey();
    const accountNumber = this.getBankAccountNumber();
    if (!apiKey || !accountNumber) {
      throw new AppError('SePay chưa được cấu hình', 503);
    }
    if (!sepayProvider.verifyWebhookAuthorization(authorization, apiKey)) {
      throw new AppError('API key SePay không hợp lệ', 401);
    }

    const transactionId = String(payload.id ?? '').trim();
    const amount = Number(payload.transferAmount);
    if (!transactionId || payload.transferType !== 'in' || !Number.isFinite(amount) || amount <= 0) {
      return { success: true, matched: false, reason: 'ignored' };
    }
    const receivingAccounts = [payload.accountNumber, payload.subAccount]
      .filter(Boolean)
      .map((value) => String(value).trim());
    if (!receivingAccounts.includes(accountNumber)) {
      return { success: true, matched: false, reason: 'other_account' };
    }

    const orderNumbers = sepayProvider.extractOrderNumbers(payload);
    const reference = `SEPAY-${transactionId}`;
    await paymentTransactionRepository.ensureIndexes();
    try {
      return await withTransaction(async (session) => {
        if (await paymentTransactionRepository.findByReference(reference, session)) {
          return { success: true, matched: true, duplicate: true };
        }
        const [order] = await orderRepository.findByOrderNumbers(orderNumbers, session);
        if (!order) return { success: true, matched: false, reason: 'order_not_found' };

        await paymentTransactionRepository.create({
          orderId: order.id,
          provider: 'sepay',
          method: 'bank',
          status: 'paid',
          amount,
          reference,
          providerTransactionId: String(payload.referenceCode || ''),
          bankCode: String(payload.gateway || ''),
          rawResponse: payload,
          paidAt: new Date(),
        }, session);

        const result = { success: true, matched: true, orderNumber: order.orderNumber };
        if (order.paymentMethod !== 'bank') return result;

        const paidAmount = await paymentTransactionRepository.sumPaidAmount(order.id, 'sepay', session);
        const overpaidAmount = Math.max(0, paidAmount - order.total);

        if (order.paymentStatus === 'paid') {
          // Khách chuyển thêm sau khi đơn đã đủ tiền: ghi nhận số dư cần hoàn.
          await orderRepository.updateState(order.id, { paymentStatus: 'paid' }, { overpaidAmount }, session);
          return { ...result, overpaid: overpaidAmount };
        }
        if (!['pending', 'failed'].includes(order.paymentStatus)) return result;
        if (paidAmount < order.total) return { ...result, partial: true };

        const cancelled = order.status === 'cancelled';
        const updated = await orderRepository.updateState(
          order.id,
          { status: order.status, paymentStatus: { $in: ['pending', 'failed'] } },
          {
            paymentStatus: cancelled ? 'refund_required' : 'paid',
            paymentReference: String(payload.referenceCode || reference),
            overpaidAmount,
            paymentAudit: {
              confirmedBy: null,
              confirmedAt: new Date(),
              note: `SePay tự động xác nhận giao dịch ${transactionId}`,
            },
            ...(order.status === 'pending' ? { status: 'confirmed' } : {}),
          },
          session,
        );
        if (!updated) {
          throw new AppError('Trạng thái thanh toán của đơn hàng vừa thay đổi. Vui lòng thử lại.', 409);
        }
        return {
          ...result,
          ...(cancelled ? { refundRequired: true } : { paid: true }),
          ...(overpaidAmount ? { overpaid: overpaidAmount } : {}),
        };
      });
    } catch (error) {
      if (error?.code === 11000) return { success: true, matched: true, duplicate: true };
      throw error;
    }
  }

  /** Lịch sử giao dịch để admin đối soát; bỏ dữ liệu thô và khóa nội bộ. */
  async listTransactions({ page, limit, provider, status, orderId, search } = {}) {
    const pagination = { page: Number(page) || 1, limit: Number(limit) || 20 };
    const keyword = String(search || '').trim();
    const { items, total } = await paymentTransactionRepository.findAdminPage({
      ...pagination,
      provider,
      status,
      orderId,
      search: keyword,
      searchOrderIds: keyword ? await orderRepository.findIdsByOrderNumber(keyword) : [],
    });
    const orderNumbers = await orderRepository.orderNumbersByIds(items.map((item) => item.orderId));
    return {
      items: items.map(({ rawResponse, idempotencyKey, activeIdempotencyKey, ...item }) => ({
        ...item,
        orderNumber: orderNumbers.get(item.orderId) || '',
      })),
      pagination: { ...pagination, total, totalPages: Math.ceil(total / pagination.limit) },
    };
  }

  assertVnpayConfigured() {
    const config = this.getVnpayConfig();
    if (!config.tmnCode || !config.hashSecret) {
      throw new AppError('VNPay chưa được cấu hình. Vui lòng thêm VNPAY_TMN_CODE và VNPAY_HASH_SECRET.', 503);
    }
    return config;
  }

  async createVnpayCheckout(payload, user, metadata = {}) {
    const vnpayConfig = this.assertVnpayConfigured();

    const idempotencyKey = orderService.buildIdempotencyKey(
      metadata.idempotencyKey,
      user,
      payload.customer,
    );
    const order = await orderService.create(
      { ...payload, paymentMethod: 'card' },
      user,
      { idempotencyKey: metadata.idempotencyKey },
    );
    if (
      order.status === 'cancelled'
      || ['paid', 'refund_required', 'refunded'].includes(order.paymentStatus)
    ) {
      throw new AppError('Đơn hàng này đã được thanh toán', 409);
    }
    const reference =
      `${order.orderNumber}${Date.now().toString().slice(-6)}${crypto.randomBytes(3).toString('hex')}`;

    const paymentUrl = vnpayProvider.createPaymentUrl({
      amount: order.total,
      config: vnpayConfig,
      ipAddress: metadata.ipAddress,
      orderInfo: `Thanh toan don hang ${order.orderNumber}`,
      reference,
    });
    await paymentTransactionRepository.ensureIndexes();
    try {
      return await withTransaction(async (session) => {
        const currentOrder = await orderRepository.findById(order.id, { session });
        if (
          !currentOrder
          || currentOrder.status === 'cancelled'
          || ['paid', 'refund_required', 'refunded'].includes(currentOrder.paymentStatus)
        ) {
          throw new AppError('Đơn hàng này không còn đủ điều kiện thanh toán', 409);
        }

        const existing = await paymentTransactionRepository.findPendingByIdempotencyKey(
          idempotencyKey,
          session,
        );
        if (existing) {
          const stale =
            new Date(existing.createdAt).getTime() <= Date.now() - PAYMENT_URL_TTL_MS;
          if (!stale) {
            const payableOrder = await orderRepository.updateState(
              currentOrder.id,
              {
                status: { $ne: 'cancelled' },
                paymentStatus: { $in: ['pending', 'failed'] },
              },
              {
                paymentReference: existing.reference,
                paymentStatus: 'pending',
              },
              session,
            );
            if (!payableOrder) throw new AppError('Đơn hàng này không còn đủ điều kiện thanh toán', 409);
            return {
              order: payableOrder,
              paymentUrl: existing.rawResponse?.paymentUrl,
              transaction: existing,
            };
          }
          await paymentTransactionRepository.expirePendingBefore(
            idempotencyKey,
            new Date(Date.now() - PAYMENT_URL_TTL_MS),
            session,
          );
        }

        const transaction = await paymentTransactionRepository.create({
          orderId: currentOrder.id,
          provider: 'vnpay',
          method: 'card',
          amount: currentOrder.total,
          reference,
          idempotencyKey: idempotencyKey || undefined,
          activeIdempotencyKey: idempotencyKey || undefined,
          rawResponse: { paymentUrl },
        }, session);
        const payableOrder = await orderRepository.updateState(
          currentOrder.id,
          {
            status: { $ne: 'cancelled' },
            paymentStatus: { $in: ['pending', 'failed'] },
          },
          { paymentReference: reference, paymentStatus: 'pending' },
          session,
        );
        if (!payableOrder) throw new AppError('Đơn hàng này không còn đủ điều kiện thanh toán', 409);
        return { order: payableOrder, paymentUrl, transaction };
      });
    } catch (error) {
      if (idempotencyKey && error?.code === 11000) {
        const winner = await paymentTransactionRepository.findPendingByIdempotencyKey(
          idempotencyKey,
        );
        if (winner) {
          const winnerOrder = await orderRepository.findById(winner.orderId);
          if (
            !winnerOrder
            || winnerOrder.status === 'cancelled'
            || ['paid', 'refund_required', 'refunded'].includes(winnerOrder.paymentStatus)
          ) {
            throw new AppError('Đơn hàng này không còn đủ điều kiện thanh toán', 409);
          }
          return {
            order: winnerOrder,
            paymentUrl: winner.rawResponse?.paymentUrl,
            transaction: winner,
          };
        }
      }
      throw error;
    }
  }

  async processVnpayIpn(query) {
    if (!vnpayProvider.verifyCallback(query, this.getVnpayConfig().hashSecret)) {
      return { RspCode: '97', Message: 'Chữ ký không hợp lệ' };
    }

    const paid = query.vnp_ResponseCode === '00' && query.vnp_TransactionStatus === '00';
    return withTransaction(async (session) => {
      const transaction = await paymentTransactionRepository.findByReference(
        query.vnp_TxnRef,
        session,
      );
      if (!transaction) return { RspCode: '01', Message: 'Không tìm thấy đơn hàng' };
      if (Number(query.vnp_Amount) / 100 !== transaction.amount) {
        return { RspCode: '04', Message: 'Số tiền không hợp lệ' };
      }
      if (transaction.status === 'paid') {
        return { RspCode: '02', Message: 'Đơn hàng đã được xác nhận trước đó' };
      }
      const order = await orderRepository.findById(transaction.orderId, { session });
      if (!order) return { RspCode: '01', Message: 'Không tìm thấy đơn hàng' };
      if (order.paymentStatus === 'paid') {
        return { RspCode: '02', Message: 'Đơn hàng đã được xác nhận trước đó' };
      }

      await paymentTransactionRepository.settle(
        transaction.id,
        {
          status: paid ? 'paid' : 'failed',
          providerTransactionId: query.vnp_TransactionNo || '',
          bankCode: query.vnp_BankCode || '',
          responseCode: query.vnp_ResponseCode || '',
          rawResponse: query,
          paidAt: paid ? new Date() : null,
        },
        session,
      );
      if (paid) {
        const nextPaymentState = order.status === 'cancelled'
          ? { paymentStatus: 'refund_required' }
          : { paymentStatus: 'paid', status: 'confirmed' };
        const updatedOrder = await orderRepository.updateState(
          order.id,
          order.status === 'cancelled'
            ? { status: 'cancelled', paymentStatus: { $nin: ['paid', 'refunded'] } }
            : {
                status: { $ne: 'cancelled' },
                paymentStatus: { $nin: ['paid', 'refund_required', 'refunded'] },
              },
          nextPaymentState,
          session,
        );
        if (!updatedOrder) {
          throw new AppError('Trạng thái thanh toán của đơn hàng vừa thay đổi. Vui lòng thử lại.', 409);
        }
        await paymentTransactionRepository.expireOtherPending(
          transaction.orderId,
          transaction.id,
          session,
        );
      } else {
        const activeAttempt = await paymentTransactionRepository.findPendingByOrderId(
          transaction.orderId,
          session,
        );
        if (!activeAttempt && order.status !== 'cancelled') {
          await orderRepository.updateState(
            transaction.orderId,
            {
              status: { $ne: 'cancelled' },
              paymentStatus: { $in: ['pending', 'failed'] },
            },
            { paymentStatus: 'failed' },
            session,
          );
        }
      }
      return { RspCode: '00', Message: 'Confirm Success' };
    });
  }

  verifyVnpayReturn(query) {
    return vnpayProvider.verifyCallback(query, this.getVnpayConfig().hashSecret);
  }

  createResultProof(query) {
    if (!this.verifyVnpayReturn(query)) return '';
    return jwt.sign(
      {
        provider: 'vnpay',
        reference: query.vnp_TxnRef || '',
        code: query.vnp_ResponseCode || '',
      },
      env.jwtAccessSecret,
      {
        expiresIn: '5m',
        audience: 'vnpay-result',
        issuer: 'techphone',
      },
    );
  }

  async reconcileManualPayment(orderId, payload, actor) {
    const order = await orderRepository.findById(orderId);
    if (!order) throw new AppError('Không tìm thấy đơn hàng', 404);
    if (!['bank', 'momo'].includes(order.paymentMethod)) {
      throw new AppError('Đơn hàng không dùng thanh toán thủ công', 409);
    }
    if (!['pending', 'failed'].includes(order.paymentStatus)) {
      throw new AppError('Thanh toán đã được đối soát', 409);
    }
    if (payload.status === order.paymentStatus) {
      throw new AppError('Thanh toán đã ở trạng thái này', 409);
    }

    const shouldConfirmOrder = payload.status === 'paid' && order.status === 'pending';
    const updatedOrder = await orderRepository.updateState(
      orderId,
      {
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        ...(shouldConfirmOrder ? { status: order.status } : {}),
      },
      {
        paymentStatus: payload.status,
        paymentReference: payload.reference || '',
        paymentAudit: {
          confirmedBy: actor.id,
          confirmedAt: new Date(),
          note: payload.note || '',
        },
        ...(shouldConfirmOrder ? { status: 'confirmed' } : {}),
      },
    );
    if (!updatedOrder) {
      throw new AppError('Trạng thái thanh toán vừa thay đổi. Vui lòng thử lại.', 409);
    }
    return updatedOrder;
  }

  /** Ghi nhận cửa hàng đã chuyển trả tiền cho đơn `refund_required`; không tự chuyển tiền. */
  async confirmRefund(orderId, { reference, note = '' }, actor) {
    const order = await orderRepository.findById(orderId);
    if (!order) throw new AppError('Không tìm thấy đơn hàng', 404);

    const updatedOrder = await orderRepository.updateState(
      orderId,
      { paymentStatus: 'refund_required' },
      {
        paymentStatus: 'refunded',
        refundAudit: { reference, refundedBy: actor.id, refundedAt: new Date(), note },
      },
    );
    if (!updatedOrder) throw new AppError('Đơn hàng không ở trạng thái chờ hoàn tiền', 409);
    return updatedOrder;
  }

  verifyResultProof(proof) {
    try {
      const payload = jwt.verify(proof, env.jwtAccessSecret, {
        audience: 'vnpay-result',
        issuer: 'techphone',
      });
      if (payload.provider !== 'vnpay') throw new Error('Nhà cung cấp thanh toán không hợp lệ');
      return {
        valid: true,
        reference: payload.reference,
        code: payload.code,
      };
    } catch {
      throw new AppError('Thông tin xác minh kết quả thanh toán không hợp lệ hoặc đã hết hạn', 400);
    }
  }
}

module.exports = new PaymentService();
