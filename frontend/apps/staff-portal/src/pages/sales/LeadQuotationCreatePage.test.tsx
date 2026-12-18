/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LeadQuotationCreatePage } from './LeadQuotationCreatePage';
import { LeadWorkflowPanel } from './LeadWorkflowPanel';
import type { LeadResponse } from '../../features/sales/types';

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
  leadQuery: {
    data: null as unknown,
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
  leadItemsQuery: {
    data: { items: [] },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  },
  quotationsQuery: {
    data: { items: [] },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  },
  createQuotation: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
}));

vi.mock('@mekong/auth', () => ({ useAuth: () => mockHooks.auth }));
vi.mock('../../features/sales/hooks/use-leads', () => ({
  useLead: () => mockHooks.leadQuery,
}));
vi.mock('../../features/sales/hooks/use-lead-workflows', () => ({
  useCreateLeadQuotation: () => mockHooks.createQuotation,
  useLeadQuotations: () => mockHooks.quotationsQuery,
  useLeadTestDrives: () => mockHooks.leadItemsQuery,
}));
vi.mock('./LeadAssignmentHistory', () => ({ LeadAssignmentHistory: () => null }));
vi.mock('./LeadCustomerConversionDialog', () => ({ LeadCustomerConversionDialog: () => null }));

function CurrentRoute() {
  const location = useLocation();
  return <output data-testid="current-route">{location.pathname + location.search}</output>;
}

afterEach(() => {
  cleanup();
  mockHooks.leadQuery.data = mockHooks.lead;
  mockHooks.leadQuery.isPending = false;
  mockHooks.leadQuery.isError = false;
  mockHooks.leadQuery.error = null;
  mockHooks.createQuotation.mutate.mockReset();
});

describe('Lead quotation creation navigation', () => {
  it('opens the quote form for the selected Lead and submits its ID', () => {
    mockHooks.leadQuery.data = mockHooks.lead;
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
          <Route
            path="/staff/sales/quotes/new"
            element={
              <>
                <LeadQuotationCreatePage />
                <CurrentRoute />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Báo giá/ }));

    expect(screen.getByTestId('current-route').textContent).toBe(
      '/staff/sales/quotes/new?leadId=lead-1',
    );
    expect(screen.getByText('Nguyễn Văn An')).toBeTruthy();
    expect(screen.getByText('LD-2026-1009')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Mã phiên bản xe'), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Giá niêm yết (₫)'), {
      target: { value: '1000000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo báo giá cho Lead' }));

    expect(mockHooks.createQuotation.mutate.mock.calls[0][0]).toEqual({
      leadId: 'lead-1',
      variantId: 12,
      basePrice: 1_000_000_000,
      discountAmount: 0,
      accessoriesAmount: 0,
      registrationFeeEstimated: 0,
      insuranceEstimated: 0,
    });
  });
});
