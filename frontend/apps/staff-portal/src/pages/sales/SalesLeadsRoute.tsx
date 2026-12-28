import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../app/guards';
import { LeadsPage } from './LeadsPage';
import { LeadManagementView } from '@mekong/sales/pages/LeadManagementView';

export function SalesLeadsRoute() {
  const { session, user } = useAuth();
  const allowedRoles = ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'];
  const canView = Boolean(
    user?.roles.some((role) => allowedRoles.includes(role)) &&
    user.permissions.includes('LEAD_VIEW'),
  );

  if (!canView) return <Forbidden permission="LEAD_VIEW" />;
  const demoOnly = session?.accessToken.startsWith('demo.') ?? false;
  const canManage = user?.roles.includes('SALES_MANAGER') ?? false;
  if (user?.roles.some((role) => role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER')) {
    return <LeadManagementView demoOnly={demoOnly} readOnly={!canManage} />;
  }
  if (demoOnly) return <LeadsPage demoOnly />;
  return <LeadsPage />;
}
