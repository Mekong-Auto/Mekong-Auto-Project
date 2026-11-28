import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Send,
  UserRound,
  Wrench,
} from 'lucide-react';
import { jobCards, jobTotal } from '../../data/mock';
import type { JobStatus } from '../../data/types';
import { Badge, Button, Card, CardHead, EmptyState, PageHeader } from '@mekong/ui';
import { Can } from '../../app/guards';
import { formatCompact, formatDateTime, formatTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

const FLOW: JobStatus[] = ['INTAKE', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'QC_PENDING', 'QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED'];

export function JobCardDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const job = useMemo(() => jobCards.find((item) => item.id === id), [id]);
  const [status, setStatus] = useState<JobStatus>(job?.status ?? 'INTAKE');
  const [flash, setFlash] = useState<string | null>(null);

  if (!job) {
    return (
      <Card>
        <EmptyState
          title="Không tìm thấy lệnh sửa chữa"
          sub="Lệnh có thể đã bị đóng hoặc bạn không có quyền xem."
          action={
            <Link to="/staff/service/job-cards">
              <Button variant="outline">Về danh sách</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const total = jobTotal(job);
  const activeStep = FLOW.indexOf(status);
  const partsTotal = job.parts.reduce((sum, part) => sum + part.qty * part.price, 0);

  const advance = (next: JobStatus, message: string) => {
    setStatus(next);
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  return (
    <div className="flex flex-col gap-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex w-fit items-center gap-1 text-[11.5px] font-bold text-muted hover:text-ink"
      >
        <ArrowLeft size={13} /> Quay lại
      </button>

      <PageHeader
        eyebrow={`${job.id} · ${job.plate}`}
        title={job.model}
        sub={`${job.customer} · ${job.phone} · ${job.km.toLocaleString('vi-VN')} km · tiếp nhận ${formatDateTime(job.checkIn)}`}
        actions={
          <>
            <Badge tone={statusOf(status).tone} className="px-3 py-1.5 text-[11px]">
              {statusOf(status).label}
            </Badge>
            <Button variant="outline">
              <Send size={14} /> Gửi báo giá
            </Button>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
        {/* Cột trái: xe, khách, tiến trình */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Thông tin xe" sub={job.vin} />
            <dl className="flex flex-col gap-2.5 px-4 py-3 text-[11.5px]">
              {[
                ['Dòng xe', job.model],
                ['Biển số', job.plate],
                ['Năm sản xuất', String(job.year)],
                ['Số km', `${job.km.toLocaleString('vi-VN')} km`],
                ['Khoang', job.bay ? `K${job.bay}` : 'Chưa phân'],
                ['KTV phụ trách', job.tech ?? 'Chưa gán'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-bold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHead title="Khách hàng" sub={`Tư vấn: ${job.advisor}`} />
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="grid size-9 place-items-center rounded-full bg-mist">
                <UserRound size={16} className="text-muted" />
              </span>
              <div>
                <p className="text-[12.5px] font-bold text-ink">{job.customer}</p>
                <p className="text-[11px] text-muted">{job.phone}</p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHead title="Tiến trình" sub="Theo trạng thái Job Card" />
            <ol className="flex flex-col gap-0 px-4 py-3">
              {FLOW.map((step, index) => {
                const done = index < activeStep;
                const current = index === activeStep;
                return (
                  <li key={step} className="flex gap-2.5">
                    <div className="flex flex-col items-center">
                      <span
                        className={cn(
                          'grid size-4 place-items-center rounded-full border text-[8px] font-extrabold',
                          done && 'border-emerald-500 bg-emerald-500 text-white',
                          current && 'border-ink bg-ink text-white',
                          !done && !current && 'border-line bg-white text-muted',
                        )}
                      >
                        {done ? '✓' : index + 1}
                      </span>
                      {index < FLOW.length - 1 ? <span className="my-0.5 h-4 w-px bg-line" /> : null}
                    </div>
                    <span className={cn('pb-2 text-[11px]', current ? 'font-extrabold text-ink' : 'text-muted')}>
                      {statusOf(step).label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>

        {/* Cột giữa: hạng mục + phụ tùng + tổng */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title="Hạng mục công việc"
              sub={`${job.tasks.filter((task) => task.status === 'FINISHED').length}/${job.tasks.length} hoàn thành`}
              action={<Badge tone="neutral">{job.tasks.reduce((sum, task) => sum + task.hours, 0)} giờ</Badge>}
            />
            <div className="divide-y divide-line/70">
              {job.tasks.map((task) => (
                <div key={task.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-mist text-muted">
                    <Wrench size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-bold text-ink">{task.name}</p>
                    <p className="text-[11px] text-muted">
                      {task.tech} · {task.hours} giờ
                    </p>
                  </div>
                  <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                  <Can permission="JOB_CARD_UPDATE">
                    {task.status !== 'FINISHED' ? (
                      <Button size="sm" variant="ghost">
                        Hoàn thành
                      </Button>
                    ) : null}
                  </Can>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHead title="Phụ tùng sử dụng" sub={`${job.parts.length} mã`} />
            {job.parts.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-muted">Chưa có phụ tùng nào được ghi nhận.</p>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-line bg-mist/50 text-[10px] font-extrabold tracking-[0.1em] text-muted uppercase">
                    <th className="px-4 py-2">Mã</th>
                    <th className="px-4 py-2">Tên</th>
                    <th className="px-4 py-2 text-right">SL</th>
                    <th className="px-4 py-2 text-right">Đơn giá</th>
                    <th className="px-4 py-2 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {job.parts.map((part) => (
                    <tr key={part.sku} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-2.5 font-mono text-[10.5px] text-muted">{part.sku}</td>
                      <td className="px-4 py-2.5 text-[12px]">{part.name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{part.qty}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatVND(part.price)}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">{formatVND(part.price * part.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card>
            <div className="flex flex-col gap-2 px-4 py-3 text-[12px]">
              <div className="flex justify-between">
                <span className="text-muted">Công lao động</span>
                <span className="font-semibold tabular-nums">{formatVND(job.labor)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Phụ tùng</span>
                <span className="font-semibold tabular-nums">{formatVND(partsTotal)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
                <span className="font-extrabold text-ink">Tổng cộng</span>
                <span className="text-[17px] font-extrabold text-ink tabular-nums">{formatVND(total)}</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Cột phải: hành động + ghi chú */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Hành động" sub="Theo quyền của bạn" />
            <div className="flex flex-col gap-2 p-3">
              <Can permission="QUOTE_CREATE">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  disabled={!['INTAKE', 'QUOTED'].includes(status)}
                  onClick={() => advance('QUOTED', 'Đã gửi báo giá cho khách.')}
                >
                  <Send size={14} /> Gửi báo giá
                </Button>
              </Can>
              <Can permission="JOB_CARD_ASSIGN">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  disabled={!['QUOTED', 'CUSTOMER_APPROVED'].includes(status)}
                  onClick={() => advance('IN_PROGRESS', 'Đã phân công khoang và kỹ thuật viên.')}
                >
                  <Wrench size={14} /> Phân công khoang
                </Button>
              </Can>
              <Can permission="QC_APPROVE">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  disabled={status !== 'QC_PENDING'}
                  onClick={() => advance('QC_PASSED', 'QC đạt — chuyển sang bước thanh toán.')}
                >
                  <ClipboardCheck size={14} /> Xác nhận QC đạt
                </Button>
              </Can>
              <Can permission="PAYMENT_SETTLE">
                <Button
                  className="w-full justify-start"
                  disabled={!['QC_PASSED', 'PAYMENT_PENDING'].includes(status)}
                  onClick={() => advance('COMPLETED', 'Đã quyết toán và hoàn tất lệnh.')}
                >
                  <CircleDollarSign size={14} /> Quyết toán
                </Button>
              </Can>
              <Can permission="JOB_CARD_UPDATE">
                <Button
                  variant="ghost"
                  className="w-full justify-start"
                  disabled={status !== 'IN_PROGRESS'}
                  onClick={() => advance('QC_PENDING', 'Đã gửi yêu cầu QC.')}
                >
                  <BadgeCheck size={14} /> Gửi QC
                </Button>
              </Can>
            </div>
          </Card>

          <Card>
            <CardHead title="Ghi chú xưởng" sub={job.tech ? `Phụ trách: ${job.tech}` : 'Chưa phân công'} />
            <p className="px-4 py-3 text-[11.5px] leading-relaxed text-muted">
              {job.note ?? 'Không có ghi chú nào cho lệnh này.'}
            </p>
          </Card>

          <Card>
            <CardHead title="Mốc thời gian" />
            <div className="flex flex-col gap-2 px-4 py-3 text-[11px] text-muted">
              <div className="flex justify-between">
                <span>Tiếp nhận</span>
                <span className="font-semibold text-ink tabular-nums">{formatTime(job.checkIn)}</span>
              </div>
              <div className="flex justify-between">
                <span>Hứa trả khách</span>
                <span className="font-semibold text-ink tabular-nums">{formatTime(job.promise)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tạm tính</span>
                <span className="font-semibold text-ink">{formatCompact(total)}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
