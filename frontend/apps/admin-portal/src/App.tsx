import { useState } from 'react';
import { AuthProvider } from '@mekong/auth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminRoutes } from './routes/admin-routes';

export function App() {
  const [queryClient] = useState(
    () => new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AdminRoutes />
      </AuthProvider>
    </QueryClientProvider>
  );
}
