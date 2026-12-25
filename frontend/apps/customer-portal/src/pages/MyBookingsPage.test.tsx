/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { MyBookingsPage } from './MyBookingsPage';

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
  isInitializing: false,
  user: { id: 'cust-1', roles: ['CUSTOMER'] } as { id: string; roles: string[] },
  session: { accessToken: 'jwt-cust-1' } as { accessToken: string },
}));

const workshopMock = vi.hoisted(() => ({
  listMyAppointments: vi.fn(),
  cancelAppointment: vi.fn(),
  rescheduleAppointment: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => authState,
}));

vi.mock('@mekong/api-client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public readonly status: number,
      message: string,
      public readonly details?: unknown,
    ) {
      super(message);
    }
  },
  apiEndpoints: { sales: 'http://sales.test' },
}));

vi.mock('../services/bookings', () => ({
  listMyAppointments: workshopMock.listMyAppointments,
  cancelAppointment: workshopMock.cancelAppointment,
  rescheduleAppointment: workshopMock.rescheduleAppointment,
}));

beforeEach(() => {
  authState.isAuthenticated = true;
  authState.user = { id: 'cust-1', roles: ['CUSTOMER'] };
  authState.session = { accessToken: 'jwt-cust-1' };
  workshopMock.listMyAppointments.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('MyBookingsPage test-drive requests', () => {
  it('renders all 4 statuses, official CONFIRMED appointment, cancels PENDING only, and keeps Workshop isolated', async () => {
    let cancelled = false;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/req-pending/cancel') && init?.method === 'POST') {
        cancelled = true;
        return Response.json({
          data: {
            id: 'req-pending',
            requestCode: 'TDR-2026-0001',
            modelCode: 'CAMRY',
            trimName: 'Camry 2.0Q',
            preferredStartAt: '2030-05-10T02:00:00Z',
            preferredEndAt: '2030-05-10T02:30:00Z',
            location: 'Showroom Biên Hòa',
            status: 'CANCELLED',
            cancellationReason: 'Bận đột xuất',
            confirmedAppointment: null,
          },
        });
      }
      return Response.json({
        data: [
          {
            id: 'req-pending',
            requestCode: 'TDR-2026-0001',
            modelCode: 'CAMRY',
            trimName: 'Camry 2.0Q',
            preferredStartAt: '2030-05-10T02:00:00Z',
            preferredEndAt: '2030-05-10T02:30:00Z',
            location: 'Showroom Biên Hòa',
            status: cancelled ? 'CANCELLED' : 'PENDING',
            cancellationReason: cancelled ? 'Bận đột xuất' : null,
            confirmedAppointment: null,
          },
          {
            id: 'req-confirmed',
            requestCode: 'TDR-2026-0002',
            modelCode: 'COROLLA_CROSS',
            trimName: '1.8HEV',
            preferredStartAt: '2030-05-11T02:00:00Z',
            preferredEndAt: '2030-05-11T02:30:00Z',
            location: 'Showroom Biên Hòa',
            status: 'CONFIRMED',
            confirmedAppointment: {
              status: 'SCHEDULED',
              appointmentDate: '2030-05-12T03:00:00Z',
              vin: 'MR2KUAAG2N0056519',
            },
          },
          {
            id: 'req-rejected',
            requestCode: 'TDR-2026-0003',
            modelCode: 'FORTUNER',
            preferredStartAt: '2030-05-13T02:00:00Z',
            preferredEndAt: '2030-05-13T02:30:00Z',
            location: 'Showroom Biên Hòa',
            status: 'REJECTED',
            rejectionReason: 'Xe demo đang bảo dưỡng',
            confirmedAppointment: null,
          },
          {
            id: 'req-cancelled',
            requestCode: 'TDR-2026-0004',
            modelCode: 'VIOS',
            preferredStartAt: '2030-05-14T02:00:00Z',
            preferredEndAt: '2030-05-14T02:30:00Z',
            location: 'Showroom Biên Hòa',
            status: 'CANCELLED',
            cancellationReason: 'Khách tự hủy',
            confirmedAppointment: null,
          },
        ],
        meta: { page: 1, pageSize: 20, total: 4, totalPages: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    workshopMock.listMyAppointments.mockRejectedValue(new Error('Workshop tạm lỗi'));

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/customer/appointments']}>
          <MyBookingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Workshop failed, but test-drive requests still render!
    expect(await screen.findByText('TDR-2026-0001')).toBeDefined();
    expect(screen.getByText('Chưa tải được lịch dịch vụ Workshop')).toBeDefined();
    expect(screen.getByText('TDR-2026-0002')).toBeDefined();
    expect(screen.getByText('MR2KUAAG2N0056519')).toBeDefined();
    expect(screen.getByText(/10:00 · 12\/05\/2030/)).toBeDefined();
    expect(screen.getByText('Xe demo đang bảo dưỡng')).toBeDefined();
    expect(screen.getByText(/Khách tự hủy/)).toBeDefined();

    // Only 1 cancel button (for PENDING, never for CONFIRMED/REJECTED/CANCELLED)
    const cancelButtons = screen.getAllByRole('button', { name: 'Hủy yêu cầu' });
    expect(cancelButtons).toHaveLength(1);
    fireEvent.click(cancelButtons[0]);
    fireEvent.change(screen.getByLabelText(/Lý do hủy/), { target: { value: 'Bận đột xuất' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));

    await waitFor(() => expect(screen.getByText(/Bận đột xuất/)).toBeDefined());
    expect(workshopMock.cancelAppointment).not.toHaveBeenCalled();
  });

  it('isolates cached test-drive requests when switching customer accounts', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer jwt-cust-1') {
        return Response.json({
          data: [
            {
              id: 'req-a',
              requestCode: 'TDR-A-001',
              modelCode: 'CAMRY',
              preferredStartAt: '2030-05-10T02:00:00Z',
              preferredEndAt: '2030-05-10T02:30:00Z',
              location: 'Showroom',
              status: 'PENDING',
              confirmedAppointment: null,
            },
          ],
          meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        });
      }
      return Response.json({
        data: [
          {
            id: 'req-b',
            requestCode: 'TDR-B-002',
            modelCode: 'VIOS',
            preferredStartAt: '2030-05-11T02:00:00Z',
            preferredEndAt: '2030-05-11T02:30:00Z',
            location: 'Showroom',
            status: 'PENDING',
            confirmedAppointment: null,
          },
        ],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/customer/appointments?tab=test-drive']}>
          <MyBookingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('TDR-A-001')).toBeDefined();

    // Open cancel modal for Customer A, then switch to Customer B -> modal must close and data must isolate
    fireEvent.click(screen.getByRole('button', { name: 'Hủy yêu cầu' }));
    expect(screen.getByRole('dialog', { name: 'Xác nhận hủy yêu cầu lái thử' })).toBeDefined();

    authState.user = { id: 'cust-2', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-cust-2' };
    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/customer/appointments?tab=test-drive']}>
          <MyBookingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('TDR-B-002')).toBeDefined();
    expect(screen.queryByText('TDR-A-001')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Xác nhận hủy yêu cầu lái thử' })).toBeNull();
  });

  it('waits for auth initialization before querying test-drive requests', async () => {
    authState.isInitializing = true;
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/customer/appointments?tab=test-drive']}>
          <MyBookingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await new Promise((r) => setTimeout(r, 30));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
