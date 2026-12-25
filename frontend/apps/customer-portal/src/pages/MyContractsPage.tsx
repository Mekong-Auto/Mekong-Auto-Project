import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, FileText, RefreshCw } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { contractStatusMeta, formatOptionalDate, formatOptionalDateTime, formatOptionalVND } from '../components/contracts/ContractLabels';
import { useCustomerContracts } from '../hooks/use-customer-contracts';
import {
  describeCustomerContractError,
  type CustomerContractSort,
  type CustomerContractStatus,
} from '../services/customer-contracts';

const STATUS_FILTERS: Array<{ value: CustomerContractStatus | ''; label: string }> = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'DEPOSITED', label: 'Đã đặt cọc' },
  { value: 'DISBURSED', label: 'Đã giải ngân' },
  { value: 'FULLY_PAID', label: 'Đã thanh toán đủ' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const SORT_OPTIONS: Array<{ value: CustomerContractSort; label: string }> = [
  { value: 'createdAt,desc', label: 'Mới nhất trước' },
  { value: 'createdAt,asc', label: 'Cũ nhất trước' },
  { value: 'totalPrice,desc', label: 'Giá trị cao nhất' },
  { value: 'totalPrice,asc', label: 'Giá trị thấp nhất' },
];

export function MyContractsPage() {
  const { pathname, search } = useLocation();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [contractStatus, setContractStatus] = useState<CustomerContractStatus | ''>('');
  const [sort, setSort] = useState<CustomerContractSort>('createdAt,desc');

  const query = useCustomerContracts({ page, pageSize, contractStatus, sort });
  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? rows.length;
  const errorInfo = query.isError ? describeCustomerContractError(query.error) : null;

  return (
    <div className="min-w-0 space-y-5">
      <section className="rounded-4xl border border-line bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-brand-600 uppercase">
              Mua xe · Hợp đồng
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Hợp đồng của tôi
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              Theo dõi hợp đồng mua xe, số tiền thanh toán theo ghi nhận của Sales và tiến độ bàn giao.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw size={14} className={query.isFetching ? 'animate-spin' : undefined} />
            Làm mới
          </Button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="min-w-0 space-y-1">
            <span className="block text-[11px] font-semibold text-muted uppercase">Trạng thái</span>
            <select
              aria-label="Lọc trạng thái hợp đồng"
              value={contractStatus}
              onChange={(event) => {
                setContractStatus(event.target.value as CustomerContractStatus | '');
                setPage(1);
              }}
              className="h-10 w-full rounded-2xl border border-line bg-white px-3 text-[13px] font-medium text-ink"
            >
              {STATUS_FILTERS.map((opt) => (
                <option key={opt.value || 'ALL'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 space-y-1">
            <span className="block text-[11px] font-semibold text-muted uppercase">Sắp xếp</span>
            <select
              aria-label="Sắp xếp hợp đồng"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as CustomerContractSort);
                setPage(1);
              }}
              className="h-10 w-full rounded-2xl border border-line bg-white px-3 text-[13px] font-medium text-ink"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 space-y-1">
            <span className="block text-[11px] font-semibold text-muted uppercase">Số dòng / trang</span>
            <select
              aria-label="Số hợp đồng mỗi trang"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Math.min(100, Math.max(1, Number(event.target.value) || 10)));
                setPage(1);
              }}
              className="h-10 w-full rounded-2xl border border-line bg-white px-3 text-[13px] font-medium text-ink"
            >
              <option value={10}>10 hợp đồng</option>
              <option value={20}>20 hợp đồng</option>
              <option value={50}>50 hợp đồng</option>
              <option value={100}>100 hợp đồng</option>
            </select>
          </label>
        </div>
      </section>

      {query.isPending ? (
        <div className="space-y-3" aria-label="Đang tải danh sách hợp đồng">
          {[1, 2, 3].map((item) => (
            <div key={item} className="rounded-3xl border border-line bg-white p-5">
              <div className="h-4 w-44 animate-pulse rounded bg-line" />
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <div className="h-3.5 animate-pulse rounded bg-mist" />
                <div className="h-3.5 animate-pulse rounded bg-mist" />
                <div className="h-3.5 animate-pulse rounded bg-mist" />
              </div>
            </div>
          ))}
        </div>
      ) : errorInfo ? (
        <section
          role="alert"
          className="rounded-3xl border border-red-200 bg-red-50/70 p-6 text-red-900"
        >
          <h2 className="text-base font-extrabold">{errorInfo.title}</h2>
          <p className="mt-1.5 text-sm">{errorInfo.message}</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {errorInfo.requiresLogin ? (
              <Link
                to="/login"
                state={{ from: `${pathname}${search}` }}
                className={buttonStyles({ variant: 'primary', size: 'sm' })}
              >
                Đăng nhập lại
              </Link>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
                Thử lại
              </Button>
            )}
          </div>
        </section>
      ) : rows.length === 0 ? (
        <section className="rounded-3xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-mist text-muted">
            <FileText size={22} />
          </span>
          <h2 className="mt-4 text-base font-extrabold text-ink">Chưa có hợp đồng phù hợp</h2>
          <p className="mt-1.5 text-sm text-muted">
            {contractStatus
              ? 'Không có hợp đồng nào khớp trạng thái đang lọc.'
              : 'Tài khoản của bạn hiện chưa ghi nhận hợp đồng mua xe nào.'}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {rows.map((contract) => {
            const statusMeta = contractStatusMeta(contract.contractStatus);
            return (
              <article
                key={contract.id}
                className="min-w-0 rounded-3xl border border-line bg-white p-5 transition-colors hover:border-ink/20"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold text-ink">{contract.contractNumber}</h2>
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                    </div>
                    <p className="mt-1 break-all font-mono text-[12px] text-muted">VIN: {contract.vin}</p>
                  </div>
                  <Link
                    to={`/customer/contracts/${encodeURIComponent(contract.id)}/progress`}
                    className={buttonStyles({ variant: 'primary', size: 'sm' })}
                  >
                    Xem tiến độ <ArrowRight size={14} />
                  </Link>
                </div>

                <dl className="mt-4 grid gap-3 border-t border-line pt-4 text-[13px] sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Ngày tạo</dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {formatOptionalDate(contract.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Ngày ký</dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {formatOptionalDateTime(contract.signedAt, 'Chưa ký')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">Tổng giá trị</dt>
                    <dd className="mt-0.5 font-bold tabular-nums text-ink">
                      {formatOptionalVND(contract.totalPrice)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">
                      Đã thanh toán (theo Sales)
                    </dt>
                    <dd className="mt-0.5 font-bold tabular-nums text-emerald-700">
                      {formatOptionalVND(contract.paidAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-muted uppercase">
                      Còn lại (theo Sales)
                    </dt>
                    <dd className="mt-0.5 font-bold tabular-nums text-amber-800">
                      {formatOptionalVND(contract.remainingAmount)}
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-white px-5 py-3.5 text-[13px]">
            <p className="text-muted">
              Trang <strong className="text-ink">{page}</strong> / {totalPages} · Tổng{' '}
              <strong className="text-ink">{total}</strong> hợp đồng
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || query.isFetching}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                <ChevronLeft size={14} /> Trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || query.isFetching}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              >
                Sau <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
