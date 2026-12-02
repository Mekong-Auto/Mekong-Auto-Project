import { useAuth } from '@mekong/auth';
import { Navigate } from 'react-router-dom';
import { Forbidden } from '../../app/guards';
import { LeadsPage } from './LeadsPage';

export function SalesLeadsRoute() {
  const { session, user } = useAuth();
  const allowedRoles = ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'];
  const canView = Boolean(
    user?.roles.some((role) => allowedRoles.includes(role)) &&
      user.permissions.includes('LEAD_VIEW'),
  );

  if (!canView) return <Forbidden permission="LEAD_VIEW" />;
  if (user?.roles.includes('SALES_MANAGER')) {
    return <Navigate to="/staff/sales/lead-management" replace />;
  }
  if (session?.accessToken.startsWith('demo.')) return <LeadsPage demoOnly />;
  return <LeadsPage />;
}
