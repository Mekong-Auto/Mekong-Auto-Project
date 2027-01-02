import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Plus, RefreshCw, Send, Trash2, Wrench } from 'lucide-react';
import { fetchParts } from '@mekong/api-client';
import { Button, Card, formatVND } from '@mekong/ui';
import { readQuotationAccessories } from '../../features/sales/lib/quotation-accessories';
import {
  accessoryErrorMessage,
  createAccessoryInstallation,
  formatAccessoryDateTime,
  handoverGateReasons,
  isAccessorySyncUnavailableError,
  listContractAccessoryInstallations,
  patchAccessoryInstallation,
  selectEffectiveAccessory,
  submitAccessoryInstallation,
  syncAccessoryInstallation,
  workshopConfirmationStatusLabel,
  workshopExecutionStatusLabel,
  workshopQcStatusLabel,
  type PreDeliveryAccessoryItemPayload,
  type PreDeliveryAccessoryResponse,
  type PreDeliveryControlState,
} from '../../features/sales/services/pre-delivery-accessories';

interface DraftItemForm {
  rowId: string;
  partNumber: string;
  itemName: string;
  quantityRequested: string;
  mandatoryBeforeHandover: boolean;
}

interface DraftFormState {
  agreementReference: string;
  desiredCompletionAt: string;
  notes: string;
  items: DraftItemForm[];
}

const CONTROL_STATE_META: Record<PreDeliveryControlState, { label: string; tone: string }> = {
  DRAFT: { label: 'Nháp', tone: 'bg-amber-50 text-amber-800' },
  SUBMIT_PENDING: { label: 'Chờ xác nhận gửi', tone: 'bg-amber-50 text-amber-800' },
  SUBMITTED: { label: 'Đã gửi', tone: 'bg-blue-50 text-blue-700' },
  CANCEL_PENDING: { label: 'Chờ hủy', tone: 'bg-amber-50 text-amber-800' },
  CANCELLED: { label: 'Đã hủy', tone: 'bg-slate-100 text-slate-700' },
};

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function formatOptionalVnd(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined) return 'Chưa có';
  return formatVND(Number(amount));
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoOffsetString(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function emptyDraftItem(): DraftItemForm {
  return {
    rowId: generateUuid(),
    partNumber: '',
    itemName: '',
    quantityRequested: '1',
    mandatoryBeforeHandover: true,
  };
}

function initialDraftForm(
  contractNumber: string,
  existing?: PreDeliveryAccessoryResponse | null,
  quotedItems: DraftItemForm[] = [],
): DraftFormState {
  if (!existing) {
    return {
      agreementReference: contractNumber,
      desiredCompletionAt: '',
      notes: '',
      items: quotedItems.length ? quotedItems : [emptyDraftItem()],
    };
  }
  return {
    agreementReference: existing.agreementReference,
    desiredCompletionAt: toDatetimeLocalValue(existing.desiredCompletionAt),
    notes: existing.notes ?? '',
    items: existing.items.length
      ? existing.items.map((item) => ({
          rowId: item.salesItemId,
          partNumber: item.partNumber,
          itemName: item.itemName ?? '',
          quantityRequested: String(item.quantityRequested),
          mandatoryBeforeHandover: item.mandatoryBeforeHandover,
        }))
      : [emptyDraftItem()],
  };
}

function AccessoryCatalogPicker({
  rowNumber,
  disabled,
  onSelect,
}: {
  rowNumber: number;
  disabled: boolean;
  onSelect: (fields: Pick<DraftItemForm, 'partNumber' | 'itemName'>) => void;
}) {
  const [search, setSearch] = useState('');
  const [keyword, setKeyword] = useState('');
  const searchTerm = search.trim();

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(searchTerm), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const catalogQuery = useQuery({
    queryKey: ['pre-delivery-parts-catalog', keyword],
    queryFn: () => fetchParts({ keyword, status: 'ACTIVE' }),
    staleTime: 30_000,
    retry: false,
  });
  const loading = keyword !== searchTerm || catalogQuery.isPending;
  const catalogError = !loading && catalogQuery.isError;
  const parts = loading || catalogError ? [] : catalogQuery.data?.content ?? [];
  const fieldClass = 'h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px] text-ink disabled:bg-slate-50';

  return (
    <div className="space-y-1 sm:col-span-12">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-ink">Tìm trong danh mục</span>
          <input
            type="search"
            aria-label={`Tìm phụ kiện theo tên hoặc SKU dòng ${rowNumber}`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            placeholder="Nhập tên phụ kiện hoặc mã SKU"
            autoComplete="off"
            disabled={disabled}
            className={fieldClass}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-medium text-ink">Kết quả danh mục</span>
          <select
            aria-label={`Chọn phụ kiện từ danh mục dòng ${rowNumber}`}
            value=""
            disabled={disabled || !parts.length}
            onChange={(event) => {
              const part = parts.find((entry) => entry.partId === event.target.value);
              if (part) onSelect({ partNumber: part.partNumber, itemName: part.partName });
            }}
            className={fieldClass}
          >
            <option value="" disabled>Chọn phụ kiện</option>
            {parts.map((part) => (
              <option key={part.partId} value={part.partId}>
                {part.partName} · {part.partNumber}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading ? (
        <p role="status" className="text-[10px] text-muted">Đang tải danh mục phụ kiện…</p>
      ) : catalogError ? (
        <div className="flex flex-wrap items-baseline gap-x-2 text-[10px] text-red-700">
          <p role="alert">Không tải được danh mục phụ kiện. Bạn vẫn có thể nhập mã SKU và tên phụ kiện.</p>
          <button
            type="button"
            className="font-bold underline"
            disabled={disabled || catalogQuery.isFetching}
            onClick={() => void catalogQuery.refetch()}
          >
            Thử tải lại danh mục
          </button>
        </div>
      ) : !parts.length ? (
        <p role="status" className="text-[10px] text-muted">Không tìm thấy phụ kiện phù hợp trong danh mục.</p>
      ) : null}
    </div>
  );
}

export function ContractPreDeliveryAccessories({
  contractId,
  contractNumber,
  quotationId,
  quotationAccessoriesAmount,
  accessToken,
  canWrite,
  contractCancelled,
}: {
  contractId: string;
  contractNumber: string;
  quotationId?: string | null;
  quotationAccessoriesAmount?: number | string;
  accessToken: string;
  canWrite: boolean;
  contractCancelled: boolean;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['sales', 'accessory-installations', contractId];
  const listQuery = useQuery({
    queryKey,
    queryFn: () => listContractAccessoryInstallations(contractId, accessToken),
  });

  const current = listQuery.data ? selectEffectiveAccessory(listQuery.data).effective : null;
  const editable = canWrite && !contractCancelled;

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [formState, setFormState] = useState<DraftFormState>(() => initialDraftForm(contractNumber, null));
  const [formError, setFormError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [syncError, setSyncError] = useState<{ message: string; unavailable: boolean } | null>(null);

  const activeContractIdRef = useRef(contractId);
  activeContractIdRef.current = contractId;
  const editingDraft = useRef<{ id: string; revision: number } | null>(null);
  const submitStorageKey = (record: PreDeliveryAccessoryResponse) =>
    `sales:accessory-submit:${record.id}:${record.requestVersion}`;

  useEffect(() => {
    activeContractIdRef.current = contractId;
    editingDraft.current = null;
    setFormMode(null);
    setFormState(initialDraftForm(contractNumber, null));
    setFormError('');
    setActionNotice('');
    setSubmitError('');
    setSyncError(null);
  }, [contractId, contractNumber]);

  const updateCachedRecord = (updated: PreDeliveryAccessoryResponse) => {
    queryClient.setQueryData<PreDeliveryAccessoryResponse[]>(
      ['sales', 'accessory-installations', updated.contractId],
      (prev) => {
        if (!prev || prev.length === 0) return [updated];
        const exists = prev.some((item) => item.id === updated.id);
        return exists ? prev.map((item) => (item.id === updated.id ? updated : item)) : [updated, ...prev];
      },
    );
  };

  const saveDraftMutation = useMutation({
    mutationFn: async (payload: {
      contractId: string;
      agreementReference: string;
      desiredCompletionAt: string | null;
      notes: string | null;
      items: PreDeliveryAccessoryItemPayload[];
    }) => {
      const { contractId: targetContractId, ...body } = payload;
      if (formMode === 'edit' && editingDraft.current) {
        const { id, revision } = editingDraft.current;
        return patchAccessoryInstallation(id, accessToken, revision, body);
      }
      return createAccessoryInstallation(targetContractId, accessToken, body);
    },
    onSuccess: (updated, variables) => {
      updateCachedRecord(updated);
      sessionStorage.removeItem(submitStorageKey(updated));
      if (activeContractIdRef.current !== variables.contractId) return;
      editingDraft.current = null;
      setFormMode(null);
      setFormError('');
      setSubmitError('');
      setSyncError(null);
      setActionNotice(
        formMode === 'edit'
          ? 'Đã cập nhật nháp yêu cầu phụ kiện.'
          : 'Đã tạo nháp yêu cầu lắp phụ kiện.',
      );
    },
    onError: (error, variables) => {
      if (activeContractIdRef.current !== variables.contractId) return;
      // Giữ nguyên dữ liệu formState để người dùng sửa hoặc thử lại
      setFormError(accessoryErrorMessage(error));
      setActionNotice('');
    },
  });

  const submitMutation = useMutation({
    mutationFn: (record: PreDeliveryAccessoryResponse) => {
      const storageKey = submitStorageKey(record);
      const key = sessionStorage.getItem(storageKey) ?? generateUuid();
      sessionStorage.setItem(storageKey, key);
      return submitAccessoryInstallation(record.id, accessToken, key);
    },
    onSuccess: (updated, record) => {
      sessionStorage.removeItem(submitStorageKey(updated));
      updateCachedRecord(updated);
      if (activeContractIdRef.current !== record.contractId) return;
      setSubmitError('');
      setSyncError(null);
      setActionNotice(
        updated.controlState === 'SUBMITTED'
          ? 'Đã gửi yêu cầu phụ kiện sang Workshop. Trạng thái đủ điều kiện bàn giao được cập nhật theo phản hồi BE.'
          : 'Đã ghi nhận yêu cầu gửi Workshop.',
      );
    },
    onError: (error, record) => {
      if (activeContractIdRef.current !== record.contractId) return;
      setSubmitError(accessoryErrorMessage(error));
      setActionNotice('');
    },
  });

  const syncMutation = useMutation({
    mutationFn: (params: { salesRequestId: string; contractId: string }) =>
      syncAccessoryInstallation(params.salesRequestId, accessToken),
    onSuccess: (updated, params) => {
      updateCachedRecord(updated);
      if (activeContractIdRef.current !== params.contractId) return;
      setSyncError(null);
      setSubmitError('');
      setActionNotice('Đã làm mới và đồng bộ trạng thái phụ kiện từ BE.');
    },
    onError: (error, params) => {
      if (activeContractIdRef.current !== params.contractId) return;
      setSyncError({
        message: accessoryErrorMessage(error),
        unavailable: isAccessorySyncUnavailableError(error),
      });
      setActionNotice('');
    },
  });

  const openCreateForm = () => {
    const quotedItems = readQuotationAccessories(quotationId, quotationAccessoriesAmount).map(({ partNumber, itemName, quantity }) => ({
      ...emptyDraftItem(),
      partNumber,
      itemName,
      quantityRequested: String(quantity),
    }));
    setFormState(initialDraftForm(contractNumber, null, quotedItems));
    setFormError('');
    setActionNotice('');
    setFormMode('create');
  };

  const openEditForm = () => {
    if (!current) return;
    editingDraft.current = { id: current.id, revision: current.revision };
    setFormState(initialDraftForm(contractNumber, current));
    setFormError('');
    setActionNotice('');
    setFormMode('edit');
  };

  const handleSaveDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editable || saveDraftMutation.isPending) return;

    const agreementReference = formState.agreementReference.trim();
    if (!agreementReference) {
      setFormError('Vui lòng nhập mã tham chiếu thỏa thuận phụ kiện.');
      return;
    }
    if (formState.items.length === 0) {
      setFormError('Cần ít nhất 1 hạng mục phụ kiện.');
      return;
    }

    const normalizedItems: PreDeliveryAccessoryItemPayload[] = [];
    for (let index = 0; index < formState.items.length; index += 1) {
      const item = formState.items[index]!;
      const partNumber = item.partNumber.trim();
      const qty = Number(item.quantityRequested);
      if (!partNumber) {
        setFormError(`Dòng phụ kiện #${index + 1} chưa có mã SKU / partNumber.`);
        return;
      }
      if (!Number.isInteger(qty) || qty < 1) {
        setFormError(`Số lượng ở dòng #${index + 1} phải là số nguyên >= 1.`);
        return;
      }
      normalizedItems.push({
        partNumber,
        itemName: item.itemName.trim() || null,
        quantityRequested: qty,
        mandatoryBeforeHandover: item.mandatoryBeforeHandover,
      });
    }

    setFormError('');
    saveDraftMutation.mutate({
      contractId,
      agreementReference,
      desiredCompletionAt: toIsoOffsetString(formState.desiredCompletionAt),
      notes: formState.notes.trim() || null,
      items: normalizedItems,
    });
  };

  const handleRefreshStatus = () => {
    setActionNotice('');
    setSyncError(null);
    if (
      editable &&
      current &&
      (current.controlState === 'SUBMITTED' ||
        current.controlState === 'SUBMIT_PENDING' ||
        current.controlState === 'CANCEL_PENDING')
    ) {
      syncMutation.mutate({ salesRequestId: current.id, contractId: current.contractId });
      return;
    }
    void listQuery.refetch();
  };

  const canEditDraft = editable && current?.controlState === 'DRAFT' && formMode === null;
  const canSubmit =
    editable &&
    current !== null &&
    (current.controlState === 'DRAFT' ||
      (current.controlState === 'SUBMIT_PENDING' && !!sessionStorage.getItem(submitStorageKey(current)))) &&
    formMode === null;
  const refreshBusy = listQuery.isFetching || syncMutation.isPending;
  const gateReasons = current ? handoverGateReasons(current) : [];
  const controlMeta = current ? CONTROL_STATE_META[current.controlState] : null;

  return (
    <Card className="overflow-hidden print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-amber-50 text-amber-700">
            <Wrench size={17} />
          </span>
          <div>
            <h2 className="text-[13px] font-extrabold text-ink">Phụ kiện trước bàn giao (Workshop)</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={refreshBusy}
            onClick={handleRefreshStatus}
          >
            <RefreshCw size={13} className={refreshBusy ? 'animate-spin' : undefined} />
            {refreshBusy ? 'Đang làm mới…' : 'Làm mới trạng thái'}
          </Button>
          {editable && listQuery.isSuccess && !current && formMode === null ? (
            <Button size="sm" onClick={openCreateForm}>
              <Plus size={14} /> Tạo yêu cầu phụ kiện
            </Button>
          ) : null}
          {canEditDraft ? (
            <Button variant="outline" size="sm" onClick={openEditForm}>
              Sửa nháp
            </Button>
          ) : null}
          {canSubmit ? (
            <Button
              size="sm"
              disabled={submitMutation.isPending}
              onClick={() => submitMutation.mutate(current!)}
            >
              <Send size={13} />
              {submitMutation.isPending ? 'Đang gửi…' : 'Gửi Workshop'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 p-4 text-[11px]">
        {listQuery.isPending ? (
          <p role="status" className="text-muted">Đang tải thông tin phụ kiện trước bàn giao…</p>
        ) : null}

        {listQuery.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <span>Không tải được yêu cầu phụ kiện: {accessoryErrorMessage(listQuery.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
              Thử tải lại
            </Button>
          </div>
        ) : null}

        {actionNotice ? (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
            {actionNotice}
          </p>
        ) : null}

        {submitError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
            <span>Gửi Workshop thất bại: {submitError}</span>
            {canSubmit ? (
              <Button
                variant="outline"
                size="sm"
                disabled={submitMutation.isPending}
                onClick={() => submitMutation.mutate(current!)}
              >
                Thử gửi lại
              </Button>
            ) : null}
          </div>
        ) : null}

        {syncError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <div>
              <p className="font-bold">Chưa đồng bộ được</p>
              <p className="mt-0.5 text-[10.5px]">{syncError.message}</p>
            </div>
            {editable && current ? (
              <Button
                variant="outline"
                size="sm"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate({ salesRequestId: current.id, contractId: current.contractId })}
              >
                Thử đồng bộ lại
              </Button>
            ) : null}
          </div>
        ) : null}

        {editable && formMode !== null ? (
          <form onSubmit={handleSaveDraft} className="space-y-3 rounded-xl border border-line bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-extrabold text-ink">
                {formMode === 'edit' ? 'Chỉnh sửa nháp yêu cầu phụ kiện' : 'Tạo yêu cầu phụ kiện trước bàn giao'}
              </p>
              {formMode === 'edit' && current ? (
                <span className="text-[10px] text-muted">
                  Phiên bản v{current.requestVersion} · Revision {editingDraft.current?.revision}
                </span>
              ) : null}
            </div>

            {formError ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[10.5px] text-red-900">
                {formError}
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                  Mã tham chiếu thỏa thuận *
                </span>
                <input
                  type="text"
                  value={formState.agreementReference}
                  onChange={(event) =>
                    setFormState((prev) => ({ ...prev, agreementReference: event.target.value }))
                  }
                  placeholder="VD: HD-2026-0001-PK"
                  className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">
                  Thời gian mong muốn hoàn tất
                </span>
                <input
                  type="datetime-local"
                  value={formState.desiredCompletionAt}
                  onChange={(event) =>
                    setFormState((prev) => ({ ...prev, desiredCompletionAt: event.target.value }))
                  }
                  className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">Ghi chú</span>
              <input
                type="text"
                value={formState.notes}
                onChange={(event) => setFormState((prev) => ({ ...prev, notes: event.target.value }))}
                placeholder="Ghi chú lắp đặt gửi Workshop (nếu có)"
                className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wide text-muted">
                  Danh sách phụ kiện *
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFormState((prev) => ({ ...prev, items: [...prev.items, emptyDraftItem()] }))
                  }
                >
                  <Plus size={12} /> Thêm dòng
                </Button>
              </div>

              {formState.items.map((item, index) => (
                <div key={item.rowId} className="grid gap-2 rounded-lg border border-line bg-white p-2.5 sm:grid-cols-12 sm:items-end">
                  <AccessoryCatalogPicker
                    rowNumber={index + 1}
                    disabled={saveDraftMutation.isPending}
                    onSelect={(fields) =>
                      setFormState((prev) => ({
                        ...prev,
                        items: prev.items.map((row) => row.rowId === item.rowId ? { ...row, ...fields } : row),
                      }))
                    }
                  />
                  <label className="space-y-1 sm:col-span-3">
                    <span className="block text-[10px] text-muted">Mã SKU *</span>
                    <input
                      type="text"
                      aria-label={`Mã SKU dòng ${index + 1}`}
                      value={item.partNumber}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          items: prev.items.map((row, idx) =>
                            idx === index ? { ...row, partNumber: event.target.value } : row,
                          ),
                        }))
                      }
                      placeholder="VD: PK-CAM-01"
                      className="h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-4">
                    <span className="block text-[10px] text-muted">Tên phụ kiện</span>
                    <input
                      type="text"
                      aria-label={`Tên phụ kiện dòng ${index + 1}`}
                      value={item.itemName}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          items: prev.items.map((row, idx) =>
                            idx === index ? { ...row, itemName: event.target.value } : row,
                          ),
                        }))
                      }
                      placeholder="Camera hành trình"
                      className="h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="block text-[10px] text-muted">Số lượng *</span>
                    <input
                      type="number"
                      min={1}
                      aria-label={`Số lượng dòng ${index + 1}`}
                      value={item.quantityRequested}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          items: prev.items.map((row, idx) =>
                            idx === index ? { ...row, quantityRequested: event.target.value } : row,
                          ),
                        }))
                      }
                      className="h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 pb-1.5 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={item.mandatoryBeforeHandover}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          items: prev.items.map((row, idx) =>
                            idx === index
                              ? { ...row, mandatoryBeforeHandover: event.target.checked }
                              : row,
                          ),
                        }))
                      }
                    />
                    <span className="text-[10px] font-medium text-ink">Bắt buộc</span>
                  </label>
                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      aria-label={`Xóa dòng ${index + 1}`}
                      disabled={formState.items.length <= 1}
                      onClick={() =>
                        setFormState((prev) => ({
                          ...prev,
                          items: prev.items.filter((_, idx) => idx !== index),
                        }))
                      }
                      className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saveDraftMutation.isPending}
                onClick={() => {
                  setFormMode(null);
                  setFormError('');
                }}
              >
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={saveDraftMutation.isPending}>
                {saveDraftMutation.isPending ? 'Đang lưu nháp…' : 'Lưu nháp'}
              </Button>
            </div>
          </form>
        ) : null}

        {!listQuery.isPending && !listQuery.isError && !current && formMode === null ? (
          <p className="rounded-xl bg-slate-50 p-3 text-muted">
            Chưa có yêu cầu lắp phụ kiện trước bàn giao cho hợp đồng này.
          </p>
        ) : null}

        {current ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {controlMeta ? (
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${controlMeta.tone}`}>
                  {controlMeta.label}
                </span>
              ) : null}
              {current.handoverGateSatisfied ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 size={12} /> Đủ điều kiện bàn giao
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  <AlertTriangle size={12} /> Chưa đủ điều kiện bàn giao
                </span>
              )}
              <span className="text-[10px] text-muted">
                Phiên bản v{current.requestVersion} · Revision {current.revision} · Thỏa thuận:{' '}
                <strong className="text-ink">{current.agreementReference}</strong>
              </span>
            </div>

            {!current.handoverGateSatisfied && gateReasons.length > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-amber-900">
                <p className="font-bold">Lý do chưa đủ điều kiện bàn giao:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10.5px]">
                  {gateReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Xác nhận Workshop</p>
                <p className="mt-1 font-semibold text-ink">
                  {workshopConfirmationStatusLabel(current.workshopConfirmation?.status)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Tiến độ lắp đặt</p>
                <p className="mt-1 font-semibold text-ink">
                  {workshopExecutionStatusLabel(current.workshopExecutionStatus)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">QC Workshop</p>
                <p className="mt-1 font-semibold text-ink">
                  {workshopQcStatusLabel(current.qcStatus)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Job Card / QC Ref</p>
                <p className="mt-1 font-mono text-[10px] text-ink">
                  {current.jobCardId ? `JC: ${current.jobCardId.slice(0, 8)}` : 'Chưa gắn JC'} ·{' '}
                  {current.qcInspectionId ? `QC: ${current.qcInspectionId.slice(0, 8)}` : 'Chưa có QC'}
                </p>
              </div>
            </div>

            {current.workshopConfirmation ? (
              <div className="space-y-2 rounded-xl border border-line bg-slate-50/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-ink">Lịch &amp; ETA từ Workshop</p>
                  {current.workshopExecutionStatus === 'WAITING_PARTS' ? (
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                      WAITING_PARTS · Đang chờ phụ tùng
                    </span>
                  ) : null}
                </div>
                <dl className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Bắt đầu dự kiến
                    </dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {formatAccessoryDateTime(current.workshopConfirmation.estimatedStartAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Hoàn thành dự kiến
                    </dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {formatAccessoryDateTime(current.workshopConfirmation.estimatedCompletionAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      ETA phụ tùng chung
                    </dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {formatAccessoryDateTime(current.workshopConfirmation.partsEta)}
                    </dd>
                  </div>
                </dl>
                {current.workshopConfirmation.scheduleChangeReason ? (
                  <p className="text-[10.5px] text-amber-900">
                    <span className="font-bold">Lý do dời lịch:</span>{' '}
                    {current.workshopConfirmation.scheduleChangeReason}
                  </p>
                ) : null}
              </div>
            ) : null}

            {current.workshopConfirmation?.shortageItems &&
            current.workshopConfirmation.shortageItems.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                <p className="text-[11px] font-bold text-amber-950">
                  Danh sách phụ kiện thiếu từ Workshop ({current.workshopConfirmation.shortageItems.length} SKU)
                </p>
                <div className="overflow-x-auto rounded-lg border border-amber-200/80 bg-white">
                  <table className="w-full min-w-[440px] text-left">
                    <thead className="bg-amber-50 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                      <tr>
                        <th className="px-3 py-2">Mã SKU</th>
                        <th className="px-3 py-2">Tên phụ kiện</th>
                        <th className="px-3 py-2 text-right">SL thiếu</th>
                        <th className="px-3 py-2 text-right">ETA riêng SKU</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100 text-[11px]">
                      {current.workshopConfirmation.shortageItems.map((shortage) => (
                        <tr key={shortage.partNumber}>
                          <td className="px-3 py-2 font-mono font-semibold text-ink">
                            {shortage.partNumber}
                          </td>
                          <td className="px-3 py-2 text-ink">
                            {shortage.partName?.trim() ? shortage.partName : 'Chưa có tên'}
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums text-amber-900">
                            {shortage.missingQuantity}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-ink">
                            {formatAccessoryDateTime(shortage.eta, 'Chưa có ETA riêng')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {current.sourcedPricing ? (
              <div className="space-y-2 rounded-xl border border-line bg-slate-50/50 p-3 text-[10.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-ink">
                    Báo giá tham chiếu từ Workshop
                    {current.sourcedPricing.pricingReference
                      ? ` (${current.sourcedPricing.pricingReference})`
                      : ''}
                  </p>
                  <span className="text-[10.5px] text-muted">
                    Hạn báo giá:{' '}
                    <strong className="tabular-nums text-ink">
                      {formatAccessoryDateTime(current.sourcedPricing.validUntil, '—')}
                    </strong>
                  </span>
                </div>
                <dl className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Tiền phụ kiện
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                      {formatOptionalVnd(current.sourcedPricing.partsTotalAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Công lắp đặt
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                      {formatOptionalVnd(current.sourcedPricing.laborTotalAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">
                      Tổng chi phí ước tính
                    </dt>
                    <dd className="mt-0.5 font-bold tabular-nums text-ink">
                      {formatOptionalVnd(current.sourcedPricing.estimatedTotalAmount)}
                    </dd>
                  </div>
                </dl>
                {current.sourcedPricing.note ? (
                  <p className="text-[10.5px] text-muted">
                    <span className="font-bold text-ink">Ghi chú báo giá:</span>{' '}
                    {current.sourcedPricing.note}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[460px] text-left">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2">Mã SKU</th>
                    <th className="px-3 py-2">Tên phụ kiện</th>
                    <th className="px-3 py-2 text-right">SL</th>
                    <th className="px-3 py-2 text-right">Bắt buộc trước bàn giao</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 text-[11px]">
                  {current.items.map((item) => (
                    <tr key={item.salesItemId}>
                      <td className="px-3 py-2 font-mono font-semibold text-ink">{item.partNumber}</td>
                      <td className="px-3 py-2 text-ink">{item.itemName ?? '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{item.quantityRequested}</td>
                      <td className="px-3 py-2 text-right">
                        {item.mandatoryBeforeHandover ? 'Bắt buộc' : 'Tùy chọn'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
