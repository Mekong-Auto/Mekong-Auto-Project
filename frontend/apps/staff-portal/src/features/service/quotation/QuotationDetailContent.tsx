import { Badge } from '@mekong/ui';
import { formatDateTime, formatVND } from '@mekong/ui';
import type { StaffJobTask, StaffQuotation } from '@mekong/api-client';
import { statusOf } from '../../../shared/lib/status';
import { partsTotal, quotationPartsOf } from './quotation-utils';

interface QuotationDetailContentProps {
  quotation: StaffQuotation;
  /** Danh sách hạng mục của Job Card để hiển thị tên thay vì UUID rút gọn. */
  tasks?: Pick<StaffJobTask, 'id' | 'taskName'>[];
}

export function QuotationDetailContent({ quotation, tasks = [] }: QuotationDetailContentProps) {
  const parts = quotationPartsOf(quotation);
  const taskNameById = new Map(tasks.map((task) => [task.id, task.taskName]));
  const inspectionFee = quotation.totalInspectionFee ?? 0;
  const taxPercent =
    quotation.taxRate != null && Number.isFinite(quotation.taxRate)
      ? `${Number((quotation.taxRate * 100).toFixed(2))}%`
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Badge tone={statusOf(quotation.status).tone}>{statusOf(quotation.status).label}</Badge>
          {quotation.partsReservedAt ? (
            <Badge tone="success">Đã giữ phụ tùng</Badge>
          ) : null}
        </div>
        {quotation.current ? <span className="text-[10.5px] font-bold text-muted">Bản hiện hành</span> : null}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-line p-3 text-[11.5px]">
        <div className="flex justify-between">
          <span className="text-muted">Công lao động</span>
          <span className="font-semibold tabular-nums">{formatVND(quotation.totalLaborCost)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Phụ tùng</span>
          <span className="font-semibold tabular-nums">{formatVND(quotation.totalPartsCost)}</span>
        </div>
        {inspectionFee > 0 ? (
          <div className="flex justify-between">
            <span className="text-muted">Phí kiểm tra</span>
            <span className="font-semibold tabular-nums">{formatVND(inspectionFee)}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span className="text-muted">Thuế GTGT{taxPercent ? ` (${taxPercent})` : ''}</span>
          <span className="font-semibold tabular-nums">{formatVND(quotation.taxAmount)}</span>
        </div>
        <div className="mt-1 flex justify-between border-t border-line pt-2">
          <span className="font-extrabold text-ink">Tổng cộng</span>
          <span className="font-extrabold text-ink tabular-nums">{formatVND(quotation.grandTotal)}</span>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">Phụ tùng</p>
        {parts.length === 0 ? (
          <p className="rounded-xl bg-mist px-3 py-2.5 text-[11px] text-muted">Báo giá chỉ có công lao động.</p>
        ) : (
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-line text-[9.5px] font-extrabold tracking-[0.1em] text-muted uppercase">
                <th className="py-1.5">Mã</th>
                <th className="py-1.5">Tên</th>
                <th className="py-1.5">Hạng mục</th>
                <th className="py-1.5 text-right">SL</th>
                <th className="py-1.5 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part, index) => (
                <tr key={`${part.partNumber}-${index}`} className="border-b border-line/60 last:border-0">
                  <td className="py-1.5 font-mono text-[10px] text-muted">{part.partNumber}</td>
                  <td className="py-1.5">{part.partName}</td>
                  <td className="py-1.5 text-[10.5px] text-muted" title={part.taskId ?? undefined}>
                    {part.taskId
                      ? (taskNameById.get(part.taskId) ?? `Hạng mục ${part.taskId.slice(0, 8)}`)
                      : '—'}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{part.quantity}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">
                    {formatVND(part.quantity * part.unitPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-1.5 text-right text-[10.5px] text-muted">Tổng phụ tùng: {formatVND(partsTotal(parts))}</p>
      </div>

      <div className="flex flex-col gap-1.5 text-[11px] text-muted">
        <p>Tạo: {quotation.createdAt ? formatDateTime(quotation.createdAt) : '—'}</p>
        <p>Gửi khách: {quotation.sentAt ? formatDateTime(quotation.sentAt) : 'Chưa gửi'}</p>
        {quotation.customerApprovedAt ? (
          <p className="text-emerald-700">Khách duyệt: {formatDateTime(quotation.customerApprovedAt)}</p>
        ) : null}
        {quotation.customerRejectedAt ? (
          <p className="text-red-600">
            Khách từ chối: {formatDateTime(quotation.customerRejectedAt)}
            {quotation.rejectionReason ? ` — ${quotation.rejectionReason}` : ''}
          </p>
        ) : null}
        {quotation.partsReservedAt ? (
          <p className="text-emerald-700">Giữ phụ tùng: {formatDateTime(quotation.partsReservedAt)}</p>
        ) : null}
      </div>

      <p className="rounded-xl bg-mist p-3 text-[10.5px] leading-relaxed text-muted">
        Khách duyệt trên cổng khách hàng sẽ kích hoạt giữ phụ tùng ở Parts service; badge “Đã giữ phụ tùng” xuất hiện
        khi bước đó thành công. Phụ tùng gắn hạng mục chưa được duyệt hoặc không do khách chi trả bị loại khỏi tổng và
        không giữ kho; phụ tùng không gắn hạng mục vẫn được tính.
      </p>
    </div>
  );
}
