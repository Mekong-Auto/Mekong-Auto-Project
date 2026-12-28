import { useParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Forbidden } from '../../app/guards';
import { CustomerProfilePage } from '@mekong/sales/pages/CustomerProfilePage';
import { CustomersPage } from '@mekong/sales/pages/CustomersPage';

const CUSTOMER_ROLES = ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER'];

export function SalesCustomersRoute() {
  const { session, user } = useAuth();
  const { customerId } = useParams();
  const isDemo = session?.accessToken.startsWith('demo.') ?? false;
  const hasCustomerRole = user?.roles.some((role) => CUSTOMER_ROLES.includes(role)) ?? false;
  const managerView =
    user?.roles.includes('SALES_MANAGER') === true ||
    user?.roles.includes('GENERAL_MANAGER') === true;
  const canManage = user?.roles.includes('SALES_MANAGER') === true;

  if (!hasCustomerRole || !user?.permissions.includes('LEAD_VIEW')) {
    return <Forbidden permission="LEAD_VIEW" />;
  }
  if (customerId)
    return (
      <CustomerProfilePage customerId={customerId} demoOnly={isDemo} managerView={managerView} />
    );
  return <CustomersPage demoOnly={isDemo} managerView={managerView} canManage={canManage} />;
}
