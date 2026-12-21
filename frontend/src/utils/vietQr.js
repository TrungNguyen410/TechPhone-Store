// Nội dung mã VietQR (chuẩn EMVCo/NAPAS), tạo ngay trên trình duyệt để không phụ thuộc máy chủ ảnh bên ngoài.

const field = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`;

// CRC-16/CCITT-FALSE: đa thức 0x1021, giá trị đầu 0xFFFF.
const crc16 = (text) => {
  let crc = 0xffff;
  for (const char of text) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

export const buildVietQrPayload = ({ bankBin, accountNumber, amount, content }) => {
  const beneficiary = field('00', String(bankBin).trim()) + field('01', String(accountNumber).trim());
  const body = [
    field('00', '01'),
    field('01', '12'),
    field('38', field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA')),
    field('53', '704'),
    field('54', String(Math.max(0, Math.round(Number(amount) || 0)))),
    field('58', 'VN'),
    field('62', field('08', String(content))),
    '6304',
  ].join('');
  return body + crc16(body);
};
