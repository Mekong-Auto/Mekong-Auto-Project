import { expect, it } from 'vitest';
import { getDemoOrigin, getPartSpecs } from './part-specs';

it('tách dòng xe, thương hiệu và vị trí của PT-000001', () => {
  const specs = getPartSpecs('[Corolla Cross] Bộ má phanh trước chính hãng - Akebono');
  expect(specs.title).toBe('Bộ má phanh trước chính hãng');
  expect(specs.fields).toEqual([
    ['Dòng xe', 'Corolla Cross'], ['Thương hiệu', 'Akebono'],
    ['Vị trí lắp', 'Trước'], ['Loại phanh', 'Má phanh'],
  ]);
});

it.each([
  ['Ắc quy AGM cao cấp 12V 70Ah', 'Dung lượng', '70Ah'],
  ['Dầu nhớt động cơ 0W-20 toàn phần', 'Cấp độ nhớt', '0W-20'],
  ['Bóng đèn pha LED siêu sáng 6000K', 'Nhiệt độ màu', '6000K'],
  ['Dây curoa tổng 7PK1930', 'Ký hiệu dây', '7PK1930'],
  ['Giảm xóc trước bên phụ', 'Vị trí lắp', 'Trước bên phụ'],
])('đọc thông số từ %s', (name, key, value) => {
  expect(getPartSpecs(name).fields).toContainEqual([key, value]);
});

it('giữ nguyên tên tự do và không suy đoán thương hiệu', () => {
  expect(getPartSpecs('Linh kiện - mẫu mới')).toMatchObject({ title: 'Linh kiện - mẫu mới', fields: [] });
});

it('chia đều xuất xứ minh họa cho 6.000 mã PT và giữ ổn định theo mã', () => {
  const origins = Array.from({ length: 6000 }, (_, i) =>
    getDemoOrigin('PT-' + String(i + 1).padStart(6, '0')),
  );
  for (const country of ['Nhật Bản', 'Trung Quốc']) {
    expect(origins.filter(value => value === country)).toHaveLength(3000);
  }
  expect(getDemoOrigin(' airbag-module-01 ')).toBe(getDemoOrigin('AIRBAG-MODULE-01'));
  expect(['Nhật Bản', 'Trung Quốc']).toContain(getDemoOrigin('AIRBAG-MODULE-01'));
});
