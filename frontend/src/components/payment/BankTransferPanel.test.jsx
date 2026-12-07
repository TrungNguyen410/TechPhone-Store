import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BankTransferPanel, { buildVietQrUrl } from './BankTransferPanel';

vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const bank = {
  bankName: 'MB Bank',
  bankBin: '970422',
  accountNumber: '0123456789',
  accountName: 'TECHPHONE STORE',
};

describe('BankTransferPanel', () => {
  afterEach(cleanup);

  it('builds a VietQR image URL with account, amount and order number', () => {
    const url = new URL(buildVietQrUrl({ ...bank, amount: 1030000.4, content: 'TP2612070001' }));
    expect(url.origin).toBe('https://img.vietqr.io');
    expect(url.pathname).toBe('/image/970422-0123456789-compact2.png');
    expect(url.searchParams.get('amount')).toBe('1030000');
    expect(url.searchParams.get('addInfo')).toBe('TP2612070001');
    expect(url.searchParams.get('accountName')).toBe('TECHPHONE STORE');
  });

  it('shows the QR and transfer details for the order', () => {
    render(<BankTransferPanel bank={bank} amount={1030000} content="TP2612070001" orderNumber="TP2612070001" />);

    expect(screen.getByRole('img', { name: /TP2612070001/ })).toHaveAttribute(
      'src',
      expect.stringContaining('img.vietqr.io/image/970422-0123456789'),
    );
    expect(screen.getByText('MB Bank')).toBeInTheDocument();
    expect(screen.getByText('0123456789')).toBeInTheDocument();
    expect(screen.getByText('TECHPHONE STORE')).toBeInTheDocument();
    expect(screen.getByText('TP2612070001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sao chép nội dung/ })).toBeInTheDocument();
  });

  it('explains when the shop has not configured a receiving account', () => {
    render(<BankTransferPanel bank={null} amount={1} content="TP1" />);
    expect(screen.getByText(/chưa cấu hình tài khoản/)).toBeInTheDocument();
  });
});
