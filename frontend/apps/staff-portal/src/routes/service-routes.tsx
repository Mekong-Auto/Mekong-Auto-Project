import type { RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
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
import { WarrantyClaimsPage } from '../pages/service/WarrantyClaimsPage';
import { WarrantyPage } from '../pages/service/WarrantyPage';

/** Route module Service/Workshop — ownership của FE 2. */
export const serviceRoutes: RouteObject[] = [
  {
    path: 'service/appointments',
    element: (
      <RequirePermission permission="APPOINTMENT_VIEW">
        <AppointmentsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/quotations',
    element: (
      <RequirePermission permission="QUOTE_CREATE">
        <QuotationsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/maintenance',
    element: (
      <RequirePermission permission="MAINTENANCE_VIEW">
        <MaintenancePage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/handover',
    element: (
      <RequirePermission permission="HANDOVER_MANAGE">
        <HandoverPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/warranty-claims',
    element: (
      <RequirePermission permission="WARRANTY_VIEW">
        <WarrantyClaimsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/recalls',
    element: (
      <RequirePermission permission="RECALL_VIEW">
        <RecallCampaignsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/kanban',
    element: (
      <RequirePermission permission="JOB_CARD_VIEW">
        <KanbanPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/job-cards',
    element: (
      <RequirePermission permission="JOB_CARD_VIEW">
        <JobCardsPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/job-cards/:id',
    element: (
      <RequirePermission permission="JOB_CARD_VIEW">
        <JobCardDetailPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/tasks',
    element: (
      <RequirePermission permission="JOB_CARD_UPDATE">
        <TasksPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/reception',
    element: (
      <RequirePermission permission="APPOINTMENT_MANAGE">
        <ReceptionPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/qc',
    element: (
      <RequirePermission permission="QC_APPROVE">
        <QcPage />
      </RequirePermission>
    ),
  },
  {
    path: 'service/warranty',
    element: (
      <RequireRole roles={['WARRANTY_SPECIALIST', 'SERVICE_ADVISOR', 'SYSTEM_ADMIN', 'GENERAL_MANAGER']}>
        <WarrantyPage />
      </RequireRole>
    ),
  },
  {
    path: 'service/sales-delivery-sync',
    element: (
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
      </RequireRole>
    ),
  },
  {
    path: 'service/pre-delivery-accessories',
    element: (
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
      </RequireRole>
    ),
  },
];
