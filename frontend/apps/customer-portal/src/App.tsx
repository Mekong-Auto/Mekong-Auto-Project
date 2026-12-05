import { AppProviders } from './app/providers';
import { CustomerRoutes } from './routes/customer-routes';

export function App() {
  return (
    <AppProviders>
      <CustomerRoutes />
    </AppProviders>
  );
}
