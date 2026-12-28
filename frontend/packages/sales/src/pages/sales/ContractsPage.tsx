import { useSalesBasePath } from './sales-navigation';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, EmptyState, PageHeader, buttonClass, formatVND } from '@mekong/ui';
import { ArrowDownUp, CalendarDays, CarFront, FileCheck2, FilePlus2, RefreshCw, Search, Users } from 'lucide-react';
import { listAllContracts, type SalesContract } from '../../features/sales/services/contracts';

const PAGE_SIZE = 10;
const EMPTY_CONTRACTS: SalesContract[] = [];

type SignatureFilter = '' | 'WAITING' | 'SIGNED' | 'CANCELLED';

function signatureLabel(contract: SalesContract): { label: string; tone: string } {
  if (contract.contractStatus === 'CANCELLED') {
    return { label: 'Đã hủy', tone: 'bg-slate-100 text-slate-600' };
  }
  return contract.signedAt
    ? { label: 'Đã ký', tone: 'bg-emerald-50 text-emerald-700' }
    : { label: 'Chưa ký', tone: 'bg-amber-50 text-amber-700' };
}

function paymentLabel(contract: SalesContract): { label: string; tone: string } {
  if (contract.contractStatus === 'CANCELLED') {
    return { label: 'Đã dừng', tone: 'bg-slate-100 text-slate-600' };
  }
  const paid = Number(contract.paidAmount);
  const total = Number(contract.totalPrice);
  if (paid <= 0) return { label: 'Chưa ghi nhận thanh toán (theo Sales)', tone: 'bg-slate-100 text-slate-600' };
  if (paid >= total) return { label: 'Đã thanh toán đủ', tone: 'bg-emerald-50 text-emerald-700' };
  return { label: 'Đã thanh toán một phần', tone: 'bg-blue-50 text-blue-700' };
}

function contractDate(contract: SalesContract): string {
  const date = new Date(contract.createdAt);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN');
}

function dateOnly(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function ContractsPage() {
  const salesBasePath = useSalesBasePath();
  const { session, user } = useAuth();
  const accessToken = session?.accessToken;
  const canCreate = user?.roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role)) ?? false;
  const contractsQuery = useQuery({
    queryKey: ['sales', 'contracts', 'list', user?.id],
    enabled: Boolean(accessToken),
    queryFn: () => {
      if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listAllContracts(accessToken);
    },
    staleTime: 30_000,
  });
  const contracts = contractsQuery.data ?? EMPTY_CONTRACTS;
  const [query, setQuery] = useState('');
  const [signature, setSignature] = useState<SignatureFilter>('');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('vi');
    return contracts.filter((contract) => {
      const contractDateOnly = dateOnly(contract.createdAt);
      const matchesQuery =
        !term ||
        [contract.contractNumber, contract.customer?.fullName, contract.customer?.phone, contract.vin]
          .some((value) => value?.toLocaleLowerCase('vi').includes(term));
      const signatureStatus = contract.contractStatus === 'CANCELLED'
        ? 'CANCELLED'
        : contract.signedAt
          ? 'SIGNED'
          : 'WAITING';
      const matchesStatus = !signature || signatureStatus === signature;
      const matchesFrom = !createdFrom || contractDateOnly >= createdFrom;
      const matchesTo = !createdTo || contractDateOnly <= createdTo;
      return matchesQuery && matchesStatus && matchesFrom && matchesTo;
    });
  }, [contracts, createdFrom, createdTo, query, signature]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const unsignedCount = contracts.filter(
    (contract) => !contract.signedAt && contract.contractStatus !== 'CANCELLED',
  ).length;
  const signedCount = contracts.filter((contract) => Boolean(contract.signedAt)).length;
  const totalValue = contracts.reduce((sum, contract) => sum + Number(contract.totalPrice || 0), 0);

  const clearFilters = () => {
    setQuery('');
    setSignature('');
    setCreatedFrom('');
    setCreatedTo('');
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Giao dịch"
        title="Hợp đồng mua bán"
        sub="Theo dõi hợp đồng, tình trạng ký và giá trị thanh toán trên cùng một màn hình."
        actions={
          canCreate ? (
            <Link to={`${salesBasePath}/contracts/new`} className={buttonClass('primary')}>
              <FilePlus2 size={15} /> Tạo hợp đồng
            </Link>
          ) : null
        }
      />

      {contractsQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {contractsQuery.error instanceof Error
            ? contractsQuery.error.message
            : 'Không thể tải danh sách hợp đồng.'}
        </div>
      ) : null}

      <section aria-label="Thống kê hợp đồng" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Tổng hợp đồng', value: contractsQuery.isPending ? '—' : String(contracts.length), icon: FileCheck2, tone: 'bg-blue-50 text-blue-700' },
          { label: 'Chưa ký', value: contractsQuery.isPending ? '—' : String(unsignedCount), icon: CalendarDays, tone: 'bg-amber-50 text-amber-700' },
          { label: 'Đã ký', value: contractsQuery.isPending ? '—' : String(signedCount), icon: Users, tone: 'bg-emerald-50 text-emerald-700' },
          { label: 'Tổng giá trị', value: contractsQuery.isPending ? '—' : formatVND(totalValue), icon: CarFront, tone: 'bg-indigo-50 text-indigo-700' },
        ].map((stat) => (
          <Card key={stat.label} className="relative overflow-hidden p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold tracking-[0.14em] text-muted uppercase">{stat.label}</p>
                <p className="mt-2 text-[22px] font-black tracking-tight text-ink">{stat.value}</p>
              </div>
              <span className={`grid size-9 place-items-center rounded-xl ${stat.tone}`}>
                <stat.icon size={17} />
              </span>
            </div>
          </Card>
        ))}
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã hợp đồng, khách hàng, số điện thoại hoặc VIN…"
              aria-label="Tìm hợp đồng"
              className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-[12px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </label>
          <select
            aria-label="Lọc tình trạng ký"
            value={signature}
            onChange={(event) => {
              setSignature(event.target.value as SignatureFilter);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-line bg-white px-3 text-[12px] text-ink outline-none focus:border-brand-500"
          >
            <option value="">Tất cả tình trạng ký</option>
            <option value="WAITING">Chưa ký</option>
            <option value="SIGNED">Đã ký</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
          <label className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-[11px] text-muted">
            <span>Từ</span>
            <input
              type="date"
              aria-label="Ngày tạo từ"
              value={createdFrom}
              onChange={(event) => {
                setCreatedFrom(event.target.value);
                setPage(1);
              }}
              className="min-w-0 bg-transparent text-ink outline-none"
            />
          </label>
          <label className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-[11px] text-muted">
            <span>Đến</span>
            <input
              type="date"
              aria-label="Ngày tạo đến"
              value={createdTo}
              onChange={(event) => {
                setCreatedTo(event.target.value);
                setPage(1);
              }}
              className="min-w-0 bg-transparent text-ink outline-none"
            />
          </label>
          <Button variant="ghost" size="sm" onClick={clearFilters}>Xóa lọc</Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void contractsQuery.refetch()}
            disabled={contractsQuery.isFetching}
          >
            <RefreshCw size={14} className={contractsQuery.isFetching ? 'animate-spin' : ''} />
            Làm mới
          </Button>
        </div>

        {contractsQuery.isPending ? (
          <div className="p-10 text-center text-[12px] text-muted" role="status">Đang tải hợp đồng…</div>
        ) : pageRows.length === 0 ? (
          <EmptyState
            icon={<FileCheck2 size={20} />}
            title={contracts.length ? 'Không tìm thấy hợp đồng phù hợp' : 'Chưa có hợp đồng'}
            sub={contracts.length ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Tạo hợp đồng từ báo giá đã duyệt và VIN đang được giữ hợp lệ.'}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead className="bg-slate-50 text-[10px] font-extrabold tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-4 py-3">Mã hợp đồng</th>
                    <th className="px-4 py-3">Khách hàng</th>
                    <th className="px-4 py-3">Xe / VIN</th>
                    <th className="px-4 py-3 text-right">Giá trị</th>
                    <th className="px-4 py-3">Ký kết</th>
                    <th className="px-4 py-3">Thanh toán</th>
                    <th className="px-4 py-3">Ngày tạo</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {pageRows.map((contract) => {
                    const signature = signatureLabel(contract);
                    const payment = paymentLabel(contract);
                    return (
                      <tr key={contract.id} className="transition hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <Link to={`${salesBasePath}/contracts/${contract.id}`} className="font-mono text-[12px] font-extrabold text-brand-700 hover:underline">
                            {contract.contractNumber}
                          </Link>
                          <p className="mt-1 text-[10px] text-muted">#{contract.id.slice(0, 8)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-[12px] font-bold text-ink">{contract.customer?.fullName ?? 'Chưa có thông tin'}</p>
                          <p className="mt-1 text-[10px] text-muted">{contract.customer?.phone ?? '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-mono text-[11px] font-bold text-ink">{contract.vin}</p>
                          <p className="mt-1 text-[10px] text-muted">Theo báo giá đã duyệt</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <p className="text-[12px] font-extrabold tabular-nums text-ink">{formatVND(Number(contract.totalPrice))}</p>
                          <p className="mt-1 text-[10px] text-muted">
                            Đã thu (Theo ghi nhận của Sales): {formatVND(Number(contract.paidAmount))}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted">
                            Còn lại (Theo ghi nhận của Sales): {formatVND(Math.max(0, Number(contract.totalPrice) - Number(contract.paidAmount)))}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${signature.tone}`}>{signature.label}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${payment.tone}`}>{payment.label}</span>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-muted">{contractDate(contract)}</td>
                        <td className="px-4 py-3 text-right">
                          <Link to={`${salesBasePath}/contracts/${contract.id}`} className={buttonClass('outline', 'sm')}>
                            Xem chi tiết
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <p className="text-[11px] text-muted">
                Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} trong {filtered.length} hợp đồng
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                  Trước
                </Button>
                <span className="min-w-12 text-center text-[11px] font-bold text-ink">{currentPage} / {pageCount}</span>
                <Button variant="ghost" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                  Sau
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <p className="flex items-start gap-2 text-[10.5px] leading-5 text-muted">
        <ArrowDownUp size={13} className="mt-1 shrink-0" />
        Trạng thái ký được hiển thị riêng với số tiền đã thanh toán (Theo ghi nhận của Sales); danh sách chỉ đọc chưa có số dư Finance đã đối soát và paidAmount = 0 một mình không cho biết trạng thái tiền cọc.
      </p>
    </div>
  );
}
