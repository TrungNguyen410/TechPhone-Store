import { describe, expect, it } from 'vitest';
import { mockVouchers } from './mockVouchers';

describe('mockVouchers', () => {
  it('stay usable through 2027', () => {
    expect(mockVouchers.map(({ code, endDate }) => [code, endDate])).toEqual([
      ['TECH10', '2027-12-31'],
      ['GIAM200K', '2027-12-31'],
      ['FREESHIP', '2027-12-31'],
    ]);
  });
});
