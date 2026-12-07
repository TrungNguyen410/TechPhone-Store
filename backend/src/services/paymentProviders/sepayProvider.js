const crypto = require('crypto');

// Mã đơn do orderService sinh ra: TP + yyMMdd + số thứ tự (ít nhất 4 chữ số).
const ORDER_NUMBER_PATTERN = /TP\d{10,}/gi;

/**
 * SePay gửi header `Authorization: Apikey <API_KEY>` khi webhook chọn kiểu chứng thực API Key.
 */
const verifyWebhookAuthorization = (header, apiKey) => {
  if (!apiKey) return false;
  const match = String(header || '').trim().match(/^Apikey\s+(.+)$/i);
  if (!match) return false;
  const expected = Buffer.from(apiKey);
  const received = Buffer.from(match[1].trim());
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

const extractOrderNumbers = (payload = {}) => {
  const sources = [payload.code, payload.content, payload.description]
    .filter((value) => typeof value === 'string');
  const found = new Set();
  for (const source of sources) {
    for (const match of source.matchAll(ORDER_NUMBER_PATTERN)) found.add(match[0].toUpperCase());
  }
  return [...found];
};

module.exports = {
  extractOrderNumbers,
  verifyWebhookAuthorization,
};
