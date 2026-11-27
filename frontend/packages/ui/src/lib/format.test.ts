import { describe, expect, it } from 'vitest';
import { formatCompact, formatVND, initials } from './format';

describe('format', () => {
  it('format tiền VND', () => {
    expect(formatVND(1105000000)).toBe('1.105.000.000 ₫');
  });

  it('format rút gọn theo tỷ / triệu', () => {
    expect(formatCompact(2_000_000_000)).toBe('2,00 tỷ');
    expect(formatCompact(890_000_000)).toBe('890 tr');
    expect(formatCompact(7_620_000)).toBe('7,6 tr');
  });

  it('lấy chữ viết tắt tên', () => {
    expect(initials('Nguyễn Minh Anh')).toBe('NA');
    expect(initials('An')).toBe('AN');
  });
});
