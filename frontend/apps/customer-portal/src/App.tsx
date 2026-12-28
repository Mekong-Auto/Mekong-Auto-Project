import { AppProviders } from './app/providers';
import { SitePreloader } from './components/site/SitePreloader';
import { CustomerRoutes } from './routes/customer-routes';

export function App() {
  return (
    <AppProviders>
      <SitePreloader />
      <CustomerRoutes />
    </AppProviders>
  );
}
