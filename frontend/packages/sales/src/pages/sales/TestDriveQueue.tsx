import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@mekong/ui';
import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from '../../features/sales/services/sales-api';
import type { LeadAssignee, TestDriveResponse } from '../../features/sales/types';

interface DriveRequest {
  id: string;
  requestCode: string;
  contactFullName: string;
  contactPhone: string;
  customerId: string | null;
  modelCode: string;
  trimName: string | null;
  preferredStartAt: string;
  preferredEndAt: string;
  location: string;
  note: string | null;
  status: 'PENDING' | 'CANCELLED' | 'CONFIRMED' | 'REJECTED';
  assignedSalesStaffId: string | null;
  rejectionReason?: string;
  cancellationReason?: string;
  appointmentVin?: string;
  appointmentDate?: string;
}

const statuses = { PENDING: 'Chờ xử lý', CONFIRMED: 'Đã xác nhận', CANCELLED: 'Đã hủy', REJECTED: 'Đã từ chối' };
const base = 'test-drive-requests';
const date = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

function queueError(error: unknown) {
  if (error instanceof SalesApiError) {
    if (error.status === 409) {
      switch (error.code) {
        case 'REQUEST_ALREADY_CONFIRMED': return 'Yêu cầu đã được xác nhận. Kiểm tra lịch đã liên kết.';
        case 'APPOINTMENT_ALREADY_LINKED': return 'Lịch này đã liên kết với yêu cầu khác. Chọn lịch khác.';
        case 'TEST_DRIVE_CONFLICT': return 'Trùng giờ của xe hoặc nhân viên. Kiểm tra lại lịch lái thử.';
        default: return 'Dữ liệu vừa thay đổi. Vui lòng kiểm tra lại trước khi tiếp tục.';
      }
    }
    if (error.status === 403) return 'Bạn không có quyền xử lý yêu cầu này.';
    if (error.code === 'CUSTOMER_MISMATCH') return 'Khách hàng của lịch và yêu cầu không khớp.';
    if (error.code === 'CUSTOMER_LINK_REQUIRED') return 'Cần liên kết hồ sơ khách hàng với tài khoản đặt lịch.';
  }
  return error instanceof Error ? error.message : 'Không thể tải yêu cầu lái thử.';
}

interface Props {
  token: string;
  userId: string;
  manager: boolean;
  staff: LeadAssignee[];
  appointments: TestDriveResponse[];
}

export function TestDriveQueue({ token, userId, manager, staff, appointments }: Props) {
  const client = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState('');
  const [notice, setNotice] = useState('');
  const root = ['sales', base, userId, manager] as const;
  const list = useQuery({
    queryKey: [...root, status, page],
    queryFn: ({ signal }) => getSalesApi<DriveRequest[]>(base, token,
      new URLSearchParams({ status, page: String(page), pageSize: '10' }), signal),
    retry: false,
  });
  const detail = useQuery({
    queryKey: [...root, "detail", selected],
    enabled: !!selected,
    queryFn: ({ signal }) => getSalesApi<DriveRequest>(base + '/' + selected, token, undefined, signal),
    retry: false,
  });
  const action = useMutation({
    mutationFn: async ({ id, operation, body }: { id: string; operation: 'assignment' | 'confirm' | 'reject'; body: Record<string, string> }) => {
      const path = base + '/' + encodeURIComponent(id) + '/' + operation;
      return operation === 'assignment' ? patchSalesApi<DriveRequest>(path, token, body) : postSalesApi<DriveRequest>(path, token, body);
    },
    retry: false,
    onSuccess: ({ data }) => {
      setNotice(data.requestCode + ' · ' + statuses[data.status]);
      setSelected('');
    },
    onSettled: async () => {
      await Promise.all([root, ['sales', 'test-drives', userId], ['sales', 'lead-test-drives', userId]]
        .map(queryKey => client.invalidateQueries({ queryKey })));
    },
  });
  const row = detail.data?.data;
  const assignee = (id: string | null) => id ? staff.find(x => x.id === id)?.name ?? id : 'Chưa phân công';
  const busy = action.isPending;
  const input = 'rounded-lg border border-line bg-white px-3 py-2 text-sm min-w-0 max-w-full';
  function select(id: string) {
    setSelected(id);
    setNotice('');
    action.reset();
  }
  return <Card className="flex flex-col gap-3 p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">Yêu cầu lái thử từ khách hàng</h2>
      <select aria-label="Trạng thái yêu cầu" className={input} disabled={busy} value={status}
        onChange={e => { setStatus(e.target.value); setPage(1); select(''); }}>
        {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {list.isLoading && <p>Đang tải yêu cầu…</p>}
    {list.isError && <p role="alert">{queueError(list.error)} <button onClick={() => void list.refetch()}>Thử lại</button></p>}
    {notice && <p role="status">{notice}</p>}
    {!list.isError && list.data?.data.length === 0 && <p>Không có yêu cầu trong trang này.</p>}
    {list.data?.data.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
      <div><strong>{item.requestCode} · {item.contactFullName}</strong>
        <p>{item.trimName || item.modelCode} · {date(item.preferredStartAt)} · {assignee(item.assignedSalesStaffId)}</p>
      </div>
      <Button variant="outline" disabled={busy} onClick={() => select(item.id)}>Xem yêu cầu</Button>
    </div>)}
    {(page > 1 || (list.data?.meta?.totalPages ?? 0) > 1) && <div className="flex items-center gap-3">
      <Button disabled={busy || page === 1} onClick={() => { select(''); setPage(page - 1); }}>Trang trước</Button>
      Trang {page}
      <Button disabled={busy || page >= (list.data?.meta?.totalPages ?? 0)} onClick={() => { select(''); setPage(page + 1); }}>Trang sau</Button>
    </div>}
    {selected && detail.isLoading && <p>Đang tải chi tiết…</p>}
    {selected && detail.isError && <p role="alert">{queueError(detail.error)} <button onClick={() => void detail.refetch()}>Thử lại</button></p>}
    {selected && row && row.id === selected && !detail.isError && <section key={row.id} className="grid gap-2 rounded-lg bg-mist p-4">
      <strong>{row.requestCode} · {statuses[row.status]} · {row.contactFullName} · {row.contactPhone}</strong>
      <p>{date(row.preferredStartAt)} · {date(row.preferredEndAt)} · {row.location}</p>
      <p>{row.note} {row.rejectionReason} {row.cancellationReason}</p>
      {row.appointmentDate && <p>{row.appointmentVin} · {date(row.appointmentDate)}</p>}
      {row.status === 'PENDING' && <fieldset disabled={busy || detail.isFetching} className="grid gap-3">
        {manager && <form className="flex flex-wrap gap-2" onSubmit={e => {
          e.preventDefault();
          action.mutate({ id: row.id, operation: 'assignment', body: { salesStaffId: String(new FormData(e.currentTarget).get('staff')) } });
        }}>
          <select className={input} name="staff" aria-label="Phân công yêu cầu" required defaultValue="">
            <option value="">Chọn nhân viên</option>
            {staff.filter(x => x.id !== row.assignedSalesStaffId).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <Button type="submit">Phân công yêu cầu</Button>
        </form>}
        <form className="flex flex-wrap gap-2" onSubmit={e => {
          e.preventDefault();
          const existingAppointmentId = String(new FormData(e.currentTarget).get('appointment'));
          if (existingAppointmentId) action.mutate({ id: row.id, operation: 'confirm', body: { existingAppointmentId } });
        }}>
          <select className={input} name="appointment" aria-label="Lịch đã tạo" required defaultValue="">
            <option value="">Chọn lịch đã tạo cho khách</option>
            {appointments.filter(x => x.status === 'SCHEDULED' && (row.customerId == null || x.customerId === row.customerId))
              .map(x => <option key={x.id} value={x.id}>{x.vin} · {date(x.appointmentDate)} · {assignee(x.salesStaffId)}</option>)}
          </select>
          <Button type="submit">Xác nhận lịch</Button>
        </form>
        <p>Nếu chưa có lịch phù hợp, dùng “Đăng ký lịch mới” rồi chọn lịch để xác nhận.</p>
        <form className="flex flex-wrap gap-2" onSubmit={e => {
          e.preventDefault();
          const reason = String(new FormData(e.currentTarget).get('reason')).trim();
          if (reason) action.mutate({ id: row.id, operation: 'reject', body: { reason } });
        }}>
          <input className={input} name="reason" required pattern=".*\S.*" maxLength={500} placeholder="Lý do từ chối" aria-label="Lý do từ chối" />
          <Button variant="outline" type="submit">Từ chối yêu cầu</Button>
        </form>
      </fieldset>}
      <button className="justify-self-start underline" disabled={busy} onClick={() => select('')}>Đóng chi tiết</button>
    </section>}
    {action.isError && <p role="alert">{queueError(action.error)}</p>}
  </Card>;
}
