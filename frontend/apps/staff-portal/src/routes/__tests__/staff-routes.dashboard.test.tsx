/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StaffRoutes } from '../staff-routes';

const authState = vi.hoisted(() => ({
  user: {
    id: 'user-1',
    displayName: 'Quản đốc xưởng',
    roles: ['FOREMAN_QC'],
    permissions: ['JOB_CARD_VIEW'],
    defaultRoute: '/staff/service/kanban',
    mustChangePassword: false,
  },
}));

vi.mock('@mekong/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/auth')>();
  return {
    ...actual,
    useAuth: () => ({
      isAuthenticated: true,
      isInitializing: false,
      user: authState.user,
    }),
  };
});

vi.mock('../../layouts/StaffLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  return { StaffLayout: () => <Outlet /> };
});
vi.mock('../../pages/DashboardPage', () => ({
  DashboardPage: () => <div>Nội dung bảng điều khiển</div>,
}));
vi.mock('../../pages/LoginPage', () => ({ LoginPage: () => null }));
vi.mock('../../pages/ChangePasswordPage', () => ({ ChangePasswordPage: () => null }));
vi.mock('../../pages/NotFoundPage', () => ({ NotFoundPage: () => null }));
vi.mock('../../pages/ReportsPage', () => ({ ReportsPage: () => null }));
vi.mock('../sales-routes', () => ({ salesRoutes: [] }));
vi.mock('../finance-routes', () => ({ financeRoutes: [] }));
vi.mock('../service-routes', () => ({ serviceRoutes: [] }));
vi.mock('../vehicle-routes', () => ({ vehicleRoutes: [] }));
vi.mock('../parts-routes', () => ({ partsRoutes: [] }));

beforeEach(() => {
  authState.user = {
    ...authState.user,
    roles: ['FOREMAN_QC'],
    defaultRoute: '/staff/service/kanban',
  };
});

afterEach(cleanup);

describe('StaffRoutes — mục Bảng điều khiển (/staff)', () => {
  it('quản đốc có defaultRoute kanban vẫn thấy Dashboard thay vì bị chuyển sang Điều phối khoang', () => {
    render(
      <MemoryRouter initialEntries={['/staff']}>
        <StaffRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByText('Nội dung bảng điều khiển')).toBeTruthy();
  });

  it('kỹ thuật viên có defaultRoute nhiệm vụ vẫn mở Dashboard tại /staff', () => {
    authState.user = {
      ...authState.user,
      roles: ['TECHNICIAN'],
      defaultRoute: '/staff/service/tasks',
    };
    render(
      <MemoryRouter initialEntries={['/staff']}>
        <StaffRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByText('Nội dung bảng điều khiển')).toBeTruthy();
  });

  it('vai trò ngoài xưởng như CAR_SALES_STAFF tự chuyển hướng sang phân hệ của mình thay vì mở Dashboard xưởng (HIGH-1)', () => {
    authState.user = {
      ...authState.user,
      roles: ['CAR_SALES_STAFF'],
      permissions: ['LEAD_VIEW'],
      defaultRoute: '/staff/sales/leads',
    };
    render(
      <MemoryRouter initialEntries={['/staff']}>
        <StaffRoutes />
      </MemoryRouter>,
    );
    expect(screen.queryByText('Nội dung bảng điều khiển')).toBeNull();
  });
});
