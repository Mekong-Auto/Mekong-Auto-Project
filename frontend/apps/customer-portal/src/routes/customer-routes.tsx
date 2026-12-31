import { lazy, Suspense } from 'react';
import { Navigate, useRoutes, type RouteObject } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { HomePage } from '../pages/HomePage';
import { RequireAuth } from '../components/auth/RequireAuth';

// Code-split secondary routes so initial homepage JS bundle parses & boots noticeably faster
const VehicleCatalogPage = lazy(() =>
  import('../pages/VehicleCatalogPage').then((m) => ({ default: m.VehicleCatalogPage })),
);
const VehicleDetailPage = lazy(() =>
  import('../pages/VehicleDetailPage').then((m) => ({ default: m.VehicleDetailPage })),
);
const Showroom3DPage = lazy(() =>
  import('../pages/Showroom3DPage').then((m) => ({ default: m.Showroom3DPage })),
);
const TestDrivePage = lazy(() =>
  import('../pages/TestDrivePage').then((m) => ({ default: m.TestDrivePage })),
);
const ServiceBookingPage = lazy(() =>
  import('../pages/ServiceBookingPage').then((m) => ({ default: m.ServiceBookingPage })),
);
const ServicePricePage = lazy(() =>
  import('../pages/ServicePricePage').then((m) => ({ default: m.ServicePricePage })),
);
const VinLookupPage = lazy(() =>
  import('../pages/VinLookupPage').then((m) => ({ default: m.VinLookupPage })),
);
const PartsCatalogPage = lazy(() =>
  import('../pages/PartsCatalogPage').then((m) => ({ default: m.PartsCatalogPage })),
);
const RepairTrackingPage = lazy(() =>
  import('../pages/RepairTrackingPage').then((m) => ({ default: m.RepairTrackingPage })),
);
const MyBookingsPage = lazy(() =>
  import('../pages/MyBookingsPage').then((m) => ({ default: m.MyBookingsPage })),
);
const InWorkshopPage = lazy(() =>
  import('../pages/InWorkshopPage').then((m) => ({ default: m.InWorkshopPage })),
);
const WarrantyPage = lazy(() =>
  import('../pages/WarrantyPage').then((m) => ({ default: m.WarrantyPage })),
);
const ReviewPage = lazy(() =>
  import('../pages/ReviewPage').then((m) => ({ default: m.ReviewPage })),
);
const GaragePage = lazy(() =>
  import('../pages/GaragePage').then((m) => ({ default: m.GaragePage })),
);
const MyContractsPage = lazy(() =>
  import('../pages/MyContractsPage').then((m) => ({ default: m.MyContractsPage })),
);
const CustomerContractProgressPage = lazy(() =>
  import('../pages/CustomerContractProgressPage').then((m) => ({
    default: m.CustomerContractProgressPage,
  })),
);
const PartOrdersPage = lazy(() =>
  import('../pages/PartOrdersPage').then((m) => ({ default: m.PartOrdersPage })),
);
const WarrantyClaimsPage = lazy(() =>
  import('../pages/WarrantyClaimsPage').then((m) => ({ default: m.WarrantyClaimsPage })),
);
const LoginPage = lazy(() => import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('../pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('../pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const AccountPage = lazy(() =>
  import('../pages/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-white">
      <span
        aria-label="Đang tải trang"
        className="size-6 animate-spin rounded-full border-2 border-ink/15 border-t-ink"
      />
    </div>
  );
}

/** Toàn bộ route của Customer Portal — khớp bảng route trong FRONTEND_TEAM_CONVENTION §9. */
export const customerRoutes: RouteObject[] = [
  { path: '/', element: <Navigate to="/customer" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/parts', element: <Navigate to="/customer/parts" replace /> },
  { path: '/showroom-3d', element: <Navigate to="/customer/showroom-3d" replace /> },
  { path: '/customer/showroom-3d', element: <Showroom3DPage /> },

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
  const element = useRoutes(customerRoutes);
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}
