import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type {
  CreateCustomerRequest,
  CustomerListFilters,
  CustomerResponse,
  PatchCustomerRequest,
  PaginationMeta,
} from '../types';

export interface CustomerListResult {
  items: CustomerResponse[];
  meta: PaginationMeta;
}

export interface CustomerReference {
  id: string;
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

export async function getCustomer(customerId: string, accessToken: string): Promise<CustomerResponse> {
  const payload = await getSalesApi<CustomerResponse>(`customers/${encodeURIComponent(customerId)}`, accessToken);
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
    throw new SalesApiError('Sales API trả về hồ sơ khách hàng vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
<<<<<<< Updated upstream
=======

export async function patchCustomer(
  customerId: string,
  request: PatchCustomerRequest,
  accessToken: string,
): Promise<CustomerResponse> {
  const payload = await patchSalesApi<CustomerResponse>(
    `customers/${encodeURIComponent(customerId)}`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về hồ sơ khách hàng đã cập nhật không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function resolveCustomerByPhone(
  phone: string,
  accessToken: string,
): Promise<CustomerReference | null> {
  const params = new URLSearchParams({ phone });
  const payload = await getSalesApi<{ customerId: string | null }>(
    'customers/resolve',
    accessToken,
    params,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('customerId' in payload.data)) {
    throw new SalesApiError(
      'Sales API trả về kết quả tra cứu khách hàng không đúng cấu trúc mong đợi.',
    );
  }
  return payload.data.customerId ? { id: payload.data.customerId } : null;
}

export async function findOrCreateCustomerForLead(
  request: CreateCustomerRequest,
  accessToken: string,
): Promise<CustomerReference> {
  const phone = request.phone.replace(/\s/g, '');
  if (!phone) throw new Error('Số điện thoại khách hàng không được để trống.');

  const existingCustomer = await resolveCustomerByPhone(phone, accessToken);
  if (existingCustomer) return existingCustomer;

  return createCustomer({ ...request, phone }, accessToken);
}
>>>>>>> Stashed changes
