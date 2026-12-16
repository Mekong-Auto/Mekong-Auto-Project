import { AuthProvider } from '@mekong/auth';
import { AdminRoutes } from './routes/admin-routes';

export function App() {
  return (
    <AuthProvider>
      <AdminRoutes />
    </AuthProvider>
  );
}
