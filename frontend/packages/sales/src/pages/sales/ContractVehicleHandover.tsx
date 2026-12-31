import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal, flushSync } from 'react-dom';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, Modal } from '@mekong/ui';
import { SalesApiError } from '../../features/sales/services/sales-api';
import { getCustomer } from '../../features/sales/services/customers';
import type { SalesContract } from '../../features/sales/services/contracts';
import type { VinInventoryItem } from '../../features/sales/services/vin-reservations';
import { contractPrintDraftKey, readContractPrintDraft } from '../../features/sales/lib/contract-print-draft';
import { HandoverLegalPrintSheet, readHandoverPrintDraft, type HandoverPrintDraft } from './HandoverLegalPrintSheet';
import { HandoverPrintFields } from './HandoverPrintFields';
import { HandoverCheckTable, HandoverSignatures, HandoverVehicleTable, type HandoverCheckRow } from './HandoverRecordTables';
import {
  handoverGateReasons,
  listContractAccessoryInstallations,
  selectEffectiveAccessory,
} from '../../features/sales/services/pre-delivery-accessories';
import {
  describeHandoverError,
  downloadHandoverSignedDocument,
  handoverSignedDocumentFileError,
  uploadHandoverSignedDocument,
  type HandoverChecklistResult,
  type HandoverResponse,
  type UpdateHandoverRequest,
} from '../../features/sales/services/vehicle-handovers';
import {
  useCompleteVehicleHandover,
  useCreateVehicleHandover,
  useUpdateVehicleHandover,
  useVehicleHandover,
  useVehicleHandoverByContract,
  vehicleHandoversRootKey,
  vehicleHandoverByContractKey,
  vehicleHandoverDetailKey,
} from '../../features/sales/hooks/use-vehicle-handovers';

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const UNVERIFIED_CONTRACT_MESSAGE = 'Hợp đồng chưa được ký và xác minh bản scan (VERIFIED).';

const vnDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VIETNAM_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour12: false,
});

const vnInputPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: VIETNAM_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const DEFAULT_CHECKLIST_ITEMS: Array<{ key: string; label: string }> = [
  { key: 'ngoaiThat', label: 'Ngoại thất, sơn xe & kính đạt yêu cầu' },
  { key: 'noiThat', label: 'Nội thất & trang bị an toàn đầy đủ' },
  { key: 'giayToXe', label: 'Bộ hồ sơ & giấy tờ xe đầy đủ' },
  { key: 'chiaKhoa', label: 'Chìa khóa, sách hướng dẫn & bộ đồ nghề' },
  { key: 'huongDanSuDung', label: 'Đã hướng dẫn vận hành cho khách hàng' },
];
const ACCESSORY_CHECK_PREFIX = 'accessory:';

function isAccessoryCheck(key: unknown): key is string {
  return typeof key === 'string' && key.startsWith(ACCESSORY_CHECK_PREFIX);
}

function checklistEntryKey(entry: Record<string, unknown>): string | undefined {
  if (isAccessoryCheck(entry.key)) return entry.key;
  return DEFAULT_CHECKLIST_ITEMS.find(
    (item) => entry.key === item.key || entry.code === item.key || entry.label === item.label,
  )?.key;
}

const ACCESSORY_ERROR_CODES = new Set([
  'HANDOVER_ACCESSORIES_NOT_READY',
  'HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED',
]);

type ReconcileOperation =
  | { type: 'CREATE'; contractId: string }
  | { type: 'UPDATE'; contractId: string; handoverId: string; expectedPatch: UpdateHandoverRequest }
  | { type: 'COMPLETE'; contractId: string; handoverId: string };

interface EditBaseline {
  handoverId: string;
  handoverDateRaw: string | null;
  handoverDateInput: string;
  odometerReading: number | null;
  checklistChecks: Record<string, boolean>;
  checklistRaw: HandoverChecklistResult | null;
}

function formatVietnamDateTime(value: string | null | undefined, emptyText = 'Chưa ghi nhận'): string {
  if (!value) return emptyText;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return vnDateTimeFormatter.format(parsed);
}

function toVietnamDatetimeLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  const parts = vnInputPartsFormatter.formatToParts(parsed);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

function vietnamLocalToIsoOffset(localValue: string): string | null {
  const trimmed = localValue.trim();
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(trimmed);
  if (!match) return null;
  const iso = `${match[1]}T${match[2]}:00+07:00`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : iso;
}

function extractChecklistChecks(result: HandoverChecklistResult | null | undefined): Record<string, boolean> {
  const checks: Record<string, boolean> = {};
  for (const item of DEFAULT_CHECKLIST_ITEMS) {
    checks[item.key] = false;
  }
  if (!result) return checks;

  if (Array.isArray(result)) {
    for (const entry of result) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const key = checklistEntryKey(obj);
      if (key && typeof obj.passed === 'boolean') {
        checks[key] = obj.passed;
      }
    }
    return checks;
  }

  if (typeof result === 'object') {
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === 'boolean' && (Object.hasOwn(checks, key) || isAccessoryCheck(key))) {
        checks[key] = value;
      }
    }
  }
  return checks;
}

function buildPatchChecklistPayload(
  checks: Record<string, boolean>,
  dirtyKeys: Set<string>,
  existing: HandoverChecklistResult | null | undefined,
  accessoryRows: HandoverCheckRow[],
): HandoverChecklistResult {
  if (Array.isArray(existing)) {
    const updatedArray = existing.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const obj = entry as Record<string, unknown>;
      const key = checklistEntryKey(obj);
      if (key && dirtyKeys.has(key)) {
        return { ...obj, passed: Boolean(checks[key]) };
      }
      return { ...obj };
    });

    for (const key of dirtyKeys) {
      const label = DEFAULT_CHECKLIST_ITEMS.find((item) => item.key === key)?.label
        ?? accessoryRows.find((item) => item.id === key)?.name;
      if (!label) continue;
      const alreadyPresent = existing.some(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          checklistEntryKey(entry as Record<string, unknown>) === key,
      );
      if (!alreadyPresent) {
        updatedArray.push({ key, label, passed: Boolean(checks[key]) });
      }
    }
    return updatedArray;
  }

  const baseObject: Record<string, unknown> =
    existing && typeof existing === 'object' ? { ...existing } : {};
  for (const key of dirtyKeys) {
    baseObject[key] = Boolean(checks[key]);
  }
  return baseObject;
}

function savedVehicleChecklist(result: HandoverChecklistResult | null | undefined): HandoverCheckRow[] {
  if (!result) return [];
  if (Array.isArray(result)) {
    return result.flatMap((entry, index) => {
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        if (isAccessoryCheck(record.key)) return [];
        const name =
          typeof record.label === 'string'
            ? record.label
            : typeof record.key === 'string'
              ? record.key
              : `Hạng mục #${index + 1}`;
        return [{ id: String(index), name, checked: record.passed === true }];
      }
      return [{ id: String(index), name: String(entry) }];
    });
  }
  return Object.entries(result).filter(([key]) => !isAccessoryCheck(key)).map(([key, val]) => {
    const known = DEFAULT_CHECKLIST_ITEMS.find((item) => item.key === key);
    const label = known?.label ?? key;
    if (typeof val === 'boolean') {
      return { id: key, name: label, checked: val };
    }
    return { id: key, name: `${label}: ${String(val)}` };
  });
}

function isUnknownOutcomeError(error: unknown): boolean {
  if (error instanceof SalesApiError) {
    return (
      error.code === 'REQUEST_TIMEOUT' ||
      error.code === 'NETWORK_ERROR' ||
      error.status === 408 ||
      error.status === 0 ||
      error.status === 502 ||
      error.status === 504
    );
  }
  return error instanceof TypeError || (error instanceof Error && error.name === 'AbortError');
}

function deepEqualJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqualJson(a[i], b[i])) return false;
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
    if (!deepEqualJson(objA[key], objB[key])) return false;
  }
  return true;
}

function serverMatchesPatch(server: HandoverResponse, patch: UpdateHandoverRequest): boolean {
  if (patch.handoverDate !== undefined) {
    const expectedMs = Date.parse(patch.handoverDate);
    const actualMs = server.handoverDate ? Date.parse(server.handoverDate) : NaN;
    if (Number.isNaN(expectedMs) || Number.isNaN(actualMs) || expectedMs !== actualMs) {
      return false;
    }
  }
  if (patch.odometerReading !== undefined && server.odometerReading !== patch.odometerReading) {
    return false;
  }
  if (
    patch.checklistResult !== undefined &&
    !deepEqualJson(server.checklistResult ?? null, patch.checklistResult)
  ) {
    return false;
  }
  return true;
}

export function ContractVehicleHandover({
  contract,
  accessToken,
  handoverId,
  startDraft = false,
  vehicle,
  refreshVehicle,
  onCreated,
  renderHeader,
}: {
  contract: SalesContract;
  accessToken: string;
  handoverId?: string;
  startDraft?: boolean;
  vehicle?: VinInventoryItem;
  refreshVehicle?: () => void;
  onCreated?: (handover: HandoverResponse) => void;
  renderHeader?: (actions: ReactNode) => ReactNode;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const signatureBlockedId = useId();
  const scanStatusId = useId();
  const draftFormId = useId();

  const roles = (user?.roles ?? []).map((r) => r.replace(/^ROLE_/, ''));
  const isSalesManager = roles.includes('SALES_MANAGER');
  const isCarSalesStaff = roles.includes('CAR_SALES_STAFF');
  const isOwnerStaff = Boolean(user?.id && contract.salesStaffId === user.id);
  const canManage = isSalesManager || (isCarSalesStaff && isOwnerStaff);
  const canWrite = canManage && contract.contractStatus !== 'CANCELLED';

  const byContract = useVehicleHandoverByContract(contract.id, !handoverId);
  const byId = useVehicleHandover(handoverId);
  const handoverQuery = handoverId ? byId : byContract;
  const handover = handoverQuery.data;
  const latestScan = handover?.latestSignedDocument;
  const isCompleted = handover?.status === 'COMPLETED';
  const accessoriesQuery = useQuery({
    queryKey: ['sales', 'accessory-installations', contract.id],
    queryFn: () => listContractAccessoryInstallations(contract.id, accessToken),
    enabled: Boolean(accessToken && contract.id),
    retry: false,
  });
  const customerQuery = useQuery({
    queryKey: ['sales', 'customer', contract.customerId],
    queryFn: () => getCustomer(contract.customerId, accessToken),
    enabled: canManage && Boolean(accessToken && contract.customerId),
    retry: false,
  });

  const createMutation = useCreateVehicleHandover();
  const updateMutation = useUpdateVehicleHandover();
  const completeMutation = useCompleteVehicleHandover();

  const activeScopeRef = useRef({ contractId: contract.id, userId: user?.id });
  activeScopeRef.current = { contractId: contract.id, userId: user?.id };
  const submittingRef = useRef(false);
  const editBaselineRef = useRef<EditBaseline | null>(null);
  const dirtyChecklistKeysRef = useRef<Set<string>>(new Set());

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [handoverDateInput, setHandoverDateInput] = useState('');
  const [odometerInput, setOdometerInput] = useState('0');
  const [checklistChecks, setChecklistChecks] = useState<Record<string, boolean>>(() =>
    extractChecklistChecks(null),
  );
  const [formError, setFormError] = useState('');

  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState<{
    message: string;
    isAccessoryIssue: boolean;
  } | null>(null);
  const [pendingReconcile, setPendingReconcile] = useState<ReconcileOperation | null>(null);
  const [printing, setPrinting] = useState(false);
  const [signedFile, setSignedFile] = useState<File>();
  const fileInput = useRef<HTMLInputElement>(null);
  const fileError = signedFile && handoverSignedDocumentFileError(signedFile);
  const contractDraft = readContractPrintDraft(contractPrintDraftKey(user?.id, contract.id));
  const printPendingKey = `sales:handover-print:${user?.id ?? ''}:${contract.id}:new`;
  const printKey = handoverId ? `sales:handover-print:${user?.id ?? ''}:${contract.id}:${handoverId}` : printPendingKey;
  const [localPrintDraft, setLocalPrintDraft] = useState<{ key: string; value: HandoverPrintDraft }>();
  const printDraft = localPrintDraft?.key === printKey ? localPrintDraft.value : readHandoverPrintDraft(printKey, printPendingKey, {
    deliveryLocation: contract.printSupplement?.deliveryLocation ?? '',
    standardEquipment: contract.printSupplement?.deliveryItems ?? '',
    engineNumber: contractDraft.engineNumber ?? '',
    manufactureYear: contractDraft.manufactureYear ?? '',
    plateNumber: contractDraft.plateNumber ?? '',
  });

  function updatePrintDraft(value: HandoverPrintDraft) {
    setLocalPrintDraft({ key: printKey, value });
    try {
      sessionStorage.setItem(printKey, JSON.stringify(value));
    } catch {
      // Keep the draft in memory when session storage is unavailable.
    }
  }

  const upload = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadHandoverSignedDocument(id, file, accessToken),
    onSuccess: async (scan, { id }) => {
      if (activeScopeRef.current.contractId === contract.id && activeScopeRef.current.userId === user?.id) {
        setSignedFile(undefined);
        if (fileInput.current) fileInput.current.value = '';
      }
      const updateScan = (previous: HandoverResponse | null | undefined) =>
        previous?.id === id ? { ...previous, latestSignedDocument: scan } : previous;
      queryClient.setQueryData(vehicleHandoverDetailKey(user?.id, id), updateScan);
      queryClient.setQueryData(vehicleHandoverByContractKey(user?.id, contract.id), updateScan);
      await queryClient.invalidateQueries({ queryKey: vehicleHandoversRootKey(user?.id) });
    },
    onError: async (error) => {
      if (isUnknownOutcomeError(error)) await handoverQuery.refetch();
    },
  });
  const download = useMutation({
    mutationFn: (id: string) => downloadHandoverSignedDocument(id, accessToken),
    onSuccess: (file) => {
      const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/jpeg' ? 'jpg' : 'png';
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bien-ban-ban-giao-${contract.contractNumber.replace(/[^A-Za-z0-9._-]/g, '_')}.${extension}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  useEffect(() => {
    const clearPrintSheet = () => setPrinting(false);
    window.addEventListener('afterprint', clearPrintSheet);
    return () => window.removeEventListener('afterprint', clearPrintSheet);
  }, []);

  useEffect(() => {
    activeScopeRef.current = { contractId: contract.id, userId: user?.id };
    submittingRef.current = false;
    editBaselineRef.current = null;
    dirtyChecklistKeysRef.current = new Set();
    setFormMode(startDraft ? 'create' : null);
    setHandoverDateInput('');
    setOdometerInput('0');
    setSignedFile(undefined);
    setChecklistChecks(extractChecklistChecks(null));
    setFormError('');
    setConfirmCompleteOpen(false);
    setActionNotice('');
    setActionError(null);
    setPendingReconcile(null);
    setPrinting(false);
  }, [contract.id, startDraft, user?.id]);

  const isSameScope = (targetContractId: string, targetUserId?: string) =>
    activeScopeRef.current.contractId === targetContractId &&
    activeScopeRef.current.userId === targetUserId;

  const hasVerifiedSignature = contract.signedAt != null;
  const hasContractAccessory = contract.items?.some((item) => item.itemType === 'ACCESSORY');
  const accessorySummary = accessoriesQuery.isSuccess
    ? selectEffectiveAccessory(accessoriesQuery.data)
    : { active: null, hasCancelledOnly: false };
  const activeAccessory = accessorySummary.active;
  const accessoryItems = activeAccessory?.items ?? [];
  const quotedAccessories = contract.items?.filter((item) => item.itemType === 'ACCESSORY') ?? [];
  const accessoryLines = accessoryItems.length
    ? accessoryItems.map((item) => ({
      id: item.salesItemId, name: item.itemName || item.partNumber, code: item.partNumber, quantity: item.quantityRequested,
    }))
    : quotedAccessories.map((item) => ({ id: item.id, name: item.itemName, quantity: item.quantity }));
  const savedChecks = extractChecklistChecks(handover?.checklistResult);
  const savedAccessoryRows = accessoryLines.map((item) => {
    const id = `${ACCESSORY_CHECK_PREFIX}${item.id}:${item.quantity}`;
    return { ...item, id, checked: Boolean(savedChecks[id]) };
  });
  const accessoryEmpty = accessoriesQuery.isPending ? 'Đang tải danh sách phụ kiện…'
    : accessoriesQuery.isError ? 'Chưa tải được danh sách phụ kiện.'
    : 'Không có phụ kiện bàn giao';
  const accessoryGateReasons = activeAccessory ? handoverGateReasons(activeAccessory) : [];

  const totalAmount = Number(contract.totalPrice) || 0;
  const paidAmount = Number(contract.paidAmount) || 0;
  const isFullyPaid = contract.contractStatus === 'FULLY_PAID' && paidAmount >= totalAmount;
  const pdiPassed = isCompleted || (vehicle ? vehicle.pdiStatus === 'PASSED' : contract.pdiPassedSnapshot);

  const accessoriesReadyForComplete =
    accessoriesQuery.isSuccess && (!activeAccessory || activeAccessory.handoverGateSatisfied === true);

  const canCompleteHandover =
    canWrite &&
    hasVerifiedSignature &&
    isFullyPaid &&
    !handoverQuery.isPending &&
    !handoverQuery.isError &&
    handover?.status === 'DRAFT' &&
    Boolean(latestScan) &&
    !upload.isPending &&
    (!vehicle || pdiPassed) &&
    pendingReconcile === null &&
    accessoriesReadyForComplete;

  const toggleChecklist = (key: string, checked: boolean) => {
    if (formMode === 'edit' && editBaselineRef.current && checked === Boolean(editBaselineRef.current.checklistChecks[key])) {
      dirtyChecklistKeysRef.current.delete(key);
    } else {
      dirtyChecklistKeysRef.current.add(key);
    }
    setChecklistChecks((previous) => ({ ...previous, [key]: checked }));
  };

  useEffect(() => {
    if (!canWrite || isCompleted) setFormMode(null);
    if (!canWrite || isCompleted || !hasVerifiedSignature) setConfirmCompleteOpen(false);
  }, [canWrite, hasVerifiedSignature, isCompleted]);

  const openCreateForm = () => {
    editBaselineRef.current = null;
    dirtyChecklistKeysRef.current = new Set();
    setFormError('');
    setActionNotice('');
    setActionError(null);
    setHandoverDateInput('');
    setOdometerInput('0');
    setChecklistChecks(extractChecklistChecks(null));
    setFormMode('create');
  };

  const openEditForm = () => {
    if (!handover || handover.status !== 'DRAFT' || handoverQuery.isError) return;
    setSignedFile(undefined);
    upload.reset();
    const dateInput = toVietnamDatetimeLocalInput(handover.handoverDate);
    const checks = extractChecklistChecks(handover.checklistResult);
    editBaselineRef.current = {
      handoverId: handover.id,
      handoverDateRaw: handover.handoverDate,
      handoverDateInput: dateInput,
      odometerReading: handover.odometerReading,
      checklistChecks: checks,
      checklistRaw: handover.checklistResult ?? null,
    };
    dirtyChecklistKeysRef.current = new Set();
    setFormError('');
    setActionNotice('');
    setActionError(null);
    setHandoverDateInput(dateInput);
    setOdometerInput(
      handover.odometerReading !== null && handover.odometerReading !== undefined
        ? String(handover.odometerReading)
        : '0',
    );
    setChecklistChecks(checks);
    setFormMode('edit');
  };

  const applyReconciledHandover = async (
    op: ReconcileOperation,
    refetched: HandoverResponse | null | undefined,
    targetContractId: string,
    targetUserId: string | undefined,
  ) => {
    if (!isSameScope(targetContractId, targetUserId)) return;

    if (refetched && refetched.contractId !== op.contractId) {
      setFormError('Dữ liệu biên bản trả về không khớp hợp đồng đang đối chiếu.');
      return;
    }

    if (
      (op.type === 'UPDATE' || op.type === 'COMPLETE') &&
      refetched &&
      refetched.id !== op.handoverId
    ) {
      setFormError('Biên bản trên máy chủ không khớp mã biên bản đang thao tác.');
      return;
    }

    if (refetched?.status === 'COMPLETED') {
      setPendingReconcile(null);
      setFormMode(null);
      setConfirmCompleteOpen(false);
      setActionError(null);
      setFormError('');
      setActionNotice('Biên bản đã được xác nhận hoàn tất bàn giao trên hệ thống.');
      await queryClient.invalidateQueries({ queryKey: ['sales', 'contract', targetContractId] });
      return;
    }

    if (op.type === 'CREATE') {
      setPendingReconcile(null);
      if (refetched) {
        setFormMode(null);
        setFormError('');
        setActionNotice('Hệ thống đã ghi nhận bản nháp biên bản bàn giao.');
      } else {
        setFormError('Chưa ghi nhận biên bản bàn giao trên hệ thống. Bạn có thể kiểm tra và thử lại.');
      }
      return;
    }

    if (op.type === 'UPDATE') {
      setPendingReconcile(null);
      if (refetched && serverMatchesPatch(refetched, op.expectedPatch)) {
        setFormMode(null);
        setFormError('');
        setActionNotice('Đã đối chiếu và xác nhận bản nháp đã được cập nhật trên hệ thống.');
      } else {
        setFormError(
          'Dữ liệu trên máy chủ chưa phản ánh thay đổi vừa gửi. Bạn có thể kiểm tra và lưu lại nếu cần.',
        );
      }
      return;
    }

    // COMPLETE
    setPendingReconcile(null);
    setConfirmCompleteOpen(false);
    setActionError({
      message: 'Máy chủ vẫn ghi nhận biên bản ở trạng thái Bản nháp (DRAFT).',
      isAccessoryIssue: false,
    });
  };

  const handleSaveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      submittingRef.current ||
      createMutation.isPending ||
      updateMutation.isPending ||
      pendingReconcile !== null
    ) {
      return;
    }

    if (!canWrite) {
      setFormError('Bạn không có quyền thao tác biên bản bàn giao của hợp đồng này.');
      return;
    }
    if (!isFullyPaid) {
      setFormError('Hợp đồng cần ở trạng thái FULLY_PAID và thanh toán đủ 100% để lưu biên bản.');
      return;
    }
    if (formMode === 'create' && !hasVerifiedSignature) {
      setFormError(UNVERIFIED_CONTRACT_MESSAGE);
      return;
    }
    if (handoverQuery.isError || handoverQuery.isPending) {
      setFormError('Không thể lưu khi dữ liệu biên bản đang tải hoặc lỗi tải. Vui lòng tải lại biên bản.');
      return;
    }

    const odoTrimmed = odometerInput.trim();
    const odometer = Number(odoTrimmed);
    if (!/^\d+$/.test(odoTrimmed) || !Number.isSafeInteger(odometer) || odometer < 0) {
      setFormError('Số km (Odometer) phải là số nguyên không âm.');
      return;
    }

    const targetContractId = contract.id;
    const targetUserId = user?.id;

    if (formMode === 'edit') {
      const baseline = editBaselineRef.current;
      if (!handover || !baseline || handover.id !== baseline.handoverId) {
        setFormError('Không tìm thấy bản nháp biên bản để cập nhật.');
        return;
      }
      if (handover.status !== 'DRAFT') {
        setFormMode(null);
        setFormError('');
        setActionError({
          message: 'Biên bản không còn ở trạng thái Bản nháp (DRAFT) nên không thể cập nhật.',
          isAccessoryIssue: false,
        });
        return;
      }

      const patch: UpdateHandoverRequest = {};
      if (handoverDateInput !== baseline.handoverDateInput) {
        const isoDate = vietnamLocalToIsoOffset(handoverDateInput);
        if (!isoDate) {
          setFormError('Vui lòng chọn ngày và giờ bàn giao hợp lệ theo giờ Việt Nam.');
          return;
        }
        patch.handoverDate = isoDate;
      }
      if (odometer !== baseline.odometerReading) {
        patch.odometerReading = odometer;
      }
      if (dirtyChecklistKeysRef.current.size > 0) {
        patch.checklistResult = buildPatchChecklistPayload(
          checklistChecks,
          dirtyChecklistKeysRef.current,
          baseline.checklistRaw,
          savedAccessoryRows,
        );
      }

      if (Object.keys(patch).length === 0) {
        setFormError('Không có thay đổi nào để cập nhật.');
        return;
      }

      submittingRef.current = true;
      setFormError('');
      setActionNotice('');
      setActionError(null);

      try {
        await updateMutation.mutateAsync({
          handoverId: baseline.handoverId,
          contractId: targetContractId,
          input: patch,
        });
        if (!isSameScope(targetContractId, targetUserId)) return;
        setFormMode(null);
        setActionNotice('Đã cập nhật bản nháp biên bản bàn giao.');
      } catch (error) {
        if (!isSameScope(targetContractId, targetUserId)) return;
        if (isUnknownOutcomeError(error)) {
          const op: ReconcileOperation = {
            type: 'UPDATE',
            contractId: targetContractId,
            handoverId: baseline.handoverId,
            expectedPatch: patch,
          };
          setPendingReconcile(op);
          setFormError(
            'Kết quả cập nhật bản nháp chưa xác định do hết thời gian chờ hoặc mất kết nối. Đang đối chiếu trạng thái thực tế.',
          );
          const refreshed = await handoverQuery.refetch();
          if (!isSameScope(targetContractId, targetUserId)) return;
          if (!refreshed.isError) {
            await applyReconciledHandover(op, refreshed.data, targetContractId, targetUserId);
          }
        } else {
          setFormError(describeHandoverError(error));
        }
      } finally {
        submittingRef.current = false;
      }
      return;
    }

    if (formMode !== 'create') return;

    if (handover) {
      setFormMode(null);
      setFormError('');
      setActionError({
        message: 'Hợp đồng đã có biên bản bàn giao. Không thể tạo trùng.',
        isAccessoryIssue: false,
      });
      return;
    }

    const isoDate = vietnamLocalToIsoOffset(handoverDateInput);
    if (!isoDate) {
      setFormError('Vui lòng chọn ngày và giờ bàn giao hợp lệ theo giờ Việt Nam.');
      return;
    }

    submittingRef.current = true;
    setFormError('');
    setActionNotice('');
    setActionError(null);

    try {
      const created = await createMutation.mutateAsync({
        contractId: targetContractId,
        input: {
          handoverDate: isoDate,
          odometerReading: odometer,
          checklistResult: checklistChecks,
        },
      });
      if (!isSameScope(targetContractId, targetUserId)) return;
      setFormMode(null);
      setActionNotice('Đã tạo bản nháp biên bản bàn giao.');
      onCreated?.(created);
    } catch (error) {
      if (!isSameScope(targetContractId, targetUserId)) return;
      const code = error instanceof SalesApiError ? error.code : undefined;
      if (code === 'HANDOVER_ALREADY_EXISTS') {
        setFormError(describeHandoverError(error));
        const refreshed = await handoverQuery.refetch();
        if (!isSameScope(targetContractId, targetUserId)) return;
        if (!refreshed.isError && refreshed.data) {
          setFormMode(null);
          setActionNotice(
            refreshed.data.status === 'COMPLETED'
              ? 'Biên bản bàn giao đã hoàn tất trước đó trên hệ thống.'
              : 'Đã tải lại bản nháp biên bản bàn giao hiện có.',
          );
        }
      } else if (isUnknownOutcomeError(error)) {
        const op: ReconcileOperation = { type: 'CREATE', contractId: targetContractId };
        setPendingReconcile(op);
        setFormError(
          'Kết quả tạo biên bản chưa xác định do hết thời gian chờ hoặc mất kết nối. Đang đối chiếu trạng thái thực tế.',
        );
        const refreshed = await handoverQuery.refetch();
        if (!isSameScope(targetContractId, targetUserId)) return;
        if (!refreshed.isError) {
          await applyReconciledHandover(op, refreshed.data, targetContractId, targetUserId);
        }
      } else {
        setFormError(describeHandoverError(error));
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleCompleteHandover = async () => {
    if (!handover || submittingRef.current || completeMutation.isPending || pendingReconcile !== null) {
      return;
    }
    if (!canCompleteHandover) {
      setConfirmCompleteOpen(false);
      setActionError({
        message: hasVerifiedSignature
          ? 'Điều kiện quyền, thanh toán, trạng thái biên bản hoặc phụ kiện vừa thay đổi nên không thể hoàn tất bàn giao.'
          : UNVERIFIED_CONTRACT_MESSAGE,
        isAccessoryIssue: Boolean(activeAccessory && !activeAccessory.handoverGateSatisfied),
      });
      return;
    }

    const targetContractId = contract.id;
    const targetHandoverId = handover.id;
    const targetUserId = user?.id;
    submittingRef.current = true;
    setActionNotice('');
    setActionError(null);

    try {
      const completed = await completeMutation.mutateAsync({
        handoverId: targetHandoverId,
        contractId: targetContractId,
      });
      if (!isSameScope(targetContractId, targetUserId)) return;
      setConfirmCompleteOpen(false);
      if (completed.status === 'COMPLETED') {
        setActionNotice('Đã hoàn tất bàn giao xe thành công.');
        await Promise.all([
          handoverQuery.refetch(),
          queryClient.invalidateQueries({ queryKey: ['sales', 'contract', targetContractId] }),
        ]);
      } else {
        setActionError({
          message: 'Máy chủ chưa xác nhận trạng thái COMPLETED cho biên bản bàn giao.',
          isAccessoryIssue: false,
        });
      }
    } catch (error) {
      if (!isSameScope(targetContractId, targetUserId)) return;
      setConfirmCompleteOpen(false);
      if (isUnknownOutcomeError(error)) {
        const op: ReconcileOperation = {
          type: 'COMPLETE',
          contractId: targetContractId,
          handoverId: targetHandoverId,
        };
        setPendingReconcile(op);
        setActionError({
          message:
            'Kết quả hoàn tất bàn giao chưa xác định do timeout hoặc mất mạng. Đang đọc lại trạng thái thực tế từ máy chủ; không gửi lặp lại khi chưa đối chiếu xong.',
          isAccessoryIssue: false,
        });
        const refreshed = await handoverQuery.refetch();
        if (!isSameScope(targetContractId, targetUserId)) return;
        if (!refreshed.isError) {
          await applyReconciledHandover(op, refreshed.data, targetContractId, targetUserId);
        }
      } else {
        const code = error instanceof SalesApiError ? error.code : undefined;
        setActionError({
          message: describeHandoverError(error),
          isAccessoryIssue: Boolean(code && ACCESSORY_ERROR_CODES.has(code)),
        });
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleReconcile = async () => {
    const targetContractId = contract.id;
    const targetUserId = user?.id;
    refreshVehicle?.();
    const [refreshed] = await Promise.all([
      handoverQuery.refetch(),
      accessoriesQuery.isError ? accessoriesQuery.refetch() : undefined,
    ]);
    if (!isSameScope(targetContractId, targetUserId)) return;
    if (refreshed.isError) return;

    if (pendingReconcile) {
      await applyReconciledHandover(pendingReconcile, refreshed.data, targetContractId, targetUserId);
      return;
    }
    if (refreshed.data?.status === 'COMPLETED') {
      await queryClient.invalidateQueries({ queryKey: ['sales', 'contract', targetContractId] });
    }
  };

  const checklistRows = savedVehicleChecklist(handover?.checklistResult);
  const mutationBusy =
    createMutation.isPending || updateMutation.isPending || completeMutation.isPending || upload.isPending;
  const documentActions = canManage && !handoverQuery.isError && handover && formMode === null && (
    <>
      <Button type="button" variant="outline" size="sm" disabled={mutationBusy} onClick={() => {
        flushSync(() => setPrinting(true));
        window.print();
      }}>
        <Printer size={14} /> In biên bản bàn giao
      </Button>
      {latestScan && (
        <Button type="button" variant="outline" size="sm" disabled={download.isPending}
          onClick={() => download.mutate(handover.id)}>
          <Download size={14} /> {download.isPending ? 'Đang tải…' : 'Tải bản scan đã ký'}
        </Button>
      )}
    </>
  );

  const actionsAndConditions = (
    <Card className="overflow-hidden print:hidden">
      <div className="border-b border-line px-3 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={handoverQuery.isFetching || mutationBusy}
            onClick={() => void handleReconcile()}
          >
            <RefreshCw size={13} className={handoverQuery.isFetching ? 'animate-spin' : undefined} />
            {canWrite && pendingReconcile ? 'Đối chiếu trạng thái' : 'Tải lại biên bản'}
          </Button>
          {canWrite &&
          !handoverQuery.isPending &&
          !handoverQuery.isError &&
          !handover &&
          formMode === null &&
          pendingReconcile === null ? (
            <Button size="sm" disabled={!isFullyPaid || !hasVerifiedSignature} onClick={openCreateForm}>
              <Plus size={14} /> Tạo biên bản bàn giao
            </Button>
          ) : null}
          {canWrite &&
          !handoverQuery.isPending &&
          !handoverQuery.isError &&
          handover?.status === 'DRAFT' &&
          formMode === null &&
          pendingReconcile === null ? (
            <Button variant="outline" size="sm" disabled={!isFullyPaid || mutationBusy} onClick={openEditForm}>
              <Pencil size={13} /> Sửa nháp
            </Button>
          ) : null}
          {formMode !== null && canWrite && !isCompleted && !handoverQuery.isError && !handoverQuery.isPending && (
            <Button type="submit" form={draftFormId} disabled={mutationBusy || pendingReconcile !== null || !isFullyPaid}>
              {createMutation.isPending || updateMutation.isPending ? 'Đang lưu…' : 'Lưu bản nháp'}
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-3 p-3 text-[11px]">
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full table-fixed text-left">
            <caption className="bg-slate-50 px-3 py-2.5 text-left text-[12px] font-extrabold text-ink">
              Điều kiện bàn giao
            </caption>
            <tbody className="divide-y divide-line border-t border-line [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5 [&_th]:align-top">
              <tr>
                <th scope="row" className="w-[42%] font-semibold text-ink">Hợp đồng đã ký &amp; xác minh</th>
                <td>
                  <Badge tone={hasVerifiedSignature ? 'success' : 'warn'}>{hasVerifiedSignature ? 'Đạt' : 'Chưa đạt'}</Badge>
                  {hasVerifiedSignature ? (
                    <p className="mt-1 text-muted">{formatVietnamDateTime(contract.signedAt)}</p>
                  ) : (
                    <p id={signatureBlockedId} className="mt-1 text-amber-800">{UNVERIFIED_CONTRACT_MESSAGE}</p>
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row" className="font-semibold text-ink">Thanh toán đủ 100%</th>
                <td>
                  <Badge tone={isFullyPaid ? 'success' : 'warn'}>{isFullyPaid ? 'Đạt' : 'Chưa đạt'}</Badge>
                  <p className="mt-1 text-muted">
                    {isFullyPaid ? 'Đã thanh toán đủ (FULLY_PAID)' : 'Chưa thanh toán đủ (cần FULLY_PAID)'}
                  </p>
                </td>
              </tr>
              <tr>
                <th scope="row" className="font-semibold text-ink">Phụ kiện trước bàn giao (Workshop &amp; QC)</th>
                <td>
                  {accessoriesQuery.isPending ? (
                    <Badge>Đang kiểm tra…</Badge>
                  ) : accessoriesQuery.isError ? (
                    <>
                      <Badge tone="warn">Chưa xác định</Badge>
                      <p className="mt-1 text-red-700">Không tải được dữ liệu phụ kiện</p>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => void accessoriesQuery.refetch()}
                          className="mt-1 text-[10px] font-bold text-brand-700 hover:underline"
                        >
                          Thử tải lại phụ kiện
                        </button>
                      )}
                    </>
                  ) : activeAccessory ? (
                    <>
                      <Badge tone={accessoriesReadyForComplete ? 'success' : 'warn'}>
                        {accessoriesReadyForComplete ? 'Đạt' : 'Chưa đạt'}
                      </Badge>
                      <p className="mt-1 text-muted">
                        {accessoriesReadyForComplete ? 'Đủ điều kiện phụ kiện & QC' : 'Chưa đủ điều kiện phụ kiện / QC'}
                      </p>
                    </>
                  ) : accessorySummary.hasCancelledOnly || hasContractAccessory ? (
                    <>
                      <Badge tone="warn">Cần kiểm tra</Badge>
                      <p className="mt-1 text-muted">
                        {hasContractAccessory
                          ? 'Hợp đồng có phụ kiện nhưng chưa có yêu cầu hiệu lực.'
                          : 'Yêu cầu phụ kiện đã hủy. Sales sẽ kiểm tra nghĩa vụ khi hoàn tất.'}
                      </p>
                    </>
                  ) : (
                    <Badge>Không có yêu cầu phụ kiện</Badge>
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row" className="font-semibold text-ink">Kiểm tra PDI xe</th>
                <td>
                  {pdiPassed ? (
                    <>
                      <Badge tone="success">Đạt</Badge>
                      <p className="mt-1 text-muted">
                        {contract.pdiPassedSnapshot || vehicle?.pdiStatus === 'PASSED' ? 'Đã ghi nhận PDI PASSED' : 'PDI đã được xác nhận khi hoàn tất biên bản.'}
                      </p>
                    </>
                  ) : vehicle ? (
                    <>
                      <Badge tone="warn">Chưa đạt</Badge>
                      <p className="mt-1 text-muted">Trạng thái kho xe: {vehicle.pdiStatus}</p>
                    </>
                  ) : (
                    <>
                      <Badge tone="brand">Kiểm tra khi hoàn tất</Badge>
                      <p className="mt-1 text-muted">Kiểm tra đạt PDI từ Vehicle khi bấm hoàn tất</p>
                    </>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {activeAccessory && !activeAccessory.handoverGateSatisfied && accessoryGateReasons.length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[10.5px] text-amber-900">
            <p className="font-bold">Điều kiện phụ kiện chưa đạt để hoàn tất bàn giao:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {accessoryGateReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );

  const vehicleDetails: [string, string | undefined][] = [
    ['Dòng xe', vehicle?.modelName || contractDraft.vehicleModel],
    ['Phiên bản', vehicle?.variantName || contractDraft.vehicleVariant],
    ['Số khung (VIN)', contract.vin],
    ['Số máy', printDraft.engineNumber],
    ['Màu xe', vehicle?.color || contractDraft.color],
    ['Năm sản xuất', printDraft.manufactureYear],
    ['Biển số', printDraft.plateNumber],
    ['Mức nhiên liệu', printDraft.fuelLevel],
  ];
  const readAccessories = <HandoverCheckTable label="Phụ kiện bàn giao" rows={savedAccessoryRows}
    empty={accessoryEmpty} quantities />;
  const parties = contract.printSupplement;

  const content = (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4 print:hidden">
        <Card className="space-y-4 p-4">
          <h2 className="text-sm font-extrabold text-ink">Thông tin xe và hợp đồng</h2>
          <p className="text-xs text-muted">Hợp đồng <strong className="text-ink">{contract.contractNumber}</strong></p>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <dl className="space-y-1 rounded-xl border border-line p-3">
              <dt className="font-bold text-ink">Bên giao</dt>
              <dd>{parties?.sellerName || 'Mekong Auto 3S'}</dd>
              <dd className="text-muted">Đại diện {parties?.sellerRepresentative || '—'}</dd>
              {parties?.sellerAddress && <dd className="text-muted">Địa chỉ {parties.sellerAddress}</dd>}
            </dl>
            <dl className="space-y-1 rounded-xl border border-line p-3">
              <dt className="font-bold text-ink">Bên nhận</dt>
              <dd>{parties?.companyName || parties?.deliveryRecipient || customerQuery.data?.fullName || contract.customer?.fullName || '—'}</dd>
              {parties?.companyRepresentative && <dd className="text-muted">Đại diện {parties.companyRepresentative}</dd>}
              <dd className="text-muted">Điện thoại {customerQuery.data?.phone || contract.customer?.phone || '—'}</dd>
              {!parties?.companyName && customerQuery.data?.identityNumber && (
                <dd className="text-muted">
                  CCCD {customerQuery.data.identityNumber}
                  {customerQuery.data.identityIssueDate && ` · Ngày cấp ${customerQuery.data.identityIssueDate.slice(0, 10).split('-').reverse().join('/')}`}
                  {customerQuery.data.identityIssuePlace && ` · Nơi cấp ${customerQuery.data.identityIssuePlace}`}
                </dd>
              )}
              {(parties?.companyAddress || customerQuery.data?.address) && (
                <dd className="text-muted">Địa chỉ {parties?.companyAddress || customerQuery.data?.address}</dd>
              )}
            </dl>
          </div>
          <section className="space-y-2 text-xs">
            <h3 className="font-extrabold text-ink">1. Thông tin xe</h3>
            <HandoverVehicleTable fields={vehicleDetails} />
          </section>
        </Card>
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3.5">
            <ClipboardCheck size={17} className="text-brand-700" />
            <h2 className="text-sm font-extrabold text-ink">Biên bản bàn giao</h2>
          </div>
      <div className="space-y-3 p-4 text-[11px]">
        {!isFullyPaid && canWrite && !isCompleted ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] text-amber-900">
            Cần trạng thái hợp đồng Đã thanh toán đủ (FULLY_PAID) và thanh toán đủ 100% giá trị để tạo, sửa hoặc hoàn tất biên bản bàn giao.
          </p>
        ) : null}

        {!canWrite && contract.contractStatus !== 'CANCELLED' ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] text-slate-700">
            {isCarSalesStaff && !isOwnerStaff
              ? 'Chế độ chỉ đọc: chỉ nhân viên phụ trách hợp đồng hoặc Quản lý bán hàng mới được thao tác biên bản bàn giao.'
              : 'Chế độ chỉ đọc đối với biên bản bàn giao.'}
          </p>
        ) : null}

        {actionNotice ? (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
            {actionNotice}
          </p>
        ) : null}

        {actionError ? (
          <div role="alert" className="space-y-1.5 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
            <p className="font-semibold">{actionError.message}</p>
            {actionError.isAccessoryIssue ? (
              <p className="text-[10.5px]">
                Hướng dẫn: Vui lòng kiểm tra lại khối <strong>Phụ kiện trước bàn giao (Workshop)</strong> trong chi tiết hợp đồng và đồng bộ kết quả từ Workshop trước khi hoàn tất bàn giao.
              </p>
            ) : null}
          </div>
        ) : null}

        {handoverQuery.isPending ? (
          <p role="status" className="text-muted">Đang tải biên bản bàn giao…</p>
        ) : handoverQuery.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <span>
              {pendingReconcile
                ? 'Không thể đối chiếu trạng thái biên bản sau lỗi mạng/timeout. Không gửi lặp lại; vui lòng thử đối chiếu lại.'
                : `Không tải được biên bản bàn giao: ${describeHandoverError(handoverQuery.error)}`}
            </span>
            {canWrite && (
              <Button variant="outline" size="sm" onClick={() => void handleReconcile()}>
                {pendingReconcile ? 'Đối chiếu lại' : 'Thử lại'}
              </Button>
            )}
          </div>
        ) : canWrite && !isCompleted && formMode !== null ? (
          <form id={draftFormId} onSubmit={handleSaveDraft} className="space-y-3 rounded-xl border border-line bg-slate-50/70 p-3.5">
            <p className="text-[12px] font-extrabold text-ink">
              {formMode === 'edit' ? 'Chỉnh sửa bản nháp biên bản bàn giao' : 'Tạo bản nháp biên bản bàn giao'}
            </p>

            {formError ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[10.5px] text-red-900">
                {formError}
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                  Ngày giờ bàn giao (giờ Việt Nam) *
                </span>
                <input
                  type="datetime-local"
                  aria-label="Ngày giờ bàn giao"
                  value={handoverDateInput}
                  onChange={(event) => setHandoverDateInput(event.target.value)}
                  className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                  Số km (Odometer) *
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  aria-label="Số km Odometer"
                  value={odometerInput}
                  onChange={(event) => setOdometerInput(event.target.value)}
                  className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
                />
              </label>
            </div>

            <section className="space-y-2">
              <h3 className="text-xs font-extrabold text-ink">2. Tình trạng xe</h3>
              <HandoverCheckTable label="Tình trạng xe"
                rows={DEFAULT_CHECKLIST_ITEMS.map(({ key, label }) => ({ id: key, name: label, checked: checklistChecks[key] }))}
                empty="Chưa ghi nhận kết quả kiểm tra." onToggle={toggleChecklist} />
            </section>
            <HandoverPrintFields value={printDraft} onChange={updatePrintDraft}
              accessories={<HandoverCheckTable label="Phụ kiện bàn giao" quantities empty={accessoryEmpty}
                rows={savedAccessoryRows.map((row) => ({ ...row, checked: Boolean(checklistChecks[row.id]) }))}
                onToggle={toggleChecklist} />} />
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={mutationBusy}
                onClick={() => {
                  setFormMode(null);
                  setFormError('');
                }}
              >
                Hủy
              </Button>
            </div>
          </form>
        ) : !handover ? (
          <p className="rounded-xl bg-slate-50 p-3 text-muted">
            Chưa có biên bản bàn giao cho hợp đồng này.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {isCompleted ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 size={12} /> Đã hoàn tất bàn giao
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  <AlertTriangle size={12} /> Bản nháp
                </span>
              )}
              <span className="font-mono text-[10px] text-muted">VIN: {handover.vin}</span>
            </div>

            <dl className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                  Ngày giờ bàn giao (VN)
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {formatVietnamDateTime(handover.handoverDate)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">Odometer</dt>
                <dd className="mt-1 font-semibold tabular-nums text-ink">
                  {handover.odometerReading !== null && handover.odometerReading !== undefined
                    ? `${handover.odometerReading.toLocaleString('vi-VN')} km`
                    : 'Chưa ghi nhận'}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">Địa điểm giao xe</dt>
                <dd className="mt-1 font-semibold text-ink">{printDraft.deliveryLocation || '—'}</dd>
              </div>
            </dl>

            <section className="space-y-2">
              <h3 className="text-xs font-extrabold text-ink">2. Tình trạng xe</h3>
              <HandoverCheckTable label="Tình trạng xe" rows={checklistRows} empty="Chưa ghi nhận kết quả kiểm tra." />
            </section>
            <HandoverPrintFields value={printDraft} accessories={readAccessories} />
          </div>
        )}
        {(handover || formMode !== null) && (
          <section className="space-y-2 text-xs text-ink">
            <h3 className="font-extrabold">6. Cam kết và chữ ký</h3>
            <HandoverSignatures />
          </section>
        )}
      </div>
        </Card>
      </div>
      <aside className="space-y-4 xl:sticky xl:top-4 print:hidden">
        {actionsAndConditions}
        {canManage && !handoverQuery.isError && (
          <Card className="space-y-3 p-3 text-xs">
            <h2 className="font-extrabold text-ink">In &amp; Nộp bản scan đã ký</h2>
            {!handover || formMode !== null ? (
              <p className="text-muted">Lưu nháp để in biên bản và nộp bản scan đã ký.</p>
            ) : (
              <>
                {!renderHeader && <div className="flex flex-wrap gap-2">{documentActions}</div>}
                {canWrite && handover.status === 'DRAFT' && (
                  <>
                    <label className="block space-y-1 text-ink">
                      <span>Chọn bản scan đã ký (PDF, JPG, PNG · tối đa 10 MB)</span>
                      <input ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                        className="block w-full text-xs text-muted" disabled={mutationBusy || pendingReconcile !== null}
                        onChange={(event) => {
                          upload.reset();
                          setSignedFile(event.target.files?.[0]);
                        }} />
                    </label>
                    {fileError && <p role="alert" className="text-red-800">{fileError}</p>}
                    <Button type="button" variant="outline" size="sm"
                      disabled={!signedFile || Boolean(fileError) || mutationBusy || pendingReconcile !== null}
                      onClick={() => {
                        if (signedFile && !fileError) upload.mutate({ id: handover.id, file: signedFile });
                      }}>
                      <Upload size={14} /> {upload.isPending ? 'Đang tải lên…' : 'Tải lên bản scan'}
                    </Button>
                    {upload.isError && <p role="alert" className="text-red-800">{describeHandoverError(upload.error)}</p>}
                  </>
                )}
                <p id={scanStatusId} className={latestScan ? 'text-ink' : 'text-muted'}>
                  {latestScan ? `Đã nộp bản scan · ${formatVietnamDateTime(latestScan.uploadedAt)}`
                    : isCompleted ? 'Biên bản này chưa có bản scan trong kho.'
                    : 'Cần nộp bản scan đã ký trước khi hoàn tất bàn giao.'}
                </p>
                {download.isError && <p role="alert" className="mt-1 text-red-800">{describeHandoverError(download.error)}</p>}
                {canWrite && handover.status === 'DRAFT' && pendingReconcile === null && (
                  <Button type="button" size="sm" disabled={!canCompleteHandover || mutationBusy}
                    aria-describedby={!hasVerifiedSignature ? signatureBlockedId : !latestScan ? scanStatusId : undefined}
                    onClick={() => {
                      if (canCompleteHandover && !mutationBusy) setConfirmCompleteOpen(true);
                    }}>
                    <BadgeCheck size={14} /> Hoàn tất bàn giao
                  </Button>
                )}
              </>
            )}
          </Card>
        )}
      </aside>
      {printing && handover && createPortal(
        <HandoverLegalPrintSheet contract={contract} vehicle={vehicle} customer={customerQuery.data}
          printDraft={printDraft} contractDraft={contractDraft} handoverDate={formatVietnamDateTime(handover.handoverDate)}
          odometer={handover.odometerReading} checks={checklistRows} accessories={savedAccessoryRows}
          accessoryEmpty={accessoryEmpty} />,
        document.body,
      )}

      <Modal
        open={confirmCompleteOpen && canWrite && hasVerifiedSignature && !isCompleted}
        onClose={() => {
          if (!completeMutation.isPending) setConfirmCompleteOpen(false);
        }}
        title="Xác nhận hoàn tất bàn giao xe"
      >
        <div className="space-y-3 text-[12px] text-ink">
          <p>
            Bạn sắp xác nhận hoàn tất bàn giao xe cho hợp đồng{' '}
            <strong>{contract.contractNumber}</strong> (VIN:{' '}
            <strong className="font-mono">{contract.vin}</strong>).
          </p>
          <p className="text-[11px] text-muted">
            Sau khi máy chủ xác nhận hoàn tất (COMPLETED), biên bản bàn giao sẽ chuyển sang chỉ đọc và không thể chỉnh sửa.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={completeMutation.isPending}
              onClick={() => setConfirmCompleteOpen(false)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              disabled={!canCompleteHandover || completeMutation.isPending}
              onClick={() => void handleCompleteHandover()}
            >
              {completeMutation.isPending ? 'Đang hoàn tất…' : 'Xác nhận hoàn tất'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );

  return (
    <>
      {renderHeader?.(documentActions)}
      {content}
    </>
  );
}
