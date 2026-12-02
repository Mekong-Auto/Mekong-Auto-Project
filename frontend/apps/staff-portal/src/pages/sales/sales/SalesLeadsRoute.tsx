import { useAuth } from '@mekong/auth';
import { Navigate } from 'react-router-dom';
import { Forbidden } from '../../../app/guards';
import { LeadsPage } from './LeadsPage';

export function SalesLeadsRoute() {
  const { session, user } = useAuth();
  if (user?.roles.includes('SALES_MANAGER')) {
    return <Navigate to="/staff/sales/lead-management" replace />;
  }
  if (session?.accessToken.startsWith('demo.')) return <LeadsPage demoOnly />;
  if (user?.permissions.includes('LEAD_VIEW')) return <LeadsPage />;
  return <Forbidden permission="LEAD_VIEW" />;
}
