import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button, buttonStyles } from '../components/ui/Button';
import { ContractProgressView } from '../components/contracts/ContractProgressView';
import { useCustomerContractProgress } from '../hooks/use-customer-contracts';
import { describeCustomerContractError } from '../services/customer-contracts';

export function CustomerContractProgressPage() {
  const { contractId } = useParams<{ contractId: string }>();
  const { pathname, search } = useLocation();
  const query = useCustomerContractProgress(contractId);
  const errorInfo = query.isError ? describeCustomerContractError(query.error) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/customer/contracts"
          className={buttonStyles({ variant: 'outline', size: 'sm' })}
        >
          <ArrowLeft size={14} /> Danh sách hợp đồng
        </Link>
        <Button
          variant="outline"
          size="sm"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw size={14} className={query.isFetching ? 'animate-spin' : undefined} />
          Làm mới tiến độ
        </Button>
      </div>

      {query.isPending ? (
        <div className="space-y-4" aria-label="Đang tải tiến độ hợp đồng">
          {[1, 2, 3].map((block) => (
            <div key={block} className="rounded-3xl border border-line bg-white p-6">
              <div className="h-4 w-48 animate-pulse rounded bg-line" />
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="h-14 animate-pulse rounded-2xl bg-mist" />
                <div className="h-14 animate-pulse rounded-2xl bg-mist" />
                <div className="h-14 animate-pulse rounded-2xl bg-mist" />
              </div>
            </div>
          ))}
        </div>
      ) : errorInfo ? (
        <section
          role="alert"
          className="rounded-3xl border border-red-200 bg-red-50/70 p-6 text-red-900"
        >
          <h1 className="text-base font-extrabold">{errorInfo.title}</h1>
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
            ) : errorInfo.status === 404 || errorInfo.status === 403 ? (
              <Link
                to="/customer/contracts"
                className={buttonStyles({ variant: 'outline', size: 'sm' })}
              >
                Quay lại danh sách hợp đồng
              </Link>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
                Thử lại
              </Button>
            )}
          </div>
        </section>
      ) : query.data ? (
        <ContractProgressView progress={query.data} />
      ) : null}
    </div>
  );
}
