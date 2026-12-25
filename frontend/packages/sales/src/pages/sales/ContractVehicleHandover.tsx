import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Button, Card, Modal } from '@mekong/ui';
import { SalesApiError } from '../../features/sales/services/sales-api';
import type { SalesContract } from '../../features/sales/services/contracts';
import {
  handoverGateReasons,
  listContractAccessoryInstallations,
  selectEffectiveAccessory,
} from '../../features/sales/services/pre-delivery-accessories';
import {
  describeHandoverError,
  type HandoverChecklistResult,
  type HandoverResponse,
  type UpdateHandoverRequest,
} from '../../features/sales/services/vehicle-handovers';
import {
  useCompleteVehicleHandover,
  useCreateVehicleHandover,
  useUpdateVehicleHandover,
  useVehicleHandoverByContract,
} from '../../features/sales/hooks/use-vehicle-handovers';

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';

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
  signatureUrl: string;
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

function isValidHttpUrlWithoutUserInfo(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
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
      const matched = DEFAULT_CHECKLIST_ITEMS.find(
        (item) => obj.key === item.key || obj.code === item.key || obj.label === item.label,
      );
      if (matched && typeof obj.passed === 'boolean') {
        checks[matched.key] = obj.passed;
      }
    }
    return checks;
  }

  if (typeof result === 'object') {
    for (const item of DEFAULT_CHECKLIST_ITEMS) {
      if (typeof result[item.key] === 'boolean') {
        checks[item.key] = result[item.key] as boolean;
      }
    }
  }
  return checks;
}

function buildCreateChecklistPayload(checks: Record<string, boolean>): Record<string, boolean> {
  const payload: Record<string, boolean> = {};
  for (const item of DEFAULT_CHECKLIST_ITEMS) {
    payload[item.key] = Boolean(checks[item.key]);
  }
  return payload;
}

function buildPatchChecklistPayload(
  checks: Record<string, boolean>,
  dirtyKeys: Set<string>,
  existing: HandoverChecklistResult | null | undefined,
): HandoverChecklistResult {
  if (Array.isArray(existing)) {
    const updatedArray = existing.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const obj = entry as Record<string, unknown>;
      const matched = DEFAULT_CHECKLIST_ITEMS.find(
        (item) => obj.key === item.key || obj.code === item.key || obj.label === item.label,
      );
      if (matched && dirtyKeys.has(matched.key)) {
        return { ...obj, passed: Boolean(checks[matched.key]) };
      }
      return { ...obj };
    });

    for (const key of dirtyKeys) {
      const def = DEFAULT_CHECKLIST_ITEMS.find((item) => item.key === key);
      if (!def) continue;
      const alreadyPresent = existing.some(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          ((entry as Record<string, unknown>).key === def.key ||
            (entry as Record<string, unknown>).code === def.key ||
            (entry as Record<string, unknown>).label === def.label),
      );
      if (!alreadyPresent) {
        updatedArray.push({ key: def.key, label: def.label, passed: Boolean(checks[key]) });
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

function renderChecklistSummary(result: HandoverChecklistResult | null | undefined): string[] {
  if (!result) return [];
  if (Array.isArray(result)) {
    return result.map((entry, index) => {
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        const label =
          typeof record.label === 'string'
            ? record.label
            : typeof record.key === 'string'
              ? record.key
              : `Hạng mục #${index + 1}`;
        const statusText =
          typeof record.passed === 'boolean' ? (record.passed ? 'Đạt' : 'Chưa đạt') : '';
        return statusText ? `${label}: ${statusText}` : label;
      }
      return String(entry);
    });
  }
  return Object.entries(result).map(([key, val]) => {
    const known = DEFAULT_CHECKLIST_ITEMS.find((item) => item.key === key);
    const label = known?.label ?? key;
    if (typeof val === 'boolean') {
      return `${label}: ${val ? 'Đạt' : 'Chưa đạt'}`;
    }
    return `${label}: ${String(val)}`;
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
    patch.customerSignatureUrl !== undefined &&
    (server.customerSignatureUrl ?? '') !== patch.customerSignatureUrl
  ) {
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
}: {
  contract: SalesContract;
  accessToken: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const roles = (user?.roles ?? []).map((r) => r.replace(/^ROLE_/, ''));
  const isSalesManager = roles.includes('SALES_MANAGER');
  const isCarSalesStaff = roles.includes('CAR_SALES_STAFF');
  const isOwnerStaff = Boolean(user?.id && contract.salesStaffId === user.id);
  const canOperate =
    (isSalesManager || (isCarSalesStaff && isOwnerStaff)) &&
    contract.contractStatus !== 'CANCELLED';

  const handoverQuery = useVehicleHandoverByContract(contract.id);
  const accessoriesQuery = useQuery({
    queryKey: ['sales', 'accessory-installations', contract.id],
    queryFn: () => listContractAccessoryInstallations(contract.id, accessToken),
    enabled: Boolean(accessToken && contract.id),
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
  const [signatureUrlInput, setSignatureUrlInput] = useState('');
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

  useEffect(() => {
    activeScopeRef.current = { contractId: contract.id, userId: user?.id };
    submittingRef.current = false;
    editBaselineRef.current = null;
    dirtyChecklistKeysRef.current = new Set();
    setFormMode(null);
    setHandoverDateInput('');
    setOdometerInput('0');
    setSignatureUrlInput('');
    setChecklistChecks(extractChecklistChecks(null));
    setFormError('');
    setConfirmCompleteOpen(false);
    setActionNotice('');
    setActionError(null);
    setPendingReconcile(null);
  }, [contract.id, user?.id]);

  const isSameScope = (targetContractId: string, targetUserId?: string) =>
    activeScopeRef.current.contractId === targetContractId &&
    activeScopeRef.current.userId === targetUserId;

  const handover: HandoverResponse | null | undefined = handoverQuery.data;
  const accessorySummary = accessoriesQuery.isSuccess
    ? selectEffectiveAccessory(accessoriesQuery.data)
    : { active: null, hasCancelledOnly: false };
  const activeAccessory = accessorySummary.active;
  const accessoryGateReasons = activeAccessory ? handoverGateReasons(activeAccessory) : [];

  const totalAmount = Number(contract.totalPrice) || 0;
  const paidAmount = Number(contract.paidAmount) || 0;
  const isFullyPaid = contract.contractStatus === 'FULLY_PAID' && paidAmount >= totalAmount;

  const accessoriesReadyForComplete =
    accessoriesQuery.isSuccess && (!activeAccessory || activeAccessory.handoverGateSatisfied === true);

  const canCompleteHandover =
    canOperate &&
    isFullyPaid &&
    !handoverQuery.isPending &&
    !handoverQuery.isError &&
    handover?.status === 'DRAFT' &&
    pendingReconcile === null &&
    accessoriesReadyForComplete;

  const openCreateForm = () => {
    editBaselineRef.current = null;
    dirtyChecklistKeysRef.current = new Set();
    setFormError('');
    setActionNotice('');
    setActionError(null);
    setHandoverDateInput('');
    setOdometerInput('0');
    setSignatureUrlInput('');
    setChecklistChecks(extractChecklistChecks(null));
    setFormMode('create');
  };

  const openEditForm = () => {
    if (!handover || handover.status !== 'DRAFT' || handoverQuery.isError) return;
    const dateInput = toVietnamDatetimeLocalInput(handover.handoverDate);
    const sigUrl = handover.customerSignatureUrl ?? '';
    const checks = extractChecklistChecks(handover.checklistResult);
    editBaselineRef.current = {
      handoverId: handover.id,
      handoverDateRaw: handover.handoverDate,
      handoverDateInput: dateInput,
      odometerReading: handover.odometerReading,
      signatureUrl: sigUrl,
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
    setSignatureUrlInput(sigUrl);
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

    if (!canOperate) {
      setFormError('Bạn không có quyền thao tác biên bản bàn giao của hợp đồng này.');
      return;
    }
    if (!isFullyPaid) {
      setFormError('Hợp đồng cần ở trạng thái FULLY_PAID và thanh toán đủ 100% để lưu biên bản.');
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

    const trimmedUrl = signatureUrlInput.trim();
    if (!isValidHttpUrlWithoutUserInfo(trimmedUrl)) {
      setFormError(
        'URL chữ ký khách hàng phải là đường dẫn HTTP/HTTPS hợp lệ và không chứa thông tin đăng nhập.',
      );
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
      if (trimmedUrl !== baseline.signatureUrl.trim()) {
        patch.customerSignatureUrl = trimmedUrl;
      }
      if (dirtyChecklistKeysRef.current.size > 0) {
        patch.checklistResult = buildPatchChecklistPayload(
          checklistChecks,
          dirtyChecklistKeysRef.current,
          baseline.checklistRaw,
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
      await createMutation.mutateAsync({
        contractId: targetContractId,
        input: {
          handoverDate: isoDate,
          odometerReading: odometer,
          checklistResult: buildCreateChecklistPayload(checklistChecks),
          customerSignatureUrl: trimmedUrl,
        },
      });
      if (!isSameScope(targetContractId, targetUserId)) return;
      setFormMode(null);
      setActionNotice('Đã tạo bản nháp biên bản bàn giao.');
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
        message: 'Điều kiện quyền, thanh toán, trạng thái biên bản hoặc phụ kiện vừa thay đổi nên không thể hoàn tất bàn giao.',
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
    const refreshed = await handoverQuery.refetch();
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

  const isCompleted = handover?.status === 'COMPLETED';
  const checklistLines = renderChecklistSummary(handover?.checklistResult);
  const mutationBusy =
    createMutation.isPending || updateMutation.isPending || completeMutation.isPending;

  return (
    <Card className="overflow-hidden print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <ClipboardCheck size={17} />
          </span>
          <div>
            <h2 className="text-[13px] font-extrabold text-ink">Bàn giao xe</h2>
            <p className="text-[10px] text-muted">
              Biên bản bàn giao thực tế và kiểm tra điều kiện từ Sales BE
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={handoverQuery.isFetching || mutationBusy}
            onClick={() => void handleReconcile()}
          >
            <RefreshCw size={13} className={handoverQuery.isFetching ? 'animate-spin' : undefined} />
            {pendingReconcile ? 'Đối chiếu trạng thái' : 'Tải lại biên bản'}
          </Button>
          {canOperate &&
          !handoverQuery.isPending &&
          !handoverQuery.isError &&
          !handover &&
          formMode === null &&
          pendingReconcile === null ? (
            <Button size="sm" disabled={!isFullyPaid} onClick={openCreateForm}>
              <Plus size={14} /> Tạo biên bản bàn giao
            </Button>
          ) : null}
          {canOperate &&
          !handoverQuery.isPending &&
          !handoverQuery.isError &&
          handover?.status === 'DRAFT' &&
          formMode === null &&
          pendingReconcile === null ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={!isFullyPaid || mutationBusy}
                onClick={openEditForm}
              >
                <Pencil size={13} /> Sửa nháp
              </Button>
              <Button
                size="sm"
                disabled={!canCompleteHandover || mutationBusy}
                onClick={() => setConfirmCompleteOpen(true)}
              >
                <BadgeCheck size={14} /> Hoàn tất bàn giao
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 p-4 text-[11px]">
        {/* Điều kiện bàn giao */}
        <div className="grid gap-2.5 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Thanh toán hợp đồng</p>
            <p className={`mt-1 font-semibold ${isFullyPaid ? 'text-emerald-700' : 'text-amber-800'}`}>
              {isFullyPaid ? 'Đạt (FULLY_PAID)' : 'Chưa thanh toán đủ (cần FULLY_PAID)'}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Phụ kiện &amp; QC</p>
            {accessoriesQuery.isPending ? (
              <p className="mt-1 font-semibold text-ink">Đang kiểm tra…</p>
            ) : accessoriesQuery.isError ? (
              <div className="mt-1 space-y-1">
                <p className="font-semibold text-red-700">Không tải được dữ liệu phụ kiện</p>
                <button
                  type="button"
                  onClick={() => void accessoriesQuery.refetch()}
                  className="text-[10px] font-bold text-brand-700 hover:underline"
                >
                  Thử tải lại phụ kiện
                </button>
              </div>
            ) : activeAccessory ? (
              <p
                className={`mt-1 font-semibold ${
                  activeAccessory.handoverGateSatisfied ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {activeAccessory.handoverGateSatisfied
                  ? 'Đủ điều kiện phụ kiện & QC'
                  : 'Chưa đủ điều kiện phụ kiện / QC'}
              </p>
            ) : accessorySummary.hasCancelledOnly ? (
              <p className="mt-1 font-semibold text-amber-800">
                Yêu cầu phụ kiện đã hủy (BE kiểm tra nghĩa vụ)
              </p>
            ) : (
              <p className="mt-1 font-semibold text-ink">Không có yêu cầu phụ kiện ghi nhận</p>
            )}
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Kiểm tra PDI</p>
            <p className="mt-1 font-semibold text-ink">
              {contract.pdiPassedSnapshot
                ? 'Đã ghi nhận PDI PASSED'
                : 'Chưa có snapshot (BE kiểm tra Vehicle khi hoàn tất)'}
            </p>
          </div>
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

        {!isFullyPaid && canOperate && !isCompleted ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] text-amber-900">
            Cần trạng thái hợp đồng Đã thanh toán đủ (FULLY_PAID) và thanh toán đủ 100% giá trị để tạo, sửa hoặc hoàn tất biên bản bàn giao.
          </p>
        ) : null}

        {!canOperate && contract.contractStatus !== 'CANCELLED' ? (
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
                Hướng dẫn: Vui lòng kiểm tra lại khối <strong>Phụ kiện trước bàn giao (Workshop)</strong> ở phía trên và bấm <strong>Làm mới trạng thái</strong> để đồng bộ kết quả từ Workshop trước khi hoàn tất bàn giao.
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
            <Button variant="outline" size="sm" onClick={() => void handleReconcile()}>
              {pendingReconcile ? 'Đối chiếu lại' : 'Thử lại'}
            </Button>
          </div>
        ) : formMode !== null ? (
          <form onSubmit={handleSaveDraft} className="space-y-3 rounded-xl border border-line bg-slate-50/70 p-3.5">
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

            <label className="block space-y-1">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                URL chữ ký khách hàng (HTTP/HTTPS) *
              </span>
              <input
                type="url"
                aria-label="URL chữ ký khách hàng"
                value={signatureUrlInput}
                onChange={(event) => setSignatureUrlInput(event.target.value)}
                placeholder="https://..."
                className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
              />
              <span className="block text-[10px] text-muted">
                Chưa có API tải chữ ký trực tiếp; nhập URL HTTP/HTTPS hợp lệ từ nguồn lưu trữ hiện có.
              </span>
            </label>

            <div className="space-y-1.5">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                Checklist bàn giao xe
              </span>
              <div className="grid gap-2 rounded-lg border border-line bg-white p-3 sm:grid-cols-2">
                {DEFAULT_CHECKLIST_ITEMS.map((item) => (
                  <label key={item.key} className="flex items-center gap-2 text-[11px] text-ink">
                    <input
                      type="checkbox"
                      checked={Boolean(checklistChecks[item.key])}
                      onChange={(event) => {
                        const nextChecked = event.target.checked;
                        const baseline = editBaselineRef.current;
                        if (formMode === 'edit' && baseline) {
                          if (nextChecked === Boolean(baseline.checklistChecks[item.key])) {
                            dirtyChecklistKeysRef.current.delete(item.key);
                          } else {
                            dirtyChecklistKeysRef.current.add(item.key);
                          }
                        } else {
                          dirtyChecklistKeysRef.current.add(item.key);
                        }
                        setChecklistChecks((prev) => ({
                          ...prev,
                          [item.key]: nextChecked,
                        }));
                      }}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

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
              <Button type="submit" size="sm" disabled={mutationBusy || pendingReconcile !== null}>
                {createMutation.isPending || updateMutation.isPending ? 'Đang lưu…' : 'Lưu bản nháp'}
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
                <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                  Chữ ký khách hàng
                </dt>
                <dd className="mt-1 truncate">
                  {handover.customerSignatureUrl &&
                  isValidHttpUrlWithoutUserInfo(handover.customerSignatureUrl) ? (
                    <a
                      href={handover.customerSignatureUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                    >
                      Xem chữ ký <ExternalLink size={11} />
                    </a>
                  ) : (
                    <span className="text-muted">Chưa ghi nhận</span>
                  )}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-line p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Checklist bàn giao</p>
              {checklistLines.length > 0 ? (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[10.5px] text-ink">
                  {checklistLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-muted">Chưa có chi tiết checklist.</p>
              )}
            </div>
          </div>
        )}
      </div>

      <Modal
        open={confirmCompleteOpen}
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
    </Card>
  );
}
