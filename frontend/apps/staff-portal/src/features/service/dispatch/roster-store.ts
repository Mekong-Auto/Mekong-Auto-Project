/**
 * Lịch phân công tuần — tạm lưu localStorage vì BE chưa có API roster (BE-P3-21).
 * Hình dạng: khoang -> { thợ chính cả tuần, thợ phụ từng block }.
 * Block 1 = T2–T4, block 2 = T5–CN (Chủ nhật thuộc block 2, xưởng mở cả tuần).
 */
export const WEEK_BLOCKS = [
  { id: 'B1', label: 'T2 – T4', days: 'Thứ 2 – Thứ 4' },
  { id: 'B2', label: 'T5 – CN', days: 'Thứ 5 – Chủ nhật' },
] as const;

export type BlockId = (typeof WEEK_BLOCKS)[number]['id'];

export interface BaySlot {
  leadId?: string;
  helpers?: Partial<Record<BlockId, string>>;
}

export interface WeekRoster {
  bays: Record<string, BaySlot>;
}

export type TechLevel = 'LEAD' | 'HELPER';

const STORAGE_KEY = 'mekong.workshop.roster.v3';
const LEVELS_KEY = 'mekong.workshop.techLevels.v1';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function weekStartOf(date = new Date()): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay();
  result.setDate(result.getDate() + (day === 0 ? -6 : 1 - day));
  return result;
}

export function shiftWeekKey(key: string, delta: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + delta * 7);
  return toDateKey(date);
}

export function weekLabel(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  const start = new Date(year, month - 1, day);
  const end = new Date(start);
  end.setDate(end.getDate() + 5);
  return `${pad(start.getDate())}/${pad(start.getMonth() + 1)} – ${pad(end.getDate())}/${pad(end.getMonth() + 1)}/${end.getFullYear()}`;
}

export function currentBlockId(date = new Date()): BlockId {
  const day = date.getDay();
  return day === 0 || day === 4 || day === 5 || day === 6 ? 'B2' : 'B1';
}

function readStore(): Record<string, WeekRoster> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, WeekRoster>) : {};
  } catch {
    return {};
  }
}

export function readWeekRoster(weekKey: string): WeekRoster {
  const stored = readStore()[weekKey];
  return stored && stored.bays && typeof stored.bays === 'object' ? stored : { bays: {} };
}

export function writeWeekRoster(weekKey: string, roster: WeekRoster): void {
  const store = readStore();
  store[weekKey] = roster;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Trình duyệt chặn lưu (private mode/quota) — UI vẫn chạy trong phiên.
  }
}

export function readTechLevels(): Record<string, TechLevel> {
  try {
    const raw = localStorage.getItem(LEVELS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, TechLevel>) : {};
  } catch {
    return {};
  }
}

export function writeTechLevels(levels: Record<string, TechLevel>): void {
  try {
    localStorage.setItem(LEVELS_KEY, JSON.stringify(levels));
  } catch {
    // Bỏ qua khi trình duyệt chặn lưu.
  }
}
