import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../app/guards';
import { SalesReportPage } from './SalesReportPage';

export function SalesReportRoute() {
  const { session, user } = useAuth();
  const canView = Boolean(
    user?.roles.includes('CAR_SALES_STAFF') && user.permissions.includes('LEAD_VIEW'),
  );
  if (!canView) return <Forbidden permission="LEAD_VIEW" />;
  if (session?.accessToken.startsWith('demo.')) return <SalesReportPage demoOnly />;
  return <SalesReportPage />;
}
