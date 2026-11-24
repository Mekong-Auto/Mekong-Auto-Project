import { Outlet } from 'react-router-dom';
import { SalesHeader } from './SalesHeader';
import { SalesSidebar } from './SalesSidebar';
import './sales-layout.css';
import '../../../pages/sales/dashboard.css';

export function SalesLayout() {
  return (
    <div className="sales-shell">
      <SalesSidebar />
      <div className="sales-main">
        <SalesHeader />
        <Outlet />
      </div>
    </div>
  );
}
