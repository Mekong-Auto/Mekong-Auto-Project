const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const GROUP_UNITS = ['', 'nghìn', 'triệu'];
const GROUPED_AMOUNT = new Intl.NumberFormat('vi-VN');

function readGroup(value: number, readLeadingHundreds: boolean): string[] {
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor(value / 10) % 10;
  const units = value % 10;
  const words: string[] = [];

  if (hundreds || readLeadingHundreds) words.push(DIGITS[hundreds], 'trăm');
  if (tens === 1) words.push('mười');
  if (tens > 1) words.push(DIGITS[tens], 'mươi');
  if (!tens && units && words.length) words.push('lẻ');

  if (units === 1 && tens > 1) words.push('mốt');
  else if (units === 5 && tens) words.push('lăm');
  else if (units) words.push(DIGITS[units]);

  return words;
}

function parseAmount(value: number | string) {
  if (typeof value === 'number' && !Number.isSafeInteger(Math.trunc(value))) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!match) return null;
  return { whole: BigInt(match[1]), fraction: match[2]?.replace(/0+$/, '') };
}

export function formatVietnameseMoney(value: number | string): string | null {
  const amount = parseAmount(value);
  if (!amount) return null;
  const fraction = amount.fraction ? `,${amount.fraction}` : '';
  return `${GROUPED_AMOUNT.format(amount.whole)}${fraction} VNĐ`;
}

export function vietnameseMoneyWords(value: number | string): string | null {
  const amount = parseAmount(value);
  if (!amount) return null;

  const groups = amount.whole.toString().match(/\d{1,3}(?=(?:\d{3})*$)/g) ?? [];
  const words: string[] = [];
  groups.forEach((group, index) => {
    const value = Number(group);
    if (!value) return;
    const scale = groups.length - index - 1;
    words.push(...readGroup(value, index > 0));
    const unit = GROUP_UNITS[scale % 3];
    if (unit) words.push(unit);
    for (let billions = 0; billions < Math.floor(scale / 3); billions++) words.push('tỷ');
  });

  if (!words.length) words.push(DIGITS[0]);
  const { fraction } = amount;
  if (fraction) words.push('phẩy', ...Array.from(fraction, (digit) => DIGITS[Number(digit)]));
  const sentence = `${words.join(' ')} đồng`;
  return sentence.charAt(0).toLocaleUpperCase('vi-VN') + sentence.slice(1);
}
