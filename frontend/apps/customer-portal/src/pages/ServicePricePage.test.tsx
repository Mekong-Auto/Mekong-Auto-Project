// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ServicePricePage } from './ServicePricePage';
import * as servicePricesApi from '../services/service-prices';

vi.mock('../services/service-prices', () => ({
  listServicePriceOperations: vi.fn(),
  listServicePricePackages: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ServicePricePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ServicePricePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(servicePricesApi.listServicePriceOperations).mockResolvedValue([
      {
        id: 'op-1',
        operationCode: 'CAMRY_HYBRID_BATTERY_COOLING_INSPECTION',
        name: 'Kiểm tra hệ thống làm mát pin Hybrid Camry',
        category: 'ELECTRICAL',
        standardLaborHours: 0.5,
        defaultHourlyRate: 420000,
        model: 'CAMRY',
        active: true,
        createdAt: '2026-12-20T00:00:00Z',
      },
      {
        id: 'op-2',
        operationCode: 'INSPECTION_FEE',
        name: 'Phí kiểm tra tổng quát',
        category: 'DIAGNOSTIC',
        standardLaborHours: 1,
        defaultHourlyRate: 350000,
        model: null,
        active: true,
        createdAt: '2026-12-20T00:00:00Z',
      },
    ]);
    vi.mocked(servicePricesApi.listServicePricePackages).mockResolvedValue([]);
  });

  it('hiển thị đủ 8 dòng xe, gọi đúng mã HILUX và dịch tiếng Việt cho ELECTRICAL & DIAGNOSTIC', async () => {
    const user = userEvent.setup();
    renderPage();

    const expectedModels = [
      'Corolla Cross',
      'Corolla Altis',
      'Camry',
      'Vios',
      'Fortuner',
      'Innova Cross',
      'Veloz Cross',
      'Hilux',
    ];
    for (const label of expectedModels) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }

    await waitFor(() => {
      expect(screen.getByText('Điện & điện tử')).toBeTruthy();
      expect(screen.getByText('Kiểm tra & chẩn đoán')).toBeTruthy();
    });
    expect(screen.queryByText('ELECTRICAL')).toBeNull();
    expect(screen.queryByText('DIAGNOSTIC')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Hilux' }));
    await waitFor(() => {
      expect(servicePricesApi.listServicePriceOperations).toHaveBeenCalledWith('HILUX');
      expect(servicePricesApi.listServicePricePackages).toHaveBeenCalledWith('HILUX');
    });

    await user.click(screen.getByRole('button', { name: 'Camry' }));
    await waitFor(() => {
      expect(servicePricesApi.listServicePriceOperations).toHaveBeenCalledWith('CAMRY');
      expect(servicePricesApi.listServicePricePackages).toHaveBeenCalledWith('CAMRY');
    });
  });
});
