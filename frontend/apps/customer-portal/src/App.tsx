import { AppProviders } from './app/providers';
import { AppErrorBoundary } from './components/site/AppErrorBoundary';
import { SitePreloader } from './components/site/SitePreloader';
import { CustomerRoutes } from './routes/customer-routes';

export function App() {
  return (
    <AppErrorBoundary>
      <AppProviders>
        <SitePreloader />
        <CustomerRoutes />
      </AppProviders>
    </AppErrorBoundary>
  );
}
