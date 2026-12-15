import type { RouteObject } from 'react-router-dom';
import { RequirePermission, RequireRole } from '../app/guards';
import { JobCardDetailPage } from '../pages/service/JobCardDetailPage';
import { JobCardsPage } from '../pages/service/JobCardsPage';
import { KanbanPage } from '../pages/service/KanbanPage';
import { QcPage } from '../pages/service/QcPage';
import { ReceptionPage } from '../pages/service/ReceptionPage';
import { TasksPage } from '../pages/service/TasksPage';
import { WarrantyPage } from '../pages/service/WarrantyPage';

/** Route module Service/Workshop — ownership của FE 2. */
export const serviceRoutes: RouteObject[] = [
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
      <RequirePermission permission="JOB_CARD_UPDATE">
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
      <RequireRole roles={['WARRANTY_SPECIALIST', 'SERVICE_ADVISOR', 'SYSTEM_ADMIN']}>
        <WarrantyPage />
      </RequireRole>
    ),
  },
];
