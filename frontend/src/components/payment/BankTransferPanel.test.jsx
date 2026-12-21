import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BankTransferPanel from './BankTransferPanel';

vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const bank = {
  bankName: 'MB Bank',
  bankBin: '970422',
  accountNumber: '0123456789',
  accountName: 'TECHPHONE STORE',
};

describe('BankTransferPanel', () => {
  afterEach(cleanup);

  it('shows the QR and transfer details for the order', () => {
    render(<BankTransferPanel bank={bank} amount={1030000} content="TP2612070001" orderNumber="TP2612070001" />);

    // QR vẽ tại chỗ bằng SVG, không tải ảnh từ máy chủ bên ngoài.
    const qr = screen.getByRole('img', { name: /TP2612070001/ });
    expect(qr.tagName.toLowerCase()).toBe('svg');
    expect(qr.querySelectorAll('path').length).toBeGreaterThan(1);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText('MB Bank')).toBeInTheDocument();
    expect(screen.getByText('0123456789')).toBeInTheDocument();
    expect(screen.getByText('TECHPHONE STORE')).toBeInTheDocument();
    expect(screen.getByText('TP2612070001', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sao chép nội dung/ })).toBeInTheDocument();
  });

  it('explains when the shop has not configured a receiving account', () => {
    render(<BankTransferPanel bank={null} amount={1} content="TP1" />);
    expect(screen.getByText(/chưa cấu hình tài khoản/)).toBeInTheDocument();
  });
});
