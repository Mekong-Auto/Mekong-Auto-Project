/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LeadWorkflowPanel } from './LeadWorkflowPanel';
import type { LeadResponse } from '@mekong/sales/features/types';

const mockHooks = vi.hoisted(() => ({
  auth: {
    session: { accessToken: 'test-token' },
    user: { id: 'staff-1', displayName: 'Tư vấn viên', roles: ['CAR_SALES_STAFF'] },
  },
  lead: {
    id: 'lead-1',
    customerId: 'customer-1',
    customer: {
      id: 'customer-1',
      fullName: 'Nguyễn Văn An',
      phone: '0909123456',
      email: 'an@example.com',
    },
    contactFullName: null,
    contactPhone: null,
    contactEmail: null,
    assignedSalesStaffId: 'staff-1',
    interestedModelId: 1,
    source: 'WEB_PORTAL',
    status: 'CONTACTED',
    score: null,
    temperature: null,
    lastContactDate: null,
    nextFollowUpDate: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    leadCode: 'LD-2026-1009',
    budgetMin: null,
    budgetMax: null,
    priority: 'NORMAL',
    lostReason: null,
    createdBy: 'staff-1',
    customerConvertedAt: null,
    customerConvertedBy: null,
  } as LeadResponse,
  testDrives: { data: { items: [] }, isPending: false, isError: false, isFetching: false, refetch: vi.fn() },
  quotations: { data: { items: [] }, isPending: false, isError: false, isFetching: false, refetch: vi.fn() },
}));

vi.mock('@mekong/auth', () => ({ useAuth: () => mockHooks.auth }));
vi.mock('@mekong/sales/features/hooks/use-lead-workflows', () => ({
  useLeadQuotations: () => mockHooks.quotations,
  useLeadTestDrives: () => mockHooks.testDrives,
}));
vi.mock('@mekong/sales/pages/LeadAssignmentHistory', () => ({ LeadAssignmentHistory: () => null }));
vi.mock('@mekong/sales/pages/LeadCustomerConversionDialog', () => ({ LeadCustomerConversionDialog: () => null }));

function CurrentRoute() {
  const location = useLocation();
  return <output data-testid="current-route">{location.pathname + location.search}</output>;
}

afterEach(cleanup);

describe('LeadWorkflowPanel quotation link', () => {
  it('opens the existing quote creation route with the selected Lead ID', () => {
    render(
      <MemoryRouter initialEntries={['/staff/sales/leads']}>
        <Routes>
          <Route
            path="/staff/sales/leads"
            element={
              <>
                <LeadWorkflowPanel
                  lead={mockHooks.lead}
                  demoMode={false}
                  canWrite
                  canViewCustomer
                  onStartActivity={vi.fn()}
                  onEdit={vi.fn()}
                />
                <CurrentRoute />
              </>
            }
          />
          <Route path="/staff/sales/quotes/new" element={<CurrentRoute />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Báo giá/ }));

    expect(screen.getByTestId('current-route').textContent).toBe(
      '/staff/sales/quotes/new?leadId=lead-1',
    );
  });
});
