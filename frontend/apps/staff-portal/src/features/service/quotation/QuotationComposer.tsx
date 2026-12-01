import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import {
  createStaffQuotation,
  describeWorkshopError,
  listStaffJobTasks,
  type StaffQuotation,
  type StaffQuotationPart,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Drawer, Field, Input, Select } from '@mekong/ui';
import { formatVND } from '@mekong/ui';
import { laborOfTasks } from './quotation-utils';

interface PartRow extends StaffQuotationPart {
  key: string;
}

let rowSeq = 0;
const emptyRow = (): PartRow => ({ key: `row-${++rowSeq}`, partNumber: '', partName: '', quantity: 1, unitPrice: 0 });

interface QuotationComposerProps {
  open: boolean;
  onClose: () => void;
  jobCardOptions: { id: string; label: string }[];
  initialJobCardId?: string;
  onCreated: (quotation: StaffQuotation, jobCardId: string) => void;
}

export function QuotationComposer({ open, onClose, jobCardOptions, initialJobCardId, onCreated }: QuotationComposerProps) {
  const [jobCardId, setJobCardId] = useState(initialJobCardId ?? jobCardOptions[0]?.id ?? '');
  const [taxRate, setTaxRate] = useState('10');
  const [parts, setParts] = useState<PartRow[]>([emptyRow()]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setJobCardId(initialJobCardId ?? jobCardOptions[0]?.id ?? '');
    setTaxRate('10');
    setParts([emptyRow()]);
    setError('');
    // Chỉ reset khi mở drawer; options/initialJobCardId được đọc tại thời điểm mở.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', jobCardId],
    queryFn: () => listStaffJobTasks(jobCardId),
    enabled: open && Boolean(jobCardId),
  });

  const createMutation = useMutation({
    mutationFn: (payload: StaffQuotationPart[]) =>
      createStaffQuotation(jobCardId, { parts: payload, taxRate: Number(taxRate || 0) / 100 }),
    onSuccess: (quotation) => {
      onCreated(quotation, jobCardId);
      onClose();
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không tạo được báo giá. Kiểm tra lại hạng mục và phụ tùng.'));
    },
  });

  const labor = laborOfTasks(tasksQuery.data ?? []);
  const validParts = parts.filter((row) => row.partNumber.trim() || row.partName.trim() || row.quantity > 1 || row.unitPrice > 0);
  const partsCost = validParts.reduce((sum, row) => sum + row.quantity * row.unitPrice, 0);
  const rate = Number(taxRate || 0) / 100;
  const taxAmount = (labor + partsCost) * rate;
  const grandTotal = labor + partsCost + taxAmount;

  const updateRow = (key: string, patch: Partial<PartRow>) => {
    setParts((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const submit = () => {
    setError('');
    if (!jobCardId) {
      setError('Chọn Job Card cần báo giá.');
      return;
    }
    if ((tasksQuery.data ?? []).length === 0) {
      setError('Job Card chưa có hạng mục công việc. Ghi nhận hạng mục trước khi báo giá.');
      return;
    }
    const invalid = validParts.find(
      (row) => !row.partNumber.trim() || !Number.isFinite(row.quantity) || row.quantity <= 0 || row.unitPrice < 0,
    );
    if (invalid) {
      setError('Mỗi phụ tùng cần mã hàng, số lượng lớn hơn 0 và đơn giá không âm.');
      return;
    }
    createMutation.mutate(
      validParts.map((row) => ({
        partNumber: row.partNumber.trim(),
        partName: row.partName.trim() || row.partNumber.trim(),
        quantity: row.quantity,
        unitPrice: row.unitPrice,
      })),
    );
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Tạo báo giá dịch vụ"
      sub="Tiền công lấy từ hạng mục Job Card; phụ tùng nhập tay để giữ qua Parts service khi khách duyệt."
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={createMutation.isPending}>
            Hủy
          </Button>
          <Button onClick={submit} disabled={createMutation.isPending || !jobCardId}>
            {createMutation.isPending ? 'Đang tạo…' : 'Tạo bản nháp'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {jobCardOptions.length > 1 ? (
          <Field label="Job Card" required>
            <Select value={jobCardId} onChange={(event) => setJobCardId(event.target.value)}>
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

        <Field label="Thuế GTGT (%)">
          <Input value={taxRate} onChange={(event) => setTaxRate(event.target.value)} inputMode="numeric" />
        </Field>

        <Card>
          <CardHead
            title="Công lao động từ hạng mục"
            sub={`${tasksQuery.data?.length ?? 0} hạng mục · BE tính lại khi tạo báo giá`}
            action={<Badge tone="neutral">{formatVND(labor)}</Badge>}
          />
          <div className="divide-y divide-line/70">
            {(tasksQuery.data ?? []).map((task) => (
              <div key={task.id} className="flex items-center justify-between gap-3 px-4 py-2 text-[11.5px]">
                <span className="min-w-0 truncate text-ink">{task.taskName}</span>
                <span className="shrink-0 tabular-nums text-muted">
                  {task.standardLaborHours} h × {formatVND(task.hourlyRate)}
                </span>
              </div>
            ))}
            {!tasksQuery.isPending && (tasksQuery.data ?? []).length === 0 ? (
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
              <div key={row.key} className="grid grid-cols-2 gap-2 rounded-xl border border-line p-2.5">
                <Input
                  placeholder="Mã phụ tùng"
                  value={row.partNumber}
                  onChange={(event) => updateRow(row.key, { partNumber: event.target.value })}
                />
                <Input
                  placeholder="Tên phụ tùng"
                  value={row.partName}
                  onChange={(event) => updateRow(row.key, { partName: event.target.value })}
                />
                <Input
                  placeholder="SL"
                  inputMode="numeric"
                  value={String(row.quantity)}
                  onChange={(event) => updateRow(row.key, { quantity: Number(event.target.value) || 0 })}
                />
                <div className="flex items-center gap-1.5">
                  <Input
                    placeholder="Đơn giá"
                    inputMode="numeric"
                    value={String(row.unitPrice)}
                    onChange={(event) => updateRow(row.key, { unitPrice: Number(event.target.value) || 0 })}
                  />
                  <button
                    type="button"
                    aria-label="Bỏ phụ tùng"
                    className="shrink-0 text-muted transition-colors hover:text-red-600"
                    onClick={() => setParts((rows) => (rows.length === 1 ? [emptyRow()] : rows.filter((item) => item.key !== row.key)))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex flex-col gap-1.5 rounded-xl border border-line px-4 py-3 text-[11.5px]">
          <div className="flex justify-between">
            <span className="text-muted">Công lao động</span>
            <span className="tabular-nums">{formatVND(labor)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Phụ tùng</span>
            <span className="tabular-nums">{formatVND(partsCost)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Thuế GTGT ({taxRate || 0}%)</span>
            <span className="tabular-nums">{formatVND(taxAmount)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-line pt-2">
            <span className="font-extrabold text-ink">Tổng cộng</span>
            <span className="font-extrabold text-ink tabular-nums">{formatVND(grandTotal)}</span>
          </div>
        </div>

        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {error}
          </p>
        ) : null}

        <p className="text-[10.5px] text-muted">
          Bản mới sẽ tăng phiên bản và thay thế báo giá hiện hành. Sau khi tạo, bấm “Gửi khách” để khách duyệt trên
          cổng khách hàng — chỉ khi khách duyệt BE mới giữ phụ tùng.
        </p>
      </div>
    </Drawer>
  );
}
