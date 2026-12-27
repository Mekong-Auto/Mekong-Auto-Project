import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { apiEndpoints } from '@mekong/api-client';
import { Badge, Button, Card, DataTable, Modal, PageHeader, StatCard } from '@mekong/ui';

interface Vehicle {
  vin: string;
  modelName: string;
  variantName: string;
  color: string;
  location: string | null;
  status: string;
  pdiStatus: string;
}
interface Inspection {
  pdiId: string;
  vin: string;
  inspectedAt: string;
  result: 'PASSED' | 'FAILED';
  notes: string | null;
  appliedToInventory: boolean;
  currentPdiStatus: string;
}
interface History {
  vin: string;
  history: Inspection[];
  currentPdiStatus: string;
  inventoryStatus: string;
}

interface InventoryDetail extends Vehicle {
  engineNumber?: string | null;
  arrivalDate?: string | null;
  expectedArrivalDate?: string | null;
}

const root = apiEndpoints.vehicle.replace(/\/+$/, '').replace(/\/api\/v1\/vehicles$/, '') + '/api/v1/vehicles';
const PAGE_SIZE = 10;
const stock: Record<string, string> = {
  INCOMING: 'Đang về', IN_WAREHOUSE: 'Trong kho', DISPLAY: 'Trưng bày',
  TEST_DRIVE: 'Lái thử', HOLD: 'Đang giữ', SOLD: 'Đã bán', DELIVERED: 'Đã giao',
};
const pdi: Record<string, string> = { PENDING: 'Chờ kiểm tra', PASSED: 'Đạt', FAILED: 'Không đạt' };

async function vehicleApi<T>(token: string, path: string, options: RequestInit) {
  const response = await fetch(root + path, {
    ...options, headers: {
      Authorization: 'Bearer ' + token, Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const json = await response.json().catch(() => null) as { data?: T; message?: string; code?: string } | null;
  if (response.status === 403) throw new Error('Bạn không có quyền thực hiện thao tác kho xe này.');
  if (response.status === 401) throw new Error('Phiên đã hết hạn. Vui lòng đăng nhập lại.');
  if (response.status === 409) throw new Error(json?.message || 'Xung đột trạng thái kho xe (409). Vui lòng tải lại dữ liệu.');
  if (response.status === 422) throw new Error(json?.message || 'Trạng thái xe đã thay đổi. Kiểm tra lại VIN trước khi ghi PDI.');
  if (!response.ok) throw new Error(json?.message || ('Lỗi kho xe HTTP ' + response.status));
  if (json?.data == null) throw new Error('Kho xe trả về dữ liệu không hợp lệ.');
  return json.data;
}

const checks = {
  tirePressureOk: 'Áp suất lốp',
  exteriorInteriorOk: 'Ngoại thất và nội thất',
  fluidLevelsOk: 'Mức dung dịch',
};
const field = 'rounded-lg border border-line bg-white px-3 py-2 text-sm';

function VinInspection({ vin, token, owner, canWrite, onClose }: {
  vin: string; token: string; owner: string; canWrite: boolean; onClose: () => void;
}) {
  const client = useQueryClient();
  const [showDetail, setShowDetail] = useState(false);
  const path = '/' + encodeURIComponent(vin) + '/pdi-inspections';
  const vinPath = '/' + encodeURIComponent(vin);
  const history = useQuery({
    queryKey: ['vehicle', owner, 'pdi', vin],
    queryFn: async ({ signal }) => {
      const report = await vehicleApi<History>(token, path, { signal });
      if (report.vin !== vin || !Array.isArray(report.history)) throw new Error('Không đối chiếu được lịch sử PDI với VIN.');
      return report;
    },
    retry: false,
  });
  const detail = useQuery({
    queryKey: ['vehicle', owner, 'detail', vin],
    enabled: showDetail,
    queryFn: ({ signal }) => vehicleApi<InventoryDetail>(token, vinPath, { signal }),
    retry: false,
  });
  const record = useMutation({
    retry: false,
    mutationFn: async (form: FormData) => {
      const tirePressureOk = form.get('tirePressureOk') === 'yes';
      const exteriorInteriorOk = form.get('exteriorInteriorOk') === 'yes';
      const fluidLevelsOk = form.get('fluidLevelsOk') === 'yes';
      const result = tirePressureOk && exteriorInteriorOk && fluidLevelsOk ? form.get('result') : 'FAILED';
      const batteryVoltage = String(form.get('batteryVoltage') || '');
      const saved = await vehicleApi<Inspection>(token, path, {
        method: 'POST',
        body: JSON.stringify({
          pdiType: 'PRE_DELIVERY_PDI', result, tirePressureOk, exteriorInteriorOk, fluidLevelsOk,
          batteryVoltage: batteryVoltage ? Number(batteryVoltage) : null, notes: String(form.get('notes')).trim() || null,
        }),
      });
      if (saved.vin !== vin || !saved.pdiId) throw new Error('Cần đối chiếu lại phiếu vừa ghi.');
      return saved;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['vehicle', owner] }),
  });
  const report = history.data;
  return <Modal open title="Kiểm tra PDI" onClose={() => { if (!record.isPending) onClose(); }}>
    <div className="grid gap-3 text-sm">
      <strong className="font-mono">{vin}</strong>
      {history.isLoading && <p>Đang đọc lịch sử…</p>}
      {history.isError && <p role="alert">{history.error.message} <button onClick={() => void history.refetch()}>Thử lại</button></p>}
      {report && !history.isError && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>PDI hiện tại · {pdi[report.currentPdiStatus] ?? report.currentPdiStatus} · Kho: {stock[report.inventoryStatus] ?? report.inventoryStatus}</p>
          <Button size="sm" variant="outline" onClick={() => setShowDetail(v => !v)}>
            {showDetail ? 'Ẩn chi tiết VIN' : 'Chi tiết VIN'}
          </Button>
        </div>
        {showDetail && (detail.isLoading ? <p>Đang tải chi tiết VIN…</p>
          : detail.isError ? <p role="alert">{detail.error.message}</p>
          : detail.data ? <p className="rounded-lg bg-mist px-3 py-2 text-xs">
            Số máy: <span className="font-mono">{detail.data.engineNumber || '—'}</span> · Vị trí: {detail.data.location || '—'} · Ngày về: {detail.data.arrivalDate || detail.data.expectedArrivalDate || '—'}
          </p> : null)}
        {!canWrite && <p className="text-xs text-muted">Chỉ đọc: cần vai trò VEHICLE_WAREHOUSE và quyền PDI_UPDATE để ghi phiếu PDI.</p>}
        <ul className="max-h-32 overflow-y-auto">
          {report.history.map(x => <li key={x.pdiId}>{new Date(x.inspectedAt).toLocaleString('vi-VN')} · {pdi[x.result]} · {x.notes}</li>)}
        </ul>
        {canWrite && report.inventoryStatus !== 'DELIVERED' && !record.isSuccess && <form onSubmit={e => {
          e.preventDefault();
          if (!record.isPending) record.mutate(new FormData(e.currentTarget));
        }}>
          <fieldset disabled={record.isPending || history.isFetching} className="grid gap-3">
            {Object.entries(checks).map(([name, label]) => <label key={name} className="flex items-center justify-between">
              {label}
              <select className={field} name={name} required defaultValue="">
                <option value="">Chọn kết quả</option><option value="yes">Đạt</option><option value="no">Không đạt</option>
              </select>
            </label>)}
            <input className={field} type="number" min="0" step="0.01" aria-label="Điện áp ắc quy" name="batteryVoltage" placeholder="Điện áp ắc quy (V)" />
            <textarea className={field} aria-label="Ghi chú" name="notes" maxLength={1000} placeholder="Ghi chú" />
            <select className={field} name="result" aria-label="Kết luận PDI" required defaultValue="">
              <option value="">Kết luận PDI</option><option value="PASSED">Đạt</option><option value="FAILED">Không đạt</option>
            </select>
            <Button type="submit">{record.isPending ? 'Đang lưu…' : 'Ghi phiếu PDI'}</Button>
          </fieldset>
        </form>}
      </>}
      {record.isError && <p role="alert">{record.error.message} Kiểm tra lịch sử trước khi gửi lại.</p>}
      {record.data && <p role="status">Đã lưu phiếu · {pdi[record.data.result]}. {record.data.appliedToInventory ? '' : 'Kho giữ kết quả kiểm tra mới hơn.'}</p>}
      <Button variant="outline" disabled={record.isPending} onClick={onClose}>Đóng</Button>
    </div>
  </Modal>;
}

export function VehiclesPage() {
  const { session, user } = useAuth();
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<{ owner: string; vin: string }>();
  const token = session?.accessToken ?? '';
  const owner = user?.id ?? '';
  const ready = !!owner && !!token && !token.startsWith('demo.');
  const canWrite = !!user?.permissions.includes('PDI_UPDATE') && user.roles.some(r => r.replace(/^ROLE_/, '') === 'VEHICLE_WAREHOUSE');
  const inventory = useQuery({
    queryKey: ['vehicle', owner, 'inventory'],
    enabled: ready,
    retry: false,
    queryFn: async ({ signal }) => {
      const data = await vehicleApi<Vehicle[]>(token, '/inventory', { signal });
      if (!Array.isArray(data)) throw new Error('Danh sách VIN không hợp lệ.');
      return data;
    },
  });
  const rows = inventory.data ?? [];
  const visible = rows.filter(row => (!filter || row.status === filter) && row.vin.includes(search.trim().toUpperCase()));
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  return <div className="flex flex-col gap-5">
    <PageHeader eyebrow="Kho xe" title="Kho xe & PDI"
      actions={<Button disabled={!ready || inventory.isFetching} variant="outline" onClick={() => void inventory.refetch()}>Tải lại kho</Button>} />
    {!ready ? <p role="alert">Cần đăng nhập để truy cập kho xe.</p>
      : inventory.isLoading ? <p>Đang tải kho xe…</p>
      : inventory.isError ? <p role="alert">{inventory.error.message} <Button size="sm" variant="outline" onClick={() => void inventory.refetch()}>Thử lại</Button></p>
      : <>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Tổng VIN" value={rows.length} tone="neutral" />
          <StatCard label="Trong kho" value={rows.filter(x => x.status === 'IN_WAREHOUSE').length} tone="success" />
          <StatCard label="Đang giữ" value={rows.filter(x => x.status === 'HOLD').length} tone="warn" />
          <StatCard label="Chờ PDI" value={rows.filter(x => x.pdiStatus === 'PENDING').length} tone="brand" />
        </div>
        <div className="flex flex-wrap gap-3">
          <input className={field} type="search" aria-label="Tìm VIN" placeholder="Tìm VIN" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          <select className={field} aria-label="Trạng thái kho" value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(stock).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <Card><DataTable rows={pagedRows} rowKey={row => row.vin} empty={rows.length === 0 ? 'Kho xe chưa có VIN nào.' : 'Không có VIN phù hợp bộ lọc.'} columns={[
          { key: 'vin', header: 'VIN', render: row => <span className="font-mono">{row.vin}</span> },
          { key: 'model', header: 'Xe', render: row => <div><strong>{row.modelName} · {row.variantName}</strong><p>{row.color}</p></div> },
          { key: 'location', header: 'Vị trí', render: row => row.location || '—' },
          { key: 'status', header: 'Trạng thái', render: row => stock[row.status] ?? row.status },
          { key: 'pdi', header: 'PDI', render: row => <Badge tone={row.pdiStatus === 'PASSED' ? 'success' : row.pdiStatus === 'FAILED' ? 'danger' : 'warn'}>{pdi[row.pdiStatus] ?? row.pdiStatus}</Badge> },
          { key: 'action', header: '', render: row => <Button size="sm" variant="outline" onClick={() => setSelected({owner, vin: row.vin})}>Xem PDI</Button> },
        ]}/></Card>
        {visible.length > PAGE_SIZE && (
          <div className="flex items-center justify-between text-sm">
            <span>Trang {safePage} / {totalPages} ({visible.length} VIN)</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Trước</Button>
              <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Sau</Button>
            </div>
          </div>
        )}
        {selected?.owner === owner && <VinInspection key={selected.vin} vin={selected.vin} token={token} owner={owner} canWrite={canWrite} onClose={() => setSelected(undefined)} />}
      </>}
  </div>;
}
