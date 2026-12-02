import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../app/guards';
import { LeadManagementPage } from './LeadManagementPage';

export function SalesLeadManagementRoute() {
  const { session, user } = useAuth();
  const canManage = user?.roles.includes('SALES_MANAGER') ?? false;
  const canView = Boolean(
    user?.roles.some((role) => role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER') &&
      user.permissions.includes('LEAD_VIEW'),
  );

  if (session?.accessToken.startsWith('demo.')) {
    return canView ? <LeadManagementPage demoOnly readOnly={!canManage} /> : <Forbidden permission="LEAD_VIEW" />;
  }
  if (canView) return <LeadManagementPage readOnly={!canManage} />;
  return <Forbidden permission="LEAD_VIEW" />;
}
