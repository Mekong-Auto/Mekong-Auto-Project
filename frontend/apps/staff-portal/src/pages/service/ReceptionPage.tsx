import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  History,
  ImagePlus,
  Pencil,
  Play,
  Plus,
  Printer,
  RefreshCcw,
  Search,
  Send,
  TriangleAlert,
  Undo2,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  addStaffReceptionItem,
  ApiError,
  cancelStaffReception,
  cancelStaffReceptionItem,
  checkInStaffReception,
  checkStaffRecallByVin,
  createStaffJobCardFromReception,
  createStaffJobTask,
  createStaffWarrantyClaim,
  createStaffWalkInReception,
  describeWorkshopError,
  getStaffReception,
  getStaffReceptionHistory,
  getStaffVehicle,
  listStaffAppointments,
  listStaffJobCards,
  listStaffJobTasks,
  listStaffMaintenancePackages,
  listStaffRecallVins,
  listStaffReceptions,
  listStaffWarrantyClaims,
  lookupStaffReceptionAppointments,
  receiveStaffReception,
  returnStaffReceptionToWaiting,
  startStaffReceptionChecking,
  updateStaffJobCard,
  updateStaffJobCardTask,
  updateStaffReceptionInspectionSelection,
  updateStaffReceptionPreliminaryDiagnosis,
  updateStaffReceptionItemDiagnosis,
  updateStaffReceptionVehicle,
  uploadStaffIntakeImages,
  uploadStaffReceptionImages,
  type CreateStaffJobCardFromReceptionPayload,
  type CreateStaffWalkInReceptionPayload,
  type ReceiveStaffReceptionPayload,
  type StaffJobCard,
  type StaffAppointmentStatus,
  type StaffFuelLevel,
  type StaffRecallCampaign,
  type StaffReception,
  type StaffReceptionAppointmentLookup,
  type StaffReceptionDiagnosisStatus,
  type StaffReceptionItem,
  type StaffReceptionItemType,
  type StaffReceptionLookupParams,
  type StaffReceptionPhoto,
  type StaffReceptionStatus,
  type StaffWarrantyClaim,
  type UpdateStaffReceptionVehiclePayload,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Field, Input, Modal, PageHeader, Textarea, formatDateTime, formatVND, type Tone } from '@mekong/ui';
import { cn } from '@mekong/ui';
import { CustomerPicker } from '../../shared/components/customer-picker';
import { DatePicker } from '../../shared/components/date-picker';
import {
  FLOW_LANE_META,
  REQUEST_MODE_LABEL,
  REQUEST_MODE_OPTIONS,
  deriveLane,
  encodeDiagnosisBrief,
  encodeFlowMeta,
  isDiagnosisTask,
  parseBookingMode,
  parseFlowMeta,
  type FlowMeta,
  type RequestMode,
} from '../../features/service/workflow/reception-flow';
import {
  activeInspectionPackages,
  buildInspectionNote,
  describeInspectionDiscount,
  inspectionFeeQuote,
  inspectionGroupBrief,
  inspectionGroupsFor,
  inspectionPackageOf,
  inspectionScopeNote,
  inspectionSelectionLabel,
  parseInspectionGroupTag,
  parseInspectionSelection,
  type InspectionCatalog,
  type InspectionSelection,
} from '../../features/service/workflow/inspection';
import { useInspectionCatalog } from '../../features/service/workflow/useInspectionCatalog';
import {
  receptionEventLabel,
  receptionHistoryReason,
  receptionHistoryTransition,
  receptionRoleLabel,
} from '../../features/service/workflow/reception-history';
import {
  VERIFY_BRANCH_LABEL,
  evaluateWarrantyPolicy,
  findOpenWarrantyClaim,
  isRecallVinReadyForHandoff,
  orderedRecallCampaigns,
  recallCampaignName,
  recallLaborHours,
  recallRemedyLabel,
  resolveReceptionBillingMode,
  resolveWarrantyOverride,
  suggestVerifyBranch,
  verifyHandoffValidationError,
  type VerifyBranch,
  type WarrantyPolicyState,
} from '../../features/service/workflow/warranty-recall';

const RECEPTION_STATUS: Record<StaffReceptionStatus, { label: string; tone: Tone }> = {
  CHECKING: { label: 'Đang kiểm tra', tone: 'brand' },
  WAITING: { label: 'Chờ khoang', tone: 'warn' },
  RECEIVED: { label: 'Đã tiếp nhận', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

const APPROVAL_LABEL: Record<string, { label: string; tone: Tone }> = {
  PENDING_APPROVAL: { label: 'Chờ khách duyệt', tone: 'warn' },
  ACCEPTED: { label: 'Khách đồng ý', tone: 'success' },
  REJECTED: { label: 'Khách từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã huỷ', tone: 'neutral' },
};

const DIAGNOSIS_OPTIONS: { value: StaffReceptionDiagnosisStatus; label: string }[] = [
  { value: 'NOT_STARTED', label: 'Chưa kiểm tra' },
  { value: 'IN_PROGRESS', label: 'Đang kiểm tra' },
  { value: 'COMPLETED', label: 'Đã có kết quả' },
];

const WARRANTY_STATE_META: Record<WarrantyPolicyState, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Còn bảo hành', tone: 'success' },
  EXPIRED: { label: 'Hết bảo hành', tone: 'danger' },
  UNKNOWN: { label: 'Chưa rõ hạn', tone: 'warn' },
};

const ITEM_TYPES: { value: StaffReceptionItemType; label: string }[] = [
  { value: 'REPAIR', label: 'Sửa chữa' },
  { value: 'DIAGNOSTIC', label: 'Kiểm tra / chẩn đoán' },
  { value: 'PARTS', label: 'Phụ tùng' },
  { value: 'OUT_OF_SCOPE', label: 'Ngoài phạm vi báo giá' },
  { value: 'OPERATION', label: 'Thao tác dịch vụ' },
  { value: 'MAINTENANCE_PACKAGE', label: 'Gói bảo dưỡng' },
];

// Việc phát sinh ngoài gói (phiếu kiểm tra hoặc gói bảo dưỡng) dùng chung bộ loại với form thêm hạng mục.
const ADDON_ITEM_TYPES: typeof ITEM_TYPES = ITEM_TYPES;
// Phiếu đã có gói bảo dưỡng khách đặt trước thì không thêm gói thứ hai — chỉ ghi việc lẻ phát sinh.
const PACKAGE_RECEPTION_ADDON_TYPES: typeof ITEM_TYPES = ADDON_ITEM_TYPES.filter(
  (option) => option.value !== 'MAINTENANCE_PACKAGE',
);

const ADDON_TYPE_HINT: Record<string, string> = {
  REPAIR: 'Công thợ khắc phục hư hỏng',
  DIAGNOSTIC: 'Kiểm tra, chẩn đoán nội bộ',
  PARTS: 'Thay thế phụ tùng, vật tư',
  OUT_OF_SCOPE: 'Ngoài phạm vi xưởng — chỉ ghi nhận',
  OPERATION: 'Việc lẻ theo mã thao tác — nhập mã thao tác',
  MAINTENANCE_PACKAGE: 'Mua thêm gói bảo dưỡng — nhập mã gói',
};

const ADDON_NAME_SUGGESTIONS = [
  'Thay má phanh trước',
  'Thay dầu máy & lọc dầu',
  'Cân chỉnh thước lái',
  'Vệ sinh khoang máy',
  'Thay lọc gió điều hoà',
  'Đảo lốp & cân bằng',
];

// Chỉ các loại việc có phí phát sinh mới cần khách duyệt lại trên cổng khách hàng.
const CUSTOMER_APPROVAL_TYPES = new Set<string>(['REPAIR', 'PARTS', 'OUT_OF_SCOPE', 'OPERATION']);

const ITEM_TYPE_LABEL = Object.fromEntries(ITEM_TYPES.map((item) => [item.value, item.label]));

const FUEL_LEVELS: { value: StaffFuelLevel; label: string }[] = [
  { value: 'FULL', label: 'Đầy' },
  { value: 'THREE_QUARTER', label: '3/4' },
  { value: 'HALF', label: '1/2' },
  { value: 'QUARTER', label: '1/4' },
  { value: 'EMPTY', label: 'Cạn' },
];

const EXTERIOR_PRESETS = [
  'Thân xe nguyên vẹn',
  'Trầy xước nhẹ',
  'Móp / bể',
  'Kính nứt',
  'Lốp mòn',
  'Đèn và còi hoạt động tốt',
];

// Gợi ý hạng mục kiểm tra cho phiếu "sửa chữa chung" — KTV dùng làm định hướng, có thể bổ sung sau.
const PREDIAG_CHECKS = [
  'Đọc lỗi OBD',
  'Kiểm tra gầm',
  'Động cơ / khoang máy',
  'Hệ thống phanh',
  'Hệ thống lái / treo',
  'Hệ thống điện',
  'Điều hoà',
  'Hộp số / ly hợp',
  'Lốp & cân bằng',
  'Thân vỏ / khung gầm',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

const CHECK_IN_STATUSES = new Set<StaffAppointmentStatus>(['PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED']);

const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  ARRIVED: 'Đã đến',
};

interface CheckInTarget {
  appointmentId: string;
  code?: string | null;
  vin: string;
  status: StaffAppointmentStatus;
  customerName?: string | null;
  scheduledTime?: string | null;
}

interface DiagnosisDraft {
  status: StaffReceptionDiagnosisStatus;
  note: string;
}

// --- Phiếu bàn giao xưởng (tổng hợp tại thời điểm bàn giao, in/PDF) ---
// BE chưa có field requestMode/promisedAt/advisorNote và chưa có endpoint phiếu bàn giao,
// nên FE chụp snapshot từ dữ liệu phiếu tiếp nhận + form bàn giao để in ngay sau khi tạo Job Card.
interface HandoverSheetItem {
  name: string;
  typeLabel: string;
  approvalLabel: string;
  description: string | null;
}

interface HandoverSheetData {
  jobCardId: string;
  jobCardNumber: string;
  receptionCode: string;
  vin: string;
  receptionTypeLabel: string;
  appointmentId: string | null;
  printedAt: string;
  handedOffAt: string;
  requestModeLabel: string;
  laneLabel: string;
  promisedAt: string;
  advisorNote: string;
  keyReceived: boolean;
  safetyNote: string | null;
  photoCount: number;
  inspection: {
    packageName: string;
    scopeNote: string;
    discountNote: string;
    groupNames: string[];
    fee: number;
  } | null;
  prediagnosis: { symptoms: string; checks: string[]; findings: string } | null;
  verification: {
    branchLabel: string;
    campaignName: string | null;
    remedyLabel: string | null;
    claimId: number | null;
    warrantyEndDate: string | null;
    customerPayExtras: boolean;
    note: string | null;
  } | null;
  items: HandoverSheetItem[];
  receive: {
    handedOverBy: string | null;
    odometer: number | null;
    fuelLabel: string | null;
    acknowledgedAt: string | null;
    checklist: string[];
    interiorNote: string | null;
    damageNote: string | null;
  };
}

function promisedAtLabel(value: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : formatDateTime(date.toISOString());
}

/**
 * Ảnh hiện trạng lưu ở phiếu tiếp nhận; Job Card giữ bộ ảnh riêng nên khi bàn giao phải
 * chép sang, nếu không trang chi tiết Job Card hiện "0 ảnh".
 */
async function copyReceptionPhotosToJobCard(
  photos: StaffReceptionPhoto[],
  jobCardId: string,
): Promise<number> {
  if (photos.length === 0) return 0;
  const files = (
    await Promise.all(
      photos.map(async (photo) => {
        try {
          const response = await fetch(photo.photoUrl);
          if (!response.ok) return null;
          const blob = await response.blob();
          const type = photo.contentType ?? blob.type ?? 'image/jpeg';
          const extension = type.split('/')[1]?.split('+')[0] || 'jpg';
          return new File([blob], `reception-${photo.id}.${extension}`, { type });
        } catch {
          return null;
        }
      }),
    )
  ).filter((file): file is File => file !== null);
  if (files.length === 0) return 0;
  const uploaded = await uploadStaffIntakeImages(jobCardId, files);
  return uploaded.length;
}

/** `recommendedItems` của gói là chuỗi JSON (jsonb) do BE trả — hiển thị khi gói chưa gắn thao tác. */
function parseRecommendedItems(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function addonApprovalLabel(item: StaffReceptionItem, packageReception: boolean): string {
  if (item.itemType === 'OUT_OF_SCOPE') return 'Ngoài phạm vi';
  if (item.itemType === 'MAINTENANCE_PACKAGE') return 'Trong gói bảo dưỡng';
  if (item.approvalStatus === 'PENDING_APPROVAL') {
    // Phiếu gói bảo dưỡng: mọi việc ngoài gói là phát sinh, khách phải duyệt.
    return packageReception || CUSTOMER_APPROVAL_TYPES.has(item.itemType)
      ? 'Chờ khách duyệt'
      : 'Không cần duyệt';
  }
  if (item.approvalStatus === 'ACCEPTED') return 'Khách đồng ý';
  if (item.approvalStatus === 'REJECTED') return 'Khách từ chối';
  return 'Đã huỷ';
}

function hasPreliminaryDiagnosisRecord(reception: StaffReception | null | undefined): boolean {
  if (!reception) return false;
  return Boolean(
    reception.diagnosedAt ||
      reception.preliminarySymptoms ||
      reception.preliminaryFindings ||
      reception.preliminaryChecks?.length,
  );
}

function receptionInspectionSelection(reception: StaffReception | null | undefined): InspectionSelection {
  const parsed = parseInspectionSelection(reception?.checkInNote);
  if (!reception) return parsed;
  // BE trả trường cấu trúc (kể cả null sau khi xoá); chỉ fallback note nếu API cũ hoàn toàn không có trường.
  if (reception.inspectionPackageCode === undefined) return parsed;
  const packageCode = reception.inspectionPackageCode?.trim().toUpperCase();
  return {
    ...parsed,
    isInspection: Boolean(packageCode),
    packageCode: packageCode || undefined,
    systems: (reception.inspectionSystemCodes ?? []).map((code) => code.trim().toUpperCase()).filter(Boolean),
  };
}

function sheetItemsOf(reception: StaffReception): HandoverSheetItem[] {
  const selection = receptionInspectionSelection(reception);
  const packageReception =
    !selection.isInspection && reception.items.some((item) => item.itemType === 'MAINTENANCE_PACKAGE');
  const items = selection.isInspection
    ? reception.items.filter((item) => item.itemCode !== 'CUSTOMER_INSPECTION')
    : reception.items;
  return items.map((item) => ({
    name: item.name ?? item.itemCode ?? 'Hạng mục',
    typeLabel: ITEM_TYPE_LABEL[item.itemType] ?? item.itemType,
    approvalLabel: addonApprovalLabel(item, packageReception),
    description: item.description ?? null,
  }));
}

/** Dựng lại phiếu bàn giao sau khi tải lại trang: reception giữ chốt tiếp nhận, Job Card giữ marker [WORKSHOP-FLOW]. */
function reconstructHandoverSheet(
  reception: StaffReception,
  card: StaffJobCard,
  meta: FlowMeta,
  catalog: InspectionCatalog,
): HandoverSheetData {
  const hasStructuredPrediag = hasPreliminaryDiagnosisRecord(reception);
  const hasPrediagValues = Boolean(
    reception.preliminarySymptoms || reception.preliminaryFindings || reception.preliminaryChecks?.length,
  );
  const pkg = inspectionPackageOf(
    reception.inspectionPackageCode ?? meta.inspectionPackage,
    catalog,
  );
  const safetyNote = reception.safetyNote?.trim() || null;
  const note = meta.advisorNote?.trim() ?? '';
  const safetySuffix = safetyNote ? ` · Cảnh báo an toàn: ${safetyNote}` : '';
  const handedOffAt = meta.handedOffAt ?? '';
  return {
    jobCardId: card.id,
    jobCardNumber: card.jobCardNumber,
    receptionCode: reception.receptionCode,
    vin: reception.vin,
    receptionTypeLabel: reception.receptionType === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn',
    appointmentId: reception.appointmentId ?? null,
    printedAt: handedOffAt || card.createdAt,
    handedOffAt,
    requestModeLabel: meta.requestMode ? REQUEST_MODE_LABEL[meta.requestMode] : '—',
    laneLabel: meta.lane ? FLOW_LANE_META[meta.lane].label : '—',
    promisedAt: card.promisedAt ?? meta.promisedAt ?? '',
    advisorNote: safetySuffix && note.endsWith(safetySuffix) ? note.slice(0, -safetySuffix.length) : note,
    keyReceived: meta.keyReceived === true,
    safetyNote,
    photoCount: reception.photos.length,
    inspection: pkg
      ? {
          packageName: pkg.name,
          scopeNote: inspectionScopeNote(pkg),
          discountNote: describeInspectionDiscount(pkg.repairDiscount),
          groupNames: inspectionGroupsFor(
            pkg,
            reception.inspectionSystemCodes?.length
              ? reception.inspectionSystemCodes
              : (meta.inspectionSystems ?? reception.inspectionSystemCodes ?? []),
            catalog,
          ).map((group) => group.name),
          fee: card.inspectionFeePayable ?? meta.inspectionFee ?? pkg.price,
        }
      : null,
    prediagnosis: hasPrediagValues
      ? {
          symptoms: reception.preliminarySymptoms ?? '',
          checks: reception.preliminaryChecks ?? [],
          findings: reception.preliminaryFindings ?? '',
        }
      : !hasStructuredPrediag && (meta.prediagSymptoms || meta.prediagFindings || meta.prediagChecks?.length)
        ? {
            symptoms: meta.prediagSymptoms ?? '',
            checks: meta.prediagChecks ?? [],
            findings: meta.prediagFindings ?? '',
          }
        : null,
    verification: meta.verifyBranch
      ? {
          branchLabel: VERIFY_BRANCH_LABEL[meta.verifyBranch],
          campaignName: meta.recallCampaignName ?? null,
          remedyLabel: meta.recallRemedyType ? recallRemedyLabel(meta.recallRemedyType) : null,
          claimId: meta.warrantyClaimId ?? null,
          warrantyEndDate: meta.warrantyEndDate ?? null,
          customerPayExtras: meta.customerPayExtras === true,
          note: meta.verifyNote ?? null,
        }
      : null,
    items: sheetItemsOf(reception),
    receive: {
      handedOverBy: reception.handedOverBy ?? null,
      odometer: reception.odometerAtReception ?? null,
      fuelLabel: reception.fuelLevel
        ? (FUEL_LEVELS.find((level) => level.value === reception.fuelLevel)?.label ?? reception.fuelLevel)
        : null,
      acknowledgedAt: reception.customerAcknowledgedAt ?? null,
      checklist: reception.exteriorChecklist ?? [],
      interiorNote: reception.interiorNote ?? null,
      damageNote: reception.additionalDamageNote ?? null,
    },
  };
}

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 break-inside-avoid">
      <p className="mb-1.5 border-b border-ink/30 pb-1 text-[10px] font-extrabold tracking-[0.14em] text-ink uppercase">
        {title}
      </p>
      {children}
    </section>
  );
}

function SheetCell({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-line px-2.5 py-1.5">
      <p className="text-[9px] font-bold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-[11px] font-bold break-words text-ink">{value}</p>
    </div>
  );
}

function HandoverSheetDoc({ sheet }: { sheet: HandoverSheetData }) {
  return (
    <div className="text-ink">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink pb-3">
        <div>
          <p className="text-[9.5px] font-extrabold tracking-[0.2em] text-muted uppercase">
            Mekong Auto 3S · Xưởng dịch vụ
          </p>
          <p className="mt-1 text-[19px] leading-tight font-extrabold uppercase">Phiếu bàn giao xưởng</p>
          <p className="mt-1 text-[10.5px] text-ink-3">
            Lập lúc {formatDateTime(sheet.printedAt)} · Bàn giao lúc {formatDateTime(sheet.handedOffAt)}
          </p>
        </div>
        <div className="text-right text-[11px] leading-relaxed">
          <p>
            <span className="text-muted">Job Card:</span>{' '}
            <span className="text-[13px] font-extrabold">{sheet.jobCardNumber}</span>
          </p>
          <p>
            <span className="text-muted">Phiếu tiếp nhận:</span>{' '}
            <span className="font-mono font-bold">{sheet.receptionCode}</span>
          </p>
        </div>
      </div>

      <SheetSection title="1. Xe & khách">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <SheetCell label="VIN" value={<span className="font-mono">{sheet.vin}</span>} />
          <SheetCell label="Loại phiếu" value={sheet.receptionTypeLabel} />
          <SheetCell
            label="Mã lịch hẹn"
            value={sheet.appointmentId ? sheet.appointmentId.slice(0, 8) : '—'}
          />
          <SheetCell label="Ảnh hiện trạng" value={`${sheet.photoCount} ảnh`} />
        </div>
      </SheetSection>

      <SheetSection title="2. Chốt tiếp nhận">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <SheetCell label="Người bàn giao" value={sheet.receive.handedOverBy ?? '—'} />
          <SheetCell
            label="Số km tiếp nhận"
            value={sheet.receive.odometer != null ? `${sheet.receive.odometer.toLocaleString('vi-VN')} km` : '—'}
          />
          <SheetCell label="Mức nhiên liệu" value={sheet.receive.fuelLabel ?? '—'} />
          <SheetCell
            label="Khách ký nhận"
            value={sheet.receive.acknowledgedAt ? formatDateTime(sheet.receive.acknowledgedAt) : '—'}
          />
        </div>
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-3">
          <span className="font-bold text-ink">Checklist ngoại thất:</span>{' '}
          {sheet.receive.checklist.length ? sheet.receive.checklist.join(' · ') : '—'}
        </p>
        {sheet.receive.interiorNote ? (
          <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-3">
            <span className="font-bold text-ink">Nội thất:</span> {sheet.receive.interiorNote}
          </p>
        ) : null}
        {sheet.receive.damageNote ? (
          <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-3">
            <span className="font-bold text-ink">Hư hỏng phát hiện thêm:</span> {sheet.receive.damageNote}
          </p>
        ) : null}
      </SheetSection>

      <SheetSection title="3. Nhu cầu & phạm vi kiểm tra">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <SheetCell label="Hình thức khách chọn" value={sheet.requestModeLabel} />
          <SheetCell label="Làn xử lý" value={sheet.laneLabel} />
          <SheetCell
            label="Gói kiểm tra"
            value={sheet.inspection ? sheet.inspection.packageName : 'Không dùng gói kiểm tra'}
          />
        </div>
        {sheet.inspection ? (
          <>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-3">
              <span className="font-bold text-ink">Hệ thống kiểm tra:</span>{' '}
              {sheet.inspection.groupNames.length ? sheet.inspection.groupNames.join(', ') : '—'}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-3">
              <span className="font-bold text-ink">Phí kiểm tra tạm thu:</span>{' '}
              {formatVND(sheet.inspection.fee)} · {sheet.inspection.scopeNote}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-3">
              <span className="font-bold text-ink">Nếu khách đồng ý sửa:</span> {sheet.inspection.discountNote}
            </p>
          </>
        ) : null}
        {sheet.verification ? (
          <div className="mt-1.5 rounded-lg border border-line bg-mist/40 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ink-3">
            <p className="font-bold text-ink">
              Xác minh chính sách: {sheet.verification.branchLabel}
              {sheet.verification.customerPayExtras ? ' · có phát sinh khách tự trả' : ' · không thu tiền khách'}
            </p>
            {sheet.verification.campaignName ? (
              <p className="mt-0.5">
                <span className="font-bold">Chiến dịch:</span> {sheet.verification.campaignName}
                {sheet.verification.remedyLabel ? ` · ${sheet.verification.remedyLabel}` : ''}
              </p>
            ) : null}
            {sheet.verification.claimId != null ? (
              <p className="mt-0.5">
                <span className="font-bold">Claim bảo hành:</span> #{sheet.verification.claimId}
                {sheet.verification.warrantyEndDate
                  ? ` · hạn bảo hành ${sheet.verification.warrantyEndDate}`
                  : ''}
              </p>
            ) : null}
            {sheet.verification.note ? (
              <p className="mt-0.5">
                <span className="font-bold">Ghi chú xác minh:</span> {sheet.verification.note}
              </p>
            ) : null}
          </div>
        ) : null}
        {sheet.prediagnosis ? (
          <div className="mt-1.5 rounded-lg border border-line bg-mist/40 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ink-3">
            <p className="font-bold text-ink">Chẩn đoán sơ bộ của cố vấn (trước khi bàn giao)</p>
            {sheet.prediagnosis.symptoms ? (
              <p className="mt-0.5">
                <span className="font-bold">Triệu chứng khách khai:</span> {sheet.prediagnosis.symptoms}
              </p>
            ) : null}
            {sheet.prediagnosis.checks.length ? (
              <p className="mt-0.5">
                <span className="font-bold">Hạng mục cần kiểm tra:</span> {sheet.prediagnosis.checks.join(', ')}
              </p>
            ) : null}
            {sheet.prediagnosis.findings ? (
              <p className="mt-0.5">
                <span className="font-bold">Đánh giá sơ bộ:</span> {sheet.prediagnosis.findings}
              </p>
            ) : null}
            <p className="mt-0.5 italic">
              KTV kiểm tra lại, ghi kết quả thực tế; cố vấn báo giá theo phát hiện và khách duyệt từng mục.
            </p>
          </div>
        ) : null}
      </SheetSection>

      <SheetSection title="4. Hạng mục ngoài gói / yêu cầu khách">
        {sheet.items.length ? (
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[9px] tracking-wide text-muted uppercase">
                <th className="py-1 pr-2 font-bold">Hạng mục</th>
                <th className="py-1 pr-2 font-bold">Loại</th>
                <th className="py-1 font-bold">Trạng thái duyệt</th>
              </tr>
            </thead>
            <tbody>
              {sheet.items.map((item, index) => (
                <tr key={`${item.name}-${index}`} className="border-b border-line/60 align-top">
                  <td className="py-1 pr-2">
                    <span className="font-bold text-ink">{item.name}</span>
                    {item.description ? <span className="block text-[9.5px] text-muted">{item.description}</span> : null}
                  </td>
                  <td className="py-1 pr-2 text-ink-3">{item.typeLabel}</td>
                  <td className="py-1 text-ink-3">{item.approvalLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-[10.5px] text-ink-3">Không có hạng mục lẻ ngoài gói.</p>
        )}
      </SheetSection>

      <SheetSection title="5. Chỉ đạo xưởng">
        <div className="grid grid-cols-2 gap-1.5">
          <SheetCell label="Hẹn trả khách" value={promisedAtLabel(sheet.promisedAt)} />
          <SheetCell label="Chìa khoá / giấy tờ" value={sheet.keyReceived ? 'Đã nhận' : 'Chưa nhận'} />
        </div>
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-3">
          <span className="font-bold text-ink">Ghi chú bàn giao:</span> {sheet.advisorNote || '—'}
        </p>
        {sheet.safetyNote ? (
          <p className="mt-0.5 text-[10.5px] leading-relaxed font-semibold text-ink-3">
            Cảnh báo an toàn: {sheet.safetyNote}
          </p>
        ) : null}
      </SheetSection>

      <div className="mt-8 grid grid-cols-3 gap-4 text-center text-[10px]">
        {['Cố vấn tiếp nhận', 'Quản đốc xưởng', 'Khách hàng (nếu có)'].map((role) => (
          <div key={role}>
            <div className="h-14" />
            <p className="border-t border-line pt-1 font-bold text-ink">{role}</p>
            <p className="text-[9px] text-muted">Ký, ghi rõ họ tên</p>
          </div>
        ))}
      </div>

      <p className="mt-4 border-t border-line pt-2 text-[9px] leading-relaxed text-muted">
        Phiếu tổng hợp nội bộ chốt tại thời điểm bàn giao; Job Card là bản ghi đang vận hành. Phiếu không thay thế
        biên bản tiếp nhận hoặc hợp đồng dịch vụ.
      </p>
    </div>
  );
}

const EMPTY_WALK_IN: CreateStaffWalkInReceptionPayload & { vin: string; licensePlate: string; customerId: string } = {
  customerId: '',
  vin: '',
  licensePlate: '',
  customerName: '',
  customerPhone: '',
  brand: '',
  model: '',
  modelCode: '',
  productionYear: undefined,
  currentMileage: undefined,
  note: '',
};

const EMPTY_ITEM = {
  itemType: 'REPAIR' as StaffReceptionItemType,
  itemCode: '',
  name: '',
  description: '',
};

const EMPTY_RECEIVE = {
  handedOverBy: '',
  odometer: '',
  fuel: 'HALF' as StaffFuelLevel,
  checklist: [] as string[],
  extraChecklist: '',
  interiorNote: '',
  additionalDamageNote: '',
  safetyWarningFlag: false,
  safetyNote: '',
  customerAcknowledged: false,
};

const EMPTY_VEHICLE = {
  licensePlate: '',
  brand: '',
  model: '',
  variant: '',
  color: '',
  modelCode: '',
  productionYear: '',
  currentMileage: '',
  customerName: '',
  customerPhone: '',
};

const LIST_PAGE_SIZE = 8;
const LIST_STATUS_OPTIONS: { value: '' | StaffReceptionStatus; label: string }[] = [
  { value: '', label: 'Mọi trạng thái' },
  { value: 'WAITING', label: 'Chờ khoang' },
  { value: 'CHECKING', label: 'Đang kiểm tra' },
  { value: 'RECEIVED', label: 'Đã tiếp nhận' },
  { value: 'CANCELLED', label: 'Đã huỷ' },
];

function existingJobCardId(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const body = error.details as { code?: unknown; details?: { jobCardId?: unknown } } | undefined;
  if (body?.code !== 'OPEN_JOB_CARD_EXISTS') return null;
  return typeof body.details?.jobCardId === 'string' ? body.details.jobCardId : null;
}

interface OpenConflict {
  receptionId: string;
  receptionNumber?: string;
  jobCardId?: string;
}

function openConflictFromError(error: unknown): OpenConflict | null {
  if (!(error instanceof ApiError)) return null;
  const body = error.details as {
    code?: unknown;
    details?: { receptionId?: unknown; receptionNumber?: unknown; jobCardId?: unknown };
  } | undefined;
  if (body?.code !== 'OPEN_RECEPTION_EXISTS' || typeof body.details?.receptionId !== 'string') return null;
  return {
    receptionId: body.details.receptionId,
    receptionNumber: typeof body.details.receptionNumber === 'string' ? body.details.receptionNumber : undefined,
    jobCardId: typeof body.details.jobCardId === 'string' ? body.details.jobCardId : undefined,
  };
}

export function ReceptionPage() {
  const { user } = useAuth();
  const { catalog: inspectionCatalog } = useInspectionCatalog();
  const canOverrideWarranty =
    user?.roles.some((role) =>
      ['MANAGER', 'GM', 'ADMIN', 'SERVICE_MANAGER', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'].includes(
        role.replace(/^ROLE_/i, '').toUpperCase(),
      ),
    ) ?? false;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const deepLinkAppointmentId = searchParams.get('appointmentId');
  const deepLinkReceptionId = searchParams.get('receptionId');

  const [receptionId, setReceptionId] = useState<string | null>(deepLinkReceptionId);
  const [listFilter, setListFilter] = useState<{ status: '' | StaffReceptionStatus; date: string; vin: string }>({
    status: '',
    date: '',
    vin: '',
  });
  const [listPage, setListPage] = useState(1);
  const [listVinDraft, setListVinDraft] = useState('');
  const [tab, setTab] = useState<'appointment' | 'walkin'>('appointment');
  const [lookupMode, setLookupMode] = useState<keyof StaffReceptionLookupParams>('appointmentCode');
  const [lookupValue, setLookupValue] = useState('');
  const [lookupParams, setLookupParams] = useState<StaffReceptionLookupParams | null>(null);
  const [walkIn, setWalkIn] = useState(EMPTY_WALK_IN);
  const [checkInTarget, setCheckInTarget] = useState<CheckInTarget | null>(null);
  const [checkInNote, setCheckInNote] = useState('');
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [diagnosisDrafts, setDiagnosisDrafts] = useState<Record<string, DiagnosisDraft>>({});
  const [cancelItemTarget, setCancelItemTarget] = useState<StaffReceptionItem | null>(null);
  const [cancelItemReason, setCancelItemReason] = useState('');
  const [receiveForm, setReceiveForm] = useState(EMPTY_RECEIVE);
  const [cancelReceptionOpen, setCancelReceptionOpen] = useState(false);
  const [cancelReceptionReason, setCancelReceptionReason] = useState('');
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [openConflict, setOpenConflict] = useState<OpenConflict | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [inspectionDraft, setInspectionDraft] = useState<{ packageCode: string; systems: string[] }>({
    packageCode: '',
    systems: [],
  });
  const [walkInInspection, setWalkInInspection] = useState<{
    enabled: boolean;
    packageCode: string;
    systems: string[];
  }>({ enabled: false, packageCode: '', systems: [] });
  const [handoffForm, setHandoffForm] = useState<{
    requestMode: RequestMode;
    promisedAt: string;
    advisorNote: string;
    keyReceived: boolean;
    needInspection: boolean;
    verifyBranch: VerifyBranch | '';
    recallCampaignId: string;
    customerPayExtras: boolean;
    warrantyOverride: boolean;
    warrantyOverrideReason: string;
  }>({
    requestMode: 'INSPECT_THEN_REPAIR',
    promisedAt: '',
    advisorNote: '',
    keyReceived: true,
    needInspection: true,
    verifyBranch: '',
    recallCampaignId: '',
    customerPayExtras: false,
    warrantyOverride: false,
    warrantyOverrideReason: '',
  });
  const [receptionStep, setReceptionStep] = useState(0);
  const [handoverSheet, setHandoverSheet] = useState<HandoverSheetData | null>(null);
  const [handoverSheetOpen, setHandoverSheetOpen] = useState(false);
  // Chẩn đoán sơ bộ tại quầy cho phiếu "sửa chữa chung" — khách chưa biết chính xác cần sửa gì.
  const [prediag, setPrediag] = useState<{ symptoms: string; checks: string[]; findings: string }>({
    symptoms: '',
    checks: [],
    findings: '',
  });

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 4000);
  };

  const deepLinkQuery = useQuery({
    queryKey: ['staff-appointments'],
    queryFn: () => listStaffAppointments(),
    enabled: Boolean(deepLinkAppointmentId) && !receptionId,
    retry: false,
  });

  const deepLinkAppointment = deepLinkAppointmentId
    ? (deepLinkQuery.data ?? []).find((row) => row.id === deepLinkAppointmentId) ?? null
    : null;

  const lookupQuery = useQuery({
    queryKey: ['staff-reception-lookup', lookupParams],
    queryFn: () => lookupStaffReceptionAppointments(lookupParams!),
    enabled: Boolean(lookupParams),
    retry: false,
  });

  const receptionQuery = useQuery({
    queryKey: ['staff-reception', receptionId],
    queryFn: () => getStaffReception(receptionId!),
    enabled: Boolean(receptionId),
    retry: false,
  });
  const reception = receptionQuery.data ?? null;

  // Cần serviceType của lịch hẹn để chọn làn xử lý (bảo dưỡng / triệu hồi / sửa chữa chung).
  const receptionAppointmentQuery = useQuery({
    queryKey: ['staff-appointments'],
    queryFn: () => listStaffAppointments(),
    enabled: Boolean(reception?.appointmentId),
    retry: false,
    staleTime: 60_000,
  });
  const receptionAppointment = reception?.appointmentId
    ? (receptionAppointmentQuery.data ?? []).find((row) => row.id === reception.appointmentId) ?? null
    : null;
  const receptionServiceType = receptionAppointment?.serviceType ?? 'GENERAL_REPAIR';
  const isRecallReception = receptionServiceType === 'RECALL_SERVICE' || receptionServiceType === 'RECALL';
  const isWarrantyReception = receptionServiceType === 'WARRANTY_CLAIM';
  const isVerifyReception = isRecallReception || isWarrantyReception;

  // Sau khi tải lại trang, snapshot phiếu bàn giao không còn trong bộ nhớ — tìm Job Card đã mở
  // cho VIN này (marker [WORKSHOP-FLOW] có handedOffAt) để dựng lại phiếu, không bắt bàn giao lại.
  const handoffLookupQuery = useQuery({
    queryKey: ['staff-job-cards', 'handoff-lookup', reception?.vin],
    queryFn: () => listStaffJobCards({ vin: reception!.vin }),
    enabled: Boolean(reception?.status === 'RECEIVED' && reception?.vin && !handoverSheet),
    retry: false,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (handoverSheet || !reception || reception.status !== 'RECEIVED') return;
    const anchor = new Date(reception.receivedAt ?? reception.createdAt).getTime();
    const match = (handoffLookupQuery.data ?? [])
      .map((card) => {
        const meta = parseFlowMeta(card.initialSymptoms).meta;
        return {
          card,
          meta,
          at: meta.handedOffAt ? new Date(meta.handedOffAt).getTime() : Number.NaN,
        };
      })
      .filter((entry) => Number.isFinite(entry.at) && entry.at >= (Number.isFinite(anchor) ? anchor : 0) - 60_000)
      .sort((a, b) => b.at - a.at)[0];
    if (!match) return;
    setHandoverSheet(reconstructHandoverSheet(reception, match.card, match.meta, inspectionCatalog));
    setReceptionStep(3);
  }, [handoverSheet, reception, handoffLookupQuery.data, inspectionCatalog]);

  // Gói kiểm tra đọc từ field cấu trúc của tiếp nhận, fallback token cũ trong checkInNote.
  const inspectionSelection = useMemo(
    () => receptionInspectionSelection(reception),
    [reception],
  );
  const isInspectionReception = inspectionSelection.isInspection;
  const inspectionPackage = inspectionPackageOf(inspectionDraft.packageCode, inspectionCatalog);
  const inspectionGroups = useMemo(
    () =>
      inspectionPackage
        ? inspectionGroupsFor(inspectionPackage, inspectionDraft.systems, inspectionCatalog)
        : [],
    [inspectionPackage, inspectionDraft.systems, inspectionCatalog],
  );
  const inspectionGroupCount = inspectionGroups.length;
  const inspectionFee = inspectionPackage
    ? inspectionFeeQuote(inspectionPackage, 'PENDING', Math.max(1, inspectionGroupCount))
    : null;
  // Dữ liệu cũ có thể vượt trần hệ thống; chỉ cần đủ tối thiểu để bàn giao.
  const inspectionReady = inspectionPackage
    ? inspectionPackage.systemSelection === 'ALL' ||
      inspectionGroupCount >= inspectionPackage.minSystems
    : false;
  // Gói bảo dưỡng khách chọn khi đặt lịch: phần trong gói coi như đã duyệt phạm vi/giá.
  // Chỉ hạng mục phát sinh ngoài gói mới cần khách quyết.
  const maintenancePackageItem =
    (reception?.items ?? []).find((item) => item.itemType === 'MAINTENANCE_PACKAGE') ?? null;
  const isPackageReception = !isInspectionReception && Boolean(maintenancePackageItem);
  // Phiếu sửa chữa chung (kể cả khách vãng lai): không có gói sẵn → cố vấn phải chẩn đoán sơ bộ trước khi bàn giao.
  const isGeneralRepairReception =
    receptionServiceType === 'GENERAL_REPAIR' && !isInspectionReception && !isPackageReception;
  const prediagReady =
    prediag.symptoms.trim().length > 0 && (prediag.checks.length > 0 || prediag.findings.trim().length > 0);
  const packageExtrasCount = isPackageReception
    ? (reception?.items ?? []).filter((item) => item.id !== maintenancePackageItem?.id).length
    : 0;
  // Hạng mục DIAGNOSTIC do BE tự tạo cho yêu cầu "chỉ kiểm tra" — không phải hạng mục lẻ của khách.
  const addonItems = useMemo(
    () =>
      (reception?.items ?? []).filter(
        (item) =>
          !(isInspectionReception && item.itemCode === 'CUSTOMER_INSPECTION') &&
          !(isPackageReception && item.id === maintenancePackageItem?.id),
      ),
    [reception?.items, isInspectionReception, isPackageReception, maintenancePackageItem?.id],
  );
  const visibleItems = isInspectionReception || isPackageReception ? addonItems : (reception?.items ?? []);
  // BE bắt buộc mã catalog cho thao tác dịch vụ và gói bảo dưỡng.
  const addonNeedsCatalogCode =
    itemForm.itemType === 'OPERATION' || itemForm.itemType === 'MAINTENANCE_PACKAGE';

  useEffect(() => {
    if (!reception) return;
    const parsed = receptionInspectionSelection(reception);
    setInspectionDraft({ packageCode: parsed.packageCode ?? '', systems: parsed.systems });
  }, [reception?.id, reception?.checkInNote, reception?.inspectionPackageCode, reception?.inspectionSystemCodes]);

  useEffect(() => {
    if (isPackageReception && itemForm.itemType === 'MAINTENANCE_PACKAGE') {
      setItemForm((current) => ({ ...current, itemType: 'REPAIR' }));
    }
  }, [isPackageReception, itemForm.itemType]);

  // Trạng thái BE quyết định bước đang mở; chưa có ảnh hiện trạng thì luôn mở từ bước 1.
  // Thứ tự: xe & khách → chốt tiếp nhận → gói/hạng mục → bàn giao xưởng.
  useEffect(() => {
    if (!reception) return;
    const received = reception.status === 'RECEIVED' || Boolean(reception.receivedAt);
    setReceptionStep(received ? 3 : reception.photos.length === 0 ? 0 : 1);
  }, [reception?.id, reception?.status, reception?.photos.length]);

  useEffect(() => {
    setHandoverSheet(null);
    setHandoverSheetOpen(false);
    setReceiveForm(EMPTY_RECEIVE);
    setItemForm(EMPTY_ITEM);
    setDiagnosisDrafts({});
    setPhotoFiles([]);
    setPhotoError(null);
    setCancelItemTarget(null);
    setCancelItemReason('');
    setCancelReceptionOpen(false);
    setCancelReceptionReason('');
    setVehicleOpen(false);
    setActionError('');
    setOpenConflict(null);
    const notedSymptoms = reception ? receptionInspectionSelection(reception).body : '';
    const structuredPrediag = hasPreliminaryDiagnosisRecord(reception);
    setPrediag({
      symptoms: structuredPrediag
        ? (reception?.preliminarySymptoms?.trim() ?? '')
        : reception?.preliminarySymptoms?.trim() || notedSymptoms,
      checks: reception?.preliminaryChecks ?? [],
      findings: reception?.preliminaryFindings?.trim() ?? '',
    });
  }, [reception?.id]);

  const listQuery = useQuery({
    queryKey: ['staff-receptions', listFilter, listPage],
    queryFn: () =>
      listStaffReceptions({
        ...(listFilter.status ? { status: listFilter.status } : {}),
        ...(listFilter.date ? { date: listFilter.date } : {}),
        ...(listFilter.vin.trim() ? { vin: listFilter.vin.trim().toUpperCase() } : {}),
        page: listPage,
        size: LIST_PAGE_SIZE,
      }),
    enabled: !receptionId,
    retry: false,
    staleTime: 20_000,
  });
  const receptionRows = listQuery.data?.data ?? [];
  const listTotal = listQuery.data?.totalElements ?? 0;
  const listPageCount = Math.max(1, Math.ceil(listTotal / LIST_PAGE_SIZE));

  const historyQuery = useQuery({
    queryKey: ['staff-reception-history', receptionId],
    queryFn: () => getStaffReceptionHistory(receptionId!),
    enabled: Boolean(receptionId),
    retry: false,
  });

  const vehicleProfileQuery = useQuery({
    queryKey: ['staff-vehicle', reception?.vin],
    queryFn: () => getStaffVehicle(reception!.vin),
    enabled: Boolean(reception?.vin),
    retry: false,
    staleTime: 60_000,
  });

  // Chi tiết gói lấy từ danh mục theo dòng xe để hiện đúng hạng mục khách đã đặt trong gói.
  const packageCatalogQuery = useQuery({
    queryKey: ['staff-maintenance-packages', 'reception-detail', vehicleProfileQuery.data?.modelCode ?? ''],
    queryFn: () => listStaffMaintenancePackages(vehicleProfileQuery.data?.modelCode ?? undefined),
    // Chờ hồ sơ xe xong để gọi đúng model; lỗi hồ sơ vẫn tải được thao tác chung của gói.
    enabled: isPackageReception && !vehicleProfileQuery.isPending,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const packageDetail = useMemo(
    () =>
      isPackageReception && maintenancePackageItem?.itemCode
        ? (packageCatalogQuery.data ?? []).find((entry) => entry.code === maintenancePackageItem.itemCode) ?? null
        : null,
    [isPackageReception, maintenancePackageItem?.itemCode, packageCatalogQuery.data],
  );

  // Chính sách triệu hồi theo VIN và claim/hạn bảo hành — căn cứ để cố vấn chọn nhánh xác minh.
  const recallCheckQuery = useQuery({
    queryKey: ['staff-recall-check', reception?.vin],
    queryFn: () => checkStaffRecallByVin(reception!.vin),
    enabled: Boolean(isVerifyReception && reception?.vin && reception.vin.length === 17),
    retry: false,
    staleTime: 60_000,
  });
  const warrantyClaimsQuery = useQuery({
    queryKey: ['staff-warranty-claims', reception?.vin],
    queryFn: () => listStaffWarrantyClaims({ vin: reception!.vin }),
    enabled: Boolean(isVerifyReception && reception?.vin),
    retry: false,
    staleTime: 30_000,
  });
  const recallCampaigns = useMemo(
    () => orderedRecallCampaigns(recallCheckQuery.data?.campaigns ?? []),
    [recallCheckQuery.data],
  );
  const warrantyPolicy = useMemo(
    () => evaluateWarrantyPolicy(vehicleProfileQuery.data),
    [vehicleProfileQuery.data],
  );
  const selectedRecallCampaign =
    recallCampaigns.find((campaign) => campaign.id === handoffForm.recallCampaignId) ?? recallCampaigns[0] ?? null;
  const recallVinsQuery = useQuery({
    queryKey: ['staff-recall-vins', selectedRecallCampaign?.id],
    queryFn: () => listStaffRecallVins(selectedRecallCampaign!.id),
    enabled: Boolean(isVerifyReception && handoffForm.verifyBranch === 'RECALL' && selectedRecallCampaign?.id),
    retry: false,
    staleTime: 30_000,
  });
  const matchedRecallVin = useMemo(
    () =>
      (recallVinsQuery.data ?? []).find(
        (row) => row.vin.toUpperCase() === (reception?.vin ?? '').trim().toUpperCase(),
      ) ?? null,
    [recallVinsQuery.data, reception?.vin],
  );
  const suggestedVerifyBranch = suggestVerifyBranch(receptionServiceType, recallCampaigns, warrantyPolicy);
  const verifyBranch = handoffForm.verifyBranch;
  const hasCustomerExtras =
    (reception?.items.length ?? 0) > 0 || handoffForm.customerPayExtras;
  const billingMode = resolveReceptionBillingMode(verifyBranch, hasCustomerExtras);
  const warrantyOverride = resolveWarrantyOverride(
    canOverrideWarranty,
    handoffForm.warrantyOverride,
    handoffForm.warrantyOverrideReason,
  );
  const warrantyOverrideValid = warrantyOverride.valid;
  const warrantyBlocked = verifyBranch === 'WARRANTY' && warrantyPolicy.state !== 'ACTIVE';
  const recallReady = isRecallVinReadyForHandoff({
    campaignSelected: Boolean(selectedRecallCampaign),
    matchedVin: matchedRecallVin,
    loading: recallVinsQuery.isPending,
    failed: recallVinsQuery.isError,
  });
  const verifyReady =
    isVerifyReception &&
    Boolean(verifyBranch) &&
    (verifyBranch === 'RECALL'
      ? recallReady
      : warrantyPolicy.state === 'ACTIVE' || warrantyOverrideValid);
  const openWarrantyClaim = useMemo(
    () => findOpenWarrantyClaim(warrantyClaimsQuery.data ?? []),
    [warrantyClaimsQuery.data],
  );
  const warrantyStateMeta = WARRANTY_STATE_META[warrantyPolicy.state];

  // Chọn sẵn nhánh theo chính sách tìm được; cố vấn vẫn đổi được ở bước bàn giao.
  useEffect(() => {
    if (!isVerifyReception) return;
    setHandoffForm((current) => {
      const branch = current.verifyBranch || suggestedVerifyBranch;
      if (!branch) return current;
      const campaignId =
        branch === 'RECALL' ? current.recallCampaignId || recallCampaigns[0]?.id || '' : current.recallCampaignId;
      if (branch === current.verifyBranch && campaignId === current.recallCampaignId) return current;
      return { ...current, verifyBranch: branch, recallCampaignId: campaignId };
    });
  }, [isVerifyReception, suggestedVerifyBranch, recallCampaigns]);

  // Hạng mục đã ghi ở phiếu là phát sinh ngoài chính sách — mặc định bật để nhắc báo giá.
  useEffect(() => {
    if (!isVerifyReception) return;
    if ((reception?.items.length ?? 0) === 0) return;
    setHandoffForm((current) => (current.customerPayExtras ? current : { ...current, customerPayExtras: true }));
  }, [isVerifyReception, reception?.items.length]);

  const vehiclePrefillRef = useRef<string | null>(null);
  useEffect(() => {
    if (!vehicleOpen) {
      vehiclePrefillRef.current = null;
      return;
    }
    const profile = vehicleProfileQuery.data;
    if (!profile || vehiclePrefillRef.current === profile.vin) return;
    vehiclePrefillRef.current = profile.vin;
    setVehicleForm({
      licensePlate: profile.licensePlate ?? '',
      brand: profile.brand ?? '',
      model: profile.model ?? '',
      variant: profile.variant ?? '',
      color: profile.color ?? '',
      modelCode: profile.modelCode ?? '',
      productionYear: profile.productionYear ? String(profile.productionYear) : '',
      currentMileage: profile.currentMileage ? String(profile.currentMileage) : '',
      customerName: profile.customerName ?? '',
      customerPhone: profile.customerPhone ?? '',
    });
  }, [vehicleOpen, vehicleProfileQuery.data]);

  const applyReception = (next: StaffReception) => {
    queryClient.setQueryData(['staff-reception', next.id], next);
    queryClient.invalidateQueries({ queryKey: ['staff-reception-history', next.id] });
  };

  // Ghi lựa chọn gói/chẩn đoán sơ bộ về Reception trước khi chốt RECEIVED — BE khóa các PATCH này sau đó.
  const syncReceptionDraftsToBe = async () => {
    if (!reception || !receptionId) return reception;
    if (!['CHECKING', 'WAITING'].includes(reception.status)) return reception;
    let next = reception;
    const packageCode = inspectionDraft.packageCode.trim().toUpperCase();
    const systemCodes =
      inspectionPackage?.systemSelection === 'ALL'
        ? inspectionGroups.map((group) => group.code)
        : inspectionDraft.systems.map((code) => code.trim().toUpperCase()).filter(Boolean);
    if (packageCode && systemCodes.length > 0) {
      const normalizedNext = [...new Set(systemCodes)].sort().join(',');
      const currentSystems = (next.inspectionSystemCodes ?? [])
        .map((code) => code.trim().toUpperCase())
        .sort()
        .join(',');
      if ((next.inspectionPackageCode ?? '').trim().toUpperCase() !== packageCode || currentSystems !== normalizedNext) {
        next = await updateStaffReceptionInspectionSelection(receptionId, {
          inspectionPackageCode: packageCode,
          systemCodes: [...new Set(systemCodes)],
        });
        applyReception(next);
      }
    } else if (
      !packageCode &&
      (Boolean(next.inspectionPackageCode?.trim()) || (next.inspectionSystemCodes?.length ?? 0) > 0)
    ) {
      next = await updateStaffReceptionInspectionSelection(receptionId, {
        inspectionPackageCode: null,
        systemCodes: [],
      });
      applyReception(next);
    }
    const symptoms = prediag.symptoms.trim();
    const findings = prediag.findings.trim();
    const checks = [...prediag.checks];
    const diagnosisChanged =
      symptoms !== (next.preliminarySymptoms ?? '').trim() ||
      findings !== (next.preliminaryFindings ?? '').trim() ||
      checks.join('|') !== (next.preliminaryChecks ?? []).join('|');
    if (diagnosisChanged && (hasPreliminaryDiagnosisRecord(next) || symptoms || findings || checks.length > 0)) {
      next = await updateStaffReceptionPreliminaryDiagnosis(receptionId, {
        symptoms,
        findings,
        checks,
      });
      applyReception(next);
    }
    return next;
  };

  const onMutationError = (fallback: string) => (error: unknown) => {
    setActionError(describeWorkshopError(error, fallback));
  };

  const openReception = (next: StaffReception) => {
    setReceptionId(next.id);
    navigate(`/staff/service/reception?receptionId=${next.id}`, { replace: true });
  };

  const backToIntake = () => {
    setReceptionId(null);
    setDiagnosisDrafts({});
    setPhotoFiles([]);
    queryClient.removeQueries({ queryKey: ['staff-reception'] });
    navigate('/staff/service/reception', { replace: true });
  };

  const checkInMutation = useMutation({
    mutationFn: (input: { appointmentId: string; note?: string }) => checkInStaffReception(input),
    onMutate: () => {
      setActionError('');
      setOpenConflict(null);
    },
    onSuccess: (next) => {
      setCheckInTarget(null);
      setLookupParams(null);
      setLookupValue('');
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      openReception(next);
      flashMessage(`Đã tạo phiếu tiếp nhận ${next.receptionCode}.`);
    },
    onError: (error) => {
      setActionError(describeWorkshopError(error, 'Không check-in được lịch hẹn.'));
      setOpenConflict(openConflictFromError(error));
    },
  });

  const walkInMutation = useMutation({
    mutationFn: (payload: CreateStaffWalkInReceptionPayload) => createStaffWalkInReception(payload),
    onMutate: () => {
      setActionError('');
      setOpenConflict(null);
    },
    onSuccess: (next) => {
      setWalkIn(EMPTY_WALK_IN);
      setWalkInInspection({ enabled: false, packageCode: '', systems: [] });
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      openReception(next);
      flashMessage(`Đã tạo phiếu tiếp nhận ${next.receptionCode} cho khách vãng lai.`);
    },
    onError: (error) => {
      setActionError(describeWorkshopError(error, 'Không tạo được phiếu tiếp nhận.'));
      setOpenConflict(openConflictFromError(error));
    },
  });

  const addItemMutation = useMutation({
    mutationFn: (payload: typeof EMPTY_ITEM) =>
      addStaffReceptionItem(receptionId!, {
        itemType: payload.itemType,
        ...(payload.itemCode.trim() ? { itemCode: payload.itemCode.trim() } : {}),
        ...(payload.name.trim() ? { name: payload.name.trim() } : {}),
        ...(payload.description.trim() ? { description: payload.description.trim() } : {}),
      }),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setItemForm(EMPTY_ITEM);
      flashMessage(
        isInspectionReception || isPackageReception
          ? 'Đã thêm việc ngoài gói — đang chờ khách duyệt trên cổng khách hàng.'
          : 'Đã thêm hạng mục vào phiếu tiếp nhận.',
      );
    },
    onError: onMutationError('Không thêm được hạng mục.'),
  });

  const diagnosisMutation = useMutation({
    mutationFn: (input: { itemId: string; status: StaffReceptionDiagnosisStatus; note?: string }) =>
      updateStaffReceptionItemDiagnosis(receptionId!, input.itemId, {
        status: input.status,
        ...(input.note ? { note: input.note } : {}),
      }),
    onMutate: () => setActionError(''),
    onSuccess: (next, variables) => {
      applyReception(next);
      setDiagnosisDrafts((current) => {
        const copy = { ...current };
        delete copy[variables.itemId];
        return copy;
      });
    },
    onError: onMutationError('Không cập nhật được chẩn đoán.'),
  });

  const cancelItemMutation = useMutation({
    mutationFn: (input: { itemId: string; reason: string }) =>
      cancelStaffReceptionItem(receptionId!, input.itemId, input.reason),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setCancelItemTarget(null);
      flashMessage('Đã huỷ hạng mục.');
    },
    onError: onMutationError('Không huỷ được hạng mục.'),
  });

  const startCheckingMutation = useMutation({
    mutationFn: () => startStaffReceptionChecking(receptionId!),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      flashMessage('Đã chuyển phiếu sang kiểm tra.');
    },
    onError: onMutationError('Không bắt đầu kiểm tra được (có thể xưởng vẫn hết khoang).'),
  });

  const receiveMutation = useMutation({
    mutationFn: async (payload: ReceiveStaffReceptionPayload) => {
      await syncReceptionDraftsToBe();
      return receiveStaffReception(receptionId!, payload);
    },
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setReceiveForm(EMPTY_RECEIVE);
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      flashMessage(`Đã chốt tiếp nhận ${next.receptionCode}.`);
    },
    onError: onMutationError('Không chốt được tiếp nhận.'),
  });

  const returnWaitingMutation = useMutation({
    mutationFn: () => returnStaffReceptionToWaiting(receptionId!),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      flashMessage(`Đã trả phiếu ${next.receptionCode} về chờ khoang.`);
    },
    onError: onMutationError('Không trả phiếu về chờ khoang được.'),
  });

  // "Bàn giao xưởng": tạo Job Card (kèm billingMode/liên kết chính sách để BE tự sinh task 0đ)
  // và ghi marker [WORKSHOP-FLOW] trong initialSymptoms cho các bước FE hiển thị.
  const handoffMutation = useMutation({
    mutationFn: async () => {
      // Bảo hành/triệu hồi: chốt nhánh theo chính sách trước khi mở hồ sơ để việc 0đ có căn cứ.
      const verify: VerifyBranch | null =
        isVerifyReception && handoffForm.verifyBranch ? handoffForm.verifyBranch : null;
      const verifyError = verifyHandoffValidationError({
        isVerifyReception,
        branch: handoffForm.verifyBranch,
        campaignSelected: Boolean(selectedRecallCampaign),
        matchedVin: matchedRecallVin,
        warrantyState: warrantyPolicy.state,
        canOverride: canOverrideWarranty,
        overrideChecked: handoffForm.warrantyOverride,
        overrideReason: handoffForm.warrantyOverrideReason,
      });
      if (verifyError) throw new Error(verifyError);
      const issueText =
        prediag.symptoms.trim() ||
        parseInspectionSelection(reception?.checkInNote).body ||
        (reception?.items ?? [])
          .map((item) => item.name ?? item.itemCode)
          .filter(Boolean)
          .join(', ') ||
        'Yêu cầu xử lý theo chính sách bảo hành';
      // Claim bảo hành phải có trước khi tạo Job Card — tránh mở hồ sơ dở dang nếu BE từ chối.
      let warrantyClaim: StaffWarrantyClaim | null = null;
      if (verify === 'WARRANTY') {
        warrantyClaim = openWarrantyClaim;
        if (!warrantyClaim) {
          warrantyClaim = await createStaffWarrantyClaim({
            vin: reception!.vin,
            ...(vehicleProfileQuery.data?.customerName
              ? { customerName: vehicleProfileQuery.data.customerName }
              : {}),
            issueDescription: issueText,
          });
        }
      }
      const cardPayload: CreateStaffJobCardFromReceptionPayload = {
        ...(verify ? { billingMode } : {}),
        ...(verify === 'RECALL' && selectedRecallCampaign && matchedRecallVin
          ? {
              recallCampaignId: selectedRecallCampaign.id,
              recallCampaignVinId: matchedRecallVin.id,
            }
          : {}),
        ...(verify === 'WARRANTY' && warrantyClaim
          ? {
              warrantyClaimId: warrantyClaim.id,
              ...(warrantyOverrideValid
                ? {
                    warrantyOverride: true,
                    warrantyOverrideReason: warrantyOverride.reason,
                    reason: warrantyOverride.reason,
                  }
                : {}),
            }
          : {}),
      };
      // BE tự tạo hạng mục 0đ theo claim/chiến dịch triệu hồi và giữ billing_party riêng;
      // FE không tạo tay để tránh trùng hạng mục chính sách.
      const card = await createStaffJobCardFromReception(receptionId!, cardPayload);
      // Gói kiểm tra đã chọn (từ lịch hẹn hoặc đổi tại quầy) quyết định làn xử lý:
      // kiểm tra trước rồi mới báo giá / quyết định sửa. Gói bảo dưỡng là làn nhanh.
      const mode: RequestMode = inspectionPackage
        ? 'INSPECT_THEN_REPAIR'
        : isPackageReception
          ? 'REPAIR_ON_REQUEST'
          : isGeneralRepairReception
            ? 'INSPECT_THEN_REPAIR'
            : handoffForm.requestMode;
      const lane = deriveLane(receptionServiceType, mode);
      const safetyNote = reception?.safetyNote?.trim();
      const handoffNote = [handoffForm.advisorNote.trim(), safetyNote ? `Cảnh báo an toàn: ${safetyNote}` : '']
        .filter(Boolean)
        .join(' · ');
      const handedOffAt = new Date().toISOString();
      const meta: FlowMeta = {
        requestMode: mode,
        lane,
        advisorNote: handoffNote,
        keyReceived: handoffForm.keyReceived,
        handedOffAt,
        ...(isPackageReception
          ? {
              packagePreapproved: true,
              packageName:
                maintenancePackageItem?.name ?? maintenancePackageItem?.itemCode ?? 'Gói bảo dưỡng',
              packageExtras: packageExtrasCount,
            }
          : {}),
        ...(verify
          ? {
              verifyBranch: verify,
              verifiedAt: handedOffAt,
              verifyNote: handoffNote || undefined,
              customerPayExtras: hasCustomerExtras,
              ...(verify === 'RECALL' && selectedRecallCampaign
                ? {
                    recallCampaignId: selectedRecallCampaign.id,
                    recallCampaignName: recallCampaignName(selectedRecallCampaign),
                    recallRemedyType: selectedRecallCampaign.remedyType ?? undefined,
                  }
                : {}),
              ...(verify === 'WARRANTY' && warrantyClaim
                ? {
                    warrantyClaimId: warrantyClaim.id,
                    warrantyEndDate: warrantyPolicy.endDate ?? undefined,
                  }
                : {}),
            }
          : {}),
      };
      await updateStaffJobCard(card.id, {
        initialSymptoms: encodeFlowMeta(card.initialSymptoms, meta),
        ...(handoffForm.promisedAt ? { promisedAt: handoffForm.promisedAt } : {}),
        // BE tự chụp phí kiểm tra theo gói/hệ thống đã lưu trên Job Card khi resolution được đặt.
        ...(inspectionPackage ? { resolution: 'PENDING' } : {}),
      });

      // Hạng mục bảo hành/triệu hồi do BE tự tạo (0đ, billing_party riêng) khi tạo Job Card.
      // Việc ngoài chính sách đã là hạng mục tiếp nhận nên BE tự sinh task khách trả.
      if (!verify && inspectionPackage) {
        // Mỗi nhóm hệ thống một hạng mục DIAGNOSIS để quản đốc giao nhiều KTV.
        // BE tự tạo sẵn một hạng mục chẩn đoán từ phiếu tiếp nhận — dùng lại thay vì tạo trùng.
        const existingTasks = await listStaffJobTasks(card.id);
        const reusable = existingTasks.find(
          (task) => isDiagnosisTask(task) && !parseInspectionGroupTag(task.notes) && task.status !== 'FINISHED',
        );
        const symptoms = inspectionSelection.body;
        const groups = inspectionGroups.length
          ? inspectionGroups
          : inspectionCatalog.groups.filter((group) => group.code === 'ENGINE');
        let index = 0;
        for (const group of groups) {
          const notes = inspectionGroupBrief({
            packageName: inspectionPackage.name,
            group,
            deepScan: inspectionPackage.deepScan,
            symptoms,
            note: handoffNote,
          });
          const taskName = `Kiểm tra · ${group.name}`.slice(0, 128);
          if (index === 0 && reusable) {
            await updateStaffJobCardTask(card.id, reusable.id, { taskName, notes });
          } else {
            await createStaffJobTask(card.id, {
              taskName,
              standardLaborHours: 0,
              hourlyRate: 0,
              taskType: 'DIAGNOSIS',
              approvalStatus: 'NOT_REQUIRED',
              sourceType: 'ADVISOR_ADDED',
              notes,
            });
          }
          index += 1;
        }
      } else if (!verify && isGeneralRepairReception) {
        // Sửa chữa chung: chuyển nguyên chẩn đoán sơ bộ của cố vấn thành việc kiểm tra cho KTV.
        await createStaffJobTask(card.id, {
          taskName: 'Kiểm tra, chẩn đoán theo mô tả khách',
          standardLaborHours: 0,
          hourlyRate: 0,
          taskType: 'DIAGNOSIS',
          approvalStatus: 'NOT_REQUIRED',
          sourceType: 'ADVISOR_ADDED',
          notes: encodeDiagnosisBrief({
            requestMode: mode,
            symptoms: prediag.symptoms,
            findings: prediag.findings,
            checks: prediag.checks,
            note: handoffNote,
          }),
        });
      } else if (!verify && handoffForm.needInspection) {
        const symptoms =
          (reception?.items ?? [])
            .map((item) => item.name ?? item.itemCode ?? item.itemType)
            .filter(Boolean)
            .join(', ') ||
          reception?.checkInNote ||
          '';
        await createStaffJobTask(card.id, {
          taskName: 'Kiểm tra, chẩn đoán theo yêu cầu khách hàng',
          standardLaborHours: 0,
          hourlyRate: 0,
          taskType: 'DIAGNOSIS',
          approvalStatus: 'NOT_REQUIRED',
          sourceType: 'ADVISOR_ADDED',
          notes: encodeDiagnosisBrief({
            requestMode: mode,
            symptoms,
            checks: ['Đọc lỗi OBD', 'Chạy thử theo triệu chứng', 'Nâng gầm / kiểm tra trực quan'],
            note: handoffNote,
          }),
        });
      }
      // Chép ảnh hiện trạng sang Job Card; lỗi ảnh không chặn bàn giao.
      let copiedPhotos = 0;
      try {
        copiedPhotos = await copyReceptionPhotosToJobCard(reception?.photos ?? [], card.id);
      } catch {
        copiedPhotos = 0;
      }
      const sheet: HandoverSheetData = {
        jobCardId: card.id,
        jobCardNumber: card.jobCardNumber,
        receptionCode: reception?.receptionCode ?? '',
        vin: reception?.vin ?? '',
        receptionTypeLabel: reception?.receptionType === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn',
        appointmentId: reception?.appointmentId ?? null,
        printedAt: new Date().toISOString(),
        handedOffAt,
        requestModeLabel: REQUEST_MODE_LABEL[mode],
        laneLabel: FLOW_LANE_META[lane].label,
        promisedAt: handoffForm.promisedAt,
        advisorNote: handoffForm.advisorNote.trim(),
        keyReceived: handoffForm.keyReceived,
        safetyNote: safetyNote ?? null,
        photoCount: reception?.photos.length ?? 0,
        inspection: inspectionPackage
          ? {
              packageName: inspectionPackage.name,
              scopeNote: inspectionScopeNote(inspectionPackage),
              discountNote: describeInspectionDiscount(inspectionPackage.repairDiscount),
              groupNames: inspectionGroups.map((group) => group.name),
              fee: inspectionFee?.payable ?? inspectionPackage.price,
            }
          : null,
        prediagnosis: isGeneralRepairReception
          ? {
              symptoms: prediag.symptoms.trim(),
              checks: prediag.checks,
              findings: prediag.findings.trim(),
            }
          : null,
        verification: verify
          ? {
              branchLabel: VERIFY_BRANCH_LABEL[verify],
              campaignName:
                verify === 'RECALL' && selectedRecallCampaign
                  ? recallCampaignName(selectedRecallCampaign)
                  : null,
              remedyLabel:
                verify === 'RECALL' && selectedRecallCampaign
                  ? recallRemedyLabel(selectedRecallCampaign.remedyType)
                  : null,
              claimId: verify === 'WARRANTY' ? (warrantyClaim?.id ?? null) : null,
              warrantyEndDate: verify === 'WARRANTY' ? warrantyPolicy.endDate : null,
              customerPayExtras: hasCustomerExtras,
              note: handoffNote || null,
            }
          : null,
        items: reception ? sheetItemsOf(reception) : [],
        receive: {
          handedOverBy: reception?.handedOverBy ?? null,
          odometer: reception?.odometerAtReception ?? null,
          fuelLabel: reception?.fuelLevel
            ? (FUEL_LEVELS.find((level) => level.value === reception?.fuelLevel)?.label ?? reception.fuelLevel)
            : null,
          acknowledgedAt: reception?.customerAcknowledgedAt ?? null,
          checklist: reception?.exteriorChecklist ?? [],
          interiorNote: reception?.interiorNote ?? null,
          damageNote: reception?.additionalDamageNote ?? null,
        },
      };
      return { jobCard: card, sheet, copiedPhotos };
    },
    onMutate: () => setActionError(''),
    onSuccess: ({ jobCard, sheet, copiedPhotos }) => {
      setHandoverSheet(sheet);
      setHandoverSheetOpen(true);
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims', reception?.vin] });
      queryClient.invalidateQueries({ queryKey: ['staff-recall-check', reception?.vin] });
      queryClient.invalidateQueries({ queryKey: ['staff-recall-vins'] });
      queryClient.invalidateQueries({ queryKey: ['staff-job-card'] });
      const photoCount = reception?.photos.length ?? 0;
      const photoNote =
        photoCount > 0
          ? copiedPhotos > 0
            ? ` Đã chép ${copiedPhotos}/${photoCount} ảnh hiện trạng sang Job Card.`
            : ' Chưa chép được ảnh hiện trạng — tải lại ảnh trực tiếp ở Job Card.'
          : '';
      flashMessage(
        (isVerifyReception && handoffForm.verifyBranch
          ? `Đã mở Job Card ${jobCard.jobCardNumber} · xác minh ${VERIFY_BRANCH_LABEL[handoffForm.verifyBranch]} theo chính sách, việc 0đ đã giao xưởng.`
          : inspectionPackage
            ? `Đã mở Job Card ${jobCard.jobCardNumber} · giao xưởng kiểm tra ${inspectionGroups.length} nhóm hệ thống.`
            : isGeneralRepairReception
              ? `Đã mở Job Card ${jobCard.jobCardNumber} — giao xưởng kiểm tra theo chẩn đoán sơ bộ.`
              : handoffForm.needInspection
                ? `Đã mở Job Card ${jobCard.jobCardNumber} và tạo việc kiểm tra cho xưởng.`
                : `Đã mở Job Card ${jobCard.jobCardNumber} — vào chốt hạng mục và báo giá.`) + photoNote,
      );
    },
    onError: (error) => {
      const openId = existingJobCardId(error);
      if (openId) {
        queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
        flashMessage('Xe đã có Job Card đang mở — chuyển tới lệnh đó.');
        navigate(`/staff/service/job-cards/${openId}`);
        return;
      }
      setActionError(describeWorkshopError(error, 'Không bàn giao được — kiểm tra lại rồi thử lại.'));
    },
  });

  // Form bàn giao hiển thị trực tiếp ở bước 4 — khởi tạo mặc định theo làn xử lý của lịch hẹn.
  useEffect(() => {
    if (!reception) return;
    const mode: RequestMode = inspectionPackage
      ? 'INSPECT_THEN_REPAIR'
      : isPackageReception
        ? 'REPAIR_ON_REQUEST'
        : isGeneralRepairReception
          ? 'INSPECT_THEN_REPAIR'
          : (parseBookingMode(reception.checkInNote) ??
            (reception.items.length > 0 ? 'REPAIR_ON_REQUEST' : 'INSPECT_THEN_REPAIR'));
    const lane = deriveLane(receptionServiceType, mode);
    setHandoffForm({
      requestMode: mode,
      promisedAt: '',
      advisorNote: '',
      keyReceived: true,
      needInspection: lane !== 'FAST_LANE',
      verifyBranch: '',
      recallCampaignId: '',
      customerPayExtras: false,
      warrantyOverride: false,
      warrantyOverrideReason: '',
    });
    handoffMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reception?.id, receptionServiceType, isGeneralRepairReception]);

  const cancelReceptionMutation = useMutation({
    mutationFn: (reason: string) => cancelStaffReception(receptionId!, reason),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setCancelReceptionOpen(false);
      setCancelReceptionReason('');
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      flashMessage(`Đã huỷ phiếu ${next.receptionCode}.`);
    },
    onError: onMutationError('Không huỷ được phiếu tiếp nhận.'),
  });

  const vehicleMutation = useMutation({
    mutationFn: (payload: UpdateStaffReceptionVehiclePayload) => updateStaffReceptionVehicle(receptionId!, payload),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      queryClient.invalidateQueries({ queryKey: ['staff-vehicle', next.vin] });
      setVehicleOpen(false);
      flashMessage('Đã cập nhật hồ sơ xe.');
    },
    onError: onMutationError('Không cập nhật được hồ sơ xe.'),
  });

  const photoMutation = useMutation({
    mutationFn: (files: File[]) => uploadStaffReceptionImages(receptionId!, files),
    onMutate: () => {
      setActionError('');
      setPhotoError(null);
    },
    onSuccess: (photos) => {
      setPhotoFiles([]);
      queryClient.invalidateQueries({ queryKey: ['staff-reception', receptionId] });
      flashMessage(`Đã tải ${photos.length} ảnh hiện trạng.`);
    },
    onError: onMutationError('Không tải được ảnh hiện trạng.'),
  });

  const lookupRows = lookupQuery.data ?? [];

  const submitLookup = () => {
    const value = lookupValue.trim();
    if (!value) return;
    const params: StaffReceptionLookupParams =
      lookupMode === 'appointmentCode'
        ? { appointmentCode: value }
        : lookupMode === 'phone'
          ? { phone: value }
          : lookupMode === 'vin'
            ? { vin: value.toUpperCase() }
            : { licensePlate: value };
    setLookupParams(params);
  };

  const walkInInspectionPackage = inspectionPackageOf(walkInInspection.packageCode, inspectionCatalog);
  const walkInInspectionReady =
    !walkInInspection.enabled ||
    (Boolean(walkInInspectionPackage) &&
      (walkInInspectionPackage?.systemSelection === 'ALL' || walkInInspection.systems.length > 0));

  const canSubmitWalkIn =
    UUID_RE.test(walkIn.customerId.trim()) &&
    VIN_RE.test(walkIn.vin.trim().toUpperCase()) &&
    Boolean(walkIn.licensePlate.trim()) &&
    walkInInspectionReady;

  const submitWalkIn = () => {
    if (!canSubmitWalkIn) return;
    const walkInNote =
      walkInInspection.enabled && walkInInspection.packageCode
        ? buildInspectionNote({
            packageCode: walkInInspection.packageCode,
            systems: walkInInspection.systems,
            note: walkIn.note,
          })
        : walkIn.note?.trim();
    walkInMutation.mutate({
      customerId: walkIn.customerId.trim(),
      vin: walkIn.vin.trim().toUpperCase(),
      licensePlate: walkIn.licensePlate.trim().toUpperCase(),
      ...(walkIn.customerName?.trim() ? { customerName: walkIn.customerName.trim() } : {}),
      ...(walkIn.customerPhone?.trim() ? { customerPhone: walkIn.customerPhone.trim() } : {}),
      ...(walkIn.brand?.trim() ? { brand: walkIn.brand.trim() } : {}),
      ...(walkIn.model?.trim() ? { model: walkIn.model.trim() } : {}),
      ...(walkIn.modelCode?.trim() ? { modelCode: walkIn.modelCode.trim() } : {}),
      ...(walkIn.productionYear ? { productionYear: Number(walkIn.productionYear) } : {}),
      ...(walkIn.currentMileage ? { currentMileage: Number(walkIn.currentMileage) } : {}),
      ...(walkInNote ? { note: walkInNote } : {}),
    });
  };

  const receiveExtraEntries = useMemo(
    () =>
      receiveForm.extraChecklist
        .split(/[\n,;]+/)
        .map((value) => value.trim())
        .filter(Boolean),
    [receiveForm.extraChecklist],
  );

  const receiveChecklist = useMemo(
    () => Array.from(new Set([...receiveForm.checklist, ...receiveExtraEntries])),
    [receiveForm.checklist, receiveExtraEntries],
  );

  const activeReceptionItems = useMemo(
    () => (reception?.items ?? []).filter((item) => item.approvalStatus !== 'CANCELLED'),
    [reception?.items],
  );
  // BE ReceptionService.receive chặn RECEPTION_ITEM_REQUIRED cho mọi phiếu chưa có hạng mục active.
  const missingVerifyReceptionItem = activeReceptionItems.length === 0;

  const canReceive =
    receiveForm.handedOverBy.trim().length > 0 &&
    receiveForm.odometer.trim().length > 0 &&
    Number(receiveForm.odometer) >= 0 &&
    receiveChecklist.length > 0 &&
    (!receiveForm.safetyWarningFlag || receiveForm.safetyNote.trim().length > 0) &&
    receiveForm.customerAcknowledged &&
    !missingVerifyReceptionItem;

  const submitReceive = () => {
    if (!canReceive) return;
    receiveMutation.mutate({
      handedOverBy: receiveForm.handedOverBy.trim(),
      odometerAtReception: Number(receiveForm.odometer),
      fuelLevel: receiveForm.fuel,
      exteriorChecklist: receiveChecklist,
      ...(receiveForm.interiorNote.trim() ? { interiorNote: receiveForm.interiorNote.trim() } : {}),
      ...(receiveForm.additionalDamageNote.trim()
        ? { additionalDamageNote: receiveForm.additionalDamageNote.trim() }
        : {}),
      safetyWarningFlag: receiveForm.safetyWarningFlag,
      ...(receiveForm.safetyNote.trim() ? { safetyNote: receiveForm.safetyNote.trim() } : {}),
      customerAcknowledged: receiveForm.customerAcknowledged,
    });
  };

  const canSubmitVehicle = Boolean(vehicleForm.licensePlate.trim());

  const submitVehicle = () => {
    if (!canSubmitVehicle) return;
    vehicleMutation.mutate({
      licensePlate: vehicleForm.licensePlate.trim().toUpperCase(),
      ...(vehicleForm.brand.trim() ? { brand: vehicleForm.brand.trim() } : {}),
      ...(vehicleForm.model.trim() ? { model: vehicleForm.model.trim() } : {}),
      ...(vehicleForm.variant.trim() ? { variant: vehicleForm.variant.trim() } : {}),
      ...(vehicleForm.color.trim() ? { color: vehicleForm.color.trim() } : {}),
      ...(vehicleForm.modelCode.trim() ? { modelCode: vehicleForm.modelCode.trim() } : {}),
      ...(vehicleForm.productionYear ? { productionYear: Number(vehicleForm.productionYear) } : {}),
      ...(vehicleForm.currentMileage ? { currentMileage: Number(vehicleForm.currentMileage) } : {}),
      ...(vehicleForm.customerName.trim() ? { customerName: vehicleForm.customerName.trim() } : {}),
      ...(vehicleForm.customerPhone.trim() ? { customerPhone: vehicleForm.customerPhone.trim() } : {}),
    });
  };

  const onPickPhotos = (files: FileList | null) => {
    setPhotoError(null);
    if (!files || files.length === 0) return;
    const picked = Array.from(files);
    const existing = reception?.photos.length ?? 0;
    if (existing + picked.length > 10) {
      setPhotoError('Mỗi phiếu tiếp nhận tối đa 10 ảnh.');
      return;
    }
    const invalid = picked.find(
      (file) => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024,
    );
    if (invalid) {
      setPhotoError(`Ảnh ${invalid.name} không hợp lệ (chỉ JPEG/PNG, tối đa 5 MB).`);
      return;
    }
    setPhotoFiles(picked);
  };

  const draftOf = (item: StaffReceptionItem): DiagnosisDraft =>
    diagnosisDrafts[item.id] ?? { status: item.diagnosisStatus, note: item.diagnosisNote ?? '' };

  const setDraft = (itemId: string, patch: Partial<DiagnosisDraft>) =>
    setDiagnosisDrafts((current) => ({
      ...current,
      [itemId]: { ...(current[itemId] ?? { status: 'NOT_STARTED', note: '' }), ...patch },
    }));

  const receptionReceived = reception?.status === 'RECEIVED' || Boolean(reception?.receivedAt);

  // Bốn bước của quy trình tiếp nhận — dùng cho thanh tiến trình và điều hướng nội dung.
  // Trình tự nghiệp vụ: đối chiếu xe & khách → chốt gói/hạng mục → chốt tiếp nhận → bàn giao xưởng.
  // BE chỉ cho thêm hạng mục khi Reception còn CHECKING/WAITING, nên hạng mục phải chốt trước bước chốt tiếp nhận.
  const wizardSteps = useMemo(() => {
    if (!reception) return [];
    return [
      {
        id: 'vehicle',
        label: 'Xe & khách',
        hint: 'Đối chiếu VIN/biển số/tên khách và chụp ảnh hiện trạng.',
        detail: `${reception.photos.length}/10 ảnh hiện trạng`,
        done: reception.photos.length > 0,
      },
      {
        id: 'work',
        label: 'Gói & hạng mục',
        hint: isInspectionReception
          ? 'Chốt gói kiểm tra và thêm hạng mục lẻ ngoài gói nếu khách yêu cầu.'
          : isPackageReception
            ? 'Gói bảo dưỡng khách đã chọn khi đặt lịch; chỉ ghi thêm hạng mục phát sinh ngoài gói.'
            : isVerifyReception
              ? 'Đối chiếu chính sách bảo hành/triệu hồi theo VIN, xác nhận nhánh ở bước bàn giao; chỉ ghi hạng mục khách tự trả nếu có.'
              : 'Ghi triệu chứng khách khai, hạng mục cần kiểm tra và chẩn đoán sơ bộ để xưởng tiếp tục.',
        detail: isInspectionReception
          ? `${inspectionPackage?.name ?? 'Chưa chọn gói'} · ${addonItems.length} hạng mục lẻ`
          : isPackageReception
            ? `${maintenancePackageItem?.name ?? 'Gói bảo dưỡng'} · ${packageExtrasCount} phát sinh`
            : isVerifyReception
              ? `${verifyBranch ? VERIFY_BRANCH_LABEL[verifyBranch] : 'Chưa chọn nhánh'} · ${reception.items.length} hạng mục khách trả`
              : `${prediagReady ? 'Đã chẩn đoán sơ bộ' : 'Chưa chẩn đoán sơ bộ'} · ${reception.items.length} hạng mục`,
        done: isInspectionReception
          ? inspectionReady
          : isPackageReception
            ? reception.items.length > 0
            : isVerifyReception
              ? verifyReady
              : prediagReady,
      },
      {
        id: 'receive',
        label: 'Chốt tiếp nhận',
        hint: 'Người bàn giao, số km, nhiên liệu, checklist ngoại thất và chữ ký khách.',
        detail: receptionReceived ? 'Đã chốt tiếp nhận' : 'Chưa chốt',
        done: receptionReceived,
      },
      {
        id: 'handoff',
        label: 'Bàn giao xưởng',
        hint: 'Chốt hình thức, giờ hẹn trả, mở Job Card và in phiếu bàn giao.',
        detail: handoverSheet
          ? 'Đã bàn giao · có phiếu xem lại'
          : receptionReceived
            ? 'Sẵn sàng bàn giao'
            : 'Mở sau khi chốt tiếp nhận',
        done: Boolean(handoverSheet),
      },
    ];
  }, [
    reception,
    isInspectionReception,
    isPackageReception,
    isVerifyReception,
    verifyBranch,
    verifyReady,
    maintenancePackageItem,
    packageExtrasCount,
    addonItems.length,
    inspectionPackage,
    inspectionReady,
    prediagReady,
    receptionReceived,
    handoverSheet,
  ]);

  const header = (
    <PageHeader
      eyebrow="Xưởng dịch vụ · Tiếp nhận xe"
      title={reception ? reception.receptionCode : 'Tiếp nhận xe'}
      sub={reception ? `VIN ${reception.vin} · ${RECEPTION_STATUS[reception.status].label}` : undefined}
      actions={
        reception ? (
          <Button variant="outline" onClick={backToIntake}>
            <ArrowLeft size={15} /> Danh sách / tra cứu
          </Button>
        ) : (
          <Link
            to="/staff/service/appointments"
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-bold text-ink hover:bg-mist"
          >
            <ArrowLeft size={14} /> Lịch hẹn
          </Link>
        )
      }
    />
  );

  return (
    <div className="flex flex-col gap-5">
      {header}

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      {actionError ? (
        <div className="flex flex-wrap items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{actionError}</span>
          {openConflict ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = openConflict.receptionId;
                setOpenConflict(null);
                setActionError('');
                setReceptionId(target);
                navigate(`/staff/service/reception?receptionId=${target}`, { replace: true });
              }}
            >
              Mở phiếu đang có{openConflict.receptionNumber ? ` · ${openConflict.receptionNumber}` : ''}
            </Button>
          ) : null}
          {openConflict?.jobCardId ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = openConflict.jobCardId;
                setOpenConflict(null);
                setActionError('');
                navigate(`/staff/service/job-cards/${target}`);
              }}
            >
              Tới Job Card đang mở
            </Button>
          ) : null}
        </div>
      ) : null}

      {!reception ? (
        <>
          {deepLinkAppointmentId ? (
            <Card>
              <CardHead title="Lịch hẹn được chọn từ trang Lịch hẹn" />
              <div className="p-4">
                {deepLinkQuery.isPending ? (
                  <p className="text-[12px] text-muted">Đang tải lịch hẹn…</p>
                ) : deepLinkQuery.isError ? (
                  <p className="text-[12px] font-semibold text-red-600">
                    {describeWorkshopError(deepLinkQuery.error, 'Không tải được lịch hẹn.')}
                  </p>
                ) : !deepLinkAppointment ? (
                  <p className="text-[12px] text-muted">Không tìm thấy lịch hẹn này (có thể đã bị xoá).</p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-extrabold text-ink">
                        {deepLinkAppointment.appointmentCode ?? deepLinkAppointment.id.slice(0, 8)} ·{' '}
                        {formatDateTime(deepLinkAppointment.appointmentDate)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        VIN {deepLinkAppointment.vin}
                        {deepLinkAppointment.licensePlate ? ` · ${deepLinkAppointment.licensePlate}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {deepLinkAppointment.customerName ?? 'Chưa có tên khách'}
                        {deepLinkAppointment.customerPhone ? ` · ${deepLinkAppointment.customerPhone}` : ''} ·{' '}
                        {APPOINTMENT_STATUS_LABEL[deepLinkAppointment.status] ?? deepLinkAppointment.status}
                      </p>
                    </div>
                    {CHECK_IN_STATUSES.has(deepLinkAppointment.status) ? (
                      <Button
                        onClick={() => {
                          setCheckInNote('');
                          setCheckInTarget({
                            appointmentId: deepLinkAppointment.id,
                            code: deepLinkAppointment.appointmentCode,
                            vin: deepLinkAppointment.vin,
                            status: deepLinkAppointment.status,
                            customerName: deepLinkAppointment.customerName,
                            scheduledTime: deepLinkAppointment.appointmentDate,
                          });
                        }}
                      >
                        <ClipboardCheck size={15} /> Check-in
                      </Button>
                    ) : (
                      <Badge tone="neutral">Lịch không thể tiếp nhận</Badge>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHead
              title="Phiếu tiếp nhận"
              sub={`${listTotal} phiếu · mới nhất trước`}
              action={
                <Button size="sm" variant="ghost" onClick={() => listQuery.refetch()} disabled={listQuery.isFetching}>
                  <RefreshCcw size={13} className={listQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
                </Button>
              }
            />
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <div className="w-40">
                <Select
                  value={listFilter.status}
                  onChange={(event) => {
                    setListPage(1);
                    setListFilter((current) => ({ ...current, status: event.target.value as '' | StaffReceptionStatus }));
                  }}
                >
                  {LIST_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-40">
                <DatePicker
                  value={listFilter.date}
                  onChange={(value) => {
                    setListPage(1);
                    setListFilter((current) => ({ ...current, date: value }));
                  }}
                  ariaLabel="Lọc theo ngày"
                />
              </div>
              <div className="flex min-w-52 flex-1 items-center gap-2">
                <Input
                  value={listVinDraft}
                  placeholder="VIN…"
                  className="font-mono"
                  onChange={(event) => setListVinDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    setListPage(1);
                    setListFilter((current) => ({ ...current, vin: listVinDraft }));
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setListPage(1);
                    setListFilter((current) => ({ ...current, vin: listVinDraft }));
                  }}
                >
                  <Search size={13} /> Tìm
                </Button>
                {listFilter.status || listFilter.date || listFilter.vin ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setListVinDraft('');
                      setListPage(1);
                      setListFilter({ status: '', date: '', vin: '' });
                    }}
                  >
                    Bỏ lọc
                  </Button>
                ) : null}
              </div>
            </div>
            {listQuery.isPending ? (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">Đang tải danh sách phiếu…</p>
            ) : listQuery.isError ? (
              <p className="flex flex-col items-center gap-2 px-4 py-8 text-center text-[11.5px] text-red-600">
                {describeWorkshopError(listQuery.error, 'Không tải được danh sách phiếu tiếp nhận.')}
                <Button size="sm" variant="outline" onClick={() => listQuery.refetch()}>
                  Thử lại
                </Button>
              </p>
            ) : receptionRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">
                Không có phiếu phù hợp bộ lọc. Xoá bộ lọc hoặc check-in lịch hẹn bên dưới.
              </p>
            ) : (
              <ul className="divide-y divide-line/70">
                {receptionRows.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[12.5px] font-extrabold text-ink">
                        <span className="font-mono">{row.receptionNumber}</span>
                        <Badge tone={RECEPTION_STATUS[row.status].tone}>{RECEPTION_STATUS[row.status].label}</Badge>
                        <span className="text-[10px] font-semibold text-muted">
                          {row.type === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn'}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                        VIN {row.vin}
                        {row.licensePlate ? ` · ${row.licensePlate}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {row.customerName ?? 'Chưa có tên khách'}
                        {row.customerPhone ? ` · ${row.customerPhone}` : ''} · {row.itemCount} hạng mục ·{' '}
                        {formatDateTime(row.createdAt)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setReceptionId(row.id);
                        navigate(`/staff/service/reception?receptionId=${row.id}`, { replace: true });
                      }}
                    >
                      Mở phiếu
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {listPageCount > 1 ? (
              <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11px] text-muted">
                <span>
                  Trang {listPage}/{listPageCount}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={listPage <= 1} onClick={() => setListPage((page) => page - 1)}>
                    Trước
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={listPage >= listPageCount}
                    onClick={() => setListPage((page) => page + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>

          <Card>
            <div className="flex gap-1 border-b border-line px-4 pt-3">
              {(
                [
                  { id: 'appointment', label: 'Khách có lịch hẹn' },
                  { id: 'walkin', label: 'Khách vãng lai' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    '-mb-px border-b-2 px-3 pb-2.5 text-[12.5px] font-bold transition-colors',
                    tab === item.id
                      ? 'border-brand-500 text-ink'
                      : 'border-transparent text-muted hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'appointment' ? (
              <div className="grid gap-4 p-4 lg:grid-cols-[320px_1fr]">
                <div className="flex flex-col gap-2">
                  <Field label="Tra cứu theo">
                    <Select
                      value={lookupMode}
                      onChange={(event) => {
                        setLookupMode(event.target.value as keyof StaffReceptionLookupParams);
                        setLookupParams(null);
                      }}
                    >
                      <option value="appointmentCode">Mã lịch hẹn</option>
                      <option value="phone">Số điện thoại khách</option>
                      <option value="licensePlate">Biển số xe</option>
                      <option value="vin">Số VIN</option>
                    </Select>
                  </Field>
                  <Field
                    label="Giá trị"
                    hint={
                      lookupMode === 'appointmentCode'
                        ? 'Ví dụ APT-20261208-AB12CD'
                        : lookupMode === 'phone'
                          ? 'Ví dụ 0909123456'
                          : lookupMode === 'vin'
                            ? '17 ký tự, không có I/O/Q'
                            : 'Ví dụ 60A-123.45'
                    }
                  >
                    <Input
                      value={lookupValue}
                      onChange={(event) => setLookupValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') submitLookup();
                      }}
                      maxLength={lookupMode === 'vin' ? 17 : undefined}
                      className={lookupMode === 'vin' ? 'font-mono uppercase' : undefined}
                      placeholder={
                        lookupMode === 'licensePlate' ? '60A-123.45' : lookupMode === 'vin' ? '17 ký tự VIN' : ''
                      }
                    />
                  </Field>
                  <Button onClick={submitLookup} disabled={!lookupValue.trim() || lookupQuery.isFetching}>
                    <Search size={14} /> {lookupQuery.isFetching ? 'Đang tra…' : 'Tra lịch có thể tiếp nhận'}
                  </Button>
                </div>

                <div className="min-h-[180px]">
                  {!lookupParams ? (
                    <p className="rounded-xl bg-mist px-4 py-8 text-center text-[12px] text-muted">
                      Nhập tiêu chí và bấm tra cứu để xem lịch có thể tiếp nhận.
                    </p>
                  ) : lookupQuery.isPending ? (
                    <p className="rounded-xl bg-mist px-4 py-8 text-center text-[12px] text-muted">Đang tra cứu…</p>
                  ) : lookupQuery.isError ? (
                    <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-semibold text-red-700">
                      {describeWorkshopError(lookupQuery.error, 'Không tra cứu được lịch hẹn.')}
                    </p>
                  ) : lookupRows.length === 0 ? (
                    <p className="rounded-xl bg-mist px-4 py-8 text-center text-[12px] text-muted">
                      Không có lịch phù hợp. Kiểm tra lại tiêu chí hoặc dùng tab khách vãng lai.
                    </p>
                  ) : (
                    <ul className="grid gap-2">
                      {lookupRows.map((row: StaffReceptionAppointmentLookup) => (
                        <li
                          key={row.appointmentId}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-extrabold text-ink">
                              {row.appointmentCode ?? '—'} · {formatDateTime(row.scheduledTime)}
                            </p>
                            <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                              VIN {row.vin}
                              {row.licensePlate ? ` · ${row.licensePlate}` : ''}
                            </p>
                            <p className="text-[11px] text-muted">
                              {row.customerName ?? 'Chưa có tên khách'}
                              {row.customerPhone ? ` · ${row.customerPhone}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={row.status === 'ARRIVED' ? 'success' : row.status === 'CONFIRMED' ? 'brand' : 'warn'}>
                              {APPOINTMENT_STATUS_LABEL[row.status] ?? row.status}
                            </Badge>
                            <Button
                              size="sm"
                              onClick={() => {
                                setCheckInNote('');
                                setCheckInTarget({
                                  appointmentId: row.appointmentId,
                                  code: row.appointmentCode,
                                  vin: row.vin,
                                  status: row.status,
                                  customerName: row.customerName,
                                  scheduledTime: row.scheduledTime,
                                });
                              }}
                            >
                              <ClipboardCheck size={13} /> Check-in
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                <CustomerPicker
                  label="Khách hàng"
                  required
                  className="sm:col-span-2"
                  value={{
                    customerId: walkIn.customerId,
                    fullName: walkIn.customerName,
                    phone: walkIn.customerPhone,
                  }}
                  onChange={(customer) =>
                    setWalkIn({
                      ...walkIn,
                      customerId: customer.customerId,
                      customerName: customer.fullName ?? '',
                      customerPhone: customer.phone ?? '',
                    })
                  }
                />
                <Field label="VIN" required hint="17 ký tự.">
                  <Input
                    value={walkIn.vin}
                    onChange={(event) => setWalkIn({ ...walkIn, vin: event.target.value.toUpperCase() })}
                    maxLength={17}
                    className="font-mono"
                  />
                </Field>
                <Field label="Biển số" required>
                  <Input
                    value={walkIn.licensePlate}
                    onChange={(event) => setWalkIn({ ...walkIn, licensePlate: event.target.value.toUpperCase() })}
                    placeholder="60A-123.45"
                  />
                </Field>
                <Field label="Tên khách">
                  <Input
                    value={walkIn.customerName ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, customerName: event.target.value })}
                  />
                </Field>
                <Field label="Số điện thoại">
                  <Input
                    value={walkIn.customerPhone ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, customerPhone: event.target.value })}
                  />
                </Field>
                <Field label="Hãng">
                  <Input
                    value={walkIn.brand ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, brand: event.target.value })}
                    placeholder="Toyota"
                  />
                </Field>
                <Field label="Dòng xe">
                  <Input
                    value={walkIn.model ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, model: event.target.value })}
                    placeholder="Corolla Cross"
                  />
                </Field>
                <Field label="Mã model">
                  <Input
                    value={walkIn.modelCode ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, modelCode: event.target.value })}
                    placeholder="COROLLA-CROSS"
                    className="font-mono"
                  />
                </Field>
                <Field label="Năm sản xuất">
                  <Input
                    value={walkIn.productionYear ?? ''}
                    onChange={(event) =>
                      setWalkIn({
                        ...walkIn,
                        productionYear: event.target.value ? Number(event.target.value) : undefined,
                      })
                    }
                    inputMode="numeric"
                  />
                </Field>
                <Field label="Số km hiện tại">
                  <Input
                    value={walkIn.currentMileage ?? ''}
                    onChange={(event) =>
                      setWalkIn({
                        ...walkIn,
                        currentMileage: event.target.value ? Number(event.target.value) : undefined,
                      })
                    }
                    inputMode="numeric"
                  />
                </Field>
                <Field label="Ghi chú tiếp nhận" className="sm:col-span-2">
                  <Textarea
                    value={walkIn.note ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, note: event.target.value })}
                    placeholder="Hiện tượng khách mô tả, yêu cầu đặc biệt…"
                  />
                </Field>
                <div className="rounded-xl border border-line p-3 sm:col-span-2">
                  <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={walkInInspection.enabled}
                      onChange={(event) =>
                        setWalkInInspection(
                          event.target.checked
                            ? { ...walkInInspection, enabled: true }
                            : { enabled: false, packageCode: '', systems: [] },
                        )
                      }
                    />
                    Khách kiểm tra theo gói
                  </label>
                  {walkInInspection.enabled ? (
                    <div className="mt-2 grid gap-2">
                      <Field label="Gói kiểm tra" required>
                        <Select
                          value={walkInInspection.packageCode}
                          onChange={(event) =>
                            setWalkInInspection({
                              ...walkInInspection,
                              packageCode: event.target.value,
                              systems: [],
                            })
                          }
                        >
                          <option value="">Chọn gói…</option>
                          {activeInspectionPackages(inspectionCatalog).map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.name} · {item.price.toLocaleString('vi-VN')} đ
                            </option>
                          ))}
                        </Select>
                      </Field>
                      {walkInInspectionPackage?.systemSelection === 'CHOOSE_MULTIPLE' ? (
                        <div>
                          <p className="text-[11px] font-bold text-ink">Hệ thống cần kiểm tra</p>
                          <div className="mt-1 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                            {inspectionCatalog.groups.map((group) => (
                              <label
                                key={group.code}
                                className="flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-[10.5px] text-ink-3"
                              >
                                <input
                                  type="checkbox"
                                  checked={walkInInspection.systems.includes(group.code)}
                                  onChange={(event) =>
                                    setWalkInInspection({
                                      ...walkInInspection,
                                      systems: event.target.checked
                                        ? [...walkInInspection.systems, group.code]
                                        : walkInInspection.systems.filter((code) => code !== group.code),
                                    })
                                  }
                                />
                                {group.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {walkInInspectionPackage ? (
                        <p className="text-[10.5px] text-muted">
                          Phí gói {formatVND(walkInInspectionPackage.price)} ·{' '}
                          {walkInInspectionPackage.summary} Nếu khách đồng ý sửa sau kiểm tra:{' '}
                          {describeInspectionDiscount(walkInInspectionPackage.repairDiscount)}.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Button
                    onClick={submitWalkIn}
                    disabled={!canSubmitWalkIn || walkInMutation.isPending}
                  >
                    <Plus size={14} /> {walkInMutation.isPending ? 'Đang tạo…' : 'Tạo phiếu tiếp nhận'}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      ) : receptionQuery.isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <TriangleAlert size={18} className="text-red-600" />
          <p className="text-[13px] font-extrabold text-ink">Không tải được phiếu tiếp nhận</p>
          <p className="text-[11.5px] text-muted">
            {describeWorkshopError(receptionQuery.error, 'Kiểm tra workshop-service rồi thử lại.')}
          </p>
          <Button size="sm" onClick={() => receptionQuery.refetch()}>
            <RefreshCcw size={13} /> Thử lại
          </Button>
        </Card>
      ) : receptionQuery.isPending ? (
        <Card className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
          <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
          Đang tải phiếu tiếp nhận…
        </Card>
      ) : reception ? (
        <>
          {reception.status === 'CANCELLED' ? (
            <Card>
              <CardHead
                title="Phiếu đã huỷ"
                action={
                  <Badge tone={RECEPTION_STATUS[reception.status].tone}>
                    {RECEPTION_STATUS[reception.status].label}
                  </Badge>
                }
              />
              <div className="grid gap-3 p-4">
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[11.5px] font-semibold leading-relaxed text-red-700">
                  Phiếu đã bị huỷ{reception.cancelledBy ? ` bởi ${reception.cancelledBy}` : ''}
                  {reception.cancellationReason ? ` · Lý do: ${reception.cancellationReason}` : ''}.
                </div>
                <div>
                  <Button size="sm" onClick={backToIntake}>
                    <ArrowLeft size={13} /> Về danh sách để tạo phiếu mới
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
          <>
          <Card>
            <CardHead
              title="Tiến trình tiếp nhận"
              sub="Bốn bước: đối chiếu xe & khách → chốt tiếp nhận → gói kiểm tra & hạng mục → bàn giao xưởng."
              action={
                <Badge tone={RECEPTION_STATUS[reception.status].tone}>
                  {RECEPTION_STATUS[reception.status].label}
                </Badge>
              }
            />
            <div className="p-4">
              <ol className="grid gap-2 md:grid-cols-4">
                {wizardSteps.map((step, index) => {
                  const active = index === receptionStep;
                  return (
                    <li key={step.id}>
                      <button
                        type="button"
                        onClick={() => setReceptionStep(index)}
                        className={cn(
                          'flex h-full w-full flex-col gap-1 rounded-xl border p-3 text-left transition-colors',
                          active
                            ? 'border-brand-500 bg-brand-50/60'
                            : step.done
                              ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300'
                              : 'border-line bg-white hover:border-ink/30',
                        )}
                      >
                        <span className="flex items-center gap-2 text-[11.5px] font-extrabold text-ink">
                          <span
                            className={cn(
                              'grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-extrabold',
                              step.done
                                ? 'bg-emerald-500 text-white'
                                : active
                                  ? 'bg-ink text-white'
                                  : 'bg-mist text-muted',
                            )}
                          >
                            {step.done ? '✓' : index + 1}
                          </span>
                          {step.label}
                        </span>
                        <span className="text-[10.5px] leading-relaxed text-muted">{step.hint}</span>
                        <span className={cn('text-[10px] font-semibold', step.done ? 'text-emerald-700' : 'text-ink-3')}>
                          {step.detail}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {reception.safetyWarningFlag ? <Badge tone="danger">Cảnh báo an toàn</Badge> : null}
                {reception.customerAcknowledged ? <Badge tone="success">Khách đã ký nhận</Badge> : null}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  {reception.status === 'WAITING' ? (
                    <Button
                      size="sm"
                      onClick={() => startCheckingMutation.mutate()}
                      disabled={startCheckingMutation.isPending}
                    >
                      <Play size={13} /> {startCheckingMutation.isPending ? 'Đang mở…' : 'Bắt đầu kiểm tra'}
                    </Button>
                  ) : null}
                  {reception.status === 'CHECKING' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => returnWaitingMutation.mutate()}
                      disabled={returnWaitingMutation.isPending}
                    >
                      <Undo2 size={13} /> {returnWaitingMutation.isPending ? 'Đang trả…' : 'Trả về chờ khoang'}
                    </Button>
                  ) : null}
                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCancelReceptionReason('');
                        cancelReceptionMutation.reset();
                        setCancelReceptionOpen(true);
                      }}
                    >
                      <XCircle size={13} /> Huỷ phiếu
                    </Button>
                  ) : null}
                </span>
              </div>
            </div>
          </Card>

          <div
            className={cn(
              'grid gap-4',
              receptionStep === 0 || receptionStep === 2 ? 'xl:grid-cols-[1.25fr_1fr]' : 'xl:grid-cols-1',
            )}
          >
            <div className="flex flex-col gap-4">
              {receptionStep === 1 && isInspectionReception ? (
                <Card>
                  <CardHead
                    title="Gói kiểm tra"
                    action={
                      <Badge tone={inspectionPackage ? 'brand' : 'warn'}>
                        {inspectionPackage ? inspectionPackage.name : 'Chưa chọn gói'}
                      </Badge>
                    }
                  />
                  <div className="grid gap-3 p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Gói khách chọn" required>
                        <Select
                          value={inspectionDraft.packageCode}
                          onChange={(event) =>
                            setInspectionDraft({ packageCode: event.target.value, systems: [] })
                          }
                        >
                          <option value="">Chọn gói kiểm tra…</option>
                          {activeInspectionPackages(inspectionCatalog).map((item) => (
                            <option key={item.code} value={item.code}>
                              {item.name} ·{' '}
                              {item.systemSelection === 'ALL'
                                ? formatVND(item.price)
                                : `từ ${formatVND(item.price)}`}{' '}
                              · {item.durationMinutes} phút
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <div className="rounded-xl border border-line bg-mist/50 p-2.5 text-[11px] leading-relaxed text-ink-3">
                        {inspectionPackage ? (
                          <>
                            <p className="font-bold text-ink">{inspectionPackage.summary}</p>
                            <p className="mt-0.5">
                              Phạm vi: {inspectionGroups.map((group) => group.name).join(', ') || 'chưa chọn hệ thống'}{' '}
                              ({inspectionGroupCount} hệ thống)
                            </p>
                            <p className="mt-0.5">{inspectionScopeNote(inspectionPackage)}</p>
                            <p className="mt-0.5 font-semibold text-emerald-700">
                              Nếu khách đồng ý sửa: {describeInspectionDiscount(inspectionPackage.repairDiscount)}.
                            </p>
                          </>
                        ) : (
                          <p>Chọn gói để xưởng biết phạm vi kiểm tra và phí phải thu.</p>
                        )}
                      </div>
                    </div>
                    {inspectionPackage?.systemSelection === 'CHOOSE_MULTIPLE' ? (
                      <div className="rounded-xl border border-line p-3">
                        <p className="text-[11px] font-bold text-ink">Hệ thống cần kiểm tra</p>
                        <p className="mt-0.5 text-[10.5px] text-muted">
                          Chọn tối thiểu {inspectionPackage.minSystems} hệ thống; gói đã gồm{' '}
                          {inspectionPackage.includedSystems} hệ thống, hệ thống vượt mức cộng phụ phí.
                        </p>
                        <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                          {inspectionCatalog.groups.map((group) => {
                            const checked = inspectionDraft.systems.includes(group.code);
                            return (
                              <label
                                key={group.code}
                                className={cn(
                                  'flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px]',
                                  checked
                                    ? 'border-ink bg-white font-bold text-ink'
                                    : 'border-line bg-white text-ink-3',
                                )}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(event) =>
                                    setInspectionDraft({
                                      ...inspectionDraft,
                                      systems: event.target.checked
                                        ? [...inspectionDraft.systems, group.code]
                                        : inspectionDraft.systems.filter((code) => code !== group.code),
                                    })
                                  }
                                />
                                {group.name}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                    {inspectionFee ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2.5">
                        <div>
                          <p className="text-[10px] font-extrabold tracking-[0.12em] text-brand-700 uppercase">
                            Phí kiểm tra tạm thu
                          </p>
                          <p className="text-[16px] font-extrabold text-ink">{formatVND(inspectionFee.payable)}</p>
                          <p className="text-[10.5px] text-muted">
                            {inspectionGroupCount} hệ thống · {inspectionFee.policy}
                          </p>
                        </div>
                        <p className="text-[10.5px] font-semibold text-ink-3">
                          Hạng mục lẻ ngoài gói: {addonItems.length} ·{' '}
                          {addonItems.filter((item) => item.approvalStatus === 'PENDING_APPROVAL').length} chờ khách duyệt.
                        </p>
                      </div>
                    ) : null}
                  </div>
                </Card>
              ) : null}
              {receptionStep === 0 ? (
                <Card>
                  <CardHead
                    title="Xe & khách"
                    sub={`Tạo bởi ${reception.createdBy ?? '—'} · ${formatDateTime(reception.createdAt)}`}
                    action={
                      reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                        <Button size="sm" variant="outline" onClick={() => setVehicleOpen(true)}>
                          <Pencil size={13} /> Sửa hồ sơ xe
                        </Button>
                      ) : null
                    }
                  />
                  <div className="grid grid-cols-2 gap-2 p-4 text-[11.5px]">
                    {[
                      ['VIN', reception.vin],
                      ['Loại phiếu', reception.receptionType === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn'],
                      ['Mã lịch hẹn', reception.appointmentId ? reception.appointmentId.slice(0, 8) : '—'],
                      ['Khách (UUID)', reception.customerId ?? '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl border border-line p-2.5">
                        <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                        <p className="mt-0.5 font-bold break-all text-ink">{value}</p>
                      </div>
                    ))}
                  </div>
                  {reception.checkInNote ? (
                    <p className="mx-4 mb-4 rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">
                      {inspectionSelection.isInspection
                        ? [
                            inspectionSelectionLabel(reception.checkInNote, inspectionCatalog),
                            inspectionSelection.body,
                          ]
                            .filter(Boolean)
                            .join(' — ') || 'Khách kiểm tra theo gói'
                        : reception.checkInNote}
                    </p>
                  ) : null}
                </Card>
              ) : null}

              {receptionStep === 2 ? (
                <Card>
                  <CardHead
                    title="Chốt tiếp nhận"
                    action={
                      <Badge
                        tone={receptionReceived ? 'success' : reception.status === 'CHECKING' ? 'brand' : 'warn'}
                      >
                        {receptionReceived
                          ? 'Đã chốt'
                          : reception.status === 'CHECKING'
                            ? 'Sẵn sàng chốt'
                            : 'Chưa tới bước chốt'}
                      </Badge>
                    }
                  />
                  <div className="grid gap-3 p-4">
                    {receptionReceived ? (
                      <>
                        <div className="grid grid-cols-2 gap-2 text-[11.5px] sm:grid-cols-4">
                          {[
                            ['Người bàn giao', reception.handedOverBy ?? '—'],
                            [
                              'Số km tiếp nhận',
                              reception.odometerAtReception != null ? `${reception.odometerAtReception} km` : '—',
                            ],
                            [
                              'Mức nhiên liệu',
                              reception.fuelLevel
                                ? FUEL_LEVELS.find((level) => level.value === reception.fuelLevel)?.label ??
                                  reception.fuelLevel
                                : '—',
                            ],
                            [
                              'Khách ký nhận',
                              reception.customerAcknowledgedAt ? formatDateTime(reception.customerAcknowledgedAt) : '—',
                            ],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-xl border border-line p-2.5">
                              <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                              <p className="mt-0.5 font-bold break-all text-ink">{value}</p>
                            </div>
                          ))}
                        </div>
                        {reception.exteriorChecklist.length ? (
                          <div className="rounded-xl border border-line p-3">
                            <p className="text-[10px] tracking-wide text-muted uppercase">
                              Checklist ngoại thất ({reception.exteriorChecklist.length} mục)
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {reception.exteriorChecklist.map((entry) => (
                                <Badge key={entry} tone="neutral">
                                  {entry}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        ) : null}
                        {reception.interiorNote || reception.additionalDamageNote || reception.safetyNote ? (
                          <div className="grid gap-2 text-[11.5px] text-ink-3">
                            {reception.interiorNote ? <p>Nội thất: {reception.interiorNote}</p> : null}
                            {reception.additionalDamageNote ? <p>Hư hỏng thêm: {reception.additionalDamageNote}</p> : null}
                            {reception.safetyNote ? <p>Cảnh báo an toàn: {reception.safetyNote}</p> : null}
                          </div>
                        ) : null}
                      </>
                    ) : reception.status === 'CHECKING' ? (
                      <>
                        {missingVerifyReceptionItem ? (
                          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
                            <p className="font-extrabold">
                              Chưa thể chốt tiếp nhận — phiếu chưa có hạng mục (RECEPTION_ITEM_REQUIRED).
                            </p>
                            <p className="mt-1">
                              BE yêu cầu ít nhất một hạng mục không bị hủy trước khi chốt tiếp nhận. Quay lại bước
                              «Gói &amp; hạng mục» để thêm hạng mục khách trả/xác minh trước; việc 0đ theo chính sách
                              bảo hành/triệu hồi chỉ được tạo sau khi bàn giao xưởng.
                            </p>
                            <div className="mt-2">
                              <Button size="sm" variant="outline" onClick={() => setReceptionStep(1)}>
                                Quay lại thêm hạng mục
                              </Button>
                            </div>
                          </div>
                        ) : null}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Người bàn giao xe" required>
                            <Input
                              value={receiveForm.handedOverBy}
                              onChange={(event) => setReceiveForm({ ...receiveForm, handedOverBy: event.target.value })}
                              placeholder="Tên khách/tài xế bàn giao"
                            />
                          </Field>
                          <Field label="Số km tiếp nhận" required>
                            <Input
                              value={receiveForm.odometer}
                              onChange={(event) => setReceiveForm({ ...receiveForm, odometer: event.target.value })}
                              inputMode="numeric"
                              placeholder="45000"
                            />
                          </Field>
                          <Field label="Mức nhiên liệu" required>
                            <Select
                              value={receiveForm.fuel}
                              onChange={(event) =>
                                setReceiveForm({ ...receiveForm, fuel: event.target.value as StaffFuelLevel })
                              }
                            >
                              {FUEL_LEVELS.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Khách đã đồng ý/ký nhận" required>
                            <label className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-[12px] font-semibold text-ink">
                              <input
                                type="checkbox"
                                checked={receiveForm.customerAcknowledged}
                                onChange={(event) =>
                                  setReceiveForm({ ...receiveForm, customerAcknowledged: event.target.checked })
                                }
                              />
                              Khách đã ký biên bản tiếp nhận
                            </label>
                          </Field>
                          <div className="sm:col-span-2">
                            <p className="mb-1.5 text-[11px] font-bold text-ink">
                              Checklist ngoại thất <span className="text-red-600">*</span>
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {EXTERIOR_PRESETS.map((preset) => {
                                const active = receiveForm.checklist.includes(preset);
                                return (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setReceiveForm((current) => ({
                                        ...current,
                                        checklist: active
                                          ? current.checklist.filter((entry) => entry !== preset)
                                          : [...current.checklist, preset],
                                      }))
                                    }
                                    className={cn(
                                      'rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors',
                                      active
                                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                                        : 'border-line text-muted hover:text-ink',
                                    )}
                                  >
                                    {preset}
                                  </button>
                                );
                              })}
                            </div>
                            <Field label="Mục khác" className="mt-2">
                              <Input
                                value={receiveForm.extraChecklist}
                                onChange={(event) =>
                                  setReceiveForm({ ...receiveForm, extraChecklist: event.target.value })
                                }
                                placeholder="Vết xước cản trước bên phải…"
                              />
                            </Field>
                            {receiveExtraEntries.length ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {receiveExtraEntries.map((entry) => (
                                  <Badge key={entry} tone="brand">
                                    {entry}
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                            <p
                              className={cn(
                                'mt-1.5 text-[10.5px] font-semibold',
                                receiveChecklist.length ? 'text-emerald-700' : 'text-amber-700',
                              )}
                            >
                              {receiveChecklist.length
                                ? `Đã chọn ${receiveChecklist.length} mục`
                                : 'Chọn ít nhất một mục checklist.'}
                            </p>
                          </div>
                          <Field label="Ghi chú nội thất" className="sm:col-span-2">
                            <Textarea
                              value={receiveForm.interiorNote}
                              onChange={(event) => setReceiveForm({ ...receiveForm, interiorNote: event.target.value })}
                            />
                          </Field>
                          <Field label="Hư hỏng phát hiện thêm" className="sm:col-span-2">
                            <Textarea
                              value={receiveForm.additionalDamageNote}
                              onChange={(event) =>
                                setReceiveForm({ ...receiveForm, additionalDamageNote: event.target.value })
                              }
                            />
                          </Field>
                          <div className="sm:col-span-2">
                            <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                              <input
                                type="checkbox"
                                checked={receiveForm.safetyWarningFlag}
                                onChange={(event) =>
                                  setReceiveForm({ ...receiveForm, safetyWarningFlag: event.target.checked })
                                }
                              />
                              Có cảnh báo an toàn (phanh, lốp, rò rỉ…)
                            </label>
                            {receiveForm.safetyWarningFlag ? (
                              <Field label="Ghi chú cảnh báo an toàn" required className="mt-2">
                                <Textarea
                                  value={receiveForm.safetyNote}
                                  onChange={(event) => setReceiveForm({ ...receiveForm, safetyNote: event.target.value })}
                                />
                              </Field>
                            ) : null}
                          </div>
                        </div>
                        {!canReceive ? (
                          <p className="text-[10.5px] font-semibold text-amber-700">
                            {missingVerifyReceptionItem
                              ? 'Chưa có hạng mục trên phiếu — xem hướng dẫn RECEPTION_ITEM_REQUIRED ở trên.'
                              : 'Thiếu thông tin bắt buộc để chốt tiếp nhận.'}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                          <Button disabled={!canReceive || receiveMutation.isPending} onClick={submitReceive}>
                            <CheckCircle2 size={14} />
                            {receiveMutation.isPending ? 'Đang chốt…' : 'Chốt tiếp nhận'}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => returnWaitingMutation.mutate()}
                            disabled={returnWaitingMutation.isPending}
                          >
                            <Undo2 size={14} /> Trả về chờ khoang
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11.5px] font-semibold leading-relaxed text-amber-800">
                          Phiếu đang chờ khoang. Bấm «Bắt đầu kiểm tra» ở trên, sau đó mới chốt tiếp nhận.
                        </div>
                        <div>
                          <Button
                            onClick={() => startCheckingMutation.mutate()}
                            disabled={startCheckingMutation.isPending}
                          >
                            <Play size={14} /> {startCheckingMutation.isPending ? 'Đang mở…' : 'Bắt đầu kiểm tra'}
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </Card>
              ) : null}

              {receptionStep === 3 ? (
                <Card>
                  <CardHead
                    title="Bàn giao xưởng"
                    action={
                      <Badge tone={handoverSheet || receptionReceived ? 'success' : 'neutral'}>
                        {handoverSheet ? 'Đã bàn giao' : receptionReceived ? 'Sẵn sàng' : 'Chưa thể bàn giao'}
                      </Badge>
                    }
                  />
                  <div className="grid gap-3 p-4">
                    {receptionReceived ? (
                      handoverSheet ? (
                        <>
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] leading-relaxed">
                            <p className="font-extrabold text-ink">
                              Đã mở Job Card {handoverSheet.jobCardNumber}
                              {inspectionPackage
                                ? ` · gói kiểm tra ${inspectionPackage.name}`
                                : isPackageReception
                                  ? ` · gói bảo dưỡng ${maintenancePackageItem?.name ?? maintenancePackageItem?.itemCode ?? ''}`
                                  : ''}
                            </p>
                            <p className="mt-0.5 text-ink-3">
                              Hẹn trả {promisedAtLabel(handoverSheet.promisedAt || handoffForm.promisedAt)}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button onClick={() => setHandoverSheetOpen(true)}>
                              <Printer size={14} /> Xem / in phiếu bàn giao
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => navigate(`/staff/service/job-cards/${handoverSheet.jobCardId}`)}
                            >
                              Vào Job Card {handoverSheet.jobCardNumber}
                            </Button>
                          </div>
                        </>
                      ) : (
                        <>
                          {inspectionPackage ? (
                            <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-[11px] leading-relaxed">
                              <p className="font-extrabold text-ink">
                                Gói kiểm tra: {inspectionPackage.name} ·{' '}
                                {formatVND(inspectionFee?.payable ?? inspectionPackage.price)}
                              </p>
                              <p className="mt-0.5 text-ink-3">
                                Hệ thống kiểm tra ({inspectionGroups.length}):{' '}
                                {inspectionGroups.map((group) => group.name).join(', ') || 'chưa chọn'}
                              </p>
                            </div>
                          ) : isPackageReception ? (
                            <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-[11px] leading-relaxed">
                              <p className="font-extrabold text-ink">
                                Gói bảo dưỡng: {maintenancePackageItem?.name ?? maintenancePackageItem?.itemCode}
                                {packageExtrasCount > 0
                                  ? ` · ${packageExtrasCount} hạng mục phát sinh ngoài gói`
                                  : ' · Không có phát sinh'}
                              </p>
                            </div>
                          ) : isVerifyReception ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] leading-relaxed">
                              <p className="font-extrabold text-ink">
                                {isRecallReception
                                  ? 'Triệu hồi · xác minh theo chiến dịch của hãng'
                                  : 'Bảo hành · xác minh theo hạn bảo hành/số km'}
                              </p>
                            </div>
                          ) : isGeneralRepairReception ? (
                            <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-[11px] leading-relaxed">
                              <p className="font-extrabold text-ink">Sửa chữa chung · kiểm tra trước rồi báo giá</p>
                              {!prediagReady ? (
                                <p className="mt-0.5 text-ink-3">Cần ghi chẩn đoán sơ bộ ở bước 2 trước khi bàn giao.</p>
                              ) : null}
                            </div>
                          ) : (
                            <>
                              <Field label="Hình thức khách chọn" required>
                                <Select
                                  value={handoffForm.requestMode}
                                  onChange={(event) => {
                                    const mode = event.target.value as RequestMode;
                                    const lane = deriveLane(receptionServiceType, mode);
                                    setHandoffForm((current) => ({
                                      ...current,
                                      requestMode: mode,
                                      needInspection: lane !== 'FAST_LANE',
                                    }));
                                  }}
                                >
                                  {REQUEST_MODE_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <p className="rounded-lg bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink-3">
                                {REQUEST_MODE_OPTIONS.find((option) => option.value === handoffForm.requestMode)?.hint}
                              </p>
                            </>
                          )}
                          {isVerifyReception ? (
                            <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
                              <p className="text-[10px] font-extrabold tracking-wide text-muted uppercase">
                                Nhánh chính sách
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2">
                                {(['WARRANTY', 'RECALL'] as VerifyBranch[]).map((branch) => {
                                  const active = verifyBranch === branch;
                                  return (
                                    <button
                                      key={branch}
                                      type="button"
                                      onClick={() =>
                                        setHandoffForm((current) => ({ ...current, verifyBranch: branch }))
                                      }
                                      className={cn(
                                        'rounded-xl border px-3 py-2 text-left text-[11.5px] transition-colors',
                                        active
                                          ? 'border-ink bg-white font-bold text-ink'
                                          : 'border-line bg-white text-ink-3 hover:border-ink/20',
                                      )}
                                    >
                                      <span className="flex items-center justify-between gap-2">
                                        {VERIFY_BRANCH_LABEL[branch]}
                                        {branch === 'WARRANTY' ? (
                                          <Badge tone={warrantyStateMeta.tone}>{warrantyStateMeta.label}</Badge>
                                        ) : (
                                          <Badge tone={recallCampaigns.length > 0 ? 'warn' : 'neutral'}>
                                            {recallCampaigns.length} chiến dịch
                                          </Badge>
                                        )}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                              {verifyBranch === 'RECALL' ? (
                                recallCampaigns.length === 0 ? (
                                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                                    {recallCheckQuery.isPending
                                      ? 'Đang tra chiến dịch triệu hồi theo VIN…'
                                      : 'VIN chưa thuộc chiến dịch triệu hồi nào đang mở. Kiểm tra lại tại trang Chiến dịch triệu hồi trước khi bàn giao.'}
                                  </p>
                                ) : (
                                  <>
                                    <Field
                                      label="Chiến dịch áp dụng"
                                      required
                                    >
                                      <Select
                                        value={handoffForm.recallCampaignId}
                                        onChange={(event) =>
                                          setHandoffForm((current) => ({
                                            ...current,
                                            recallCampaignId: event.target.value,
                                          }))
                                        }
                                      >
                                        {recallCampaigns.map((campaign) => (
                                          <option key={campaign.id} value={campaign.id}>
                                            {recallCampaignName(campaign)}
                                            {campaign.status === 'ACTIVE' ? ' · đang hiệu lực' : ''}
                                          </option>
                                        ))}
                                      </Select>
                                    </Field>
                                    {selectedRecallCampaign ? (
                                      <p className="rounded-lg bg-mist px-3 py-2 text-[10.5px] leading-relaxed text-ink-3">
                                        Biện pháp: {recallRemedyLabel(selectedRecallCampaign.remedyType)} · hạng mục{' '}
                                        {selectedRecallCampaign.defaultTaskName} · giờ công{' '}
                                        {recallLaborHours(selectedRecallCampaign)}h
                                        {selectedRecallCampaign.requiredPartCode
                                          ? ` · phụ tùng ${selectedRecallCampaign.requiredPartCode}`
                                          : ''}
                                        . Chi phí do hãng chi trả, khách không thanh toán.
                                      </p>
                                    ) : null}
                                    {recallVinsQuery.isPending ? (
                                      <p className="text-[10.5px] font-semibold text-muted">
                                        Đang đối chiếu VIN trong danh sách chiến dịch…
                                      </p>
                                    ) : recallVinsQuery.isError ? (
                                      <p className="rounded-lg bg-red-50 px-3 py-2 text-[10.5px] font-semibold text-red-700">
                                        Không đọc được danh sách VIN của chiến dịch — thử lại trước khi bàn giao.
                                      </p>
                                    ) : matchedRecallVin?.resolved ? (
                                      <p className="rounded-lg bg-red-50 px-3 py-2 text-[10.5px] font-semibold text-red-700">
                                        VIN đã hoàn tất chiến dịch triệu hồi này — hệ thống chặn tạo lại phiếu 0đ trùng.
                                      </p>
                                    ) : matchedRecallVin ? null : (
                                      <p className="rounded-lg bg-red-50 px-3 py-2 text-[10.5px] font-semibold text-red-700">
                                        VIN không thuộc danh sách xe của chiến dịch đã chọn.
                                      </p>
                                    )}
                                  </>
                                )
                              ) : verifyBranch === 'WARRANTY' ? (
                                <div className="rounded-lg border border-line px-3 py-2 text-[10.5px] leading-relaxed text-ink-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge tone={warrantyStateMeta.tone}>{warrantyStateMeta.label}</Badge>
                                    <span>
                                      Hạn bảo hành: <span className="font-bold text-ink">{warrantyPolicy.endDate ?? '—'}</span>
                                    </span>
                                    {warrantyPolicy.kmLimit != null ? (
                                      <span>
                                        Hạn mức: <span className="font-bold text-ink">{warrantyPolicy.kmLimit.toLocaleString('vi-VN')} km</span>
                                        {warrantyPolicy.kmRemaining != null
                                          ? ` · còn ${warrantyPolicy.kmRemaining.toLocaleString('vi-VN')} km`
                                          : ''}
                                      </span>
                                    ) : null}
                                  </div>
                                  {warrantyPolicy.reasons.length ? (
                                    <ul className="mt-1 list-disc pl-4">
                                      {warrantyPolicy.reasons.map((reason) => (
                                        <li key={reason}>{reason}</li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="mt-1">Xe còn trong hạn bảo hành — việc sửa theo lỗi bảo hành đi 0đ.</p>
                                  )}
                                  <p className="mt-1">
                                    {openWarrantyClaim
                                      ? `Dùng lại claim mở #${openWarrantyClaim.id} cho VIN này.`
                                      : 'Chưa có claim mở — hệ thống tạo claim bảo hành mới khi bàn giao.'}
                                  </p>
                                  {warrantyBlocked ? (
                                    <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                                      <p className="font-bold">
                                        Xe quá hạn bảo hành hoặc vượt số km — chặn tạo phiếu bảo hành 0đ. Chỉ tiếp tục
                                        khi quản lý duyệt ghi đè.
                                      </p>
                                      {canOverrideWarranty ? (
                                        <div className="mt-2 flex flex-col gap-1.5">
                                          <label className="flex items-center gap-2 font-semibold text-red-900">
                                            <input
                                              type="checkbox"
                                              checked={handoffForm.warrantyOverride}
                                              onChange={(event) =>
                                                setHandoffForm((current) => ({
                                                  ...current,
                                                  warrantyOverride: event.target.checked,
                                                  ...(event.target.checked
                                                    ? {}
                                                    : { warrantyOverrideReason: '' }),
                                                }))
                                              }
                                            />
                                            Quản lý duyệt ghi đè điều kiện bảo hành
                                          </label>
                                          {handoffForm.warrantyOverride ? (
                                            <Input
                                              value={handoffForm.warrantyOverrideReason}
                                              onChange={(event) =>
                                                setHandoffForm((current) => ({
                                                  ...current,
                                                  warrantyOverrideReason: event.target.value,
                                                }))
                                              }
                                              placeholder="Lý do quản lý duyệt ghi đè (bắt buộc)"
                                            />
                                          ) : null}
                                        </div>
                                      ) : (
                                        <p className="mt-1">
                                          Chỉ quản lý (MANAGER/GM/ADMIN/SERVICE_MANAGER) được duyệt ghi đè; tài khoản
                                          hiện tại không đủ quyền.
                                        </p>
                                      )}
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                              <label className="flex items-center gap-2 text-[11.5px] font-semibold text-ink">
                                <input
                                  type="checkbox"
                                  checked={handoffForm.customerPayExtras}
                                  onChange={(event) =>
                                    setHandoffForm((current) => ({
                                      ...current,
                                      customerPayExtras: event.target.checked,
                                    }))
                                  }
                                />
                                Có việc khách tự trả ngoài chính sách — chỉ báo giá & thu phần ngoài; việc bảo hành/triệu
                                hồi vẫn giữ 0đ
                              </label>
                              {handoffForm.customerPayExtras && (reception?.items.length ?? 0) === 0 ? (
                                <p className="text-[10.5px] font-semibold text-amber-700">
                                  Chưa có hạng mục khách trả trên phiếu — thêm ở bước 2 hoặc trên Job Card trước khi báo giá.
                                </p>
                              ) : null}
                              <p className="rounded-lg bg-mist px-3 py-2 text-[10.5px] leading-relaxed text-ink-3">
                                Chế độ thanh toán:{' '}
                                <span className="font-bold text-ink">
                                  {billingMode === 'MIXED'
                                    ? 'MIXED — bảo hành/triệu hồi 0đ + thu riêng phần khách trả'
                                    : billingMode === 'WARRANTY_ONLY'
                                      ? 'WARRANTY_ONLY — toàn bộ 0đ'
                                      : billingMode === 'RECALL_ONLY'
                                        ? 'RECALL_ONLY — toàn bộ 0đ'
                                        : 'CUSTOMER_PAY'}
                                </span>
                              </p>
                            </div>
                          ) : null}
                          <Field label="Hẹn trả khách" required>
                            <DatePicker
                              mode="datetime"
                              value={handoffForm.promisedAt}
                              onChange={(value) =>
                                setHandoffForm((current) => ({ ...current, promisedAt: value }))
                              }
                              ariaLabel="Hẹn trả khách"
                            />
                          </Field>
                          <Field label="Ghi chú bàn giao">
                            <Textarea
                              value={handoffForm.advisorNote}
                              onChange={(event) =>
                                setHandoffForm((current) => ({ ...current, advisorNote: event.target.value }))
                              }
                              placeholder="Chìa khóa, giấy tờ xe, không rửa xe, khách lấy gấp, chỉ định kiểm tra…"
                            />
                          </Field>
                          <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                            <input
                              type="checkbox"
                              checked={handoffForm.keyReceived}
                              onChange={(event) =>
                                setHandoffForm((current) => ({ ...current, keyReceived: event.target.checked }))
                              }
                            />
                            Đã nhận chìa khóa / giấy tờ xe
                          </label>
                          {!inspectionPackage && !isPackageReception && !isGeneralRepairReception && !isVerifyReception ? (
                            <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                              <input
                                type="checkbox"
                                checked={handoffForm.needInspection}
                                onChange={(event) =>
                                  setHandoffForm((current) => ({
                                    ...current,
                                    needInspection: event.target.checked,
                                  }))
                                }
                              />
                              Mở việc kiểm tra cho xưởng (làn kiểm tra trước khi báo giá)
                            </label>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              onClick={() => handoffMutation.mutate()}
                              disabled={
                                handoffMutation.isPending ||
                                !handoffForm.promisedAt ||
                                (isInspectionReception && !inspectionReady) ||
                                (isGeneralRepairReception && !prediagReady) ||
                                (isVerifyReception && !verifyReady)
                              }
                            >
                              <Wrench size={14} />{' '}
                              {handoffMutation.isPending ? 'Đang bàn giao…' : 'Mở Job Card & bàn giao'}
                            </Button>
                            {!handoffForm.promisedAt ? (
                              <span className="text-[10.5px] font-semibold text-amber-700">
                                Cần chốt giờ hẹn trả trước khi bàn giao.
                              </span>
                            ) : isGeneralRepairReception && !prediagReady ? (
                              <span className="text-[10.5px] font-semibold text-amber-700">
                                Cần ghi chẩn đoán sơ bộ ở bước 2 trước khi bàn giao.
                              </span>
                            ) : isVerifyReception && !verifyReady ? (
                              <span className="text-[10.5px] font-semibold text-amber-700">
                                {!verifyBranch
                                  ? 'Chọn nhánh bảo hành hoặc triệu hồi trước khi bàn giao.'
                                  : verifyBranch === 'RECALL'
                                    ? recallVinsQuery.isPending
                                      ? 'Đang đối chiếu VIN trong chiến dịch triệu hồi…'
                                      : matchedRecallVin?.resolved
                                        ? 'VIN đã hoàn tất chiến dịch triệu hồi này — không tạo phiếu 0đ trùng.'
                                        : 'Chọn chiến dịch triệu hồi chứa VIN hợp lệ trước khi bàn giao.'
                                    : warrantyPolicy.state !== 'ACTIVE'
                                      ? canOverrideWarranty
                                        ? 'Xe không đủ điều kiện bảo hành — quản lý cần đánh dấu duyệt ghi đè và ghi lý do trước khi bàn giao.'
                                        : 'Xe quá hạn bảo hành hoặc vượt số km — chặn tạo phiếu 0đ; cần quản lý duyệt ghi đè.'
                                      : 'Bổ sung hạn bảo hành cho hồ sơ xe trước khi bàn giao.'}
                              </span>
                            ) : null}
                            {isInspectionReception && !inspectionReady ? (
                              <span className="text-[10.5px] font-semibold text-amber-700">
                                {inspectionPackage
                                  ? `Chọn tối thiểu ${inspectionPackage.minSystems} hệ thống cần kiểm tra ở bước 2.`
                                  : 'Chọn gói kiểm tra ở bước 2 trước khi bàn giao.'}
                              </span>
                            ) : null}
                          </div>
                        </>
                      )
                    ) : (
                      <>
                        <div className="rounded-xl border border-line bg-mist/50 p-3 text-[11.5px] leading-relaxed text-ink-3">
                          Cần chốt tiếp nhận (bước 3) trước khi bàn giao xưởng.
                        </div>
                        <div>
                          <Button variant="outline" onClick={() => setReceptionStep(2)}>
                            <ArrowLeft size={14} /> Về bước chốt tiếp nhận
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </Card>
              ) : null}

              {receptionStep === 1 && isGeneralRepairReception ? (
                <Card>
                  <CardHead
                    title="Chẩn đoán sơ bộ (sửa chữa chung)"
                    action={
                      <Badge tone={prediagReady ? 'success' : 'warn'}>
                        {prediagReady ? 'Đã ghi' : 'Chưa đủ'}
                      </Badge>
                    }
                  />
                  <div className="grid gap-3 p-4">
                    <Field label="Triệu chứng khách khai" required>
                      <Textarea
                        value={prediag.symptoms}
                        onChange={(event) => setPrediag((current) => ({ ...current, symptoms: event.target.value }))}
                        placeholder="Ví dụ: tiếng gõ ở gầm trước khi qua đường xấu, xuất hiện khoảng 2 tuần nay."
                      />
                    </Field>
                    <div>
                      <p className="text-[11px] font-bold text-ink">Hạng mục cần KTV kiểm tra</p>
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                        {PREDIAG_CHECKS.map((check) => {
                          const checked = prediag.checks.includes(check);
                          return (
                            <label
                              key={check}
                              className={cn(
                                'flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px]',
                                checked ? 'border-ink bg-white font-bold text-ink' : 'border-line bg-white text-ink-3',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(event) =>
                                  setPrediag((current) => ({
                                    ...current,
                                    checks: event.target.checked
                                      ? [...current.checks, check]
                                      : current.checks.filter((entry) => entry !== check),
                                  }))
                                }
                              />
                              {check}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <Field label="Đánh giá sơ bộ của cố vấn">
                      <Textarea
                        value={prediag.findings}
                        onChange={(event) => setPrediag((current) => ({ ...current, findings: event.target.value }))}
                        placeholder="Ví dụ: nghi cao su cân bằng hoặc rô-tuyn; kiểm tra thêm bạc đạn khi nâng gầm."
                      />
                    </Field>
                  </div>
                </Card>
              ) : null}

              {receptionStep === 1 ? (
              <div id="reception-items" className="scroll-mt-4">
              <Card>
                <CardHead
                  title={
                    isInspectionReception
                      ? 'Hạng mục lẻ ngoài gói'
                      : isPackageReception
                        ? 'Hạng mục phát sinh ngoài gói'
                        : isVerifyReception
                          ? 'Hạng mục khách tự trả ngoài chính sách'
                          : 'Hạng mục yêu cầu'
                  }
                  sub={
                    isInspectionReception
                      ? 'Chỉ ghi việc làm thêm ngoài gói.'
                      : isPackageReception
                        ? 'Chỉ ghi việc phát sinh ngoài gói.'
                        : isVerifyReception
                          ? 'Chỉ ghi hạng mục khách tự trả ngoài chính sách.'
                          : 'Việc khách yêu cầu tại quầy.'
                  }
                />
                <div className="p-4">
                  {isPackageReception ? (
                    <div className="mb-3 rounded-xl border border-brand-200 bg-brand-50/50 px-3 py-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-ink">
                          Trong gói: {maintenancePackageItem?.name ?? maintenancePackageItem?.itemCode}
                        </span>
                        <Badge tone="success">Đã duyệt theo gói</Badge>
                      </div>
                      <p className="mt-1 text-[10.5px] text-muted">
                        Gói khách chọn khi đặt lịch — xưởng thực hiện đúng phạm vi gói, không chờ khách duyệt lại. Chỉ
                        hạng mục phát sinh ngoài gói mới cần khách quyết.
                      </p>
                      {packageDetail ? (
                        <div className="mt-1.5 border-t border-brand-200/60 pt-1.5">
                          {(packageDetail.operations ?? []).length > 0 ? (
                            <ul className="grid gap-0.5 text-[10.5px] text-ink-2 sm:grid-cols-2">
                              {(packageDetail.operations ?? []).map((operation) => (
                                <li key={operation.id}>
                                  • {operation.name}
                                  {operation.standardLaborHours ? (
                                    <span className="text-muted"> · {operation.standardLaborHours}h</span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          ) : parseRecommendedItems(packageDetail.recommendedItems).length > 0 ? (
                            <p className="text-[10.5px] text-ink-2">
                              {parseRecommendedItems(packageDetail.recommendedItems).join(' · ')}
                            </p>
                          ) : (
                            <p className="text-[10.5px] text-muted">
                              Gói chưa gắn thao tác chi tiết trong danh mục bảo dưỡng.
                            </p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {isInspectionReception && inspectionPackage ? (
                    <div className="mb-3 rounded-xl border border-brand-200 bg-brand-50/50 px-3 py-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-ink">
                          Trong gói {inspectionPackage.name}:{' '}
                          {inspectionGroups.map((group) => group.name).join(', ') || '—'}
                        </span>
                        <Badge tone="success">Đã duyệt theo gói</Badge>
                      </div>
                      <p className="mt-1 text-[10.5px] text-muted">
                        Xưởng tự sinh việc kiểm tra này khi bàn giao và thu theo phí gói; khách không phải duyệt lại.
                      </p>
                    </div>
                  ) : null}
                  {visibleItems.length === 0 ? (
                    <p className="rounded-xl bg-mist px-4 py-6 text-center text-[11.5px] text-muted">
                      {isInspectionReception
                        ? 'Không có hạng mục lẻ. Hạng mục trong gói không cần thêm ở đây.'
                        : isPackageReception
                          ? 'Không có hạng mục phát sinh ngoài gói. Gói bảo dưỡng chạy đúng phạm vi khách đã chọn.'
                          : isVerifyReception
                            ? 'Chưa có hạng mục khách tự trả. BE yêu cầu ít nhất một hạng mục không bị hủy trước khi chốt tiếp nhận — thêm hạng mục bên dưới nếu khách có việc riêng; việc 0đ theo chính sách được tạo sau khi bàn giao.'
                            : 'Chưa có hạng mục. Thêm bên dưới hoặc tạo từ gói/thao tác khi đặt lịch.'}
                    </p>
                  ) : (
                    <ul className="grid gap-2">
                      {visibleItems.map((item) => {
                        // Phiếu chỉ kiểm tra / gói bảo dưỡng: mục lẻ là việc khách yêu cầu ngoài gói —
                        // trạng thái quan trọng là khách đã duyệt hay chưa, không phải tiến độ chẩn đoán.
                        if (isInspectionReception || isPackageReception) {
                          const needsApproval =
                            item.approvalStatus === 'PENDING_APPROVAL' &&
                            (isPackageReception || CUSTOMER_APPROVAL_TYPES.has(item.itemType));
                          const approval =
                            item.itemType === 'OUT_OF_SCOPE'
                              ? { label: 'Ngoài phạm vi', tone: 'neutral' as Tone }
                              : needsApproval
                                ? { label: 'Chờ khách duyệt', tone: 'warn' as Tone }
                                : item.approvalStatus === 'PENDING_APPROVAL' &&
                                    !CUSTOMER_APPROVAL_TYPES.has(item.itemType)
                                  ? { label: 'Không cần duyệt', tone: 'neutral' as Tone }
                                  : APPROVAL_LABEL[item.approvalStatus] ?? {
                                      label: item.approvalStatus,
                                      tone: 'neutral' as Tone,
                                    };
                          const statusNote = needsApproval
                            ? 'Đã gửi khách duyệt trên cổng khách hàng. Xưởng chỉ thực hiện sau khi khách đồng ý; giá chốt khi lập báo giá Job Card.'
                            : item.approvalStatus === 'ACCEPTED'
                              ? `Khách đã đồng ý${item.approvedAt ? ` lúc ${formatDateTime(item.approvedAt)}` : ''}. Đưa việc này vào báo giá khi lập Job Card.`
                              : item.approvalStatus === 'REJECTED'
                                ? `Khách từ chối${item.approvalReason ? `: ${item.approvalReason}` : ''}. Không thực hiện.`
                                : item.approvalStatus === 'CANCELLED'
                                  ? 'Mục đã huỷ.'
                                  : 'Xưởng ghi nhận nội bộ, không phát sinh phí cần khách duyệt lại.';
                          return (
                            <li key={item.id} className="rounded-xl border border-line p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[12px] font-extrabold text-ink">
                                    {item.name ?? item.itemCode ?? 'Hạng mục'}
                                    <span className="ml-1.5 text-[10px] font-semibold text-muted uppercase">
                                      {ITEM_TYPE_LABEL[item.itemType] ?? item.itemType}
                                    </span>
                                  </p>
                                  {item.itemCode && item.name ? (
                                    <p className="font-mono text-[10px] text-muted">{item.itemCode}</p>
                                  ) : null}
                                  {item.description ? (
                                    <p className="mt-1 text-[11px] text-ink-3">{item.description}</p>
                                  ) : null}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <Badge tone={approval.tone}>{approval.label}</Badge>
                                  {(reception.status === 'CHECKING' ||
                                    reception.status === 'WAITING') &&
                                  item.approvalStatus !== 'CANCELLED' ? (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        setCancelItemReason('');
                                        cancelItemMutation.reset();
                                        setCancelItemTarget(item);
                                      }}
                                    >
                                      <XCircle size={12} /> Huỷ
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                              <p className="mt-2 rounded-lg bg-mist/60 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ink-3">
                                {statusNote}
                              </p>
                            </li>
                          );
                        }
                        const draft = draftOf(item);
                        // BE tự đánh REJECTED cho hạng mục OUT_OF_SCOPE ngay khi tạo (không phải khách từ chối).
                        // PENDING_APPROVAL là mặc định BE gán cho mọi hạng mục nhưng chưa có màn khách duyệt
                        // nên không hiển thị để tránh hiểu nhầm là đang chờ thao tác.
                        const approval =
                          item.itemType === 'OUT_OF_SCOPE'
                            ? { label: 'Ngoài phạm vi', tone: 'neutral' as Tone }
                            : item.approvalStatus === 'PENDING_APPROVAL' &&
                                !CUSTOMER_APPROVAL_TYPES.has(item.itemType)
                              ? { label: 'Không cần duyệt', tone: 'neutral' as Tone }
                              : APPROVAL_LABEL[item.approvalStatus] ?? {
                                  label: item.approvalStatus,
                                  tone: 'neutral' as Tone,
                                };
                        // BE gán PENDING_APPROVAL cho mọi hạng mục mới, kể cả chẩn đoán.
                        // Chỉ việc có phí phát sinh (sửa chữa/phụ tùng/thao tác) mới cần khách duyệt;
                        // mục chẩn đoán trong gói hiển thị neutral để không hiểu nhầm là đang chờ khách.
                        const showApproval =
                          item.itemType === 'OUT_OF_SCOPE' ||
                          item.approvalStatus !== 'PENDING_APPROVAL' ||
                          isInspectionReception;
                        const lockDiagnosis =
                          reception.status !== 'CHECKING' && reception.status !== 'RECEIVED';
                        return (
                          <li key={item.id} className="rounded-xl border border-line p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[12px] font-extrabold text-ink">
                                  {item.name ?? item.itemCode ?? 'Hạng mục'}
                                  <span className="ml-1.5 text-[10px] font-semibold text-muted uppercase">
                                    {ITEM_TYPE_LABEL[item.itemType] ?? item.itemType}
                                  </span>
                                </p>
                                {item.itemCode ? (
                                  <p className="font-mono text-[10px] text-muted">{item.itemCode}</p>
                                ) : null}
                                {item.description ? (
                                  <p className="mt-1 text-[11px] text-ink-3">{item.description}</p>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {showApproval ? <Badge tone={approval.tone}>{approval.label}</Badge> : null}
                                {(reception.status === 'CHECKING' ||
                                  reception.status === 'WAITING') &&
                                item.approvalStatus !== 'CANCELLED' ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setCancelItemReason('');
                                      cancelItemMutation.reset();
                                      setCancelItemTarget(item);
                                    }}
                                  >
                                    <XCircle size={12} /> Huỷ
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                            <div className="mt-2 grid gap-2 sm:grid-cols-[160px_1fr_auto] sm:items-end">
                              <Field label="Trạng thái chẩn đoán">
                                <Select
                                  value={draft.status}
                                  disabled={lockDiagnosis}
                                  onChange={(event) =>
                                    setDraft(item.id, {
                                      status: event.target.value as StaffReceptionDiagnosisStatus,
                                    })
                                  }
                                >
                                  {DIAGNOSIS_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <Field label="Ghi chú chẩn đoán">
                                <Input
                                  value={draft.note}
                                  disabled={lockDiagnosis}
                                  onChange={(event) => setDraft(item.id, { note: event.target.value })}
                                  placeholder="Kết quả kiểm tra…"
                                />
                              </Field>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={
                                  lockDiagnosis ||
                                  (draft.status === item.diagnosisStatus && draft.note === (item.diagnosisNote ?? '')) ||
                                  diagnosisMutation.isPending
                                }
                                onClick={() =>
                                  diagnosisMutation.mutate({
                                    itemId: item.id,
                                    status: draft.status,
                                    note: draft.note.trim() || undefined,
                                  })
                                }
                              >
                                Lưu
                              </Button>
                            </div>
                            {item.approvalReason && item.itemType !== 'OUT_OF_SCOPE' ? (
                              <p className="mt-1.5 text-[10.5px] text-muted">Lý do duyệt: {item.approvalReason}</p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {actionError ? (
                    <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                      {actionError}
                    </p>
                  ) : null}

                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    isInspectionReception || isPackageReception ? (
                      <div className="mt-3 rounded-xl border border-dashed border-line p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11.5px] font-extrabold text-ink">
                            {isInspectionReception ? 'Ghi việc khách yêu cầu ngoài gói' : 'Ghi việc phát sinh ngoài gói'}
                          </p>
                          <Badge tone="warn">Gửi khách duyệt sau khi thêm</Badge>
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                          {isInspectionReception
                            ? 'Việc có phí phát sinh ngoài gói kiểm tra. Thêm xong hạng mục ở trạng thái «Chờ khách duyệt» trên cổng khách hàng; xưởng chỉ làm khi khách đồng ý.'
                            : 'Việc có phí phát sinh ngoài gói bảo dưỡng. Thêm xong hạng mục ở trạng thái «Chờ khách duyệt» trên cổng khách hàng; phần trong gói vẫn chạy bình thường.'}
                        </p>
                        <div className="mt-2.5 grid gap-2.5">
                          <div>
                            <span className="mb-1.5 flex items-center gap-1 text-[11.5px] font-bold text-ink">
                              Loại việc <span className="text-red-500">*</span>
                            </span>
                            <div className="grid gap-1.5 sm:grid-cols-3">
                              {(isPackageReception ? PACKAGE_RECEPTION_ADDON_TYPES : ADDON_ITEM_TYPES).map((option) => {
                                const active = itemForm.itemType === option.value;
                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setItemForm({ ...itemForm, itemType: option.value })}
                                    className={cn(
                                      'rounded-xl border px-2.5 py-2 text-left text-[11px] transition',
                                      active
                                        ? 'border-ink bg-white font-bold text-ink'
                                        : 'border-line bg-white text-ink-3 hover:border-ink/40',
                                    )}
                                  >
                                    {option.label}
                                    <span className="mt-0.5 block text-[10px] font-normal text-muted">
                                      {ADDON_TYPE_HINT[option.value]}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div>
                            <Field label="Việc cần làm" required={!addonNeedsCatalogCode}>
                              <Input
                                value={itemForm.name}
                                onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })}
                                placeholder="VD: Thay má phanh trước"
                              />
                            </Field>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {ADDON_NAME_SUGGESTIONS.map((suggestion) => (
                                <button
                                  key={suggestion}
                                  type="button"
                                  onClick={() => setItemForm({ ...itemForm, name: suggestion })}
                                  className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] text-ink-3 hover:border-ink/40 hover:text-ink"
                                >
                                  {suggestion}
                                </button>
                              ))}
                            </div>
                          </div>
                          <Field label="Chi tiết để khách duyệt" required={!addonNeedsCatalogCode}>
                            <Input
                              value={itemForm.description}
                              onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })}
                              placeholder="VD: má phanh trước mòn còn 2mm, kêu khi phanh; khách yêu cầu thay"
                            />
                          </Field>
                          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                            <Field label={addonNeedsCatalogCode ? 'Mã gói / mã thao tác (bắt buộc)' : 'Mã nội bộ (không bắt buộc)'}>
                              <Input
                                value={itemForm.itemCode}
                                onChange={(event) => setItemForm({ ...itemForm, itemCode: event.target.value })}
                                className="font-mono"
                                placeholder={addonNeedsCatalogCode ? 'VD: OP-OIL-CHANGE / GÓI-M1' : 'VD: BRK-PAD-F'}
                              />
                            </Field>
                            <Button
                              size="sm"
                              disabled={
                                (addonNeedsCatalogCode
                                  ? itemForm.itemCode.trim().length < 2
                                  : itemForm.name.trim().length < 2 || itemForm.description.trim().length < 2) ||
                                addItemMutation.isPending
                              }
                              onClick={() =>
                                addItemMutation.mutate({
                                  ...itemForm,
                                  itemCode: itemForm.itemCode.trim(),
                                  name: itemForm.name.trim(),
                                  description: itemForm.description.trim(),
                                })
                              }
                            >
                              <Send size={13} />
                              {addItemMutation.isPending ? 'Đang gửi…' : 'Thêm & gửi khách duyệt'}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 rounded-xl border border-dashed border-line p-3">
                        <p className="text-[11px] font-extrabold text-ink">Thêm hạng mục</p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <Field label="Loại">
                            <Select
                              value={itemForm.itemType}
                              onChange={(event) =>
                                setItemForm({ ...itemForm, itemType: event.target.value as StaffReceptionItemType })
                              }
                            >
                              {ITEM_TYPES.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Mã (tuỳ chọn)">
                            <Input
                              value={itemForm.itemCode}
                              onChange={(event) => setItemForm({ ...itemForm, itemCode: event.target.value })}
                              className="font-mono"
                            />
                          </Field>
                          <Field label="Tên hạng mục">
                            <Input
                              value={itemForm.name}
                              onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })}
                              placeholder="Thay má phanh trước…"
                            />
                          </Field>
                          <Field label="Mô tả">
                            <Input
                              value={itemForm.description}
                              onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })}
                            />
                          </Field>
                        </div>
                        <div className="mt-2 flex justify-end">
                          <Button
                            size="sm"
                            disabled={
                              (itemForm.name.trim().length < 2 && itemForm.itemCode.trim().length < 2) ||
                              addItemMutation.isPending
                            }
                            onClick={() =>
                              addItemMutation.mutate({
                                ...itemForm,
                                itemCode: itemForm.itemCode.trim(),
                                name: itemForm.name.trim(),
                                description: itemForm.description.trim(),
                              })
                            }
                          >
                            <Plus size={13} /> {addItemMutation.isPending ? 'Đang thêm…' : 'Thêm hạng mục'}
                          </Button>
                        </div>
                      </div>
                    )
                  ) : reception.status === 'RECEIVED' ? (
                    <p className="mt-3 rounded-xl bg-mist px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
                      Phiếu đã chốt tiếp nhận nên hệ thống khoá thêm/huỷ hạng mục. Việc phát sinh sau bước này bổ
                      sung ở Job Card bằng báo giá bổ sung để khách duyệt.
                    </p>
                  ) : null}
                </div>
              </Card>
              </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-4">
              {receptionStep === 0 ? (
              <div id="reception-photos" className="scroll-mt-4">
              <Card>
                <CardHead title="Ảnh hiện trạng" sub={`${reception.photos.length}/10 ảnh · JPEG/PNG ≤5 MB`} />
                <div className="p-4">
                  {reception.photos.length ? (
                    <div className="grid grid-cols-3 gap-2">
                      {reception.photos.map((photo) => (
                        <a
                          key={photo.id}
                          href={photo.photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block aspect-square overflow-hidden rounded-xl border border-line bg-mist"
                        >
                          <img
                            src={photo.photoUrl}
                            alt="Ảnh hiện trạng"
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl bg-mist px-4 py-6 text-center text-[11.5px] text-muted">
                      Chưa có ảnh hiện trạng.
                    </p>
                  )}
                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    <div className="mt-3 grid gap-2">
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => onPickPhotos(event.target.files)}
                        className="text-[11px] file:mr-2 file:rounded-full file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-[11px] file:font-bold file:text-ink"
                      />
                      {photoFiles.length ? (
                        <p className="text-[10.5px] text-muted">Đã chọn {photoFiles.length} ảnh.</p>
                      ) : null}
                      {photoError ? (
                        <p className="text-[10.5px] font-semibold text-red-600">{photoError}</p>
                      ) : null}
                      <Button
                        size="sm"
                        disabled={photoFiles.length === 0 || photoMutation.isPending}
                        onClick={() => photoMutation.mutate(photoFiles)}
                      >
                        <ImagePlus size={13} /> {photoMutation.isPending ? 'Đang tải…' : 'Tải ảnh lên'}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Card>
              </div>
              ) : null}

              {receptionStep === 2 ? (
              <Card>
                <CardHead title="Lịch sử phiếu" />
                <div className="p-4">
                  {historyQuery.isPending ? (
                    <p className="text-[11.5px] text-muted">Đang tải…</p>
                  ) : historyQuery.isError ? (
                    <p className="text-[11.5px] text-red-600">Không tải được lịch sử.</p>
                  ) : (historyQuery.data ?? []).length === 0 ? (
                    <p className="text-[11.5px] text-muted">Chưa có bản ghi.</p>
                  ) : (
                    <ul className="grid gap-2.5">
                      {(historyQuery.data ?? []).map((entry) => {
                        const transition = receptionHistoryTransition(entry);
                        const role = receptionRoleLabel(entry.actorRole);
                        const reason = receptionHistoryReason(entry);
                        const meta = [transition, role].filter(Boolean).join(' · ');
                        return (
                          <li key={entry.id}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1 text-[11.5px] font-bold text-ink">
                                <History size={11} className="text-muted" />
                                {receptionEventLabel(entry.eventType)}
                              </span>
                              <span className="text-[10.5px] text-muted">{formatDateTime(entry.changedAt)}</span>
                            </div>
                            {meta ? <p className="text-[10.5px] text-muted">{meta}</p> : null}
                            {reason ? (
                              <p className="text-[10.5px] text-muted">
                                {reason.label}: {reason.text}
                              </p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </Card>
              ) : null}

            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              disabled={receptionStep === 0}
              onClick={() => setReceptionStep((step) => Math.max(0, step - 1))}
            >
              <ArrowLeft size={14} /> Quay lại
            </Button>
            <p className="text-[11px] font-semibold text-muted">Bước {receptionStep + 1}/4</p>
            <Button disabled={receptionStep === 3} onClick={() => setReceptionStep((step) => Math.min(3, step + 1))}>
              Tiếp tục <ArrowRight size={14} />
            </Button>
          </div>
          </>
          )}
        </>
      ) : null}

      <Modal
        open={Boolean(checkInTarget)}
        onClose={() => setCheckInTarget(null)}
        title="Check-in lịch hẹn"
        footer={
          <>
            <Button variant="outline" onClick={() => setCheckInTarget(null)}>
              Đóng
            </Button>
            <Button
              disabled={
                checkInMutation.isPending ||
                (checkInTarget?.status === 'PENDING_CONFIRMATION' && !checkInNote.trim())
              }
              onClick={() =>
                checkInTarget &&
                checkInMutation.mutate({
                  appointmentId: checkInTarget.appointmentId,
                  ...(checkInNote.trim() ? { note: checkInNote.trim() } : {}),
                })
              }
            >
              <ClipboardCheck size={14} /> {checkInMutation.isPending ? 'Đang tạo phiếu…' : 'Tạo phiếu tiếp nhận'}
            </Button>
          </>
        }
      >
        {checkInTarget ? (
          <>
            <p className="text-[12px] text-ink-3">
              Lịch <span className="font-semibold">{checkInTarget.code ?? checkInTarget.appointmentId.slice(0, 8)}</span>{' '}
              · VIN <span className="font-mono">{checkInTarget.vin}</span>
              {checkInTarget.scheduledTime ? ` · ${formatDateTime(checkInTarget.scheduledTime)}` : ''}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Trạng thái: {APPOINTMENT_STATUS_LABEL[checkInTarget.status] ?? checkInTarget.status}
            </p>
            <Field
              label="Ghi chú check-in"
              required={checkInTarget.status === 'PENDING_CONFIRMATION'}
              className="mt-3"
              hint={
                checkInTarget.status === 'PENDING_CONFIRMATION' ? 'Bắt buộc với lịch chưa xác nhận.' : undefined
              }
            >
              <Textarea
                value={checkInNote}
                onChange={(event) => setCheckInNote(event.target.value)}
                placeholder="Khách đến sớm, đã xác nhận qua điện thoại…"
              />
            </Field>
          </>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(cancelItemTarget)}
        onClose={() => setCancelItemTarget(null)}
        title="Huỷ hạng mục"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelItemTarget(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={!cancelItemReason.trim() || cancelItemMutation.isPending}
              onClick={() =>
                cancelItemTarget &&
                cancelItemMutation.mutate({ itemId: cancelItemTarget.id, reason: cancelItemReason.trim() })
              }
            >
              <XCircle size={14} /> {cancelItemMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Huỷ hạng mục{' '}
          <span className="font-semibold">
            {cancelItemTarget?.name ?? cancelItemTarget?.itemCode ?? cancelItemTarget?.id.slice(0, 8)}
          </span>
          ? Hạng mục đã huỷ không thể khôi phục.
        </p>
        <Field label="Lý do" required className="mt-3">
          <Textarea
            value={cancelItemReason}
            onChange={(event) => setCancelItemReason(event.target.value)}
            placeholder="Khách không đồng ý, trùng hạng mục khác…"
          />
        </Field>
      </Modal>

      <Modal
        open={cancelReceptionOpen}
        onClose={() => setCancelReceptionOpen(false)}
        title="Huỷ phiếu tiếp nhận"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelReceptionOpen(false)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={!cancelReceptionReason.trim() || cancelReceptionMutation.isPending}
              onClick={() => cancelReceptionMutation.mutate(cancelReceptionReason.trim())}
            >
              <XCircle size={14} /> {cancelReceptionMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Phiếu <span className="font-semibold">{reception?.receptionCode}</span> sẽ chuyển Đã huỷ và mọi hạng mục
          chưa huỷ cũng bị huỷ theo. Dùng khi khách không đồng ý ký nhận hoặc không thể tiếp nhận xe.
        </p>
        <Field label="Lý do" required className="mt-3">
          <Textarea
            value={cancelReceptionReason}
            onChange={(event) => setCancelReceptionReason(event.target.value)}
            placeholder="Khách không đồng ý biên bản, xe không đúng hồ sơ…"
          />
        </Field>
      </Modal>

      <Modal
        open={vehicleOpen}
        onClose={() => setVehicleOpen(false)}
        title="Cập nhật hồ sơ xe"
        footer={
          <>
            <Button variant="outline" onClick={() => setVehicleOpen(false)}>
              Đóng
            </Button>
            <Button disabled={!canSubmitVehicle || vehicleMutation.isPending} onClick={submitVehicle}>
              {vehicleMutation.isPending ? 'Đang lưu…' : 'Lưu hồ sơ'}
            </Button>
          </>
        }
      >
        {vehicleProfileQuery.isPending ? (
          <p className="text-[12px] text-muted">Đang tải hồ sơ xe…</p>
        ) : vehicleProfileQuery.isError ? (
          <p className="text-[12px] font-semibold text-red-600">
            {describeWorkshopError(vehicleProfileQuery.error, 'Không tải được hồ sơ xe.')}
          </p>
        ) : null}
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field label="Biển số" required>
            <Input
              value={vehicleForm.licensePlate}
              onChange={(event) => setVehicleForm({ ...vehicleForm, licensePlate: event.target.value.toUpperCase() })}
            />
          </Field>
          <Field label="Hãng">
            <Input
              value={vehicleForm.brand}
              onChange={(event) => setVehicleForm({ ...vehicleForm, brand: event.target.value })}
            />
          </Field>
          <Field label="Dòng xe">
            <Input
              value={vehicleForm.model}
              onChange={(event) => setVehicleForm({ ...vehicleForm, model: event.target.value })}
            />
          </Field>
          <Field label="Phiên bản">
            <Input
              value={vehicleForm.variant}
              onChange={(event) => setVehicleForm({ ...vehicleForm, variant: event.target.value })}
            />
          </Field>
          <Field label="Màu">
            <Input
              value={vehicleForm.color}
              onChange={(event) => setVehicleForm({ ...vehicleForm, color: event.target.value })}
            />
          </Field>
          <Field label="Mã model">
            <Input
              value={vehicleForm.modelCode}
              onChange={(event) => setVehicleForm({ ...vehicleForm, modelCode: event.target.value })}
              className="font-mono"
            />
          </Field>
          <Field label="Năm sản xuất">
            <Input
              value={vehicleForm.productionYear}
              onChange={(event) => setVehicleForm({ ...vehicleForm, productionYear: event.target.value })}
              inputMode="numeric"
            />
          </Field>
          <Field label="Số km hiện tại">
            <Input
              value={vehicleForm.currentMileage}
              onChange={(event) => setVehicleForm({ ...vehicleForm, currentMileage: event.target.value })}
              inputMode="numeric"
            />
          </Field>
          <Field label="Tên khách">
            <Input
              value={vehicleForm.customerName}
              onChange={(event) => setVehicleForm({ ...vehicleForm, customerName: event.target.value })}
            />
          </Field>
          <Field label="Số điện thoại">
            <Input
              value={vehicleForm.customerPhone}
              onChange={(event) => setVehicleForm({ ...vehicleForm, customerPhone: event.target.value })}
            />
          </Field>
        </div>
      </Modal>

      {handoverSheet && handoverSheetOpen ? (
        <div className="handover-overlay fixed inset-0 z-[90] flex flex-col bg-ink/50 p-3 backdrop-blur-[2px]">
          <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <p className="text-[14px] font-extrabold text-ink">
                  Phiếu bàn giao xưởng · {handoverSheet.jobCardNumber}
                </p>
                <p className="text-[10.5px] text-muted">
                  Bản tổng hợp chốt tại thời điểm bàn giao — in hoặc lưu PDF kèm hồ sơ giấy.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setHandoverSheetOpen(false)}>
                  Đóng
                </Button>
                <Button variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer size={13} /> In phiếu
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate(`/staff/service/job-cards/${handoverSheet.jobCardId}`)}
                >
                  Vào Job Card <ArrowRight size={13} />
                </Button>
              </div>
            </div>
            <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto bg-mist/40 p-3 sm:p-5">
              <div className="mx-auto w-full max-w-[760px] border border-line bg-white p-5 shadow-sm sm:p-7">
                <HandoverSheetDoc sheet={handoverSheet} />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {handoverSheet
        ? createPortal(
            <>
              <style>{`
                .handover-print { display: none; }
                @media print {
                  #root { display: none !important; }
                  .handover-overlay { display: none !important; }
                  .handover-print { display: block !important; background: #fff; color: #0a0c10; }
                  @page { size: A4; margin: 12mm; }
                  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
                }
              `}</style>
              <div className="handover-print">
                <HandoverSheetDoc sheet={handoverSheet} />
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
