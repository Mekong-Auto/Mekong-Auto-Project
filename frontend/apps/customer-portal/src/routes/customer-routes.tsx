import { Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { HomePage } from '../pages/HomePage';
import { VehicleCatalogPage } from '../pages/VehicleCatalogPage';
import { VehicleDetailPage } from '../pages/VehicleDetailPage';
import { TestDrivePage } from '../pages/TestDrivePage';
import { ServiceBookingPage } from '../pages/ServiceBookingPage';
import { ServicePricePage } from '../pages/ServicePricePage';
import { VinLookupPage } from '../pages/VinLookupPage';
import { PartsCatalogPage } from '../pages/PartsCatalogPage';
import { RepairTrackingPage } from '../pages/RepairTrackingPage';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import { InWorkshopPage } from '../pages/InWorkshopPage';
import { WarrantyPage } from '../pages/WarrantyPage';
import { ReviewPage } from '../pages/ReviewPage';
import { GaragePage } from '../pages/GaragePage';
import { MyContractsPage } from '../pages/MyContractsPage';
import { CustomerContractProgressPage } from '../pages/CustomerContractProgressPage';
import { PartOrdersPage } from '../pages/PartOrdersPage';
import { WarrantyClaimsPage } from '../pages/WarrantyClaimsPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { AccountPage } from '../pages/AccountPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RequireAuth } from '../components/auth/RequireAuth';

/** Toàn bộ route của Customer Portal — khớp bảng route trong FRONTEND_TEAM_CONVENTION §9. */
export const customerRoutes: RouteObject[] = [
  { path: '/', element: <Navigate to="/customer" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/parts', element: <Navigate to="/customer/parts" replace /> },

  {
    element: <PublicLayout />,
    children: [
      { path: '/customer', element: <HomePage /> },
      { path: '/customer/vehicles', element: <VehicleCatalogPage /> },
      { path: '/customer/vehicles/camry-hev', element: <Navigate to="/customer/vehicles/camry" replace /> },
      { path: '/customer/vehicles/:modelCode', element: <VehicleDetailPage /> },
      { path: '/customer/test-drives', element: <TestDrivePage /> },
      { path: '/customer/service-bookings', element: <RequireAuth><ServiceBookingPage /></RequireAuth> },
      { path: '/customer/service-prices', element: <ServicePricePage /> },
      { path: '/customer/vin-lookup', element: <VinLookupPage /> },
      { path: '/customer/parts', element: <PartsCatalogPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },

  {
    element: <CustomerLayout />,
    children: [
      { path: '/customer/contracts', element: <MyContractsPage /> },
      { path: '/customer/contracts/:contractId/progress', element: <CustomerContractProgressPage /> },
      { path: '/customer/garage', element: <GaragePage /> },
      { path: '/customer/repair-tracking', element: <RepairTrackingPage /> },
      { path: '/customer/in-workshop', element: <InWorkshopPage /> },
      { path: '/customer/appointments', element: <MyBookingsPage /> },
      { path: '/customer/part-appointments', element: <PartOrdersPage /> },
      { path: '/customer/warranty', element: <WarrantyPage /> },
      { path: '/customer/warranty-claims', element: <WarrantyClaimsPage /> },
      { path: '/customer/reviews', element: <ReviewPage /> },
      { path: '/customer/account', element: <AccountPage /> },
    ],
  },
];

export function CustomerRoutes() {
  return useRoutes(customerRoutes);
}
