import { useAuth } from '@mekong/auth';
import { ContractDetailPage } from '@mekong/sales/pages/ContractDetailPage';
import { ContractsPage } from '@mekong/sales/pages/ContractsPage';
import { CreateContractPage } from '@mekong/sales/pages/CreateContractPage';
import { CreateQuotePage } from '@mekong/sales/pages/CreateQuotePage';
import { CustomerProfilePage } from '@mekong/sales/pages/CustomerProfilePage';
import { CustomersPage } from '@mekong/sales/pages/CustomersPage';
import { LeadManagementView } from '@mekong/sales/pages/LeadManagementView';
import { QuotesPage } from '@mekong/sales/pages/QuotesPage';
import { SalesApprovalsView } from '@mekong/sales/pages/SalesApprovalsView';
import { SalesStaffReportPage } from '@mekong/sales/pages/SalesStaffReportPage';
import { TestDrivesPage } from '@mekong/sales/pages/TestDrivesPage';
import { VehicleHandoversPage } from '@mekong/sales/pages/VehicleHandoversPage';
import { VehicleHandoverDetailPage } from '@mekong/sales/pages/VehicleHandoverDetailPage';
import { VinHoldsPage } from '@mekong/sales/pages/VinHoldsPage';
import { VehiclesPage } from '@mekong/sales/pages/VehiclesPage';
import { SalesNavigationProvider } from '@mekong/sales/pages/sales-navigation';
import { Card } from '@mekong/ui';
import { Outlet, useParams, type RouteObject } from 'react-router-dom';
import { MANAGER_BASE_PATH } from './manager-navigation';

export function ManagerSalesLayout() {
  return (
    <SalesNavigationProvider value={MANAGER_BASE_PATH}>
      <Outlet />
    </SalesNavigationProvider>
  );
}

function ManagerLeadsPage() {
  const { session } = useAuth();
  return <LeadManagementView demoOnly={session?.accessToken.startsWith('demo.')} />;
}

function ManagerCustomersPage() {
  const { session } = useAuth();
  const { customerId } = useParams();
  const demoOnly = session?.accessToken.startsWith('demo.');

  if (customerId) {
    return <CustomerProfilePage customerId={customerId} demoOnly={demoOnly} managerView />;
  }

  return <CustomersPage demoOnly={demoOnly} managerView canManage />;
}

function ManagerVehiclesPage() {
  const { user } = useAuth();
  if (!user?.permissions?.includes('VIN_VIEW')) {
    return <Card className="p-6"><p role="alert">403 · Cần quyền xem kho xe và PDI.</p></Card>;
  }
  return <VehiclesPage readOnly />;
}

export const managerRoutes: RouteObject[] = [
  { path: 'leads', element: <ManagerLeadsPage /> },
  { path: 'customers', element: <ManagerCustomersPage /> },
  { path: 'customers/:customerId', element: <ManagerCustomersPage /> },
  { path: 'test-drives', element: <TestDrivesPage /> },
  { path: 'quotes', element: <QuotesPage /> },
  { path: 'quotes/new', element: <CreateQuotePage /> },
  { path: 'vin-holds', element: <VinHoldsPage /> },
  { path: 'vehicles', element: <ManagerVehiclesPage /> },
  { path: 'contracts', element: <ContractsPage /> },
  { path: 'contracts/new', element: <CreateContractPage /> },
  { path: 'contracts/:contractId', element: <ContractDetailPage /> },
  { path: 'vehicle-handovers', element: <VehicleHandoversPage /> },
  { path: 'vehicle-handovers/new', element: <VehicleHandoverDetailPage /> },
  { path: 'vehicle-handovers/:handoverId', element: <VehicleHandoverDetailPage /> },
  { path: 'approvals', element: <SalesApprovalsView /> },
  { path: 'reports', element: <SalesStaffReportPage /> },
];
