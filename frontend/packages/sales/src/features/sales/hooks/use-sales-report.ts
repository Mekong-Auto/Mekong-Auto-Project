import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { listLeads } from '../services/leads';
import type { LeadListFilters, LeadResponse } from '../types';

const REPORT_FILTERS: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

export interface SalesReportData {
  leads: LeadResponse[];
  total: number;
  overdueCount: number;
}

async function loadSalesReport(accessToken: string): Promise<SalesReportData> {
  const firstPage = await listLeads(REPORT_FILTERS, accessToken);
  const pageNumbers = Array.from({ length: Math.max(firstPage.meta.totalPages - 1, 0) }, (_, index) => index + 2);
  const [otherPages, overduePage] = await Promise.all([
    Promise.all(pageNumbers.map((page) => listLeads({ ...REPORT_FILTERS, page }, accessToken))),
    listLeads({ ...REPORT_FILTERS, pageSize: 1, overdue: true }, accessToken),
  ]);

  return {
    leads: [firstPage, ...otherPages].flatMap((page) => page.items),
    total: firstPage.meta.total,
    overdueCount: overduePage.meta.total,
  };
}

export function useSalesReport(enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'personal-report', user?.id],
    enabled,
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return loadSalesReport(session.accessToken);
    },
  });
}
