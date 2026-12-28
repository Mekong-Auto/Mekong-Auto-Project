import { DropdownSelect as Select } from '../../../shared/components/dropdown-select';
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import {
  createStaffQuotation,
  describeWorkshopError,
  listStaffJobTasks,
  type CreateStaffQuotationPart,
  type StaffJobTask,
  type StaffQuotation,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Drawer, Field, Input } from '@mekong/ui';
import { formatVND } from '@mekong/ui';
import {
  DEFAULT_TAX_RATE_PERCENT,
  isEligibleQuotationTask,
  laborOfTasks,
  quotationPartsOf,
  quotationTaxRatePercent,
} from './quotation-utils';

interface PartRow extends CreateStaffQuotationPart {
  key: string;
}

let rowSeq = 0;
const emptyRow = (): PartRow => ({ key: `row-${++rowSeq}`, partNumber: '', quantity: 1, taskId: null });

function rowsOf(quotation?: StaffQuotation | null): PartRow[] {
  const parsed = quotation ? quotationPartsOf(quotation) : [];
  if (parsed.length === 0) return [emptyRow()];
  return parsed.map((part) => ({
    key: `row-${++rowSeq}`,
    partNumber: part.partNumber,
    quantity: part.quantity,
    ...(part.taskId ? { taskId: part.taskId } : {}),
  }));
}

interface QuotationComposerProps {
  open: boolean;
  onClose: () => void;
  jobCardOptions: { id: string; label: string }[];
  initialJobCardId?: string;
  /** Có giá trị = đang chỉnh sửa bản nháp; lưu sẽ tạo phiên bản mới thay bản hiện hành. */
  initialQuotation?: StaffQuotation | null;
  /** Job Card đã có báo giá khách duyệt — bản mới là vòng phát sinh/điều chỉnh. */
  hasApprovedQuotation?: boolean;
  onCreated: (quotation: StaffQuotation, jobCardId: string) => void;
}

export function QuotationComposer({
  open,
  onClose,
  jobCardOptions,
  initialJobCardId,
  initialQuotation,
  hasApprovedQuotation,
  onCreated,
}: QuotationComposerProps) {
  const [jobCardId, setJobCardId] = useState(initialJobCardId ?? jobCardOptions[0]?.id ?? '');
  const [taxRate, setTaxRate] = useState(DEFAULT_TAX_RATE_PERCENT);
  const [parts, setParts] = useState<PartRow[]>([emptyRow()]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setJobCardId(initialQuotation?.jobCardId ?? initialJobCardId ?? jobCardOptions[0]?.id ?? '');
    setTaxRate(quotationTaxRatePercent(initialQuotation));
    setParts(rowsOf(initialQuotation));
    setError('');
    // Chỉ reset khi mở drawer; options/initialQuotation được đọc tại thời điểm mở.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', jobCardId],
    queryFn: () => listStaffJobTasks(jobCardId),
    enabled: open && Boolean(jobCardId),
  });
  const tasks = tasksQuery.data ?? [];

  const createMutation = useMutation({
    mutationFn: (input: { parts: CreateStaffQuotationPart[]; taxRate: number }) =>
      createStaffQuotation(jobCardId, input),
    onSuccess: (quotation) => {
      onCreated(quotation, jobCardId);
      onClose();
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không tạo được báo giá. Kiểm tra lại hạng mục và phụ tùng.'));
    },
  });

  const labor = laborOfTasks(tasks);
  const validParts = parts.filter((row) => row.partNumber.trim());
  const inspectionFee = initialQuotation?.totalInspectionFee ?? 0;
  const percent = Number(taxRate.trim().replace(',', '.'));
  const rate = Number.isFinite(percent) && percent >= 0 ? percent / 100 : 0;
  const taxAmount = (labor + inspectionFee) * rate;
  const grandTotal = labor + inspectionFee + taxAmount;

  const updateRow = (key: string, patch: Partial<PartRow>) => {
    setParts((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const submit = () => {
    setError('');
    if (!jobCardId) {
      setError('Chọn Job Card cần báo giá.');
      return;
    }
    if (tasks.length === 0) {
      setError('Job Card chưa có hạng mục công việc. Ghi nhận hạng mục trước khi báo giá.');
      return;
    }
    const percentRaw = taxRate.trim().replace(',', '.');
    const percentValue = Number(percentRaw);
    if (!percentRaw || !Number.isFinite(percentValue) || percentValue < 0 || percentValue > 100) {
      setError('Thuế GTGT (%) phải là số từ 0 đến 100.');
      return;
    }
    const invalid = validParts.find(
      (row) => !row.partNumber.trim() || !Number.isInteger(row.quantity) || row.quantity <= 0,
    );
    if (invalid) {
      setError('Mỗi phụ tùng cần mã hàng và số lượng là số nguyên lớn hơn 0.');
      return;
    }
    createMutation.mutate({
      parts: validParts.map((row) => ({
        partNumber: row.partNumber.trim(),
        quantity: row.quantity,
        ...(row.taskId ? { taskId: row.taskId } : {}),
      })),
      taxRate: Number((percentValue / 100).toFixed(4)),
    });
  };

  const taskOptionsFor = (row: PartRow): StaffJobTask[] => {
    if (!row.taskId || tasks.some((task) => task.id === row.taskId)) return tasks;
    return [
      {
        id: row.taskId,
        jobCardId,
        taskName: `Hạng mục ${row.taskId.slice(0, 8)} (không còn trong phiếu)`,
        standardLaborHours: 0,
        hourlyRate: 0,
        status: 'CANCELLED',
      },
      ...tasks,
    ];
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={initialQuotation ? `Chỉnh sửa báo giá v${initialQuotation.quotationVersion}` : 'Tạo báo giá dịch vụ'}
      sub={
        initialQuotation
          ? 'Lưu sẽ tạo phiên bản mới thay bản hiện hành; bản đã gửi khách không bị sửa.'
          : 'Tiền công lấy từ hạng mục Job Card; phụ tùng chọn theo mã, giá lấy từ Parts catalog.'
      }
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={createMutation.isPending}>
            Hủy
          </Button>
          <Button onClick={submit} disabled={createMutation.isPending || !jobCardId}>
            {createMutation.isPending ? 'Đang lưu…' : initialQuotation ? 'Lưu bản chỉnh sửa' : 'Tạo bản nháp'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {jobCardOptions.length > 1 ? (
          <Field label="Job Card" required>
            <Select
              value={jobCardId}
              onChange={(event) => {
                const nextId = event.target.value;
                setJobCardId(nextId);
                setParts([emptyRow()]);
                setError('');
              }}
            >
              {jobCardOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div className="rounded-xl border border-line px-3 py-2 text-[11.5px]">
            <span className="text-muted">Job Card: </span>
            <span className="font-bold text-ink">{jobCardOptions[0]?.label ?? '—'}</span>
          </div>
        )}

        <Field label="Thuế GTGT (%)" hint="Nhập phần trăm (VD 10). BE lưu tỷ lệ 0..1 và validate trong khoảng 0–100%.">
          <Input value={taxRate} onChange={(event) => setTaxRate(event.target.value)} inputMode="decimal" />
        </Field>

        <Card>
          <CardHead
            title="Công lao động từ hạng mục"
            sub={`${tasks.length} hạng mục · ${tasks.filter(isEligibleQuotationTask).length} đủ điều kiện tính công · BE tính lại khi tạo báo giá`}
            action={<Badge tone="neutral">{formatVND(labor)}</Badge>}
          />
          <div className="divide-y divide-line/70">
            {tasks.map((task) => (
              <div
                key={task.id}
                className={`flex items-center justify-between gap-3 px-4 py-2 text-[11.5px] ${
                  isEligibleQuotationTask(task) ? '' : 'opacity-60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ink">{task.taskName}</p>
                  {!isEligibleQuotationTask(task) ? (
                    <p className="text-[10px] text-muted">
                      Không tính tiền công (chưa duyệt, bảo hành/triệu hồi, đã huỷ hoặc chẩn đoán)
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 tabular-nums text-muted">
                  {task.standardLaborHours} h × {formatVND(task.hourlyRate)}
                </span>
              </div>
            ))}
            {!tasksQuery.isPending && tasks.length === 0 ? (
              <p className="px-4 py-4 text-center text-[11px] text-amber-700">
                Chưa có hạng mục — báo giá sẽ bị BE từ chối cho tới khi ghi nhận ít nhất 1 hạng mục.
              </p>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHead
            title="Phụ tùng trong báo giá"
            sub="Để trống nếu chỉ có công lao động."
            action={
              <Button size="sm" variant="outline" onClick={() => setParts((rows) => [...rows, emptyRow()])}>
                <Plus size={13} /> Thêm mã
              </Button>
            }
          />
          <div className="flex flex-col gap-3 px-4 py-3">
            {parts.map((row) => (
              <div key={row.key} className="flex flex-col gap-2 rounded-xl border border-line p-2.5">
                <div className="grid grid-cols-[minmax(0,1fr)_90px_auto] items-center gap-2">
                  <Input
                    placeholder="Mã phụ tùng (VD: 90915-YZZD4)"
                    value={row.partNumber}
                    onChange={(event) => updateRow(row.key, { partNumber: event.target.value })}
                  />
                  <Input
                    placeholder="SL"
                    inputMode="numeric"
                    value={String(row.quantity)}
                    onChange={(event) => updateRow(row.key, { quantity: Number(event.target.value) || 0 })}
                  />
                  <button
                    type="button"
                    aria-label="Bỏ phụ tùng"
                    className="shrink-0 px-1 text-muted transition-colors hover:text-red-600"
                    onClick={() => setParts((rows) => (rows.length === 1 ? [emptyRow()] : rows.filter((item) => item.key !== row.key)))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <Select
                  value={row.taskId ?? ''}
                  aria-label={`Hạng mục cho phụ tùng ${row.partNumber.trim() || ''}`.trim()}
                  onChange={(event) => updateRow(row.key, { taskId: event.target.value || null })}
                >
                  <option value="">Không gắn hạng mục (vẫn tính vào tổng)</option>
                  {taskOptionsFor(row).map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.taskName}
                      {isEligibleQuotationTask(task) ? '' : ' · chưa đủ điều kiện'}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
            <p className="text-[10.5px] text-muted">
              Tên và đơn giá lấy tự động từ Parts catalog khi tạo; mã không tồn tại hoặc ngừng kinh doanh sẽ bị từ chối.
              Phụ tùng gắn hạng mục chưa đủ điều kiện sẽ bị BE loại khỏi tổng khi khách duyệt.
            </p>
          </div>
        </Card>

        <div className="flex flex-col gap-1.5 rounded-xl border border-line px-4 py-3 text-[11.5px]">
          <div className="flex justify-between">
            <span className="text-muted">
              Công lao động ({tasks.filter(isEligibleQuotationTask).length} hạng mục đủ điều kiện)
            </span>
            <span className="tabular-nums">{formatVND(labor)}</span>
          </div>
          {inspectionFee > 0 ? (
            <div className="flex justify-between">
              <span className="text-muted">Phí kiểm tra</span>
              <span className="tabular-nums">{formatVND(inspectionFee)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span className="text-muted">Phụ tùng ({validParts.length} mã)</span>
            <span className="text-muted">giá theo catalog · chưa cộng tạm tính</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">
              Thuế GTGT tạm tính {Number.isFinite(percent) ? percent : 0}%
            </span>
            <span className="tabular-nums">{formatVND(taxAmount)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-line pt-2">
            <span className="font-extrabold text-ink">Tạm tính (chưa gồm phụ tùng)</span>
            <span className="font-extrabold text-ink tabular-nums">{formatVND(grandTotal)}</span>
          </div>
          <p className="text-[10px] text-muted">
            BE tính thuế trên công đủ điều kiện + phụ tùng đủ điều kiện + phí kiểm tra của Job Card, nên tổng cuối cùng
            có thể cao hơn phần tạm tính chưa gồm phụ tùng.
          </p>
        </div>

        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {error}
          </p>
        ) : null}

        <p className="text-[10.5px] text-muted">
          {initialQuotation
            ? 'Bản nháp chỉ cố vấn thấy. Lưu sẽ tăng phiên bản; bản đã gửi khách là bất biến, muốn đổi phải gửi lại bản mới.'
            : hasApprovedQuotation
              ? 'Job Card đã có báo giá khách duyệt. Bản này là vòng phát sinh/điều chỉnh: bản gốc giữ nguyên, khách duyệt lại phần thay đổi.'
              : 'Bản mới sẽ tăng phiên bản và thay thế báo giá hiện hành. Sau khi tạo, bấm “Gửi khách” để khách duyệt trên cổng khách hàng — chỉ khi khách duyệt BE mới giữ phụ tùng.'}
        </p>
      </div>
    </Drawer>
  );
}
