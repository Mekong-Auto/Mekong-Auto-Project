import { describe, expect, it } from 'vitest';
import { formatVietnameseMoney, vietnameseMoneyWords } from './vietnamese-money-words';

describe('vietnameseMoneyWords', () => {
  it.each([
    [1415000000, 'Một tỷ bốn trăm mười lăm triệu đồng'],
    ['820000000.00', 'Tám trăm hai mươi triệu đồng'],
    [0, 'Không đồng'],
    [105, 'Một trăm lẻ năm đồng'],
    [21, 'Hai mươi mốt đồng'],
    [25, 'Hai mươi lăm đồng'],
    [1000005, 'Một triệu không trăm lẻ năm đồng'],
    ['0001001.05', 'Một nghìn không trăm lẻ một phẩy không năm đồng'],
    ['1000000000000', 'Một nghìn tỷ đồng'],
    ['9007199254740993', 'Chín triệu tỷ không trăm lẻ bảy nghìn tỷ một trăm chín mươi chín tỷ hai trăm năm mươi bốn triệu bảy trăm bốn mươi nghìn chín trăm chín mươi ba đồng'],
  ])('đọc %s', (amount, expected) => {
    expect(vietnameseMoneyWords(amount)).toBe(expected);
  });

  it.each(['', '1.001', '820.000.000', -100, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('từ chối %s', (amount) => {
    expect(vietnameseMoneyWords(amount)).toBeNull();
  });

  it('giữ nguyên giá trị khi định dạng phần thập phân và số lớn từ API', () => {
    expect(formatVietnameseMoney('9007199254740993.05')).toBe('9.007.199.254.740.993,05 VNĐ');
  });
});
