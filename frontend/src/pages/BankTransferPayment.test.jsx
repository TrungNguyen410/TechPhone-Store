import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { orderApi } from '../api/orderApi';
import { paymentApi } from '../api/paymentApi';
import BankTransferPayment from './BankTransferPayment';
import OrderSuccess from './OrderSuccess';

vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../api/paymentApi', () => ({ paymentApi: { getBankPayment: vi.fn(), simulateBankTransfer: vi.fn() } }));
vi.mock('../api/orderApi', () => ({ orderApi: { getById: vi.fn() } }));

const payment = (paidAmount) => ({
  order: {
    id: 'order-1',
    orderNumber: 'TP2612210001',
    total: 43990,
    status: paidAmount >= 43990 ? 'confirmed' : 'pending',
    paymentStatus: paidAmount >= 43990 ? 'paid' : 'pending',
    paymentMethod: 'bank',
  },
  paidAmount,
  remainingAmount: 43990 - paidAmount,
  transferContent: 'TP2612210001',
  autoConfirm: true,
  bank: { bankName: 'MB Bank', bankBin: '970422', accountNumber: '0123456789', accountName: 'NGUYEN VAN A' },
});

const advance = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('BankTransferPayment', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('shows the QR, tracks partial transfers, then lands on an order marked as paid', async () => {
    paymentApi.getBankPayment
      .mockResolvedValueOnce(payment(0))
      .mockResolvedValueOnce(payment(2000))
      .mockResolvedValue(payment(43990));
    orderApi.getById.mockResolvedValue({
      ...payment(43990).order,
      createdAt: '2026-12-21T07:00:00.000Z',
      customer: { fullName: 'Khách', phone: '0911111111', email: '', address: 'HCM' },
      items: [{ id: 'i1', name: 'Ốp lưng', quantity: 1 }],
    });

    render(
      <MemoryRouter initialEntries={['/payment/bank/order-1']}>
        <Routes>
          <Route path="/payment/bank/:orderId" element={<BankTransferPayment />} />
          <Route path="/order-success/:orderId" element={<OrderSuccess />} />
        </Routes>
      </MemoryRouter>,
    );

    await advance(0);
    expect(screen.getByRole('img', { name: /Mã VietQR/ })).toBeInTheDocument();
    expect(screen.getByText('Đang chờ thanh toán…')).toBeInTheDocument();

    await advance(3000);
    expect(screen.getByText(/Đã nhận 2\.000/)).toBeInTheDocument();

    await advance(3000);
    expect(screen.getByText('Thanh toán thành công')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Mã VietQR/ })).toBeNull();

    await advance(2500);
    expect(screen.getByText('Đã thanh toán')).toBeInTheDocument();
    expect(screen.getByText(/TechPhone đã nhận được thanh toán/)).toBeInTheDocument();
  });

  it('keeps checking while the customer is in another tab and re-checks as soon as they return', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    paymentApi.getBankPayment.mockResolvedValue(payment(0));
    render(
      <MemoryRouter initialEntries={['/payment/bank/order-1']}>
        <Routes><Route path="/payment/bank/:orderId" element={<BankTransferPayment />} /></Routes>
      </MemoryRouter>,
    );
    await advance(0);
    expect(paymentApi.getBankPayment).toHaveBeenCalledTimes(1);

    await advance(3000);
    expect(paymentApi.getBankPayment).toHaveBeenCalledTimes(2);

    paymentApi.getBankPayment.mockResolvedValue(payment(43990));
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getByText('Thanh toán thành công')).toBeInTheDocument();
    visibility.mockRestore();
  });
});
