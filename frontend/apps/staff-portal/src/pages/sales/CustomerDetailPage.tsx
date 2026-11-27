import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Info,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react';
import { useSalesAuth } from '../../features/sales/auth';
import { SalesApiError } from '../../features/sales/api/sales-client';
import {
  useCustomerDetailQuery,
  useCustomersQuery,
  type CustomerSort,
  type PreferredContactMethod,
  type SalesCustomer,
} from '../../features/sales/services/customers';
import './customer-detail.css';

const CONTACT_METHOD_LABEL: Record<PreferredContactMethod, string> = {
  PHONE: 'Điện thoại',
  EMAIL: 'Email',
  SMS: 'Tin nhắn SMS',
  OTHER: 'Khác',
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase('vi');
}

function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function describeSalesError(error: unknown): { title: string; message: string } {
  if (error instanceof SalesApiError) {
    if (error.status === 401) {
      return {
        title: 'Chưa xác thực phiên làm việc',
        message: 'Phiên đăng nhập chưa hợp lệ hoặc đã hết hạn (401). Vui lòng đăng nhập lại hoặc chọn actor dev hợp lệ.',
      };
    }
    if (error.status === 403) {
      return {
        title: 'Không có quyền truy cập',
        message: 'Vai trò hiện tại không được phép xem danh sách khách hàng Sales (403).',
      };
    }
    if (error.status === 404) {
      return {
        title: 'Không tìm thấy hồ sơ khách hàng',
        message: 'Hồ sơ khách hàng không tồn tại hoặc đã bị gỡ khỏi phạm vi truy cập (404).',
      };
    }
    if (error.status === 503) {
      return {
        title: 'Dịch vụ tạm thời gián đoạn',
        message: `sales-service phản hồi 503 (${error.code}). Vui lòng thử lại sau.`,
      };
    }
    return {
      title: 'Không tải được dữ liệu khách hàng',
      message: `${error.message} (${error.code})`,
    };
  }
  return {
    title: 'Không tải được dữ liệu khách hàng',
    message: error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.',
  };
}

export function CustomerDetailPage() {
  const { snapshot, canViewCustomers } = useSalesAuth();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState<CustomerSort>('createdAt,desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCustomerId = searchParams.get('customerId');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const previousActorKeyRef = useRef(snapshot.actorKey);
  useEffect(() => {
    if (previousActorKeyRef.current === snapshot.actorKey) return;
    previousActorKeyRef.current = snapshot.actorKey;
    setPage(1);
    setSearchParams((prev) => {
      if (!prev.has('customerId')) return prev;
      const next = new URLSearchParams(prev);
      next.delete('customerId');
      return next;
    }, { replace: true });
  }, [snapshot.actorKey, setSearchParams]);

  const listQuery = useCustomersQuery(
    { page, pageSize, q: debouncedSearch, sort },
    snapshot,
    canViewCustomers,
  );

  const detailQuery = useCustomerDetailQuery(
    selectedCustomerId,
    snapshot,
    canViewCustomers,
  );

  const customers = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;
  const totalCustomers = meta?.total;
  const totalPages = meta?.totalPages ?? 0;

  const selectCustomer = (customerId: string) => {
    setSearchParams({ customerId }, { replace: true });
  };

  const closeDetail = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('customerId');
      return next;
    }, { replace: true });
  };

  return (
    <main className={`customer-page${selectedCustomerId ? ' customer-page--detail-open' : ''}`}>
      <header className="customer-page__heading">
        <div className="customer-page__heading-copy">
          <span className="customer-page__heading-icon">
            <UsersRound aria-hidden="true" size={23} />
          </span>
          <div>
            <p className="customer-page__eyebrow">SALES &amp; CRM</p>
            <h1>Khách hàng</h1>
            <small className="sales-data-source">Dữ liệu thật (sales-service)</small>
            <p className="customer-page__subtitle">
              Danh sách và hồ sơ liên hệ khách hàng từ API Sales.
            </p>
          </div>
        </div>
      </header>

      <section aria-label="Tổng quan khách hàng" className="customer-metrics">
        <article className="customer-metric customer-metric--blue">
          <span className="customer-metric__icon">
            <UsersRound aria-hidden="true" size={20} />
          </span>
          <span className="customer-metric__content">
            <span>Tổng hồ sơ</span>
            <strong>{typeof totalCustomers === 'number' ? totalCustomers : '—'}</strong>
            <small>{debouncedSearch ? 'Theo từ khóa tìm kiếm' : 'Toàn bộ trên hệ thống'}</small>
          </span>
        </article>
      </section>

      <div className="customer-workspace">
        <section aria-label="Danh sách khách hàng" className="customer-list-panel">
          <div className="customer-list-panel__heading">
            <div>
              <h2>Danh sách khách hàng</h2>
              <span>
                {meta
                  ? `${customers.length} / ${meta.total} hồ sơ (trang ${meta.page}/${Math.max(1, meta.totalPages)})`
                  : 'Đang đồng bộ...'}
              </span>
            </div>
          </div>

          <div className="customer-list-toolbar">
            <label className="customer-search">
              <Search aria-hidden="true" size={17} />
              <input
                aria-label="Tìm khách hàng"
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Tìm theo tên, SĐT, email hoặc CCCD..."
                type="search"
                value={searchInput}
              />
            </label>
            <label className="customer-select-filter">
              <select
                aria-label="Sắp xếp khách hàng"
                onChange={(event) => {
                  setSort(event.target.value as CustomerSort);
                  setPage(1);
                }}
                value={sort}
              >
                <option value="createdAt,desc">Mới nhất</option>
                <option value="createdAt,asc">Cũ nhất</option>
                <option value="fullName,asc">Tên A → Z</option>
                <option value="fullName,desc">Tên Z → A</option>
              </select>
            </label>
            <label className="customer-select-filter">
              <select
                aria-label="Số dòng mỗi trang"
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
                value={pageSize}
              >
                <option value={10}>10 / trang</option>
                <option value={20}>20 / trang</option>
                <option value={50}>50 / trang</option>
              </select>
            </label>
          </div>

          <div className="customer-table__head">
            <span />
            <span>Khách hàng</span>
            <span>Liên hệ</span>
            <span>CCCD / MST</span>
            <span>Ưu tiên</span>
            <span>Ngày tạo</span>
            <span />
          </div>

          <div aria-live="polite" className="customer-list customer-table">
            {listQuery.isPending ? (
              <div className="customer-list-empty" role="status">
                <RefreshCw aria-hidden="true" className="animate-spin" size={22} />
                <strong>Đang tải danh sách khách hàng...</strong>
                <span>Đang kết nối tới sales-service.</span>
              </div>
            ) : listQuery.isError ? (
              (() => {
                const err = describeSalesError(listQuery.error);
                return (
                  <div className="customer-list-empty" role="alert">
                    <AlertTriangle aria-hidden="true" size={22} />
                    <strong>{err.title}</strong>
                    <span>{err.message}</span>
                    <button
                      className="customer-filter-button"
                      onClick={() => void listQuery.refetch()}
                      type="button"
                    >
                      <RefreshCw aria-hidden="true" size={14} />
                      Thử lại
                    </button>
                  </div>
                );
              })()
            ) : customers.length > 0 ? (
              customers.map((customer) => (
                <button
                  aria-pressed={selectedCustomerId === customer.id}
                  className={`customer-row${selectedCustomerId === customer.id ? ' customer-row--selected' : ''}`}
                  key={customer.id}
                  onClick={() => selectCustomer(customer.id)}
                  type="button"
                >
                  <span aria-hidden="true" className="customer-avatar">
                    {getInitials(customer.fullName)}
                  </span>
                  <span className="customer-row__main">
                    <strong>{customer.fullName}</strong>
                    <small>{customer.id}</small>
                  </span>
                  <span className="customer-table__phone">
                    {customer.phone}
                    <small>{customer.email ?? 'Chưa có email'}</small>
                  </span>
                  <span className="customer-table__vehicle">
                    {customer.identityNumber ?? 'Chưa cập nhật'}
                  </span>
                  <span className="customer-table__source">
                    {CONTACT_METHOD_LABEL[customer.preferredContactMethod]}
                  </span>
                  <span className="customer-table__interactions">
                    {formatDateTimeVi(customer.createdAt)}
                  </span>
                  <MoreHorizontal aria-hidden="true" className="customer-row__chevron" size={17} />
                </button>
              ))
            ) : (
              <div className="customer-list-empty">
                <Search aria-hidden="true" size={22} />
                <strong>
                  {debouncedSearch ? 'Không tìm thấy khách hàng phù hợp' : 'Chưa có hồ sơ khách hàng'}
                </strong>
                <span>
                  {debouncedSearch
                    ? 'Thử đổi từ khóa tìm kiếm khác.'
                    : 'Hệ thống hiện chưa ghi nhận hồ sơ khách hàng nào.'}
                </span>
              </div>
            )}
          </div>

          <footer className="customer-pagination">
            <span>
              <button
                aria-label="Trang trước"
                disabled={page <= 1 || listQuery.isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={15} />
              </button>
              <span>
                Trang {page} / {Math.max(1, totalPages)}
              </span>
              <button
                aria-label="Trang sau"
                disabled={totalPages === 0 || page >= totalPages || listQuery.isFetching}
                onClick={() => setPage((p) => p + 1)}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={15} />
              </button>
            </span>
          </footer>
        </section>

        {selectedCustomerId && (
          <CustomerProfilePanel
            customer={detailQuery.data ?? null}
            error={detailQuery.isError ? detailQuery.error : null}
            isPending={detailQuery.isPending}
            onClose={closeDetail}
            onRetry={() => void detailQuery.refetch()}
          />
        )}
      </div>
    </main>
  );
}

interface CustomerProfilePanelProps {
  customer: SalesCustomer | null;
  error: unknown;
  isPending: boolean;
  onClose: () => void;
  onRetry: () => void;
}

function CustomerProfilePanel({
  customer,
  error,
  isPending,
  onClose,
  onRetry,
}: CustomerProfilePanelProps) {
  if (isPending) {
    return (
      <aside aria-label="Chi tiết khách hàng" className="customer-profile" role="status">
        <header className="customer-profile__heading">
          <h2>
            <UsersRound aria-hidden="true" size={18} />
            Thông tin khách hàng
          </h2>
          <button aria-label="Đóng chi tiết" className="customer-profile__edit" onClick={onClose} type="button">
            <X size={14} />
            Đóng
          </button>
        </header>
        <div className="customer-list-empty">
          <RefreshCw aria-hidden="true" className="animate-spin" size={20} />
          <strong>Đang tải hồ sơ khách hàng...</strong>
        </div>
      </aside>
    );
  }

  if (error || !customer) {
    const err = describeSalesError(error);
    return (
      <aside aria-label="Chi tiết khách hàng" className="customer-profile" role="alert">
        <header className="customer-profile__heading">
          <h2>
            <UsersRound aria-hidden="true" size={18} />
            Thông tin khách hàng
          </h2>
          <button aria-label="Đóng chi tiết" className="customer-profile__edit" onClick={onClose} type="button">
            <X size={14} />
            Đóng
          </button>
        </header>
        <div className="customer-list-empty">
          <AlertTriangle aria-hidden="true" size={20} />
          <strong>{err.title}</strong>
          <span>{err.message}</span>
          <button className="customer-filter-button" onClick={onRetry} type="button">
            <RefreshCw aria-hidden="true" size={14} />
            Thử lại
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside aria-label={`Hồ sơ khách hàng ${customer.fullName}`} className="customer-profile">
      <header className="customer-profile__heading">
        <h2>
          <UsersRound aria-hidden="true" size={18} />
          Thông tin khách hàng
        </h2>
        <button aria-label="Đóng chi tiết" className="customer-profile__edit" onClick={onClose} type="button">
          <X size={14} />
          Đóng
        </button>
      </header>

      <div className="customer-profile__identity">
        <span aria-hidden="true" className="customer-avatar customer-avatar--large">
          {getInitials(customer.fullName)}
        </span>
        <div className="customer-profile__contact">
          <h3>{customer.fullName}</h3>
          <p>{customer.id}</p>
          <a href={`tel:${customer.phone}`}>
            <Phone aria-hidden="true" size={14} />
            {customer.phone}
          </a>
          {customer.email && (
            <a href={`mailto:${customer.email}`}>
              <Mail aria-hidden="true" size={14} />
              {customer.email}
            </a>
          )}
        </div>
      </div>

      <dl className="customer-profile__meta">
        <div>
          <dt>
            <Info aria-hidden="true" size={14} />
            CCCD / Mã số thuế
          </dt>
          <dd>{customer.identityNumber ?? 'Chưa cập nhật'}</dd>
        </div>
        <div>
          <dt>
            <Phone aria-hidden="true" size={14} />
            Liên hệ ưu tiên
          </dt>
          <dd>{CONTACT_METHOD_LABEL[customer.preferredContactMethod]}</dd>
        </div>
        <div>
          <dt>
            <ShieldCheck aria-hidden="true" size={14} />
            Nhận tin tiếp thị
          </dt>
          <dd>{customer.consentMarketing ? 'Đồng ý' : 'Không'}</dd>
        </div>
        <div>
          <dt>
            <UsersRound aria-hidden="true" size={14} />
            Tài khoản Portal
          </dt>
          <dd>{customer.userId ? `Đã liên kết (${customer.userId})` : 'Chưa liên kết'}</dd>
        </div>
        {customer.address && (
          <div>
            <dt>
              <Info aria-hidden="true" size={14} />
              Địa chỉ
            </dt>
            <dd>{customer.address}</dd>
          </div>
        )}
        <div>
          <dt>
            <Clock3 aria-hidden="true" size={14} />
            Ngày tạo
          </dt>
          <dd>{formatDateTimeVi(customer.createdAt)}</dd>
        </div>
        <div>
          <dt>
            <Clock3 aria-hidden="true" size={14} />
            Cập nhật lần cuối
          </dt>
          <dd>{formatDateTimeVi(customer.updatedAt)}</dd>
        </div>
      </dl>

      <div className="customer-profile__actions">
        <a href={`tel:${customer.phone}`}>
          <Phone aria-hidden="true" size={15} />
          Gọi điện
        </a>
        <a href={`sms:${customer.phone}`}>
          <MessageCircle aria-hidden="true" size={15} />
          Gửi SMS
        </a>
      </div>
    </aside>
  );
}
