// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { AuthProvider } from '@mekong/auth';
import { salesRoutes } from './sales-routes';

const salesRoute = salesRoutes.find(({ path }) => path === 'staff/sales');

function TestRouter({ initialEntry }: { initialEntry: string }) {
  const queryClient = new QueryClient();
  function RoutesView() {
    return useRoutes(salesRoutes);
  }
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <RoutesView />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('sales routes', () => {
  afterEach(() => {
    cleanup();
  });
  it('does not define duplicate child paths', () => {
    const paths = salesRoute?.children?.flatMap(({ path }) => (path ? [path] : [])) ?? [];

    expect(new Set(paths).size).toBe(paths.length);
  });

  it('provides routes for financing and registration-fee placeholders', () => {
    const paths = new Set(salesRoute?.children?.map(({ path }) => path));

    expect(paths.has('financing')).toBe(true);
    expect(paths.has('registration-fees')).toBe(true);
  });

  it('protects customers route against anonymous users while leaving mock routes accessible', () => {
    window.sessionStorage.clear();
    render(<TestRouter initialEntry="/staff/sales/customers" />);
    expect(screen.getByTestId('customers-auth-required')).toBeTruthy();

    render(<TestRouter initialEntry="/staff/sales/dashboard" />);
    expect(screen.getByText(/Xin chào, Nguyễn Văn Minh/i)).toBeTruthy();
  });
});
