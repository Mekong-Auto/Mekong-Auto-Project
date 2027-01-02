// Danh mục Parts dùng dạng [dòng xe] tên và thông số - thương hiệu.
const groups: [RegExp, string][] = [
  [/túi khí/i, 'Túi khí'],
  [/má phanh|guốc phanh/i, 'Hệ thống phanh'],
  [/bugi/i, 'Đánh lửa'],
  [/bóng đèn/i, 'Chiếu sáng'],
  [/bơm nước|nước làm mát/i, 'Làm mát động cơ'],
  [/gạt mưa/i, 'Gạt mưa'],
  [/dây curoa/i, 'Dây curoa'],
  [/^Dầu /i, 'Dầu và chất lỏng'],
  [/giảm xóc|phuộc nhún/i, 'Hệ thống treo'],
  [/^Lọc /i, 'Bộ lọc'],
  [/ắc quy/i, 'Ắc quy'],
];

const attributes: [string, RegExp][] = [
  ['Vị trí lắp', /trước bên lái|trước bên phụ|phía người lái|trước|sau/i],
  ['Loại phanh', /má phanh|guốc phanh tang trống/i],
  ['Điện áp', /\b\d+\s*V\b/i],
  ['Dung lượng', /\b\d+\s*Ah\b/i],
  ['Cấp độ nhớt', /\b\d+W-\d+\b/i],
  ['Tiêu chuẩn', /DOT \d+|ATF WS|CVT Fluid FE|Super Long Life Coolant/i],
  ['Ký hiệu dây', /\b\d+PK\d*\b/i],
  ['Nhiệt độ màu', /\b\d+K\b/i],
  ['Loại đèn', /đèn pha|đèn sương mù/i],
  ['Công nghệ', /AGM|EFB|LED|Halogen|Xenon HID D4S|Laser Iridium|Iridium|Twin Tip|Platinum|Hybrid/i],
  ['Đặc điểm', /gốm chống mòn|chân dài|điện cực kép|than hoạt tính|xương mềm silicon|phủ nano|3 khúc khí động học|kèm gioăng phớt|tuần hoàn điện tử|trục cơ tăng áp|thủy lực khí gas|giảm chấn kép|chịu nhiệt|miễn bảo dưỡng|cọc tiêu chuẩn|Start-Stop|toàn phần/i],
];

export function getPartSpecs(name: string) {
  const model = name.match(/^\[([^\]]+)\]/)?.[1];
  const raw = name.replace(/^\[[^\]]+\]\s*/, '').trim();
  const brand = raw.match(/ - (Advics|Aisin|Akebono|Denso|Mobil 1|NGK|Tokico|Toyota Genuine Parts)$/i)?.[1];
  const title = brand ? raw.slice(0, -brand.length - 3) : raw;
  const group = groups.find(([pattern]) => pattern.test(title))?.[1];
  const fields: [string, string][] = [];
  if (model) fields.push(['Dòng xe', model]);
  if (brand) fields.push(['Thương hiệu', brand]);
  for (const [label, pattern] of attributes) {
    const value = title.match(pattern)?.[0];
    if (value) fields.push([label, value.charAt(0).toUpperCase() + value.slice(1)]);
  }
  return { title, group, fields };
}

// Chỉ dùng cho nhãn minh họa. Mỗi cặp mã PT liên tiếp nhận hai nước khác nhau.
export function getDemoOrigin(partNumber: string) {
  const code = partNumber.trim().toUpperCase();
  const index = /^PT-\d+$/.test(code) ? Number(code.slice(3)) - 1 : null;
  const seed = index === null ? code : String(Math.floor(index / 2));
  let hash = 2166136261;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  const swap = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 31;
  return swap === ((index ?? 0) & 1) ? 'Nhật Bản' : 'Trung Quốc';
}
