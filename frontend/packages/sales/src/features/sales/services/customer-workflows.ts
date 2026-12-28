import { getSalesApi, SalesApiError } from './sales-api';
import type { CustomerContractResponse, CustomerHandoverResponse } from '../types';

export async function listCustomerContracts(
  customerId: string,
  accessToken: string,
): Promise<CustomerContractResponse[]> {
  const params = new URLSearchParams({
    customerId,
    page: '1',
    pageSize: '100',
    sort: 'createdAt,desc',
  });
  const payload = await getSalesApi<CustomerContractResponse[]>('contracts', accessToken, params);
  if (!Array.isArray(payload.data)) {
    throw new SalesApiError('Sales API trả về danh sách hợp đồng không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function listContractHandovers(
  contractId: string,
  accessToken: string,
): Promise<CustomerHandoverResponse[]> {
  const payload = await getSalesApi<CustomerHandoverResponse[]>(
    'vehicle-handovers',
    accessToken,
    new URLSearchParams({ contractId, page: '1', pageSize: '100' }),
  );
  if (!Array.isArray(payload.data)) {
    throw new SalesApiError('Sales API trả về danh sách bàn giao không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
