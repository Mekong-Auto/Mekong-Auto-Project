import { useDeferredValue, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Database, RefreshCw, Wifi } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  PageHeader,
  SearchInput,
  type Column,
} from '@mekong/ui';
import { useCustomers } from '../../features/sales/hooks/use-customers';
import { demoCustomers } from '../../features/sales/data/demo-customers';
import { SalesApiError } from '../../features/sales/services/sales-api';
import type { CustomerListFilters, CustomerResponse, CustomerSort, PreferredContactMethod } from '../../features/sales/types';

const INITIAL_FILTERS: CustomerListFilters = {
  page: 1,
  pageSize: 10,
  q: '',
  sort: 'createdAt,desc',
};

const CONTACT_METHOD_LABELS: Record<PreferredContactMethod, string> = {
  PHONE: 'Điện thoại',
  EMAIL: 'Email',
  SMS: 'SMS',
  OTHER: 'Khác',
};

function filterDemoCustomers(filters: CustomerListFilters): {
  items: CustomerResponse[];
  total: number;
  totalPages: number;
} {
  const query = filters.q.trim().toLocaleLowerCase('vi');
  const matching = demoCustomers.filter((customer) =>
    [customer.fullName, customer.phone, customer.email ?? ''].join(' ').toLocaleLowerCase('vi').includes(query),
  );
  const ordered = [...matching].sort((a, b) => {
    if (filters.sort.startsWith('fullName')) {
      const direction = filters.sort.endsWith('asc') ? 1 : -1;
      return a.fullName.localeCompare(b.fullName, 'vi') * direction;
    }
    const direction = filters.sort.endsWith('asc') ? 1 : -1;
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '') * direction;
  });
  const totalPages = Math.ceil(ordered.length / filters.pageSize);
  const start = (filters.page - 1) * filters.pageSize;
  return { items: ordered.slice(start, start + filters.pageSize), total: ordered.length, totalPages };
}

function preferredContactLabel(method: PreferredContactMethod | null): string {
  return method ? CONTACT_METHOD_LABELS[method] : 'Chưa thiết lập';
}

export function CustomersPage({
  demoOnly = false,
  managerMode = false,
}: {
  demoOnly?: boolean;
  managerMode?: boolean;
}) {
  const [filters, setFilters] = useState(() =>
    managerMode ? { ...INITIAL_FILTERS, pageSize: 20 } : INITIAL_FILTERS,
  );
  const [demoMode, setDemoMode] = useState(demoOnly && !managerMode);
  const deferredQuery = useDeferredValue(filters.q);
  const canLoadDatabase = !demoOnly || !managerMode;
  const customersQuery = useCustomers(
    { ...filters, q: deferredQuery },
    !demoMode && canLoadDatabase,
  );
  const demoResult = useMemo(() => filterDemoCustomers(filters), [filters]);
  const rows = demoMode ? demoResult.items : (customersQuery.data?.items ?? []);
  const total = demoMode ? demoResult.total : (customersQuery.data?.meta.total ?? 0);
  const totalPages = demoMode ? demoResult.totalPages : (customersQuery.data?.meta.totalPages ?? 0);
  const errorMessage =
    customersQuery.error instanceof SalesApiError
      ? customersQuery.error.message
      : customersQuery.error instanceof Error
        ? customersQuery.error.message
        : 'Không thể tải danh sách khách hàng.';

  const updateFilter = <K extends keyof CustomerListFilters>(key: K, value: CustomerListFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value, page: 1 }));
  };

  const columns: Column<CustomerResponse>[] = [
    {
      key: 'customer',
      header: 'KHÁCH HÀNG',
      render: (customer) => (
        <div className="min-w-40">
          {demoMode ? (
            <span className="font-bold text-ink">{customer.fullName}</span>
          ) : (
            <Link
              to={`/staff/sales/customers/${encodeURIComponent(customer.id)}`}
              className="font-bold text-ink hover:text-brand-700"
            >
              {customer.fullName}
            </Link>
          )}
          <p className="mt-0.5 font-mono text-[10px] text-muted">Mã …{customer.id.slice(-4)}</p>
          </div>
      ),
    },
    {
      key: 'phone',
      header: 'LIÊN HỆ',
      render: (customer) => (
        <div className="min-w-36">
          <a href={`tel:${customer.phone.replace(/\s/g, '')}`} className="font-semibold text-ink hover:text-brand-700">
            {customer.phone}
          </a>
          <p className="mt-0.5 text-[11px] text-muted">{customer.email ?? 'Chưa có email'}</p>
        </div>
      ),
    },
    {
      key: 'preferred-contact',
      header: 'KÊNH ƯU TIÊN',
      render: (customer) => preferredContactLabel(customer.preferredContactMethod),
    },
    {
      key: 'marketing',
      header: 'CHĂM SÓC',
      render: (customer) => (
        <Badge tone={customer.consentMarketing ? 'success' : 'neutral'}>
          {customer.consentMarketing ? 'Đã đồng ý nhận tin' : 'Chưa đồng ý nhận tin'}
        </Badge>
      ),
    },
    {
      key: 'profile',
      header: '',
      render: (customer) => (
        demoMode ? (
          <span className="text-[11.5px] text-muted">Dữ liệu minh họa</span>
        ) : (
          <Link
            to={`/staff/sales/customers/${encodeURIComponent(customer.id)}`}
            className="text-[11.5px] font-bold text-brand-700 hover:text-brand-900"
          >
            Xem hồ sơ
          </Link>
        )
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={managerMode ? 'Quản lý · Kinh doanh' : 'Kinh doanh · CRM'}
        title="Hồ sơ khách hàng"
        sub={
          managerMode
            ? 'Danh sách hồ sơ Customer từ CSDL Sales, có thể tìm kiếm và duyệt theo trang.'
            : 'Tra cứu thông tin khách hàng, kênh liên hệ ưu tiên và trạng thái đồng ý nhận thông tin.'
        }
        actions={
          <>
            <Badge
              tone={
                managerMode && demoOnly
                  ? 'warn'
                  : demoMode
                    ? 'warn'
                    : customersQuery.isSuccess
                      ? 'success'
                      : 'neutral'
              }
            >
              {managerMode && demoOnly ? (
                'CẦN KẾT NỐI SALES API'
              ) : demoMode ? (
                <>
                  <Database size={12} /> DỮ LIỆU MINH HỌA
                </>
              ) : customersQuery.isSuccess ? (
                <>
                  <Wifi size={12} /> SALES API
                </>
              ) : (
                'CHƯA KẾT NỐI'
              )}
            </Badge>
            {!demoOnly && !managerMode ? (
              <>
                <Button variant="outline" onClick={() => setDemoMode((current) => !current)} aria-pressed={demoMode}>
                  {demoMode ? 'Quay lại Sales API' : 'Xem dữ liệu minh họa'}
                </Button>
                {!demoMode ? (
                  <Button
                    variant="outline"
                    onClick={() => void customersQuery.refetch()}
                    disabled={customersQuery.isFetching}
                  >
                    <RefreshCw size={14} className={customersQuery.isFetching ? 'animate-spin' : undefined} />
                    Làm mới
                  </Button>
                ) : null}
              </>
            ) : null}
            {managerMode && !demoOnly ? (
              <Button
                variant="outline"
                onClick={() => void customersQuery.refetch()}
                disabled={customersQuery.isFetching}
              >
                <RefreshCw size={14} className={customersQuery.isFetching ? 'animate-spin' : undefined} />
                Làm mới dữ liệu
              </Button>
            ) : null}
          </>
        }
      />

      {managerMode && demoOnly ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900" role="status">
          <Database size={15} className="mt-0.5 shrink-0" />
          <p>
            Phiên đăng nhập mẫu không có quyền truy vấn CSDL Customer. Để tránh nhầm 5 hồ sơ minh họa với dữ liệu thật,
            danh sách mẫu đã được ẩn. Đăng nhập bằng tài khoản kết nối Sales API để tải toàn bộ hồ sơ từ CSDL.
          </p>
        </div>
      ) : null}

      {demoMode ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <Database size={15} className="mt-0.5 shrink-0" />
          <p>Dữ liệu đang hiển thị chỉ để xem giao diện; không đến từ Backend và mọi thay đổi không được lưu.</p>
        </div>
      ) : null}

      {managerMode && demoOnly ? null : (
        <Card>
          <div className="flex flex-col gap-3 border-b border-line p-4">
          <CardHead
            title="Danh sách khách hàng"
            sub={
              managerMode
                ? customersQuery.isPending
                  ? 'Đang tải hồ sơ từ Sales API…'
                  : customersQuery.isError
                    ? 'Không tải được dữ liệu CSDL Customer.'
                    : `${total} hồ sơ từ CSDL Customer · Mặc định hiển thị 20 hồ sơ mỗi trang.`
                : 'Tìm theo tên, số điện thoại hoặc email.'
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SearchInput
              value={filters.q}
              onChange={(value) => updateFilter('q', value)}
              placeholder="Tìm tên, số điện thoại hoặc email…"
              className="w-full sm:w-80"
            />
            <select
              aria-label="Sắp xếp khách hàng"
              value={filters.sort}
              onChange={(event) => updateFilter('sort', event.target.value as CustomerSort)}
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="createdAt,desc">Mới nhất</option>
              <option value="createdAt,asc">Cũ nhất</option>
              <option value="fullName,asc">Tên A–Z</option>
              <option value="fullName,desc">Tên Z–A</option>
            </select>
          </div>
        </div>

        {!demoMode && customersQuery.isPending ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-muted" role="status">
            <span className="size-8 animate-spin rounded-full border-2 border-line border-t-brand-600" />
            <p className="text-[12px] font-semibold">Đang tải hồ sơ khách hàng từ Sales API…</p>
          </div>
        ) : null}

        {!demoMode && customersQuery.isError ? (
          <div className="m-4 flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
            <div className="flex items-start gap-2 text-red-800">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-[12.5px] font-extrabold">Không tải được hồ sơ khách hàng</p>
                <p className="mt-1 text-[12px] leading-relaxed">{errorMessage}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void customersQuery.refetch()}>
                Thử kết nối lại
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDemoMode(true)}>
                Xem dữ liệu minh họa
              </Button>
            </div>
          </div>
        ) : null}

        {demoMode || customersQuery.isSuccess ? (
          <>
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(customer) => customer.id}
              empty={
                <div className="px-4 py-12 text-center">
                  <p className="text-[13px] font-bold text-ink">Không tìm thấy khách hàng phù hợp</p>
                  <p className="mt-1 text-[12px] text-muted">Thử thay đổi từ khóa tìm kiếm.</p>
                </div>
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <label className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
                Số dòng
                <select
                  aria-label="Số dòng mỗi trang"
                  value={filters.pageSize}
                  onChange={(event) => updateFilter('pageSize', Number(event.target.value))}
                  className="h-8 rounded-lg border border-line bg-white px-2 text-ink"
                >
                  {(managerMode ? [20, 50, 100] : [10, 20, 50]).map((pageSize) => (
                    <option key={pageSize} value={pageSize}>
                      {pageSize}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11.5px] text-muted">
                  {total === 0
                    ? '0 kết quả'
                    : `${(filters.page - 1) * filters.pageSize + 1}–${Math.min(filters.page * filters.pageSize, total)} / ${total}`}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filters.page <= 1}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}
                >
                  <ArrowDown size={13} className="rotate-90" /> Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!totalPages || filters.page >= totalPages}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}
                >
                  Sau <ArrowUp size={13} className="rotate-90" />
                </Button>
              </div>
            </div>
          </>
        ) : null}
        </Card>
      )}
    </div>
  );
}
