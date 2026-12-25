import {
  BadgeCheck,
  Building2,
  CarFront,
  CheckCircle2,
  Clock3,
  FileText,
  KeyRound,
  Receipt,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import {
  contractItemTypeLabel,
  contractStatusMeta,
  formatOptionalDate,
  formatOptionalDateTime,
  formatOptionalVND,
  handoverStatusLabel,
  holdTypeLabel,
  loanStatusLabel,
  paymentMethodLabel,
  registrationStatusLabel,
  reservationStatusLabel,
  toNumericMoney,
} from './ContractLabels';
import type { CustomerContractProgressDto } from '../../services/customer-contracts';
import { formatVND } from '../../lib/format';

interface TimelineStep {
  key: string;
  label: string;
  detail: string;
  done: boolean;
}

function pickLatestRegistrationExpense(
  expenses: CustomerContractProgressDto['registrationExpenses'],
) {
  if (expenses.length === 0) return null;
  let latest = expenses[0]!;
  let latestTime = Date.parse(latest.updatedAt);
  for (let i = 1; i < expenses.length; i += 1) {
    const candidate = expenses[i]!;
    const candidateTime = Date.parse(candidate.updatedAt);
    if (
      !Number.isNaN(candidateTime) &&
      (Number.isNaN(latestTime) || candidateTime > latestTime)
    ) {
      latest = candidate;
      latestTime = candidateTime;
    }
  }
  return latest;
}

function buildTimeline(progress: CustomerContractProgressDto): TimelineStep[] {
  const { contract, reservation, registrationExpenses, handover } = progress;
  const cancelled = contract.contractStatus === 'CANCELLED';

  const latestExpense = pickLatestRegistrationExpense(registrationExpenses);

  return [
    {
      key: 'created',
      label: 'Lập hợp đồng',
      detail: `Ngày lập ${formatOptionalDate(contract.createdAt)}`,
      done: Boolean(contract.createdAt),
    },
    {
      key: 'reservation',
      label: 'Giữ xe / Cọc',
      detail: reservation
        ? `${reservationStatusLabel(reservation.status)} · ${
            reservation.depositConfirmed ? 'Đã xác nhận cọc' : 'Chưa xác nhận cọc'
          }`
        : 'Chưa có thông tin giữ xe',
      done: Boolean(reservation && reservation.depositConfirmed && !cancelled),
    },
    {
      key: 'signed',
      label: 'Ký hợp đồng',
      detail: contract.signedAt ? `Đã ký ${formatOptionalDateTime(contract.signedAt)}` : 'Chưa ký',
      done: Boolean(contract.signedAt) && !cancelled,
    },
    {
      key: 'payment',
      label: 'Thanh toán mua xe',
      detail:
        contract.contractStatus === 'FULLY_PAID'
          ? 'Đã thanh toán đủ (theo ghi nhận Sales)'
          : `Còn lại ${formatOptionalVND(contract.remainingAmount)} (theo ghi nhận Sales)`,
      done: contract.contractStatus === 'FULLY_PAID',
    },
    {
      key: 'registration',
      label: 'Chi phí đăng ký',
      detail: latestExpense
        ? `${registrationStatusLabel(latestExpense.status)}${
            latestExpense.licensePlateIssued ? ` · Biển số ${latestExpense.licensePlateIssued}` : ''
          }`
        : 'Chưa có hồ sơ chi phí đăng ký',
      done: Boolean(
        latestExpense && (latestExpense.status === 'COMPLETED' || latestExpense.status === 'SETTLED'),
      ),
    },
    {
      key: 'handover',
      label: 'Bàn giao xe',
      detail: handover
        ? `${handoverStatusLabel(handover.status)} · ${formatOptionalDateTime(handover.handoverDate)}`
        : 'Chưa bàn giao',
      done: Boolean(handover && handover.status === 'COMPLETED'),
    },
  ];
}

export function ContractProgressView({ progress }: { progress: CustomerContractProgressDto }) {
  const { contract, items, reservation, registrationExpenses, bankLoanDossiers, handover } = progress;
  const statusMeta = contractStatusMeta(contract.contractStatus);
  const timeline = buildTimeline(progress);
  const totalAmount = toNumericMoney(contract.totalPrice) ?? 0;
  const paidAmount = toNumericMoney(contract.paidAmount) ?? 0;
  const progressPercent =
    totalAmount > 0 ? Math.min(100, Math.max(0, Math.round((paidAmount / totalAmount) * 100))) : 0;

  return (
    <div className="min-w-0 space-y-5">
      {/* Timeline tiến độ thực tế từ BE */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
              Tiến độ hồ sơ mua xe
            </p>
            <h2 className="mt-1 text-base font-extrabold text-ink sm:text-lg">
              Hợp đồng {contract.contractNumber}
            </h2>
          </div>
          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
        </div>

        <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {timeline.map((step, index) => (
            <li
              key={step.key}
              className="flex items-start gap-3 rounded-2xl border border-line bg-mist/60 p-3.5"
            >
              <span
                className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  step.done ? 'bg-emerald-600 text-white' : 'bg-white text-muted ring-1 ring-line'
                }`}
              >
                {step.done ? <CheckCircle2 size={14} /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-ink">{step.label}</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* A. Thông tin hợp đồng */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <FileText size={18} className="text-brand-600" />
          <h3 className="text-[15px] font-extrabold text-ink">A. Thông tin hợp đồng</h3>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl bg-mist/70 p-3.5">
            <dt className="text-[11px] font-semibold text-muted uppercase">Mã hợp đồng</dt>
            <dd className="mt-1 text-sm font-bold text-ink">{contract.contractNumber}</dd>
          </div>
          <div className="rounded-2xl bg-mist/70 p-3.5">
            <dt className="text-[11px] font-semibold text-muted uppercase">Số khung (VIN)</dt>
            <dd className="mt-1 break-all font-mono text-sm font-bold text-ink">{contract.vin}</dd>
          </div>
          <div className="rounded-2xl bg-mist/70 p-3.5">
            <dt className="text-[11px] font-semibold text-muted uppercase">Trạng thái hợp đồng</dt>
            <dd className="mt-1">
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            </dd>
          </div>
          <div className="rounded-2xl bg-mist/70 p-3.5">
            <dt className="text-[11px] font-semibold text-muted uppercase">Ngày lập</dt>
            <dd className="mt-1 text-[13px] font-semibold text-ink">
              {formatOptionalDateTime(contract.createdAt)}
            </dd>
          </div>
          <div className="rounded-2xl bg-mist/70 p-3.5">
            <dt className="text-[11px] font-semibold text-muted uppercase">Ngày ký</dt>
            <dd className="mt-1 text-[13px] font-semibold text-ink">
              {formatOptionalDateTime(contract.signedAt, 'Chưa ký')}
            </dd>
          </div>
          <div className="rounded-2xl bg-mist/70 p-3.5">
            <dt className="text-[11px] font-semibold text-muted uppercase">Kiểm tra trước giao (PDI)</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <ShieldCheck
                size={15}
                className={contract.pdiPassedSnapshot ? 'text-emerald-600' : 'text-muted'}
              />
              {contract.pdiPassedSnapshot ? 'Đã ghi nhận đạt' : 'Chưa ghi nhận đạt'}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[12px] text-muted">
          Phương thức thanh toán dự kiến:{' '}
          <strong className="text-ink">
            {paymentMethodLabel(contract.paymentMethodExpected)}
          </strong>
        </p>
      </section>

      {/* B. Chi tiết hạng mục */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <CarFront size={18} className="text-brand-600" />
          <h3 className="text-[15px] font-extrabold text-ink">B. Chi tiết hạng mục</h3>
        </div>
        {items.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-mist/70 p-3.5 text-[13px] text-muted">
            Chưa có chi tiết hạng mục trên hợp đồng.
          </p>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="mt-4 space-y-2.5 md:hidden">
              {items.map((item) => (
                <div key={item.id} className="rounded-2xl border border-line p-3.5 text-[13px]">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-ink">{item.itemName}</p>
                    <Badge tone="neutral">{contractItemTypeLabel(item.itemType)}</Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[12px] text-muted">
                    <span>Số lượng: <strong className="text-ink">{item.quantity}</strong></span>
                    <span>Đơn giá: <strong className="text-ink">{formatOptionalVND(item.unitPrice)}</strong></span>
                    <span>Giảm giá: <strong className="text-ink">{formatOptionalVND(item.discountAmount)}</strong></span>
                    <span>Thành tiền: <strong className="text-ink">{formatOptionalVND(item.lineTotal)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop table */}
            <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-line md:block">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-mist text-[11px] font-bold text-muted uppercase">
                  <tr>
                    <th className="px-4 py-3">Tên hạng mục</th>
                    <th className="px-4 py-3">Loại</th>
                    <th className="px-4 py-3 text-right">SL</th>
                    <th className="px-4 py-3 text-right">Đơn giá</th>
                    <th className="px-4 py-3 text-right">Giảm giá</th>
                    <th className="px-4 py-3 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-semibold text-ink">{item.itemName}</td>
                      <td className="px-4 py-3 text-muted">{contractItemTypeLabel(item.itemType)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{item.quantity}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatOptionalVND(item.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatOptionalVND(item.discountAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-ink">
                        {formatOptionalVND(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* C. Tiến độ thanh toán */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Wallet size={18} className="text-emerald-600" />
          <h3 className="text-[15px] font-extrabold text-ink">C. Tiến độ thanh toán</h3>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-mist/70 p-4">
            <p className="text-[11px] font-semibold text-muted uppercase">Tổng giá trị hợp đồng</p>
            <p className="mt-1.5 text-lg font-extrabold tabular-nums text-ink">
              {formatOptionalVND(contract.totalPrice)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/70 p-4">
            <p className="text-[11px] font-semibold text-emerald-800 uppercase">
              Đã thanh toán (theo Sales)
            </p>
            <p className="mt-1.5 text-lg font-extrabold tabular-nums text-emerald-800">
              {formatOptionalVND(contract.paidAmount)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50/70 p-4">
            <p className="text-[11px] font-semibold text-amber-900 uppercase">
              Còn lại (theo Sales)
            </p>
            <p className="mt-1.5 text-lg font-extrabold tabular-nums text-amber-900">
              {formatOptionalVND(contract.remainingAmount)}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-[12px] font-semibold text-muted">
            <span>Tỷ lệ thanh toán theo ghi nhận của Sales</span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-mist">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
        <p className="mt-3 rounded-2xl border border-line bg-mist/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-muted">
          Số liệu trên được ghi nhận từ hệ thống Sales (không bao gồm tiền thu hộ chi phí đăng ký hoặc
          hạn mức vay ngân hàng). Giá trị đã thanh toán bằng {formatVND(0)} một mình không đủ để kết
          luận chưa nộp tiền cọc.
        </p>
      </section>

      {/* D. Giữ xe và tiền cọc */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <KeyRound size={18} className="text-brand-600" />
          <h3 className="text-[15px] font-extrabold text-ink">D. Giữ xe và tiền cọc</h3>
        </div>
        {reservation ? (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Hình thức giữ xe</dt>
              <dd className="mt-1 text-[13px] font-bold text-ink">
                {holdTypeLabel(reservation.holdType)}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Trạng thái giữ xe</dt>
              <dd className="mt-1 text-[13px] font-bold text-ink">
                {reservationStatusLabel(reservation.status)}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Xác nhận tiền cọc</dt>
              <dd className="mt-1 text-[13px] font-bold text-ink">
                {reservation.depositConfirmed ? 'Đã xác nhận cọc' : 'Chưa xác nhận cọc'}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Hiệu lực giữ xe</dt>
              <dd className="mt-1 text-[13px] font-semibold text-ink">
                {formatOptionalDateTime(reservation.expiresAt, 'Không giới hạn / Chưa ghi nhận')}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 rounded-2xl bg-mist/70 p-3.5 text-[13px] text-muted">
            Chưa có thông tin giữ xe gắn với hợp đồng này.
          </p>
        )}
      </section>

      {/* E. Chi phí đăng ký */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Receipt size={18} className="text-brand-600" />
          <h3 className="text-[15px] font-extrabold text-ink">E. Chi phí đăng ký</h3>
        </div>
        {registrationExpenses.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-mist/70 p-3.5 text-[13px] text-muted">
            Chưa ghi nhận hồ sơ chi phí đăng ký.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {registrationExpenses.map((expense) => (
              <div key={expense.id} className="rounded-2xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-ink">
                    Hồ sơ {expense.caseCode}
                    {expense.licensePlateIssued ? ` · Biển số: ${expense.licensePlateIssued}` : ''}
                  </p>
                  <Badge tone="neutral">{registrationStatusLabel(expense.status)}</Badge>
                </div>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Dự toán</dt>
                    <dd className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                      {formatOptionalVND(expense.estimatedTotal)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Đã thu hộ</dt>
                    <dd className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                      {formatOptionalVND(expense.totalCollected)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Chi thực tế</dt>
                    <dd className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                      {formatOptionalVND(expense.totalActualSpent, 'Chưa ghi nhận')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">
                      Chênh lệch hoàn / thu thêm
                    </dt>
                    <dd className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                      {formatOptionalVND(expense.refundOrSupplementAmount, 'Chưa ghi nhận')}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* F. Hồ sơ vay ngân hàng */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Building2 size={18} className="text-brand-600" />
          <h3 className="text-[15px] font-extrabold text-ink">F. Hồ sơ vay ngân hàng</h3>
        </div>
        {bankLoanDossiers.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-mist/70 p-3.5 text-[13px] text-muted">
            Không có hồ sơ vay ngân hàng gắn với hợp đồng này.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {bankLoanDossiers.map((loan) => (
              <div key={loan.id} className="rounded-2xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-ink">{loan.bankName}</p>
                  <Badge tone="neutral">{loanStatusLabel(loan.status)}</Badge>
                </div>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Số tiền đề nghị vay</dt>
                    <dd className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                      {formatOptionalVND(loan.loanAmountRequested)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Số tiền được duyệt</dt>
                    <dd className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                      {formatOptionalVND(loan.loanAmountApproved, 'Chưa ghi nhận')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Ngày giải ngân</dt>
                    <dd className="mt-0.5 text-[13px] font-semibold text-ink">
                      {formatOptionalDateTime(loan.disbursedAt, 'Chưa giải ngân')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Kỳ hạn vay</dt>
                    <dd className="mt-0.5 text-[13px] font-semibold text-ink">
                      {loan.loanTermMonths !== null ? `${loan.loanTermMonths} tháng` : 'Chưa ghi nhận'}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* G. Bàn giao */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <BadgeCheck size={18} className="text-emerald-600" />
          <h3 className="text-[15px] font-extrabold text-ink">G. Bàn giao xe</h3>
        </div>
        {handover ? (
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Trạng thái bàn giao</dt>
              <dd className="mt-1 text-[13px] font-bold text-ink">
                {handoverStatusLabel(handover.status)}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Thời gian bàn giao</dt>
              <dd className="mt-1 text-[13px] font-semibold text-ink">
                {formatOptionalDateTime(handover.handoverDate)}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/70 p-3.5">
              <dt className="text-[11px] font-semibold text-muted uppercase">Số VIN bàn giao</dt>
              <dd className="mt-1 font-mono text-[13px] font-bold text-ink">{handover.vin}</dd>
            </div>
          </dl>
        ) : (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-mist/70 p-3.5 text-[13px] text-muted">
            <Clock3 size={16} className="shrink-0" />
            <span>Chưa có thông tin bàn giao xe hoàn tất.</span>
          </div>
        )}
      </section>
    </div>
  );
}
