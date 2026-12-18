/**
 * Danh mục gói kiểm tra + quy tắc phí cho luồng "Chỉ kiểm tra".
 *
 * Nguồn dữ liệu là API `InspectionCatalogController` (gói + nhóm hệ thống).
 * File này chỉ ánh xạ DTO BE sang kiểu giao diện và giữ các helper thuần.
 */

import type { StaffInspectionGroup, StaffInspectionPackage } from '@mekong/api-client';

export type InspectionTier = 'GENERAL' | 'TOPIC' | 'ADVANCED';

export type InspectionSystemSelection = 'ALL' | 'CHOOSE_MULTIPLE';

export type InspectionFeeDiscountType = 'FREE' | 'PERCENT' | 'AMOUNT';

export interface InspectionFeeDiscount {
  type: InspectionFeeDiscountType;
  /** FREE bỏ qua; PERCENT là % giảm (0–100); AMOUNT là số tiền giảm. */
  value: number;
}

export interface InspectionGroup {
  code: string;
  name: string;
  summary: string;
  items: string[];
}

export interface InspectionPackage {
  code: string;
  name: string;
  tier: InspectionTier;
  /** Giá gói đã gồm `includedSystems` hệ thống (gói ALL: giá trọn gói). */
  price: number;
  durationMinutes: number;
  summary: string;
  systemSelection: InspectionSystemSelection;
  /** Nhóm hệ thống mặc định; rỗng khi khách chọn hệ thống. */
  includedGroups: string[];
  /** Số hệ thống tối thiểu phải chọn; không giới hạn tối đa. */
  minSystems: number;
  /** Số hệ thống đã nằm trong giá gói; vượt số này mới cộng phụ phí. */
  includedSystems: number;
  /** Phụ phí mỗi hệ thống vượt `includedSystems`. */
  extraSystemPrice: number;
  /** Đọc lỗi OBD / đo đạc chuyên sâu. */
  deepScan: boolean;
  /** Giảm phí kiểm tra khi khách đồng ý sửa chữa. */
  repairDiscount: InspectionFeeDiscount;
  active: boolean;
}

/* ------------------------------------------------------------------ */
/* Danh mục từ API InspectionCatalogController                          */
/* ------------------------------------------------------------------ */

export interface InspectionCatalog {
  packages: InspectionPackage[];
  groups: InspectionGroup[];
  packageByCode: Map<string, InspectionPackage>;
  groupByCode: Map<string, InspectionGroup>;
}

function parseGroupItems(items: StaffInspectionGroup['items']): string[] {
  if (Array.isArray(items)) {
    return items.map((item) => item.trim()).filter(Boolean);
  }
  if (typeof items !== 'string' || !items.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(items);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function mapInspectionGroup(raw: StaffInspectionGroup): InspectionGroup {
  return {
    code: raw.code.trim().toUpperCase(),
    name: raw.name,
    summary: raw.summary ?? '',
    items: parseGroupItems(raw.items),
  };
}

function tierOf(code: string): InspectionTier {
  const upper = code.toUpperCase();
  if (upper.includes('ADVANCED')) return 'ADVANCED';
  if (upper.includes('TOPIC')) return 'TOPIC';
  return 'GENERAL';
}

function repairDiscountOf(percent?: number | null): InspectionFeeDiscount {
  const value = Number(percent ?? 0);
  if (value >= 100) return { type: 'FREE', value: 0 };
  return { type: 'PERCENT', value: Math.max(0, value) };
}

export function mapInspectionPackage(
  raw: StaffInspectionPackage,
  allGroups: InspectionGroup[] = [],
): InspectionPackage {
  const code = raw.code.trim().toUpperCase();
  const selection: InspectionSystemSelection =
    (raw.selectionMode ?? '').trim().toUpperCase() === 'ALL' ? 'ALL' : 'CHOOSE_MULTIPLE';
  const includedFromApi = (raw.includedSystemCodes ?? [])
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  const includedGroups =
    selection === 'ALL' && includedFromApi.length === 0
      ? allGroups.map((group) => group.code)
      : includedFromApi;
  const includedSystems =
    raw.includedSystems ?? (selection === 'ALL' ? includedGroups.length : 0);
  return {
    code,
    name: raw.name,
    tier: tierOf(code),
    price: Number(raw.basePrice ?? 0),
    durationMinutes: Number(raw.durationMinutes ?? 0),
    summary: raw.summary ?? '',
    systemSelection: selection,
    includedGroups,
    minSystems: raw.minSystems ?? 1,
    includedSystems,
    extraSystemPrice: Number(raw.extraSystemPrice ?? 0),
    deepScan: tierOf(code) === 'ADVANCED',
    repairDiscount: repairDiscountOf(raw.repairDiscountPercent),
    active: raw.active !== false,
  };
}

export function createInspectionCatalog(
  rawPackages: StaffInspectionPackage[],
  rawGroups: StaffInspectionGroup[],
): InspectionCatalog {
  const groups = rawGroups.map(mapInspectionGroup);
  const packages = rawPackages.map((item) => mapInspectionPackage(item, groups));
  return {
    packages,
    groups,
    packageByCode: new Map(packages.map((item) => [item.code, item])),
    groupByCode: new Map(groups.map((group) => [group.code, group])),
  };
}

export const EMPTY_INSPECTION_CATALOG: InspectionCatalog = {
  packages: [],
  groups: [],
  packageByCode: new Map(),
  groupByCode: new Map(),
};

export function activeInspectionPackages(catalog: InspectionCatalog): InspectionPackage[] {
  return catalog.packages.filter((item) => item.active);
}

export function inspectionPackageOf(
  code?: string | null,
  catalog: InspectionCatalog = EMPTY_INSPECTION_CATALOG,
): InspectionPackage | null {
  if (!code) return null;
  return catalog.packageByCode.get(code.toUpperCase()) ?? null;
}

/** Nhóm hệ thống thực tế sẽ kiểm tra theo gói + lựa chọn của khách. */
export function inspectionGroupsFor(
  pkg: InspectionPackage,
  systems?: string[] | null,
  catalog: InspectionCatalog = EMPTY_INSPECTION_CATALOG,
): InspectionGroup[] {
  const codes =
    pkg.systemSelection === 'ALL'
      ? pkg.includedGroups.length > 0
        ? pkg.includedGroups
        : catalog.groups.map((group) => group.code)
      : (systems ?? [])
          .map((code) => code.toUpperCase())
          .filter((code) => catalog.groupByCode.has(code));
  return codes
    .map((code) => catalog.groupByCode.get(code))
    .filter((group): group is InspectionGroup => Boolean(group));
}

/** Số hệ thống hợp lệ trong lựa chọn khách (dùng để tính phí, bỏ mã lạ). */
export function inspectionSystemCount(
  pkg: InspectionPackage,
  systems?: string[] | null,
  catalog: InspectionCatalog = EMPTY_INSPECTION_CATALOG,
): number {
  if (pkg.systemSelection === 'ALL') {
    return pkg.includedGroups.length > 0 ? pkg.includedGroups.length : catalog.groups.length;
  }
  return (systems ?? [])
    .map((code) => code.toUpperCase())
    .filter((code) => catalog.groupByCode.has(code)).length;
}

/**
 * Giá gói theo số hệ thống thực tế: giá gói đã gồm `includedSystems`, mỗi hệ
 * thống vượt mức cộng phụ phí; không giới hạn tối đa. Gói ALL giá trọn gói.
 */
export function inspectionPriceFor(pkg: InspectionPackage, systemCount = 1): number {
  if (pkg.systemSelection === 'ALL') return pkg.price;
  const count = Math.max(1, Math.floor(systemCount));
  return pkg.price + Math.max(0, count - pkg.includedSystems) * pkg.extraSystemPrice;
}

/** Lựa chọn phải đủ số hệ thống tối thiểu; không chặn tối đa. */
export function inspectionScopeValid(pkg: InspectionPackage, systemCount: number): boolean {
  if (pkg.systemSelection === 'ALL') return true;
  return systemCount >= pkg.minSystems;
}

/** Câu mô tả phạm vi/giá để hiển thị cạnh gói. */
export function inspectionScopeNote(pkg: InspectionPackage): string {
  if (pkg.systemSelection === 'ALL') return `${pkg.includedGroups.length} hệ thống · giá trọn gói`;
  return `${pkg.includedSystems} hệ thống đã gồm trong giá · thêm ${pkg.extraSystemPrice.toLocaleString('vi-VN')} đ/hệ thống`;
}

/* ------------------------------------------------------------------ */
/* Quy tắc phí kiểm tra                                                 */
/* ------------------------------------------------------------------ */

export type InspectionResolution = 'PENDING' | 'INSPECTION_ONLY' | 'REPAIR';

export interface InspectionFeeQuote {
  base: number;
  discount: number;
  payable: number;
  /** Mô tả ngắn để hiển thị cạnh số tiền. */
  policy: string;
}

export function describeInspectionDiscount(rule: InspectionFeeDiscount): string {
  switch (rule.type) {
    case 'FREE':
      return 'miễn 100% phí kiểm tra';
    case 'PERCENT':
      return `giảm ${rule.value}% phí kiểm tra`;
    case 'AMOUNT':
      return `giảm ${rule.value.toLocaleString('vi-VN')} đ phí kiểm tra`;
  }
}

/**
 * Phí kiểm tra theo quyết định của khách + số hệ thống thực tế:
 *  - Chưa quyết định hoặc chỉ kiểm tra: thu đủ giá gói (đã cộng phụ phí hệ thống thêm).
 *  - Đồng ý sửa: áp chính sách miễn/giảm của gói trên tổng giá đó.
 */
export function inspectionFeeQuote(
  pkg: InspectionPackage,
  resolution: InspectionResolution = 'PENDING',
  systemCount = 1,
): InspectionFeeQuote {
  const base = inspectionPriceFor(pkg, systemCount);
  if (resolution !== 'REPAIR') {
    return {
      base,
      discount: 0,
      payable: base,
      policy: 'Thu theo giá gói khi khách chỉ kiểm tra.',
    };
  }
  const rule = pkg.repairDiscount;
  const rawDiscount =
    rule.type === 'FREE'
      ? base
      : rule.type === 'PERCENT'
        ? Math.round((base * Math.min(100, Math.max(0, rule.value))) / 100)
        : Math.min(base, Math.max(0, rule.value));
  const discount = Math.min(base, Math.max(0, rawDiscount));
  return {
    base,
    discount,
    payable: base - discount,
    policy: `Khách đồng ý sửa: ${describeInspectionDiscount(rule)}.`,
  };
}

/* ------------------------------------------------------------------ */
/* Ghi/đọc lựa chọn gói trong ghi chú đặt lịch                         */
/* ------------------------------------------------------------------ */

/**
 * BE hiện chỉ nhận diện `[CHỈ KIỂM TRA]` trong note đặt lịch để tạo hạng mục
 * chẩn đoán. Các token còn lại do FE đọc để dựng gói/hệ thống; khi BE có field
 * thật thì bỏ phần token này.
 */
export const INSPECTION_PREFIX = '[CHỈ KIỂM TRA]';
const PACKAGE_TOKEN_RE = /\[KIỂM TRA:([A-Z_]+)\]/i;
const SYSTEMS_TOKEN_RE = /\[HỆ THỐNG:([^\]]*)\]/i;
const LEGACY_REPAIR_RE = /\[SỬA CHỮA THEO YÊU CẦU\]/i;
const LEGACY_INSPECTION_RE = /\[CHỈ KIỂM TRA\]/i;

export interface InspectionSelection {
  isInspection: boolean;
  packageCode?: string;
  systems: string[];
  /** Nội dung khách/ cố vấn ghi, đã bỏ token. */
  body: string;
}

export function buildInspectionNote(input: {
  packageCode: string;
  systems?: string[];
  note?: string | null;
}): string {
  const systems = (input.systems ?? []).map((code) => code.toUpperCase()).filter(Boolean);
  const parts = [INSPECTION_PREFIX, `[KIỂM TRA:${input.packageCode.toUpperCase()}]`];
  if (systems.length) parts.push(`[HỆ THỐNG:${systems.join(',')}]`);
  const note = input.note?.trim();
  return note ? `${parts.join(' ')} ${note}` : parts.join(' ');
}

export function parseInspectionSelection(note?: string | null): InspectionSelection {
  if (!note) return { isInspection: false, systems: [], body: '' };
  const isInspection = LEGACY_INSPECTION_RE.test(note) || PACKAGE_TOKEN_RE.test(note);
  const packageMatch = note.match(PACKAGE_TOKEN_RE);
  const systemsMatch = note.match(SYSTEMS_TOKEN_RE);
  const body = note
    .replace(new RegExp(PACKAGE_TOKEN_RE.source, 'gi'), ' ')
    .replace(new RegExp(SYSTEMS_TOKEN_RE.source, 'gi'), ' ')
    .replace(new RegExp(LEGACY_INSPECTION_RE.source, 'gi'), ' ')
    .replace(new RegExp(LEGACY_REPAIR_RE.source, 'gi'), ' ')
    .replace(/^Yêu cầu đặt lịch:\s*/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    isInspection,
    packageCode: packageMatch?.[1]?.toUpperCase(),
    systems: (systemsMatch?.[1] ?? '')
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean),
    body,
  };
}

/** Nhãn ngắn cho danh sách lịch hẹn/Job Card. */
export function inspectionSelectionLabel(
  note?: string | null,
  catalog: InspectionCatalog = EMPTY_INSPECTION_CATALOG,
): string | null {
  const selection = parseInspectionSelection(note);
  const pkg = inspectionPackageOf(selection.packageCode, catalog);
  if (!pkg) return selection.isInspection ? 'Kiểm tra' : null;
  const systems = selection.systems
    .map((code) => catalog.groupByCode.get(code)?.name ?? code)
    .join(', ');
  return systems ? `Kiểm tra ${pkg.name} · ${systems}` : `Kiểm tra ${pkg.name}`;
}

/* ------------------------------------------------------------------ */
/* Kết quả kiểm tra có cấu trúc (lưu tạm trong notes hạng mục DIAGNOSIS) */
/* ------------------------------------------------------------------ */

export type InspectionResultStatus = 'PASS' | 'NEEDS_WORK' | 'NOT_CHECKED';

export const INSPECTION_RESULT_LABEL: Record<InspectionResultStatus, string> = {
  PASS: 'Đạt',
  NEEDS_WORK: 'Cần xử lý',
  NOT_CHECKED: 'Chưa kiểm tra',
};

export interface InspectionResult {
  groupCode: string;
  item: string;
  status: InspectionResultStatus;
  note: string;
  /** Đề xuất sửa dạng `Tên hạng mục | giờ công | đơn giá` (tuỳ chọn). */
  proposal: string;
}

const RESULT_START = '[KẾT QUẢ KIỂM TRA]';
const RESULT_END = '[/KẾT QUẢ KIỂM TRA]';
const RESULT_BLOCK_RE = /\[KẾT QUẢ KIỂM TRA\]([\s\S]*?)\[\/KẾT QUẢ KIỂM TRA\]/;
const RESULT_BLOCK_GLOBAL_RE = /\[KẾT QUẢ KIỂM TRA\][\s\S]*?\[\/KẾT QUẢ KIỂM TRA\]\s*/g;

function cleanField(value?: string | null): string {
  return (value ?? '').replace(/[|\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/** Đề xuất sửa lưu dạng `Tên; giờ công; đơn giá` (dấu `|` người dùng nhập được quy về `;` để không phá dòng kết quả). */
function cleanProposal(value?: string | null): string {
  const parts = (value ?? '').split(/[|;]/).map((part) => cleanField(part));
  return parts
    .slice(0, 3)
    .filter((part, index) => index === 0 || part)
    .join('; ');
}

export function encodeInspectionResults(results: InspectionResult[]): string {
  const lines = results
    .filter((row) => row.status !== 'NOT_CHECKED' || row.note.trim() || row.proposal.trim())
    .map((row) =>
      [
        row.groupCode.toUpperCase(),
        cleanField(row.item),
        row.status,
        cleanField(row.note),
        cleanProposal(row.proposal),
      ].join('|'),
    );
  if (lines.length === 0) return '';
  return `${RESULT_START}\n${lines.join('\n')}\n${RESULT_END}`;
}

export function parseInspectionResults(text?: string | null): {
  results: InspectionResult[];
  body: string;
} {
  if (!text) return { results: [], body: '' };
  const match = text.match(RESULT_BLOCK_RE);
  const body = text.replace(RESULT_BLOCK_GLOBAL_RE, '').trim();
  if (!match) return { results: [], body };
  const results: InspectionResult[] = [];
  for (const raw of match[1].split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [groupCode = '', item = '', statusRaw = '', note = '', proposal = ''] = line.split('|');
    const status = (statusRaw || 'NOT_CHECKED').toUpperCase() as InspectionResultStatus;
    if (!groupCode || !item) continue;
    if (!['PASS', 'NEEDS_WORK', 'NOT_CHECKED'].includes(status)) continue;
    results.push({
      groupCode: groupCode.toUpperCase(),
      item,
      status,
      note: note.trim(),
      proposal: proposal.trim(),
    });
  }
  return { results, body };
}

export interface InspectionProposal {
  name: string;
  hours?: number;
  rate?: number;
  raw: string;
}

/** `Tên hạng mục | giờ công | đơn giá` — giờ công nhận dấu phẩy thập phân. */
export function parseInspectionProposal(value: string): InspectionProposal | null {
  const raw = value.trim();
  if (!raw) return null;
  const [namePart = '', hoursPart, ratePart] = raw.split(/[|;]/).map((part) => part.trim());
  if (namePart.length < 2) return null;
  const hours = hoursPart ? Number(hoursPart.replace(',', '.')) : undefined;
  const rate = ratePart ? Number(ratePart.replace(/[^\d]/g, '')) : undefined;
  return {
    name: namePart,
    hours: hours != null && Number.isFinite(hours) && hours > 0 ? hours : undefined,
    rate: rate != null && Number.isFinite(rate) && rate > 0 ? rate : undefined,
    raw,
  };
}

export interface InspectionProgress {
  total: number;
  checked: number;
  pass: number;
  needsWork: number;
}

export function inspectionProgress(
  results: InspectionResult[],
  groups: InspectionGroup[],
): InspectionProgress {
  const map = new Map(results.map((row) => [`${row.groupCode}|${row.item}`, row]));
  let total = 0;
  let checked = 0;
  let pass = 0;
  let needsWork = 0;
  for (const group of groups) {
    for (const item of group.items) {
      total += 1;
      const row = map.get(`${group.code}|${item}`);
      if (!row || row.status === 'NOT_CHECKED') continue;
      checked += 1;
      if (row.status === 'PASS') pass += 1;
      if (row.status === 'NEEDS_WORK') needsWork += 1;
    }
  }
  return { total, checked, pass, needsWork };
}

/* ------------------------------------------------------------------ */
/* Việc kiểm tra giao xưởng                                            */
/* ------------------------------------------------------------------ */

/** Thẻ nhóm trong notes hạng mục DIAGNOSIS để nhận diện lại khi bàn giao. */
export function inspectionGroupTag(groupCode: string): string {
  return `[NHÓM:${groupCode.toUpperCase()}]`;
}

export function parseInspectionGroupTag(notes?: string | null): string | null {
  return notes?.match(/\[NHÓM:([A-Z_]+)\]/i)?.[1]?.toUpperCase() ?? null;
}

/** Nội dung hạng mục DIAGNOSIS: nhóm cần kiểm tra + hạng mục + lưu ý cho KTV. */
export function inspectionGroupBrief(input: {
  packageName: string;
  group: InspectionGroup;
  deepScan: boolean;
  symptoms?: string | null;
  note?: string | null;
}): string {
  const { packageName, group, deepScan, symptoms, note } = input;
  const lines = [
    inspectionGroupTag(group.code),
    `Gói: ${packageName} · Nhóm: ${group.name}`,
  ];
  lines.push('Hạng mục kiểm tra:');
  for (const item of group.items) lines.push(`- ${item}`);
  if (deepScan) lines.push('Yêu cầu thêm: đọc lỗi OBD, đo dữ liệu cảm biến, xác minh nguyên nhân.');
  if (symptoms?.trim()) lines.push(`Triệu chứng khách khai: ${symptoms.trim()}`);
  if (note?.trim()) lines.push(`Dặn dò của cố vấn: ${note.trim()}`);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Uỷ quyền phát sinh giữa chừng                                       */
/* ------------------------------------------------------------------ */

/** Quyết định của khách cho từng hạng mục "Cần xử lý" sau khi kiểm tra. */
export type RepairChoiceStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'DEFERRED';

export interface RepairChoice {
  groupCode: string;
  item: string;
  status: RepairChoiceStatus;
  decidedAt?: string;
}

export const REPAIR_CHOICE_LABEL: Record<RepairChoiceStatus, string> = {
  PENDING: 'Chưa hỏi khách',
  APPROVED: 'Khách đồng ý sửa',
  REJECTED: 'Khách từ chối',
  DEFERRED: 'Hẹn sửa sau',
};

/** Khoá so khớp hạng mục giữa kết quả kiểm tra và quyết định của khách. */
export function repairChoiceKey(groupCode: string, item: string): string {
  return `${groupCode.toUpperCase()}|${item.trim().toLowerCase()}`;
}

/** Nhóm ảo cho phát hiện ngoài phạm vi gói. */
export const OUT_OF_SCOPE_GROUP_CODE = 'OTHER';
export const OUT_OF_SCOPE_GROUP_NAME = 'Phát hiện ngoài phạm vi gói';
export const OUT_OF_SCOPE_BRIEF =
  'Phát hiện ngoài phạm vi gói kiểm tra — ghi nhận để trao đổi với khách; chỉ đưa vào báo giá khi khách đồng ý.';

export type WorkAuthStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface WorkAuthorization {
  id: string;
  reason: string;
  amount: number;
  status: WorkAuthStatus;
  requestedAt: string;
  decidedAt?: string;
  note?: string;
}

export const WORK_AUTH_LABEL: Record<WorkAuthStatus, string> = {
  PENDING: 'Chờ khách duyệt',
  APPROVED: 'Khách đồng ý',
  REJECTED: 'Khách từ chối',
};
