import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../../app/guards';
import { SalesReportPage } from './SalesReportPage';

export function SalesReportRoute() {
  const { session, user } = useAuth();
  if (session?.accessToken.startsWith('demo.')) return <SalesReportPage demoOnly />;
  if (user?.roles.includes('CAR_SALES_STAFF') && user.permissions.includes('LEAD_VIEW')) {
    return <SalesReportPage />;
  }
  return <Forbidden permission="CAR_SALES_STAFF" />;
}
