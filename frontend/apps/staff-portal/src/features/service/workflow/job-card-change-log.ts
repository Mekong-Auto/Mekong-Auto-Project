import type { StaffJobCardChangeLog } from '@mekong/api-client';
import { FUEL_LABELS } from '../quotation/quotation-utils';
import { parseFlowMeta } from './reception-flow';

const ACTION_LABELS: Record<string, string> = {
  CREATED_FROM_RECEPTION: 'Tạo từ phiếu tiếp nhận',
  CREATED_FROM_APPOINTMENT: 'Tạo từ lịch hẹn',
  RO_UPDATED: 'Cập nhật thông tin',
  RO_CANCELLED: 'Huỷ lệnh sửa chữa',
  INSPECTION_SELECTION_UPDATED: 'Đổi gói kiểm tra',
  QC_FAILED_REWORK: 'QC không đạt — chuyển làm lại',
  TASK_CREATED: 'Thêm hạng mục',
  TASK_UPDATED: 'Sửa hạng mục',
  TASK_CANCELLED: 'Huỷ hạng mục',
  TASK_APPROVAL_UPDATED: 'Khách duyệt hạng mục',
  TASK_RESOURCE_RELEASED: 'Giải phóng KTV/khoang',
  DIAGNOSIS: 'Ghi chẩn đoán',
  WARRANTY_POLICY_OVERRIDE: 'Duyệt ghi đè bảo hành',
  POLICY_TASK_CREATED: 'Tạo hạng mục theo chính sách',
  POLICY_PREAPPROVED: 'Áp dụng thanh toán theo chính sách',
  POLICY_PARTS_RESERVED: 'Giữ chỗ phụ tùng chính sách',
  POLICY_PARTS_ISSUED: 'Xuất kho phụ tùng chính sách',
};

const FIELD_LABELS: Record<string, string> = {
  foreman_id: 'Quản đốc',
  intake_odometer: 'Số km tiếp nhận',
  fuel_level: 'Mức nhiên liệu',
  initial_symptoms: 'Triệu chứng / ghi chú',
  promised_at: 'Hẹn trả khách',
  inspection_package_code: 'Gói kiểm tra',
  resolution: 'Hướng xử lý',
  reception_id: 'Phiếu tiếp nhận',
  source_request_item_id: 'Hạng mục tiếp nhận',
  source_sales_item_id: 'Hạng mục phụ kiện Sales',
  task_type: 'Loại hạng mục',
  operation_code: 'Mã thao tác',
  source_type: 'Nguồn tạo hạng mục',
  billing_party: 'Bên thanh toán',
  billing_mode: 'Chế độ thanh toán',
  warranty_eligibility: 'Điều kiện bảo hành',
  notes: 'Ghi chú hạng mục',
  task_name: 'Tên hạng mục',
  standard_labor_hours: 'Giờ công',
  hourly_rate: 'Đơn giá giờ',
  approval_status: 'Trạng thái duyệt',
  status: 'Trạng thái',
  technician_id: 'Kỹ thuật viên',
  bay_id: 'Khoang',
  policy_parts: 'Phụ tùng chính sách',
};

const ID_ONLY_FIELDS = new Set([
  'reception_id',
  'source_request_item_id',
  'foreman_id',
  'technician_id',
  'bay_id',
]);

const COMMON_VALUE_LABELS: Record<string, string> = {
  INELIGIBLE: 'Không đủ điều kiện',
  OVERRIDDEN: 'Được duyệt ghi đè',
  WARRANTY: 'Bảo hành',
  RECALL: 'Triệu hồi',
  CUSTOMER: 'Khách trả',
  CUSTOMER_PAY: 'Khách trả',
  WARRANTY_ONLY: 'Chỉ bảo hành (0đ)',
  RECALL_ONLY: 'Chỉ triệu hồi (0đ)',
  MIXED: 'Hỗn hợp (chính sách 0đ + khách trả phần ngoài)',
  MAINTENANCE: 'Bảo dưỡng',
  REPAIR: 'Sửa chữa',
  DIAGNOSIS: 'Chẩn đoán',
  INSPECTION_PACKAGE: 'Gói kiểm tra',
  RECEPTION_REQUEST: 'Từ yêu cầu tiếp nhận',
  DIAGNOSIS_FINDING: 'Từ kết quả kiểm tra',
  ADVISOR_ADDED: 'Cố vấn thêm',
  NOT_REQUIRED: 'Không cần khách duyệt',
  PENDING_APPROVAL: 'Chờ khách duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  PENDING: 'Chờ xử lý',
  INSPECTING: 'Đang kiểm tra',
  INSPECTION_ONLY: 'Chỉ kiểm tra',
  CUSTOMER_APPROVED: 'Khách đã duyệt',
  IN_PROGRESS: 'Đang thi công',
  WAITING_PARTS: 'Chờ phụ tùng',
  QUOTED: 'Đã báo giá',
  QC_PENDING: 'Chờ QC',
  QC_PASSED: 'QC đạt',
  QC_FAILED: 'QC không đạt',
  INSPECTION_COMPLETED: 'Đã kiểm tra xong',
  PAYMENT_PENDING: 'Chờ thanh toán',
  COMPLETED: 'Hoàn tất',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
  true: 'Có',
  false: 'Không',
};

const ACTOR_LABELS: Record<string, string> = {
  system: 'Hệ thống',
  advisor: 'Cố vấn dịch vụ',
  service_advisor: 'Cố vấn dịch vụ',
  foreman: 'Quản đốc',
  foreman_qc: 'Quản đốc',
  manager: 'Quản lý',
  gm: 'Tổng giám đốc',
  admin: 'Quản trị viên',
  technician: 'Kỹ thuật viên',
  service_manager: 'Quản lý dịch vụ',
  warranty_specialist: 'Chuyên viên bảo hành',
};

export interface ChangeLogDisplay {
  actionLabel: string;
  fieldLabel?: string;
  oldValue?: string;
  newValue?: string;
  detail?: string;
  actorLabel: string;
}

function cleanText(value?: string | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function stripFlowMarker(value?: string | null): string {
  if (!value) return '';
  return parseFlowMeta(value).body.replace(/\s+/g, ' ').trim();
}

function hasFlowMarker(value?: string | null): boolean {
  return Boolean(value && value.includes('[WORKSHOP-FLOW]'));
}

function formatValue(fieldName: string, value?: string | null): string {
  if (value == null || value.trim() === '') return '—';

  if (fieldName === 'initial_symptoms') {
    return stripFlowMarker(value) || '—';
  }
  if (fieldName === 'fuel_level') {
    return FUEL_LABELS[value.trim().toUpperCase()] ?? value;
  }

  const upper = value.trim().toUpperCase();
  if (fieldName === 'hourly_rate') {
    const amount = Number(value);
    return Number.isFinite(amount) ? `${amount.toLocaleString('vi-VN')} đ` : value;
  }
  if (fieldName === 'standard_labor_hours') {
    const hours = Number(value);
    return Number.isFinite(hours) ? `${hours.toLocaleString('vi-VN')} giờ` : value;
  }
  if (fieldName === 'intake_odometer') {
    const km = Number(value);
    return Number.isFinite(km) ? `${km.toLocaleString('vi-VN')} km` : value;
  }

  return COMMON_VALUE_LABELS[upper] ?? COMMON_VALUE_LABELS[value.trim().toLowerCase()] ?? value.trim();
}

export function changeLogActionLabel(actionType?: string | null): string {
  if (!actionType) return 'Cập nhật';
  return ACTION_LABELS[actionType] ?? actionType;
}

export function changeLogActorLabel(changedBy?: string | null): string {
  const raw = cleanText(changedBy);
  if (!raw) return 'Hệ thống';
  const normalized = raw.toLowerCase().replace(/^role_/, '');
  return ACTOR_LABELS[normalized] ?? raw;
}

export function describeJobCardChangeLog(
  entry: Pick<
    StaffJobCardChangeLog,
    'actionType' | 'fieldName' | 'oldValue' | 'newValue' | 'reason' | 'changedBy'
  >,
): ChangeLogDisplay {
  const actionLabel = changeLogActionLabel(entry.actionType);
  const actorLabel = changeLogActorLabel(entry.changedBy);
  const fieldName = entry.fieldName?.trim() ?? '';
  const reason = cleanText(entry.reason) || undefined;

  if (fieldName && !ID_ONLY_FIELDS.has(fieldName)) {
    const oldValue = formatValue(fieldName, entry.oldValue);
    const newValue = formatValue(fieldName, entry.newValue);

    if (oldValue === newValue) {
      if (fieldName === 'initial_symptoms' && (hasFlowMarker(entry.oldValue) || hasFlowMarker(entry.newValue))) {
        return { actionLabel, detail: 'Cập nhật thông tin bàn giao xưởng.', actorLabel };
      }
      return { actionLabel, detail: reason, actorLabel };
    }

    return {
      actionLabel,
      fieldLabel: FIELD_LABELS[fieldName] ?? fieldName,
      oldValue,
      newValue,
      detail: reason,
      actorLabel,
    };
  }

  // Log kỹ thuật chỉ chứa UUID liên kết — tiêu đề hành động đã đủ nghĩa với người dùng.
  if (fieldName && ID_ONLY_FIELDS.has(fieldName)) {
    return { actionLabel, actorLabel };
  }

  return { actionLabel, detail: reason, actorLabel };
}
