import { useParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../app/guards';
import { CustomerProfilePage } from './CustomerProfilePage';
import { CustomersPage } from './CustomersPage';

const CUSTOMER_ROLES = ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'];

export function SalesCustomersRoute() {
  const { session, user } = useAuth();
  const { customerId } = useParams();
  const isDemo = session?.accessToken.startsWith('demo.') ?? false;
  const isManager = user?.roles.some((role) => role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER') ?? false;
  const hasCustomerRole = user?.roles.some((role) => CUSTOMER_ROLES.includes(role)) ?? false;
  const managerView =
    user?.roles.includes('SALES_MANAGER') === true ||
    user?.roles.includes('GENERAL_MANAGER') === true;
  const canManage = user?.roles.includes('SALES_MANAGER') === true;

  if (!hasCustomerRole || !user?.permissions.includes('LEAD_VIEW')) {
    return <Forbidden permission="LEAD_VIEW" />;
  }
<<<<<<< Updated upstream
  if (customerId) return <CustomerProfilePage customerId={customerId} demoOnly={isDemo} />;
  return <CustomersPage demoOnly={isDemo} managerMode={isManager} />;
=======
  if (customerId)
    return (
      <CustomerProfilePage customerId={customerId} demoOnly={isDemo} managerView={managerView} />
    );
  return <CustomersPage demoOnly={isDemo} managerView={managerView} canManage={canManage} />;
>>>>>>> Stashed changes
}
