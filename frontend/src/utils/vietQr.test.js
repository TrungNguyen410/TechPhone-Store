import { describe, expect, it } from 'vitest';
import { buildVietQrPayload } from './vietQr';

describe('buildVietQrPayload', () => {
  const order = { bankBin: '970422', accountNumber: '0123456789', amount: 2000, content: 'TP2612210001' };

  it('matches the payload decoded from an official VietQR image for the same transfer', () => {
    // Giải mã từ ảnh https://qr.sepay.vn/img?acc=0123456789&bank=970422&amount=2000&des=TP2612210001
    expect(buildVietQrPayload(order)).toBe(
      '00020101021238540010A00000072701240006970422011001234567890208QRIBFTTA5303704540420005802VN62160812TP26122100016304531B',
    );
  });

  it('rounds the amount and trims account details', () => {
    const payload = buildVietQrPayload({ ...order, bankBin: ' 970422', accountNumber: '0123456789  ', amount: 2000.4 });
    expect(payload).toBe(buildVietQrPayload(order));
  });
});
