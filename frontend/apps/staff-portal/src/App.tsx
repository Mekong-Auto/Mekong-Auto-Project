import { AppProviders } from './app/providers';
import { StaffRoutes } from './routes/staff-routes';

export function App() {
  return (
    <AppProviders>
      <StaffRoutes />
    </AppProviders>
  );
}
