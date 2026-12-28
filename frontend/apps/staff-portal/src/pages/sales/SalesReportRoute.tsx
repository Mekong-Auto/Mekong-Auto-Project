import { normalizeRole, useAuth } from '@mekong/auth';
import { SalesStaffReportPage } from '@mekong/sales/pages/SalesStaffReportPage';
import { Forbidden } from '../../app/guards';
import { SalesReportPage } from './SalesReportPage';

export function SalesReportRoute() {
  const { session, user } = useAuth();
  const roles = user?.roles.map(normalizeRole) ?? [];
  if (roles.some((role) => role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER')) return <SalesStaffReportPage />;
  const canView = Boolean(
    roles.includes('CAR_SALES_STAFF') && user?.permissions.includes('LEAD_VIEW'),
  );
  if (!canView) return <Forbidden permission="LEAD_VIEW" />;
  if (session?.accessToken.startsWith('demo.')) return <SalesReportPage demoOnly />;
  return <SalesReportPage />;
}
