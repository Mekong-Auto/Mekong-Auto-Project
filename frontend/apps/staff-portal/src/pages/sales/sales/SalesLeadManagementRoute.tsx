import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../../app/guards';
import { LeadManagementPage } from './LeadManagementPage';

export function SalesLeadManagementRoute() {
  const { session, user } = useAuth();
  const isManager = user?.roles.includes('SALES_MANAGER') ?? false;
  const canView = user?.permissions.includes('LEAD_VIEW') ?? false;

  if (session?.accessToken.startsWith('demo.')) {
    return isManager ? <LeadManagementPage demoOnly /> : <Forbidden permission="SALES_MANAGER" />;
  }
  if (isManager && canView) return <LeadManagementPage />;
  return <Forbidden permission="SALES_MANAGER" />;
}
