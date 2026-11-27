import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@mekong/auth';
import { staff } from '../data/mock';
import { sessionFor } from './demo-session';

/** Tự tạo phiên demo (role Giám đốc) khi chưa đăng nhập — bỏ khi có login thật. */
function SessionBootstrap({ children }: { children: ReactNode }) {
  const { session, signIn } = useAuth();

  useEffect(() => {
    if (!session) signIn(sessionFor(staff.find((member) => member.role === 'FOREMAN_QC') ?? staff[0]));
  }, [session, signIn]);

  if (!session) {
    return (
      <div className="grid min-h-screen place-items-center bg-mist">
        <div className="flex flex-col items-center gap-3">
          <span className="size-8 animate-spin rounded-full border-2 border-line border-t-ink" />
          <p className="text-[12px] font-semibold text-muted">Đang khởi tạo phiên làm việc…</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
      }),
  );

  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SessionBootstrap>{children}</SessionBootstrap>
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  );
}
