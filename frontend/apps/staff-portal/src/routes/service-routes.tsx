import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { SERVICE_QUOTATION_ROLES } from '../app/nav';
import { ServiceErrorBoundary } from './ServiceErrorBoundary';
import { AppointmentsPage } from '../pages/service/AppointmentsPage';
import { HandoverPage } from '../pages/service/HandoverPage';
import { JobCardDetailPage } from '../pages/service/JobCardDetailPage';
import { JobCardsPage } from '../pages/service/JobCardsPage';
import { KanbanPage } from '../pages/service/KanbanPage';
import { MaintenancePage } from '../pages/service/MaintenancePage';
import { QcPage } from '../pages/service/QcPage';
import { QuotationsPage } from '../pages/service/QuotationsPage';
import { PreDeliveryAccessoriesPage } from '../pages/service/PreDeliveryAccessoriesPage';
import { RecallCampaignsPage } from '../pages/service/RecallCampaignsPage';
import { ReceptionPage } from '../pages/service/ReceptionPage';
import { SalesDeliverySyncPage } from '../pages/service/SalesDeliverySyncPage';
import { TasksPage } from '../pages/service/TasksPage';
import { VehicleLifecyclePage } from '../pages/service/VehicleLifecyclePage';
import { WarrantyClaimsPage } from '../pages/service/WarrantyClaimsPage';
import { WarrantyPage } from '../pages/service/WarrantyPage';
import { WorkshopAnalyticsPage } from '../pages/service/WorkshopAnalyticsPage';
import { WORKSHOP_REPORT_ROLES } from '../features/service/workflow/analytics-helpers';

function withServiceBoundary(element: ReactNode): ReactNode {
  return <ServiceErrorBoundary>{element}</ServiceErrorBoundary>;
}

/** Route module Service/Workshop — ownership của FE 2. */
export const serviceRoutes: RouteObject[] = [
  {
    path: 'service/appointments',
    element: withServiceBoundary(
      <RequirePermission permission="APPOINTMENT_VIEW">
        <AppointmentsPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/quotations',
    element: withServiceBoundary(
      <RequireRole roles={SERVICE_QUOTATION_ROLES}>
        <QuotationsPage />
      </RequireRole>,
    ),
  },
  {
    path: 'service/maintenance',
    element: withServiceBoundary(
      <RequirePermission permission="MAINTENANCE_VIEW">
        <MaintenancePage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/handover',
    element: withServiceBoundary(
      <RequirePermission permission="HANDOVER_MANAGE">
        <HandoverPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/warranty-claims',
    element: withServiceBoundary(
      <RequirePermission permission="WARRANTY_VIEW">
        <WarrantyClaimsPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/recalls',
    element: withServiceBoundary(
      <RequirePermission permission="RECALL_VIEW">
        <RecallCampaignsPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/kanban',
    element: withServiceBoundary(
      <RequirePermission permission="JOB_CARD_VIEW">
        <KanbanPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/job-cards',
    element: withServiceBoundary(
      <RequirePermission permission="JOB_CARD_VIEW">
        <JobCardsPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/job-cards/:id',
    element: withServiceBoundary(
      <RequirePermission permission="JOB_CARD_VIEW">
        <JobCardDetailPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/tasks',
    element: withServiceBoundary(
      <RequirePermission permission="JOB_CARD_UPDATE">
        <TasksPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/reception',
    element: withServiceBoundary(
      <RequirePermission permission="APPOINTMENT_MANAGE">
        <ReceptionPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/qc',
    element: withServiceBoundary(
      <RequirePermission permission="QC_APPROVE">
        <QcPage />
      </RequirePermission>,
    ),
  },
  {
    path: 'service/warranty',
    element: withServiceBoundary(
      <RequireRole roles={['WARRANTY_SPECIALIST', 'SERVICE_ADVISOR', 'SYSTEM_ADMIN', 'GENERAL_MANAGER']}>
        <WarrantyPage />
      </RequireRole>,
    ),
  },
  {
    path: 'service/sales-delivery-sync',
    element: withServiceBoundary(
      <RequireRole
        roles={[
          'SERVICE_ADVISOR',
          'FOREMAN_QC',
          'SERVICE_MANAGER',
          'ADMIN',
          'SYSTEM_ADMIN',
          'GENERAL_MANAGER',
          'MANAGER',
          'GM',
        ]}
      >
        <SalesDeliverySyncPage />
      </RequireRole>,
    ),
  },
  {
    path: 'service/pre-delivery-accessories',
    element: withServiceBoundary(
      <RequireRole
        roles={[
          'CAR_SALES_STAFF',
          'SALES_MANAGER',
          'SERVICE_ADVISOR',
          'FOREMAN_QC',
          'ADMIN',
          'SYSTEM_ADMIN',
          'GENERAL_MANAGER',
          'MANAGER',
          'GM',
          'SERVICE_MANAGER',
        ]}
      >
        <PreDeliveryAccessoriesPage />
      </RequireRole>,
    ),
  },
  {
    path: 'service/analytics',
    element: withServiceBoundary(
      <RequireRole roles={[...WORKSHOP_REPORT_ROLES]}>
        <WorkshopAnalyticsPage />
      </RequireRole>,
    ),
  },
  {
    path: 'service/vehicle-lifecycle',
    element: withServiceBoundary(
      <RequireRole roles={[...WORKSHOP_REPORT_ROLES]}>
        <VehicleLifecyclePage />
      </RequireRole>,
    ),
  },
];
