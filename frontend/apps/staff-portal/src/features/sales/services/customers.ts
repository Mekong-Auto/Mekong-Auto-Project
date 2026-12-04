import { getSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type {
  CreateCustomerRequest,
  CustomerListFilters,
  CustomerResponse,
  PaginationMeta,
} from '../types';

export interface CustomerListResult {
  items: CustomerResponse[];
  meta: PaginationMeta;
}

export async function listCustomers(
  filters: CustomerListFilters,
  accessToken: string,
): Promise<CustomerListResult> {
  const params = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize),
    sort: filters.sort,
  });
  if (filters.q.trim()) params.set('q', filters.q.trim());

  const payload = await getSalesApi<CustomerResponse[]>('customers', accessToken, params);
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về danh sách khách hàng không đúng cấu trúc mong đợi.');
  }

  return { items: payload.data, meta: payload.meta };
}

export async function getCustomer(
  customerId: string,
  accessToken: string,
): Promise<CustomerResponse> {
  const payload = await getSalesApi<CustomerResponse>(
    `customers/${encodeURIComponent(customerId)}`,
    accessToken,
  );
  if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
    throw new SalesApiError('Sales API trả về hồ sơ khách hàng không đúng cấu trúc mong đợi.');
  }

  return payload.data;
}

export async function createCustomer(
  request: CreateCustomerRequest,
  accessToken: string,
): Promise<CustomerResponse> {
  const payload = await postSalesApi<CustomerResponse>('customers', accessToken, request);
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError(
      'Sales API trả về hồ sơ khách hàng vừa tạo không đúng cấu trúc mong đợi.',
    );
  }
  return payload.data;
}

export async function findOrCreateCustomerForLead(
  request: CreateCustomerRequest,
  accessToken: string,
): Promise<CustomerResponse> {
  const phone = request.phone.replace(/\s/g, '');
  if (!phone) throw new Error('Số điện thoại khách hàng không được để trống.');

  const existingCustomers = await listCustomers(
    { page: 1, pageSize: 100, q: phone, sort: 'createdAt,desc' },
    accessToken,
  );
  const existingCustomer = existingCustomers.items.find(
    (customer) => customer.phone.replace(/\s/g, '') === phone,
  );
  if (existingCustomer) return existingCustomer;

  return createCustomer({ ...request, phone }, accessToken);
}
