import { apiEndpoints } from '@mekong/api-client';

export type CustomerContractStatus =
  | 'DRAFT'
  | 'DEPOSITED'
  | 'DISBURSED'
  | 'FULLY_PAID'
  | 'CANCELLED';

export type CustomerContractPaymentMethod =
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'FINANCING'
  | 'OTHER';

export type CustomerContractSort =
  | 'createdAt,desc'
  | 'createdAt,asc'
  | 'totalPrice,desc'
  | 'totalPrice,asc';

export interface CustomerContractSummaryDto {
  id: string;
  contractNumber: string;
  vin: string;
  contractStatus: CustomerContractStatus;
  paymentMethodExpected: CustomerContractPaymentMethod;
  totalPrice: number | string;
  paidAmount: number | string;
  remainingAmount: number | string;
  pdiPassedSnapshot: boolean;
  signedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CustomerContractItemType =
  | 'VEHICLE'
  | 'ACCESSORY'
  | 'INSURANCE'
  | 'PROMOTION'
  | 'OTHER';

export type CustomerVinHoldType = 'STOCK_HOLD' | 'PRE_ORDER_INCOMING';

export type CustomerVinReservationStatus =
  | 'PENDING_DEPOSIT'
  | 'LOCKED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'CONVERTED_CONTRACT';

export type CustomerRegistrationExpenseStatus =
  | 'NOT_STARTED'
  | 'PREPARING'
  | 'SUBMITTED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'SETTLED'
  | 'CANCELLED';

export type CustomerBankLoanDossierStatus =
  | 'NOT_STARTED'
  | 'PREPARING'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISBURSED'
  | 'CANCELLED';

export type CustomerHandoverStatus = 'DRAFT' | 'COMPLETED';

export interface CustomerContractItemDto {
  id: string;
  itemType: CustomerContractItemType | string;
  itemName: string;
  quantity: number;
  unitPrice: number | string;
  discountAmount: number | string;
  lineTotal: number | string;
}

export interface CustomerContractReservationDto {
  id: string;
  holdType: CustomerVinHoldType | string;
  status: CustomerVinReservationStatus | string;
  expiresAt: string | null;
  depositConfirmed: boolean;
}

export interface CustomerRegistrationExpenseDto {
  id: string;
  caseCode: string;
  status: CustomerRegistrationExpenseStatus | string;
  taxFeeEstimated: number | string;
  plateFeeEstimated: number | string;
  inspectionFeeEstimated: number | string;
  serviceFee: number | string;
  estimatedTotal: number | string;
  totalCollected: number | string;
  totalActualSpent: number | string | null;
  refundOrSupplementAmount: number | string | null;
  licensePlateIssued: string | null;
  updatedAt: string;
}

export interface CustomerBankLoanDossierDto {
  id: string;
  bankName: string;
  status: CustomerBankLoanDossierStatus | string;
  loanAmountRequested: number | string;
  loanAmountApproved: number | string | null;
  loanTermMonths: number | null;
  disbursedAt: string | null;
  updatedAt: string;
}

export interface CustomerHandoverDto {
  id: string;
  vin: string;
  status: CustomerHandoverStatus | string;
  handoverDate: string | null;
}

export interface CustomerContractProgressDto {
  contract: CustomerContractSummaryDto;
  items: CustomerContractItemDto[];
  reservation: CustomerContractReservationDto | null;
  registrationExpenses: CustomerRegistrationExpenseDto[];
  bankLoanDossiers: CustomerBankLoanDossierDto[];
  handover: CustomerHandoverDto | null;
}

export interface CustomerContractsMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CustomerContractsListParams {
  page?: number;
  pageSize?: number;
  contractStatus?: CustomerContractStatus | '';
  sort?: CustomerContractSort;
}

export interface CustomerContractsPageResult {
  data: CustomerContractSummaryDto[];
  meta: CustomerContractsMeta;
}

export class CustomerContractsApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'CustomerContractsApiError';
  }
}

function buildSalesMeUrl(path: string, params?: URLSearchParams): URL {
  const baseUrl = apiEndpoints.sales
    .replace(/\/+$/, '')
    .replace(/\/api\/v1\/sales$/, '');
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost';
  const url = new URL(`${baseUrl}/api/v1/sales/${path.replace(/^\/+/, '')}`, origin);
  params?.forEach((value, key) => url.searchParams.set(key, value));
  return url;
}

async function requestCustomerSales<T>(
  path: string,
  accessToken: string | null | undefined,
  params?: URLSearchParams,
  signal?: AbortSignal,
): Promise<{ data: T; meta: CustomerContractsMeta | null }> {
  if (!accessToken || accessToken.startsWith('demo.')) {
    throw new CustomerContractsApiError(
      'Phiên đăng nhập chưa có quyền truy cập dữ liệu hợp đồng. Vui lòng đăng nhập lại bằng tài khoản khách hàng.',
      401,
      'AUTH_REQUIRED',
    );
  }

  const url = buildSalesMeUrl(path, params);
  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    signal,
  });

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      if (response.ok) {
        throw new CustomerContractsApiError('Dữ liệu trả về từ máy chủ không hợp lệ.', response.status);
      }
    }
  }

  if (!response.ok) {
    const code =
      payload && typeof payload === 'object' && 'code' in payload && typeof payload.code === 'string'
        ? payload.code
        : undefined;
    const message =
      payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : `Lỗi máy chủ HTTP ${response.status}.`;
    throw new CustomerContractsApiError(message, response.status, code);
  }

  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new CustomerContractsApiError('Phản hồi từ máy chủ thiếu dữ liệu.', response.status);
  }

  const envelope = payload as { data: T; meta?: CustomerContractsMeta | null };
  return {
    data: envelope.data,
    meta: envelope.meta ?? null,
  };
}

export async function listMyContracts(
  params: CustomerContractsListParams,
  accessToken: string | null | undefined,
  signal?: AbortSignal,
): Promise<CustomerContractsPageResult> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    sort: params.sort ?? 'createdAt,desc',
  });
  if (params.contractStatus) {
    query.set('contractStatus', params.contractStatus);
  }

  const response = await requestCustomerSales<CustomerContractSummaryDto[]>(
    'me/contracts',
    accessToken,
    query,
    signal,
  );
  return {
    data: Array.isArray(response.data) ? response.data : [],
    meta: response.meta ?? {
      page,
      pageSize,
      total: Array.isArray(response.data) ? response.data.length : 0,
      totalPages: 1,
    },
  };
}

export async function getMyContractProgress(
  contractId: string,
  accessToken: string | null | undefined,
  signal?: AbortSignal,
): Promise<CustomerContractProgressDto> {
  const response = await requestCustomerSales<CustomerContractProgressDto>(
    `me/contracts/${encodeURIComponent(contractId)}/progress`,
    accessToken,
    undefined,
    signal,
  );
  return response.data;
}

export function describeCustomerContractError(error: unknown): {
  title: string;
  message: string;
  status?: number;
  requiresLogin?: boolean;
} {
  if (error instanceof CustomerContractsApiError) {
    if (error.status === 401) {
      return {
        title: 'Phiên đăng nhập đã hết hạn',
        message: 'Vui lòng đăng nhập lại bằng tài khoản khách hàng để xem hợp đồng của bạn.',
        status: 401,
        requiresLogin: true,
      };
    }
    if (error.status === 403) {
      return {
        title: 'Không đủ quyền truy cập',
        message: 'Tài khoản hiện tại không có quyền xem thông tin hợp đồng khách hàng.',
        status: 403,
      };
    }
    if (error.status === 404) {
      return {
        title: 'Không tìm thấy hợp đồng',
        message: 'Hợp đồng không tồn tại hoặc không thuộc tài khoản đang đăng nhập.',
        status: 404,
      };
    }
    if (error.status === 503) {
      return {
        title: 'Dịch vụ tạm thời chưa khả dụng',
        message: 'Chức năng theo dõi hợp đồng đang tạm ngưng hoặc bảo trì. Vui lòng thử lại sau.',
        status: 503,
      };
    }
    return {
      title: 'Không thể tải dữ liệu hợp đồng',
      message: error.message,
      status: error.status,
    };
  }

  return {
    title: 'Không kết nối được hệ thống',
    message:
      error instanceof Error && error.message.trim()
        ? error.message
        : 'Đã xảy ra lỗi khi tải thông tin hợp đồng. Vui lòng thử lại.',
  };
}
