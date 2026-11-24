/** Cách khắc phục chiến dịch triệu hồi do hãng quy định — xem tài liệu handoff BE 2026-11-24 §2.11. */

export interface RemedyInfo {
  label: string;
  note: string;
}

const REMEDY_META: Record<string, RemedyInfo> = {
  REPLACE_ALL: {
    label: 'Thay thế miễn phí — không cần kiểm tra',
    note: 'Xe thuộc diện thay bắt buộc, xưởng thay linh kiện mới theo chiến dịch của hãng.',
  },
  INSPECT_AND_REPLACE: {
    label: 'Kiểm tra trước, thay nếu đạt tiêu chí',
    note: 'Xưởng kiểm tra theo checklist của hãng; linh kiện đạt tiêu chí sẽ được thay miễn phí.',
  },
  SOFTWARE_UPDATE: {
    label: 'Cập nhật phần mềm miễn phí',
    note: 'Xưởng nạp lại phần mềm điều khiển theo chiến dịch của hãng.',
  },
  INSPECT_ONLY: {
    label: 'Kiểm tra miễn phí',
    note: 'Xưởng kiểm tra theo checklist của hãng và xử lý nếu phát hiện bất thường.',
  },
};

export const REMEDY_FALLBACK_LABEL = 'Liên hệ cố vấn để biết xe thuộc diện thay thế hay kiểm tra trước.';

export const REMEDY_FREE_NOTE = 'Chi phí do hãng chi trả, bạn không phải trả tiền.';

export function describeRemedy(remedyType?: string | null): RemedyInfo | null {
  if (!remedyType) return null;
  return REMEDY_META[remedyType] ?? null;
}
