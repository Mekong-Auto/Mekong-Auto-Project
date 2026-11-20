import { describe, expect, it } from 'vitest';
import { salesRoutes } from './sales-routes';

const salesRoute = salesRoutes.find(({ path }) => path === 'staff/sales');

describe('sales routes', () => {
  it('does not define duplicate child paths', () => {
    const paths = salesRoute?.children?.flatMap(({ path }) => path ? [path] : []) ?? [];

    expect(new Set(paths).size).toBe(paths.length);
  });

  it('provides routes for financing and registration-fee placeholders', () => {
    const paths = new Set(salesRoute?.children?.map(({ path }) => path));

    expect(paths.has('financing')).toBe(true);
    expect(paths.has('registration-fees')).toBe(true);
  });
});
