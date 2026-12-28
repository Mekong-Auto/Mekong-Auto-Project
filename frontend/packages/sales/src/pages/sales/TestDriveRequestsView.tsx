import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  SearchInput,
  Segmented,
  Select,
  Textarea,
  formatDate,
  formatTime,
} from '@mekong/ui';
import { Check, UserCheck, X } from 'lucide-react';
import { useUploadTestDriveLicenseImage } from '../../features/sales/hooks/use-lead-workflows';
import {
  useAssignTestDriveRequest,
  useConfirmTestDriveRequest,
  useRejectTestDriveRequest,
  useTestDriveRequests,
} from '../../features/sales/hooks/use-test-drive-requests';
import { testDriveRequestErrorMessage } from '../../features/sales/services/test-drive-requests';
import type {
  CustomerTestDriveRequestSalesResponse,
  CustomerTestDriveRequestStatus,
  LeadAssignee,
  LeadResponse,
  TestDriveResponse,
} from '../../features/sales/types';

type StatusFilter = 'ALL' | CustomerTestDriveRequestStatus;
type ConfirmMode = 'NEW' | 'EXISTING';

const STATUS_META: Record<
  CustomerTestDriveRequestStatus,
  { label: string; tone: 'neutral' | 'brand' | 'success' | 'warn' | 'danger' }
> = {
  PENDING: { label: 'Chờ xử lý', tone: 'warn' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'success' },
  REJECTED: { label: 'Đã từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },
};

const VIN_PATTERN = /^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$/;

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toTimeInputValue(iso: string | null | undefined): string {
  if (!iso) return '09:00';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '09:00';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export interface TestDriveRequestsViewProps {
  apiReady: boolean;
  isSalesManager: boolean;
  canHandleRequests: boolean;
  staff: LeadAssignee[];
  leads: LeadResponse[];
  appointments: TestDriveResponse[];
}

export function TestDriveRequestsView({
  apiReady,
  isSalesManager,
  canHandleRequests,
  staff,
  leads,
  appointments,
}: TestDriveRequestsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [assignTarget, setAssignTarget] = useState<CustomerTestDriveRequestSalesResponse | null>(null);
  const [assignStaffId, setAssignStaffId] = useState('');
  const [assignError, setAssignError] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<CustomerTestDriveRequestSalesResponse | null>(null);
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>('NEW');
  const [confirmLeadId, setConfirmLeadId] = useState('');
  const [confirmVin, setConfirmVin] = useState('');
  const [confirmDate, setConfirmDate] = useState('');
  const [confirmTime, setConfirmTime] = useState('09:00');
  const [confirmLicenseFile, setConfirmLicenseFile] = useState<File | null>(null);
  const [confirmExistingAppointmentId, setConfirmExistingAppointmentId] = useState('');
  const [confirmError, setConfirmError] = useState('');

  const [rejectTarget, setRejectTarget] = useState<CustomerTestDriveRequestSalesResponse | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  const requestsQuery = useTestDriveRequests(
    {
      page: 1,
      pageSize: 100,
      status: statusFilter === 'ALL' ? '' : statusFilter,
      unassignedOnly: isSalesManager ? unassignedOnly : false,
    },
    apiReady && canHandleRequests,
  );

  const assignMutation = useAssignTestDriveRequest();
  const confirmMutation = useConfirmTestDriveRequest();
  const rejectMutation = useRejectTestDriveRequest();
  const uploadMutation = useUploadTestDriveLicenseImage();

  const staffById = useMemo(
    () => new Map(staff.map((item) => [item.id, item.name])),
    [staff],
  );

  const items = requestsQuery.data?.items ?? [];
  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return items;
    return items.filter((item) =>
      [
        item.requestCode,
        item.contactFullName,
        item.contactPhone,
        item.contactEmail ?? '',
        item.trimName ?? '',
        item.modelCode ?? '',
        item.location,
      ]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    );
  }, [items, search]);

  const scheduledAppointments = useMemo(
    () => appointments.filter((item) => item.status === 'SCHEDULED'),
    [appointments],
  );

  const eligibleLeads = useMemo(
    () => leads.filter((lead) => lead.status !== 'LOST'),
    [leads],
  );

  const openAssignModal = (row: CustomerTestDriveRequestSalesResponse) => {
    setAssignTarget(row);
    setAssignStaffId(row.assignedSalesStaffId ?? '');
    setAssignError('');
    setActionNotice('');
  };

  const submitAssign = async () => {
    if (!assignTarget) return;
    if (!assignStaffId) {
      setAssignError('Vui lòng chọn nhân viên phụ trách.');
      return;
    }
    setAssignError('');
    try {
      await assignMutation.mutateAsync({
        id: assignTarget.id,
        request: { salesStaffId: assignStaffId },
      });
      setActionNotice(`Đã phân công yêu cầu ${assignTarget.requestCode}.`);
      setAssignTarget(null);
    } catch (error) {
      setAssignError(testDriveRequestErrorMessage(error, 'Không thể phân công yêu cầu lái thử.'));
    }
  };

  const openConfirmModal = (row: CustomerTestDriveRequestSalesResponse) => {
    const matchedLead = eligibleLeads.find(
      (lead) =>
        (row.customerId && lead.customerId === row.customerId) ||
        (row.contactPhone &&
          (lead.customer?.phone === row.contactPhone || lead.contactPhone === row.contactPhone)),
    );
    setConfirmTarget(row);
    setConfirmMode('NEW');
    setConfirmLeadId(matchedLead?.id ?? '');
    setConfirmVin('');
    setConfirmDate(toDateInputValue(row.preferredStartAt));
    setConfirmTime(toTimeInputValue(row.preferredStartAt));
    setConfirmLicenseFile(null);
    setConfirmExistingAppointmentId('');
    setConfirmError('');
    setActionNotice('');
  };

  const submitConfirm = async () => {
    if (!confirmTarget) return;
    setConfirmError('');

    try {
      if (confirmMode === 'EXISTING') {
        if (!confirmExistingAppointmentId) {
          setConfirmError('Vui lòng chọn lịch lái thử đã lên lịch để liên kết.');
          return;
        }
        await confirmMutation.mutateAsync({
          id: confirmTarget.id,
          request: { existingAppointmentId: confirmExistingAppointmentId },
        });
      } else {
        const normalizedVin = confirmVin.trim().toUpperCase();
        if (!confirmLeadId) {
          setConfirmError('Vui lòng chọn Lead khách hàng.');
          return;
        }
        if (!VIN_PATTERN.test(normalizedVin)) {
          setConfirmError('VIN chưa đúng định dạng 17 ký tự được hệ thống hỗ trợ.');
          return;
        }
        if (!confirmDate || !confirmTime) {
          setConfirmError('Vui lòng chọn ngày và giờ lái thử.');
          return;
        }
        if (!confirmLicenseFile) {
          setConfirmError('Vui lòng tải lên ảnh giấy phép lái xe của khách hàng.');
          return;
        }
        const appointmentIso = new Date(`${confirmDate}T${confirmTime}:00`).toISOString();
        const uploaded = await uploadMutation.mutateAsync({
          leadId: confirmLeadId,
          file: confirmLicenseFile,
        });
        await confirmMutation.mutateAsync({
          id: confirmTarget.id,
          request: {
            leadId: confirmLeadId,
            vin: normalizedVin,
            appointmentDate: appointmentIso,
            licenseImageUrl: uploaded.licenseImageUrl,
          },
        });
      }
      setActionNotice(`Đã xác nhận yêu cầu ${confirmTarget.requestCode}.`);
      setConfirmTarget(null);
    } catch (error) {
      setConfirmError(testDriveRequestErrorMessage(error, 'Không thể xác nhận yêu cầu lái thử.'));
    }
  };

  const openRejectModal = (row: CustomerTestDriveRequestSalesResponse) => {
    setRejectTarget(row);
    setRejectReason('');
    setRejectError('');
    setActionNotice('');
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError('Vui lòng nhập lý do từ chối yêu cầu.');
      return;
    }
    setRejectError('');
    try {
      await rejectMutation.mutateAsync({
        id: rejectTarget.id,
        request: { reason },
      });
      setActionNotice(`Đã từ chối yêu cầu ${rejectTarget.requestCode}.`);
      setRejectTarget(null);
    } catch (error) {
      setRejectError(testDriveRequestErrorMessage(error, 'Không thể từ chối yêu cầu lái thử.'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {actionNotice ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-medium text-emerald-800">
          {actionNotice}
        </p>
      ) : null}

      {requestsQuery.isError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tải được hàng chờ yêu cầu lái thử: {testDriveRequestErrorMessage(requestsQuery.error)}
          <button type="button" className="ml-2 font-bold underline" onClick={() => void requestsQuery.refetch()}>
            Thử lại
          </button>
        </p>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Tìm mã yêu cầu, khách hàng, SĐT, dòng xe…"
              className="w-full lg:w-80"
            />
            <div className="no-scrollbar max-w-full overflow-x-auto">
              <Segmented
                value={statusFilter}
                onChange={(value) => setStatusFilter(value as StatusFilter)}
                items={[
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'PENDING', label: 'Chờ xử lý' },
                  { id: 'CONFIRMED', label: 'Đã xác nhận' },
                  { id: 'REJECTED', label: 'Đã từ chối' },
                  { id: 'CANCELLED', label: 'Đã hủy' },
                ]}
              />
            </div>
          </div>

          {isSalesManager ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-medium text-ink">
              <input
                type="checkbox"
                checked={unassignedOnly}
                onChange={(event) => setUnassignedOnly(event.target.checked)}
                className="size-4 rounded border-line"
              />
              Chỉ chưa phân công
            </label>
          ) : null}
        </div>

        <DataTable
          rows={filteredItems}
          rowKey={(row) => row.id}
          empty={
            <EmptyState
              title={requestsQuery.isPending ? 'Đang tải yêu cầu lái thử…' : 'Không có yêu cầu lái thử'}
              sub="Các yêu cầu đặt lịch lái thử từ khách hàng trên Customer Portal sẽ hiển thị tại đây."
            />
          }
          columns={[
            {
              key: 'requestCode',
              header: 'Mã yêu cầu',
              render: (row) => (
                <div>
                  <p className="font-mono text-[12px] font-bold text-ink">{row.requestCode}</p>
                  <p className="text-[11px] text-muted">{formatDate(row.createdAt)}</p>
                </div>
              ),
            },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-semibold text-ink">{row.contactFullName}</p>
                  <p className="text-[11px] text-muted">{row.contactPhone}</p>
                </div>
              ),
            },
            {
              key: 'vehicle',
              header: 'Xe quan tâm',
              render: (row) => (
                <div>
                  <p className="font-medium text-ink">{row.trimName || row.modelCode || `Trim #${row.trimId}`}</p>
                  <p className="text-[11px] text-muted">{row.location}</p>
                </div>
              ),
            },
            {
              key: 'preferredTime',
              header: 'Khung giờ mong muốn',
              render: (row) => (
                <div>
                  <p className="font-medium text-ink">{formatDate(row.preferredStartAt)}</p>
                  <p className="text-[11px] text-muted">
                    {formatTime(row.preferredStartAt)} – {formatTime(row.preferredEndAt)}
                  </p>
                </div>
              ),
            },
            {
              key: 'assignee',
              header: 'Phụ trách',
              render: (row) => (
                <span className="text-[12px] text-ink">
                  {row.assignedSalesStaffId
                    ? staffById.get(row.assignedSalesStaffId) ?? row.assignedSalesStaffId
                    : 'Chưa phân công'}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => {
                const meta = STATUS_META[row.status];
                return <Badge tone={meta.tone}>{meta.label}</Badge>;
              },
            },
            {
              key: 'actions',
              header: 'Thao tác',
              render: (row) => {
                if (row.status !== 'PENDING') {
                  return (
                    <span className="text-[11px] text-muted">
                      {row.status === 'CONFIRMED' && row.appointmentVin
                        ? `VIN: ${row.appointmentVin}`
                        : row.rejectionReason || row.cancellationReason || 'Đã xử lý'}
                    </span>
                  );
                }
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isSalesManager ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openAssignModal(row)}
                      >
                        <UserCheck size={13} /> Phân công
                      </Button>
                    ) : null}
                    {canHandleRequests ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() => openConfirmModal(row)}
                        >
                          <Check size={13} /> Xác nhận
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openRejectModal(row)}
                        >
                          <X size={13} /> Từ chối
                        </Button>
                      </>
                    ) : null}
                  </div>
                );
              },
            },
          ]}
        />
      </Card>

      <Modal
        open={Boolean(assignTarget)}
        onClose={() => !assignMutation.isPending && setAssignTarget(null)}
        title={`Phân công yêu cầu ${assignTarget?.requestCode ?? ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignTarget(null)} disabled={assignMutation.isPending}>
              Hủy
            </Button>
            <Button onClick={() => void submitAssign()} disabled={assignMutation.isPending}>
              {assignMutation.isPending ? 'Đang lưu…' : 'Lưu phân công'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {assignError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-800">
              {assignError}
            </p>
          ) : null}
          <Field label="Nhân viên tư vấn bán hàng" required>
            <Select
              aria-label="Nhân viên phụ trách yêu cầu"
              value={assignStaffId}
              onChange={(event) => setAssignStaffId(event.target.value)}
            >
              <option value="">Chọn nhân viên…</option>
              {staff.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => !confirmMutation.isPending && !uploadMutation.isPending && setConfirmTarget(null)}
        title={`Xác nhận yêu cầu ${confirmTarget?.requestCode ?? ''}`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setConfirmTarget(null)}
              disabled={confirmMutation.isPending || uploadMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              onClick={() => void submitConfirm()}
              disabled={confirmMutation.isPending || uploadMutation.isPending}
            >
              {confirmMutation.isPending || uploadMutation.isPending ? 'Đang xác nhận…' : 'Xác nhận lịch'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {confirmError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-800">
              {confirmError}
            </p>
          ) : null}

          <Segmented
            value={confirmMode}
            onChange={(value) => setConfirmMode(value as ConfirmMode)}
            items={[
              { id: 'NEW', label: 'Tạo lịch lái thử mới' },
              { id: 'EXISTING', label: 'Liên kết lịch đã có' },
            ]}
          />

          {confirmMode === 'EXISTING' ? (
            <Field label="Chọn lịch lái thử đã lên lịch" required>
              <Select
                aria-label="Lịch lái thử đã có"
                value={confirmExistingAppointmentId}
                onChange={(event) => setConfirmExistingAppointmentId(event.target.value)}
              >
                <option value="">Chọn lịch lái thử…</option>
                {scheduledAppointments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {formatDate(item.appointmentDate)} {formatTime(item.appointmentDate)} · {item.vin}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <div className="space-y-3">
              <Field label="Lead khách hàng" required>
                <Select
                  aria-label="Lead khách hàng"
                  value={confirmLeadId}
                  onChange={(event) => setConfirmLeadId(event.target.value)}
                >
                  <option value="">Chọn Lead…</option>
                  {eligibleLeads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.leadCode} · {lead.customer?.fullName || lead.contactFullName || 'Khách hàng'}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="VIN xe lái thử" required>
                <Input
                  aria-label="VIN xe lái thử"
                  value={confirmVin}
                  onChange={(event) => setConfirmVin(event.target.value.toUpperCase())}
                  placeholder="Nhập VIN 17 ký tự"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Ngày lái thử" required>
                  <Input
                    type="date"
                    aria-label="Ngày lái thử"
                    value={confirmDate}
                    onChange={(event) => setConfirmDate(event.target.value)}
                  />
                </Field>
                <Field label="Giờ bắt đầu" required>
                  <Input
                    type="time"
                    aria-label="Giờ bắt đầu"
                    value={confirmTime}
                    onChange={(event) => setConfirmTime(event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Ảnh giấy phép lái xe (JPG/PNG)" required>
                <input
                  type="file"
                  aria-label="Ảnh giấy phép lái xe"
                  accept="image/jpeg,image/png"
                  onChange={(event) => setConfirmLicenseFile(event.target.files?.[0] ?? null)}
                  className="block w-full text-[12px] text-ink"
                />
              </Field>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => !rejectMutation.isPending && setRejectTarget(null)}
        title={`Từ chối yêu cầu ${rejectTarget?.requestCode ?? ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectTarget(null)} disabled={rejectMutation.isPending}>
              Hủy
            </Button>
            <Button variant="danger" onClick={() => void submitReject()} disabled={rejectMutation.isPending}>
              {rejectMutation.isPending ? 'Đang từ chối…' : 'Xác nhận từ chối'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {rejectError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-800">
              {rejectError}
            </p>
          ) : null}
          <Field label="Lý do từ chối" required>
            <Textarea
              aria-label="Lý do từ chối"
              rows={3}
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="Nhập lý do từ chối để thông báo tới khách hàng…"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
