import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@mekong/auth';

function createCustomerQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

function getAuthQueryScopeKey(
  isInitializing: boolean,
  isAuthenticated: boolean,
  userId?: string,
): string {
  if (isInitializing) return 'initializing';
  if (isAuthenticated && userId) return `user:${userId}`;
  return 'anonymous';
}

function ScopedQueryClientBoundary({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createCustomerQueryClient);

  useEffect(() => {
    return () => {
      void queryClient.cancelQueries();
      queryClient.clear();
    };
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

/**
 * Tạo QueryClient và cây QueryObserver/MutationObserver riêng theo danh tính đăng nhập,
 * bảo đảm tài khoản B không đọc cache hay giữ observer cũ của tài khoản A.
 */
export function AuthScopedQueryProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const scopeKey = getAuthQueryScopeKey(isInitializing, isAuthenticated, user?.id);

  return <ScopedQueryClientBoundary key={scopeKey}>{children}</ScopedQueryClientBoundary>;
}

/**
 * Provider gốc cho Customer Portal.
 * Đặt AuthProvider ngoài AuthScopedQueryProvider để mỗi phiên đăng nhập có QueryClient riêng.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthScopedQueryProvider>{children}</AuthScopedQueryProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
