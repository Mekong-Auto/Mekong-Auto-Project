// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehicleCatalogPage } from './VehicleCatalogPage';
import { vehicleModels } from '../data/catalog';

const totalTrims = vehicleModels.reduce((sum, m) => sum + m.trims.length, 0);
const suvTrims = vehicleModels
  .filter((m) => m.segment === 'SUV')
  .reduce((sum, m) => sum + m.trims.length, 0);
const sedanTrims = vehicleModels
  .filter((m) => m.segment === 'Sedan')
  .reduce((sum, m) => sum + m.trims.length, 0);

vi.mock('../services/catalog', async () => {
  const { vehicleModels: models } = await import('../data/catalog');
  return {
    getModels: vi.fn().mockResolvedValue(models),
  };
});

function LocationEcho() {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
}

function renderCatalog(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationEcho />
        <Routes>
          <Route path="/customer/vehicles" element={<VehicleCatalogPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('VehicleCatalogPage ?segment= query parameter sync', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('applies ?segment=SUV from URL and clears segment query param when resetting filters', async () => {
    renderCatalog('/customer/vehicles?segment=SUV');

    expect(await screen.findByText(new RegExp(`${suvTrims}\\s+Kết quả tìm kiếm`, 'i'))).toBeDefined();
    expect(screen.queryByText(/Toyota Vios 1\.5E MT/)).toBeNull();
    expect(screen.getByTestId('location-search').textContent).toBe('?segment=SUV');

    // Clicking "Đặt lại (1)" resets segment filter and strips ?segment from URL
    const resetBtn = screen.getAllByRole('button', { name: /Đặt lại\s*\(1\)/i })[0];
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(screen.getByText(new RegExp(`${totalTrims}\\s+Kết quả tìm kiếm`, 'i'))).toBeDefined();
      expect(screen.getByTestId('location-search').textContent).toBe('');
    });
  });

  it('updates ?segment query parameter when toggling a segment button', async () => {
    renderCatalog('/customer/vehicles');

    expect(await screen.findByText(new RegExp(`${totalTrims}\\s+Kết quả tìm kiếm`, 'i'))).toBeDefined();
    const sedanBtn = screen.getAllByRole('button', { name: /^Sedan\s*\d+$/i })[0];
    fireEvent.click(sedanBtn);

    await waitFor(() => {
      expect(screen.getByTestId('location-search').textContent).toBe('?segment=Sedan');
      expect(screen.getByText(new RegExp(`${sedanTrims}\\s+Kết quả tìm kiếm`, 'i'))).toBeDefined();
    });
  });

  it('ignores invalid ?segment values gracefully and displays full catalog', async () => {
    renderCatalog('/customer/vehicles?segment=InvalidSegment');

    expect(await screen.findByText(new RegExp(`${totalTrims}\\s+Kết quả tìm kiếm`, 'i'))).toBeDefined();
  });
});
