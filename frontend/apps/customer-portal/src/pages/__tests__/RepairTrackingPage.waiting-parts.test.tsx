/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { demoJobCard } from '../../data/account';
import { RepairTrackingPage } from '../RepairTrackingPage';

const mocks = vi.hoisted(() => ({
  getJobCard: vi.fn(),
  usePreferredVin: vi.fn(),
}));

vi.mock('../../services/account', () => ({
  getJobCard: mocks.getJobCard,
}));

vi.mock('../../lib/use-preferred-vin', () => ({
  usePreferredVin: mocks.usePreferredVin,
}));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/customer/repair-tracking?vin=RL4BZ3CDX00000001']}>
        <RepairTrackingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.usePreferredVin.mockReturnValue({
    vin: 'RL4BZ3CDX00000001',
    isPending: false,
    isError: false,
  });
});

afterEach(cleanup);

describe('RepairTrackingPage — trạng thái WAITING_PARTS', () => {
  it('hiển thị badge Chờ phụ tùng, banner giải thích, tự động cập nhật 30s và giữ tiến độ ở bước Đang sửa chữa', async () => {
    mocks.getJobCard.mockResolvedValue({
      ...demoJobCard,
      vin: 'RL4BZ3CDX00000001',
      status: 'WAITING_PARTS',
      currentStage: 'IN_PROGRESS',
      source: 'api',
    });

    renderPage();

    expect(await screen.findByText('Chờ phụ tùng')).toBeTruthy();
    expect(screen.getByText('Xe đang chờ phụ tùng')).toBeTruthy();
    expect(screen.getByText(/Tự động cập nhật mỗi 30 giây/i)).toBeTruthy();
    // IN_PROGRESS là bước thứ 4/9 (index 3 / 8 = 38%), không bị tụt về 0% (INTAKE)
    expect(screen.getByText('38%')).toBeTruthy();
  });
});
