import { getSalesApi, SalesApiError } from './sales-api';
import type { PaginationMeta } from '../types';

export type SalesContractStatus = 'DRAFT' | 'DEPOSITED' | 'DISBURSED' | 'FULLY_PAID' | 'CANCELLED';
export type SalesHandoverStatus = 'DRAFT' | 'COMPLETED';
export type SalesPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'FINANCING' | 'OTHER';

export interface CustomerSalesContract {
  id: string;
  contractNumber: string;
  quotationId?: string | null;
  reservationId?: string | null;
  customerId: string;
  leadId: string;
  salesStaffId: string;
  vin: string;
  totalPrice: number | string;
  paidAmount: number | string;
  contractStatus: SalesContractStatus;
  paymentMethodExpected: SalesPaymentMethod;
  signedAt: string | null;
  pdiPassedSnapshot: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerVehicleHandover {
  id: string;
  contractId: string;
  vin: string;
  salesStaffId: string;
  status: SalesHandoverStatus;
  handoverDate: string | null;
  odometerReading: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface PageResult<T> {
  items: T[];
  meta: PaginationMeta;
}

async function getPage<T>(
  path: string,
  params: URLSearchParams,
  accessToken: string,
  entityLabel: string,
): Promise<PageResult<T>> {
  const payload = await getSalesApi<T[]>(path, accessToken, params);
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError(`Sales API trả về danh sách ${entityLabel} không đúng cấu trúc mong đợi.`);
  }
  return { items: payload.data, meta: payload.meta };
}

export async function listCustomerContracts(
  customerId: string,
  accessToken: string,
): Promise<PageResult<CustomerSalesContract>> {
  const getContractPage = (page: number) =>
    getPage<CustomerSalesContract>(
      'contracts',
      new URLSearchParams({
        customerId,
        page: String(page),
        pageSize: '100',
        sort: 'createdAt,desc',
      }),
      accessToken,
      'hợp đồng',
    );
  const firstPage = await getContractPage(1);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) => getContractPage(index + 2)),
  );
  return { items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)], meta: firstPage.meta };
}

export async function listAllSalesContracts(
  accessToken: string,
): Promise<PageResult<CustomerSalesContract>> {
  const getContractPage = (page: number) =>
    getPage<CustomerSalesContract>(
      'contracts',
      new URLSearchParams({
        page: String(page),
        pageSize: '100',
        sort: 'createdAt,desc',
      }),
      accessToken,
      'hợp đồng',
    );
  const firstPage = await getContractPage(1);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) => getContractPage(index + 2)),
  );
  return { items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)], meta: firstPage.meta };
}

async function listContractHandovers(
  contractId: string,
  accessToken: string,
): Promise<CustomerVehicleHandover[]> {
  const getHandoverPage = (page: number) =>
    getPage<CustomerVehicleHandover>(
      'vehicle-handovers',
      new URLSearchParams({ contractId, page: String(page), pageSize: '100' }),
      accessToken,
      'bàn giao xe',
    );
  const firstPage = await getHandoverPage(1);
  if (firstPage.meta.totalPages <= 1) return firstPage.items;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) => getHandoverPage(index + 2)),
  );
  return [...firstPage.items, ...otherPages.flatMap((page) => page.items)];
}

export async function listCustomerHandovers(
  contractIds: string[],
  accessToken: string,
): Promise<CustomerVehicleHandover[]> {
  const handovers = await Promise.all(
    contractIds.map((contractId) => listContractHandovers(contractId, accessToken)),
  );
  return handovers.flat();
}
