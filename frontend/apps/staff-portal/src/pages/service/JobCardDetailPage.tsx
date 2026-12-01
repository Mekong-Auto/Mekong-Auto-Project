import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileText,
  Image as ImageIcon,
  Send,
  Wrench,
} from 'lucide-react';
import {
  createStaffJobTask,
  describeWorkshopError,
  getStaffJobCard,
  getStaffVehicle,
  getStaffVehicleServiceHistory,
  listStaffJobTasks,
  listStaffQuotations,
  sendStaffQuotation,
  updateStaffJobCardStatus,
  type StaffQuotation,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Drawer, EmptyState, Field, Input, PageHeader } from '@mekong/ui';
import { Can } from '../../app/guards';
import { formatCompact, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';
import {
  FUEL_LABELS,
  SERVICE_TYPE_LABELS,
  laborOfTasks,
  quotationPartsOf,
} from '../../features/service/quotation/quotation-utils';
import { QuotationComposer } from '../../features/service/quotation/QuotationComposer';
import { QuotationDetailContent } from '../../features/service/quotation/QuotationDetailContent';

const FLOW = ['INTAKE', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'QC_PENDING', 'QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED', 'CLOSED'];

export function JobCardDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [taskError, setTaskError] = useState('');
  const [taskForm, setTaskForm] = useState({ taskName: '', standardLaborHours: '', hourlyRate: '' });

  const jobQuery = useQuery({
    queryKey: ['staff-job-card', id],
    queryFn: () => getStaffJobCard(id),
    enabled: Boolean(id),
  });
  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', id],
    queryFn: () => listStaffJobTasks(id),
    enabled: Boolean(id),
  });
  const quotationsQuery = useQuery({
    queryKey: ['staff-quotations', id],
    queryFn: () => listStaffQuotations(id),
    enabled: Boolean(id),
  });
  const vin = jobQuery.data?.vin;
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin as string),
    enabled: Boolean(vin),
    retry: false,
  });
  const historyQuery = useQuery({
    queryKey: ['staff-service-history', vin],
    queryFn: () => getStaffVehicleServiceHistory(vin as string),
    enabled: Boolean(vin),
    retry: false,
  });

  const tasks = tasksQuery.data ?? [];
  const quotations = useMemo(
    () => [...(quotationsQuery.data ?? [])].sort((a, b) => b.quotationVersion - a.quotationVersion),
    [quotationsQuery.data],
  );
  const currentQuotation = quotations.find((item) => item.current) ?? null;
  const selectedQuotation = quotations.find((item) => item.id === selectedQuotationId) ?? null;
  const labor = laborOfTasks(tasks);
  const finishedCount = tasks.filter((task) => task.status === 'FINISHED').length;
  const defaultRate = tasks[0]?.hourlyRate ?? 200000;

  const notify = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  const refreshQuotations = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
  };

  const sendMutation = useMutation({
    mutationFn: async (quotation: StaffQuotation) => {
      const sent = await sendStaffQuotation(quotation.id);
      if (jobQuery.data?.status === 'INTAKE') {
        await updateStaffJobCardStatus(id, 'QUOTED');
      }
      return sent;
    },
    onSuccess: (sent) => {
      refreshQuotations();
      notify(`Đã gửi báo giá v${sent.quotationVersion} cho khách — chờ khách duyệt trên cổng khách hàng.`);
    },
    onError: (error) => {
      notify(describeWorkshopError(error, 'Không gửi được báo giá. Tải lại trang rồi thử lại.'));
    },
  });

  const taskMutation = useMutation({
    mutationFn: () =>
      createStaffJobTask(id, {
        taskName: taskForm.taskName.trim(),
        standardLaborHours: Number(taskForm.standardLaborHours),
        hourlyRate: Number(taskForm.hourlyRate),
      }),
    onSuccess: () => {
      setTaskForm({ taskName: '', standardLaborHours: '', hourlyRate: '' });
      setTaskError('');
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      notify('Đã ghi nhận hạng mục — có thể tạo báo giá từ hạng mục này.');
    },
    onError: (error) => {
      setTaskError(describeWorkshopError(error, 'Không thêm được hạng mục. Kiểm tra lại giờ công và đơn giá.'));
    },
  });

  const submitTask = () => {
    setTaskError('');
    const hours = Number(taskForm.standardLaborHours);
    const rate = Number(taskForm.hourlyRate);
    if (taskForm.taskName.trim().length < 2) {
      setTaskError('Nhập tên hạng mục (ít nhất 2 ký tự).');
      return;
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setTaskError('Giờ công phải lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setTaskError('Đơn giá giờ công phải lớn hơn 0.');
      return;
    }
    taskMutation.mutate();
  };

  if (jobQuery.isPending) {
    return (
      <Card className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
        <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
        Đang tải Job Card…
      </Card>
    );
  }

  if (jobQuery.isError || !jobQuery.data) {
    return (
      <Card>
        <EmptyState
          title="Không tìm thấy lệnh sửa chữa"
          sub={describeWorkshopError(jobQuery.error, 'Lệnh có thể đã bị đóng hoặc bạn không có quyền xem.')}
          action={
            <Link to="/staff/service/job-cards">
              <Button variant="outline">Về danh sách</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const job = jobQuery.data;
  const vehicle = vehicleQuery.data;
  const activeStep = FLOW.indexOf(job.status);
  const cancelled = job.status === 'CANCELLED';
  const photos = job.intakePhotos ?? [];
  const history = historyQuery.data ?? [];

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
        eyebrow={`${job.jobCardNumber} · VIN ${job.vin}`}
        title={vehicle ? `${vehicle.model ?? 'Xe'}${vehicle.licensePlate ? ` · ${vehicle.licensePlate}` : ''}` : 'Lệnh sửa chữa'}
        sub={`${job.advisorName ? `Cố vấn: ${job.advisorName}` : 'Chưa gán cố vấn'} · tiếp nhận ${formatDateTime(job.createdAt)}`}
        actions={
          <>
            <Badge tone={statusOf(job.status).tone} className="px-3 py-1.5 text-[11px]">
              {statusOf(job.status).label}
            </Badge>
            <Can permission="QUOTE_CREATE">
              <Button onClick={() => setComposerOpen(true)} disabled={tasks.length === 0} title={tasks.length === 0 ? 'Cần ghi nhận hạng mục trước khi báo giá' : undefined}>
                <FileText size={14} /> Tạo báo giá
              </Button>
            </Can>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)_280px]">
        {/* Cột trái: tình trạng tiếp nhận + xe + khách + lịch sử */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Tình trạng tiếp nhận" sub="Do cố vấn ghi lúc nhận xe" />
            <dl className="flex flex-col gap-2.5 px-4 py-3 text-[11.5px]">
              {[
                ['Số km', job.intakeOdometer != null ? `${job.intakeOdometer.toLocaleString('vi-VN')} km` : '—'],
                ['Mức xăng', job.fuelLevel ? FUEL_LABELS[job.fuelLevel] ?? job.fuelLevel : '—'],
                ['Hứa trả khách', job.promisedAt ? formatDateTime(job.promisedAt) : '—'],
                ['Hình thức', SERVICE_TYPE_LABELS[job.serviceType] ?? job.serviceType],
                ['Quản đốc', job.foremanId ? 'Đã gán' : 'Chưa gán'],
                ['KTV', job.technicianNames && job.technicianNames.length > 0 ? job.technicianNames.join(', ') : 'Chưa gán'],
                ['Khoang', job.bayNumber ?? 'Chưa phân'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-bold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-line px-4 py-3">
              <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">Triệu chứng khách khai</p>
              <p className="mt-1.5 whitespace-pre-line text-[11.5px] leading-relaxed text-ink">
                {job.initialSymptoms?.trim() || 'Không ghi nhận triệu chứng.'}
              </p>
            </div>
          </Card>

          <Card>
            <CardHead
              title="Ảnh hiện trạng"
              sub={`${photos.length} ảnh`}
              action={<ImageIcon size={14} className="text-muted" />}
            />
            {photos.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-muted">Chưa có ảnh hiện trạng.</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 px-4 py-3">
                {photos.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-line">
                    <img src={url} alt="Ảnh hiện trạng" className="aspect-square w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHead title="Xe & khách hàng" sub={job.vin} />
            <dl className="flex flex-col gap-2.5 px-4 py-3 text-[11.5px]">
              {[
                ['Dòng xe', vehicle?.model ?? '—'],
                ['Biển số', vehicle?.licensePlate ?? '—'],
                ['Năm SX', vehicle?.productionYear ? String(vehicle.productionYear) : '—'],
                ['Km hiện tại', vehicle?.currentMileage != null ? `${vehicle.currentMileage.toLocaleString('vi-VN')} km` : '—'],
                ['Khách hàng', vehicle?.customerName ?? '—'],
                ['Điện thoại', vehicle?.customerPhone ?? '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-bold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHead title="Lịch sử dịch vụ" sub={vin ? `VIN ${vin}` : ''} />
            <div className="divide-y divide-line/70">
              {history.length === 0 ? (
                <p className="px-4 py-5 text-center text-[11.5px] text-muted">Chưa có lần sửa chữa nào trước đó.</p>
              ) : (
                history.slice(0, 5).map((item) => (
                  <Link
                    key={item.jobCardId}
                    to={`/staff/service/job-cards/${item.jobCardId}`}
                    className="block px-4 py-2.5 text-[11.5px] transition-colors hover:bg-mist"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold text-brand-600">{item.jobCardNumber}</span>
                      <span className="text-[10.5px] text-muted">
                        {item.completedAt ? formatDateTime(item.completedAt) : statusOf(item.status).label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-muted">
                      {item.intakeOdometer != null ? `${item.intakeOdometer.toLocaleString('vi-VN')} km · ` : ''}
                      {item.services.length > 0 ? item.services.join(', ') : 'Không ghi hạng mục'}
                    </p>
                    {item.totalAmount != null ? (
                      <p className="mt-0.5 font-semibold tabular-nums text-ink">{formatVND(item.totalAmount)}</p>
                    ) : null}
                  </Link>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Cột giữa: hạng mục + báo giá */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title="Hạng mục công việc"
              sub={`${finishedCount}/${tasks.length} hoàn thành · nguồn tính tiền công`}
              action={<Badge tone="neutral">{formatVND(labor)}</Badge>}
            />
            {tasks.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-amber-700">
                Chưa có hạng mục. Quản đốc cần ghi nhận kết quả kiểm tra xe trước khi cố vấn báo giá.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {tasks.map((task) => (
                  <div key={task.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-mist text-muted">
                      <Wrench size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-bold text-ink">{task.taskName}</p>
                      <p className="text-[11px] text-muted">
                        {task.technicianName ?? 'Chưa gán KTV'}
                        {task.bayNumber ? ` · Khoang ${task.bayNumber}` : ''} · {task.standardLaborHours} h ×{' '}
                        {formatVND(task.hourlyRate)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11.5px] font-bold tabular-nums text-ink">
                      {formatVND(task.standardLaborHours * task.hourlyRate)}
                    </span>
                    <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11.5px]">
              <span className="font-bold text-ink">Tổng tiền công</span>
              <span className="font-extrabold tabular-nums text-ink">{formatVND(labor)}</span>
            </div>
          </Card>

          <Can permission="JOB_CARD_ASSIGN">
            <Card>
              <CardHead title="Ghi nhận hạng mục" sub="Quản đốc ghi kết quả kiểm tra xe — cố vấn chỉ báo giá từ các hạng mục này" />
              <div className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_110px_150px_auto]">
                <Field label="Hạng mục">
                  <Input
                    value={taskForm.taskName}
                    placeholder="VD: Thay dầu động cơ"
                    onChange={(event) => setTaskForm((current) => ({ ...current, taskName: event.target.value }))}
                  />
                </Field>
                <Field label="Giờ công">
                  <Input
                    inputMode="decimal"
                    value={taskForm.standardLaborHours}
                    placeholder="1.5"
                    onChange={(event) => setTaskForm((current) => ({ ...current, standardLaborHours: event.target.value }))}
                  />
                </Field>
                <Field label="Đơn giá/giờ">
                  <Input
                    inputMode="numeric"
                    value={taskForm.hourlyRate}
                    placeholder={String(defaultRate)}
                    onChange={(event) => setTaskForm((current) => ({ ...current, hourlyRate: event.target.value }))}
                  />
                </Field>
                <div className="flex items-end">
                  <Button className="w-full" onClick={submitTask} disabled={taskMutation.isPending}>
                    {taskMutation.isPending ? 'Đang lưu…' : 'Thêm'}
                  </Button>
                </div>
              </div>
              {taskError ? (
                <p className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                  {taskError}
                </p>
              ) : null}
            </Card>
          </Can>

          <Card>
            <CardHead
              title="Báo giá dịch vụ"
              sub={`${quotations.length} phiên bản · bản hiện hành ${currentQuotation ? `v${currentQuotation.quotationVersion}` : '—'}`}
              action={
                currentQuotation?.status === 'DRAFT' ? (
                  <Can permission="QUOTE_CREATE">
                    <Button size="sm" onClick={() => sendMutation.mutate(currentQuotation)} disabled={sendMutation.isPending}>
                      <Send size={12} /> {sendMutation.isPending ? 'Đang gửi…' : 'Gửi khách'}
                    </Button>
                  </Can>
                ) : null
              }
            />
            {quotations.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-muted">
                Chưa có báo giá nào cho Job Card này.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {quotations.map((quotation) => (
                  <button
                    key={quotation.id}
                    type="button"
                    onClick={() => setSelectedQuotationId(quotation.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-mist"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12.5px] font-bold text-ink">Phiên bản v{quotation.quotationVersion}</span>
                        {quotation.current ? (
                          <span className="rounded-full bg-mist px-1.5 py-0.5 text-[9.5px] font-bold text-muted">hiện hành</span>
                        ) : null}
                        <Badge tone={statusOf(quotation.status).tone}>{statusOf(quotation.status).label}</Badge>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-muted">
                        Tạo {quotation.createdAt ? formatDateTime(quotation.createdAt) : '—'} · {quotationPartsOf(quotation).length} phụ tùng
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] font-extrabold tabular-nums text-ink">
                      {formatVND(quotation.grandTotal)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Cột phải: tiến trình + hướng dẫn */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Tiến trình" sub="Theo trạng thái Job Card" />
            {cancelled ? (
              <p className="px-4 py-3 text-[11.5px] font-bold text-red-600">Lệnh đã huỷ.</p>
            ) : (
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
            )}
          </Card>

          <Card>
            <CardHead title="Luồng báo giá" />
            <div className="flex flex-col gap-2 px-4 py-3 text-[11px] leading-relaxed text-muted">
              <p className="flex items-start gap-1.5">
                <ClipboardList size={12} className="mt-0.5 shrink-0" />
                Quản đốc/kỹ thuật viên kiểm tra xe và ghi hạng mục phát hiện.
              </p>
              <p className="flex items-start gap-1.5">
                <FileText size={12} className="mt-0.5 shrink-0" />
                Báo giá lấy tiền công từ hạng mục + phụ tùng nhập tay; bản mới tự thay bản cũ.
              </p>
              <p className="flex items-start gap-1.5">
                <Send size={12} className="mt-0.5 shrink-0" />
                Gửi khách → khách duyệt trên cổng khách hàng, BE giữ phụ tùng khi duyệt.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <QuotationComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        jobCardOptions={[{ id: job.id, label: `${job.jobCardNumber} · ${job.vin}` }]}
        initialJobCardId={job.id}
        onCreated={(quotation) => {
          refreshQuotations();
          notify(`Đã tạo báo giá v${quotation.quotationVersion} (${formatCompact(quotation.grandTotal)}). Gửi khách khi đã kiểm tra xong.`);
        }}
      />

      <Drawer
        open={Boolean(selectedQuotation)}
        onClose={() => setSelectedQuotationId(null)}
        title={selectedQuotation ? `Báo giá v${selectedQuotation.quotationVersion} · ${job.jobCardNumber}` : ''}
        sub={selectedQuotation ? statusOf(selectedQuotation.status).label : undefined}
        footer={
          selectedQuotation?.status === 'DRAFT' ? (
            <Can permission="QUOTE_CREATE">
              <Button
                className="w-full"
                onClick={() => sendMutation.mutate(selectedQuotation)}
                disabled={sendMutation.isPending}
              >
                <Send size={15} /> {sendMutation.isPending ? 'Đang gửi…' : 'Gửi khách duyệt'}
              </Button>
            </Can>
          ) : null
        }
      >
        {selectedQuotation ? <QuotationDetailContent quotation={selectedQuotation} /> : null}
      </Drawer>
    </div>
  );
}
