import type {
  PartDetailDTO,
  PartsPageResponse,
  PartSummaryDTO,
  PartQueryParams,
  PartInventoryDTO,
  InventoryQueryParams,
  PartReorderSuggestionDTO,
  ReorderSuggestionsQueryParams,
  CreatePartDTO,
  UpdatePartDTO,
  StockInboundRequestDTO,
  StockInboundResponseDTO,
  JobCardPartResponseDTO,
  JobCardOutboundPreviewDTO,
  PartReservationRequestDTO,
  PartReservationResponseDTO,
  PartReservationReleaseRequestDTO,
  PartReservationReleaseResponseDTO,
  PartOutboundIssueRequestDTO,
  PartOutboundIssueResponseDTO,
  PartBackorderHoldReleaseRequestDTO,
  PartBackorderHoldReleaseResponseDTO,
  PartPurchaseOrderCreateRequestDTO,
  PartPurchaseOrderResponseDTO,
  PartPurchaseOrderReceiveRequestDTO,
  PartPurchaseOrderReceiveResponseDTO,
  PartPurchaseOrderQueryParams,
  PartBackorderCreateRequestDTO,
  PartBackorderResponseDTO,
  PartBackorderReceiveRequestDTO,
  PartBackorderReceiveResponseDTO,
  PartPurchaseOrderStatus,
  PartSubstituteCreateRequestDTO,
  PartSubstituteResponseDTO,
  PartSubstituteItemResponseDTO,
  PartSubstituteUpdateRequestDTO,
  CounterSalePreviewRequestDTO,
  CounterSalePreviewResponseDTO,
  CreateCounterSaleRequestDTO,
  CounterSaleResponseDTO,
  CounterSaleSummaryResponseDTO,
  CounterSaleQueryParams,
  PartsHealthDTO,
} from '@mekong/types';
import { env } from '@mekong/config';

export const API_BASE = `${env.partsApiUrl || 'http://localhost:8085'}/api/v1/parts`;

export class PartsApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'PartsApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Hàm gọi API chung với chuẩn xử lý Timeout, NetworkError và định dạng lỗi ApiResponse từ Backend
 */
async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 8000,
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const json = isJson ? await response.json() : null;

    if (!response.ok) {
      const errorMessage =
        json?.message ||
        `Máy chủ trả về mã lỗi: ${response.status} (${response.statusText || 'Lỗi dịch vụ'})`;
      throw new PartsApiError(errorMessage, response.status, json?.data ?? json);
    }

    if (json && Object.prototype.hasOwnProperty.call(json, 'data')) {
      return json.data as T;
    }

    return json as T;
  } catch (err: unknown) {
    if (err instanceof PartsApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new PartsApiError(
        'Kết nối tới máy chủ phụ tùng (parts-service) quá thời gian chờ (Timeout).',
        408,
      );
    }
    if (err instanceof Error) {
      if (
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed')
      ) {
        throw new PartsApiError(
          `Không thể kết nối đến máy chủ phụ tùng (${API_BASE}). Vui lòng đảm bảo backend parts-service (cổng 8085) đang hoạt động.`,
          503,
        );
      }
      throw new PartsApiError(err.message, 500);
    }
    throw new PartsApiError('Lỗi không xác định khi kết nối máy chủ phụ tùng.', 500);
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// 1. Health Check
// ============================================================================

/**
 * Kiểm tra kết nối cơ sở dữ liệu PostgreSQL và trạng thái dịch vụ phụ tùng
 * GET /api/v1/parts/health
 */
export async function checkPartsHealth(): Promise<PartsHealthDTO> {
  return request<PartsHealthDTO>('/health', { method: 'GET' });
}

// ============================================================================
// 2. Parts Catalog (Danh mục phụ tùng)
// ============================================================================

/**
 * 1. Lấy danh sách phụ tùng phân trang & tìm kiếm (Parts Catalog)
 * GET /api/v1/parts
 */
export async function fetchParts(
  params: PartQueryParams = {},
): Promise<PartsPageResponse<PartSummaryDTO>> {
  const { keyword = '', status, page = 0, size = 20, sort = 'partNumber,asc' } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  if (status && status !== 'ALL') query.set('status', status);
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  return request<PartsPageResponse<PartSummaryDTO>>(`?${query.toString()}`, { method: 'GET' });
}

/**
 * 2. Lấy chi tiết phụ tùng theo ID (UUID)
 * GET /api/v1/parts/{id}
 */
export async function fetchPartById(id: string): Promise<PartDetailDTO> {
  return request<PartDetailDTO>(`/${id}`, { method: 'GET' });
}

/**
 * 3. Tra cứu chi tiết phụ tùng theo mã SKU (partNumber)
 * GET /api/v1/parts/code/{partNumber}
 */
export async function fetchPartByNumber(partNumber: string): Promise<PartDetailDTO> {
  return request<PartDetailDTO>(`/code/${encodeURIComponent(partNumber)}`, { method: 'GET' });
}

/**
 * 4. Thêm mới phụ tùng vào danh mục (Catalog Create)
 * POST /api/v1/parts
 */
export async function createPart(dto: CreatePartDTO): Promise<PartDetailDTO> {
  return request<PartDetailDTO>('', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 5. Cập nhật thông tin phụ tùng (Catalog Update)
 * PUT /api/v1/parts/{id}
 */
export async function updatePart(id: string, dto: UpdatePartDTO): Promise<PartDetailDTO> {
  return request<PartDetailDTO>(`/${id}`, {
    method: 'PUT',
    body: JSON.stringify(dto),
  });
}

/**
 * 6. Ngừng kinh doanh phụ tùng (Catalog Discontinue - Soft Delete)
 * DELETE /api/v1/parts/{id}
 */
export async function discontinuePart(id: string): Promise<PartDetailDTO> {
  return request<PartDetailDTO>(`/${id}`, {
    method: 'DELETE',
  });
}

/**
 * 7. Kích hoạt lại kinh doanh phụ tùng (Catalog Reactivate)
 * PATCH /api/v1/parts/{id}/status
 */
export async function activatePart(id: string): Promise<PartDetailDTO> {
  return request<PartDetailDTO>(`/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'ACTIVE' }),
  });
}

// ============================================================================
// 3. Inventory & Low-Stock Alerts (Tồn kho & Cảnh báo tồn)
// ============================================================================

/**
 * 8. Tra cứu tồn kho chi tiết phụ tùng (Inventory View)
 * GET /api/v1/parts/inventory
 */
export async function fetchInventory(
  params: InventoryQueryParams = {},
): Promise<PartsPageResponse<PartInventoryDTO>> {
  const { keyword = '', location = '', status, page = 0, size = 20, sort = 'partNumber,asc' } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  if (location.trim()) query.set('location', location.trim());
  if (status) query.set('status', status);
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  return request<PartsPageResponse<PartInventoryDTO>>(`/inventory?${query.toString()}`, {
    method: 'GET',
  });
}

/**
 * 9. Lấy danh sách phụ tùng cảnh báo sắp hết hàng / cạn kho (Low-Stock Alerts)
 * GET /api/v1/parts/inventory/low-stock
 */
export async function fetchLowStock(
  params: InventoryQueryParams = {},
): Promise<PartsPageResponse<PartInventoryDTO>> {
  const { keyword = '', location = '', page = 0, size = 20, sort = 'quantityAvailable,asc' } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  if (location.trim()) query.set('location', location.trim());
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  return request<PartsPageResponse<PartInventoryDTO>>(`/inventory/low-stock?${query.toString()}`, {
    method: 'GET',
  });
}

/**
 * 9b. Lấy danh sách đề xuất đặt hàng bổ sung tồn kho phụ tùng (Reorder Suggestions - PR #59)
 * GET /api/v1/parts/inventory/reorder-suggestions
 */
export async function fetchReorderSuggestions(
  params: ReorderSuggestionsQueryParams = {},
): Promise<PartsPageResponse<PartReorderSuggestionDTO>> {
  const {
    keyword = '',
    location = '',
    onlySuggested = false,
    page = 0,
    size = 20,
    sort = 'suggestedOrderQuantity,desc',
  } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  if (location.trim()) query.set('location', location.trim());
  if (onlySuggested !== undefined) query.set('onlySuggested', String(onlySuggested));
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  return request<PartsPageResponse<PartReorderSuggestionDTO>>(
    `/inventory/reorder-suggestions?${query.toString()}`,
    {
      method: 'GET',
    },
  );
}

// ============================================================================
// 4. Stock Inbound & WAC (Nhập kho & Giá vốn bình quân)
// ============================================================================

/**
 * 10. Xem trước kết quả tính toán nhập kho & giá vốn WAC (Preview - Không ghi DB)
 * POST /api/v1/parts/{id}/stock-in/preview
 */
export async function previewStockInbound(
  partId: string,
  dto: StockInboundRequestDTO,
): Promise<StockInboundResponseDTO> {
  return request<StockInboundResponseDTO>(`/${partId}/stock-in/preview`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 11. Thực hiện nhập kho phụ tùng với Pessimistic Locking & Audit Trail
 * POST /api/v1/parts/{id}/stock-in
 */
export async function executeStockInbound(
  partId: string,
  dto: StockInboundRequestDTO,
): Promise<StockInboundResponseDTO> {
  return request<StockInboundResponseDTO>(`/${partId}/stock-in`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

// ============================================================================
// 5. Stock Outbound & Job Card Reservation (Xuất kho & Giữ chỗ Lệnh sửa chữa)
// ============================================================================

/**
 * 12. Tra cứu danh sách các dòng phụ tùng thuộc một Lệnh sửa chữa (Job Card)
 * GET /api/v1/parts/job-cards/{jobCardId}
 */
export async function fetchJobCardParts(jobCardId: string): Promise<JobCardPartResponseDTO[]> {
  return request<JobCardPartResponseDTO[]>(`/job-cards/${jobCardId}`, { method: 'GET' });
}

/**
 * 13. Xem trước (Preview) khả năng cấp phát phụ tùng cho Lệnh sửa chữa theo tồn kho thực tế
 * GET /api/v1/parts/job-cards/{jobCardId}/preview
 */
export async function previewJobCardOutbound(jobCardId: string): Promise<JobCardOutboundPreviewDTO> {
  return request<JobCardOutboundPreviewDTO>(`/job-cards/${jobCardId}/preview`, { method: 'GET' });
}

/**
 * 14. Xem trước (Preview) cấp phát qua POST (hỗ trợ quy ước API)
 * POST /api/v1/parts/job-cards/{jobCardId}/preview
 */
export async function previewJobCardOutboundPost(jobCardId: string): Promise<JobCardOutboundPreviewDTO> {
  return request<JobCardOutboundPreviewDTO>(`/job-cards/${jobCardId}/preview`, { method: 'POST' });
}

/**
 * 15. Thực hiện giữ chỗ phụ tùng cho Lệnh sửa chữa theo nguyên tắc All-or-Nothing
 * POST /api/v1/parts/job-cards/{jobCardId}/reserve
 */
export async function reserveJobCardParts(
  jobCardId: string,
  dto: PartReservationRequestDTO,
): Promise<PartReservationResponseDTO> {
  return request<PartReservationResponseDTO>(`/job-cards/${jobCardId}/reserve`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 16. Thực hiện giải phóng (Release) giữ chỗ phụ tùng khi khách từ chối báo giá hoặc hủy Job Card
 * POST /api/v1/parts/job-cards/{jobCardId}/release
 */
export async function releaseJobCardReservation(
  jobCardId: string,
  dto: PartReservationReleaseRequestDTO,
): Promise<PartReservationReleaseResponseDTO> {
  return request<PartReservationReleaseResponseDTO>(`/job-cards/${jobCardId}/release`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 17. Thực hiện xuất phụ tùng vật lý từ kho cho thợ sửa chữa (Job Card Physical Outbound Issue)
 * POST /api/v1/parts/job-cards/{jobCardId}/issue
 */
export async function issueJobCardParts(
  jobCardId: string,
  dto: PartOutboundIssueRequestDTO,
): Promise<PartOutboundIssueResponseDTO> {
  return request<PartOutboundIssueResponseDTO>(`/job-cards/${jobCardId}/issue`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 18. Giải phóng một phần hoặc toàn bộ số lượng giữ hàng Backorder Hold của một Job Card
 * POST /api/v1/parts/job-cards/{jobCardId}/backorder-holds/release
 */
export async function releaseBackorderHold(
  jobCardId: string,
  dto: PartBackorderHoldReleaseRequestDTO,
): Promise<PartBackorderHoldReleaseResponseDTO> {
  return request<PartBackorderHoldReleaseResponseDTO>(
    `/job-cards/${jobCardId}/backorder-holds/release`,
    {
      method: 'POST',
      body: JSON.stringify(dto),
    },
  );
}

// ============================================================================
// 6. Backorders & Auto-Hold (Hàng chờ Backorder & Tự động giữ hàng)
// ============================================================================

/**
 * 19. Tạo đơn đặt hàng bù (Backorder) gắn với một Job Card xưởng khi thiếu hàng
 * POST /api/v1/parts/job-cards/{jobCardId}/backorders
 */
export async function createJobCardBackorder(
  jobCardId: string,
  dto: PartBackorderCreateRequestDTO,
): Promise<PartBackorderResponseDTO> {
  return request<PartBackorderResponseDTO>(`/job-cards/${jobCardId}/backorders`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 20. Tra cứu danh sách các đơn đặt hàng bù gắn với một Job Card cụ thể
 * GET /api/v1/parts/job-cards/{jobCardId}/backorders
 */
export async function fetchJobCardBackorders(jobCardId: string): Promise<PartBackorderResponseDTO[]> {
  return request<PartBackorderResponseDTO[]>(`/job-cards/${jobCardId}/backorders`, {
    method: 'GET',
  });
}

/**
 * 21. Tra cứu toàn bộ danh sách đơn đặt hàng bù Backorder
 * GET /api/v1/parts/backorders
 */
export async function fetchAllBackorders(
  status?: PartPurchaseOrderStatus,
): Promise<PartBackorderResponseDTO[]> {
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  const qStr = query.toString();
  return request<PartBackorderResponseDTO[]>(`/backorders${qStr ? `?${qStr}` : ''}`, {
    method: 'GET',
  });
}

/**
 * 22. Tra cứu chi tiết một đơn đặt hàng bù theo mã PO ID
 * GET /api/v1/parts/backorders/{poId}
 */
export async function fetchBackorderById(poId: string): Promise<PartBackorderResponseDTO> {
  return request<PartBackorderResponseDTO>(`/backorders/${poId}`, { method: 'GET' });
}

/**
 * 23. Nhận hàng từ đơn đặt hàng bù (Backorder) từ hãng về kho (Partial/Full Receive)
 * POST /api/v1/parts/backorders/{poId}/receive
 */
export async function receiveBackorder(
  poId: string,
  dto: PartBackorderReceiveRequestDTO,
): Promise<PartBackorderReceiveResponseDTO> {
  return request<PartBackorderReceiveResponseDTO>(`/backorders/${poId}/receive`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

// ============================================================================
// 7. OEM Purchase Orders (Đơn đặt mua hàng nhà máy OEM bổ sung kho đại lý)
// ============================================================================

/**
 * 24. Tạo đơn mua hàng phụ tùng chính hãng từ nhà máy OEM bổ sung kho đại lý
 * POST /api/v1/parts/purchase-orders
 */
export async function createPurchaseOrder(
  dto: PartPurchaseOrderCreateRequestDTO,
): Promise<PartPurchaseOrderResponseDTO> {
  return request<PartPurchaseOrderResponseDTO>('/purchase-orders', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 25. Tra cứu danh sách đơn mua hàng OEM bổ sung kho (phân trang, lọc theo trạng thái)
 * GET /api/v1/parts/purchase-orders
 */
export async function fetchPurchaseOrders(
  params: PartPurchaseOrderQueryParams = {},
): Promise<PartsPageResponse<PartPurchaseOrderResponseDTO>> {
  const { status, page = 0, size = 20, sort = 'createdAt,desc' } = params;

  const query = new URLSearchParams();
  if (status) query.set('status', status);
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  const raw = await request<
    PartsPageResponse<PartPurchaseOrderResponseDTO> & { number?: number }
  >(`/purchase-orders?${query.toString()}`, { method: 'GET' });

  return {
    ...raw,
    page: raw.page ?? raw.number ?? 0,
  };
}

/**
 * 26. Tra cứu chi tiết một đơn mua hàng OEM bổ sung kho theo poId
 * GET /api/v1/parts/purchase-orders/{poId}
 */
export async function fetchPurchaseOrderById(poId: string): Promise<PartPurchaseOrderResponseDTO> {
  return request<PartPurchaseOrderResponseDTO>(`/purchase-orders/${poId}`, { method: 'GET' });
}

/**
 * 27. Nhận hàng từ nhà máy OEM về kho đại lý 3S (Partial / Full Receive)
 * POST /api/v1/parts/purchase-orders/{poId}/receive
 */
export async function receivePurchaseOrder(
  poId: string,
  dto: PartPurchaseOrderReceiveRequestDTO,
): Promise<PartPurchaseOrderReceiveResponseDTO> {
  return request<PartPurchaseOrderReceiveResponseDTO>(`/purchase-orders/${poId}/receive`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

// ============================================================================
// 8. Part Substitutes (Mã phụ tùng thay thế)
// ============================================================================

/**
 * 28. Thiết lập mã thay thế cho phụ tùng (hỗ trợ tùy chọn 2 chiều)
 * POST /api/v1/parts/{partId}/substitutes
 */
export async function createPartSubstitute(
  partId: string,
  dto: PartSubstituteCreateRequestDTO,
): Promise<PartSubstituteResponseDTO> {
  return request<PartSubstituteResponseDTO>(`/${partId}/substitutes`, {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 29. Lấy danh sách mã thay thế trực tiếp theo UUID phụ tùng (kèm thông tin tồn kho thực tế)
 * GET /api/v1/parts/{partId}/substitutes
 */
export async function fetchSubstitutesByPartId(
  partId: string,
  inStockOnly = false,
): Promise<PartSubstituteItemResponseDTO[]> {
  const query = inStockOnly ? '?inStockOnly=true' : '';
  return request<PartSubstituteItemResponseDTO[]>(`/${partId}/substitutes${query}`, {
    method: 'GET',
  });
}

/**
 * 30. Lấy danh sách mã thay thế theo SKU phụ tùng (partNumber)
 * GET /api/v1/parts/code/{partNumber}/substitutes
 */
export async function fetchSubstitutesByPartNumber(
  partNumber: string,
  inStockOnly = false,
): Promise<PartSubstituteItemResponseDTO[]> {
  const query = inStockOnly ? '?inStockOnly=true' : '';
  return request<PartSubstituteItemResponseDTO[]>(
    `/code/${encodeURIComponent(partNumber)}/substitutes${query}`,
    { method: 'GET' },
  );
}

/**
 * 31. Cập nhật ghi chú (notes) của quan hệ thay thế
 * PUT /api/v1/parts/{partId}/substitutes/{substitutePartId}
 */
export async function updateSubstituteNotes(
  partId: string,
  substitutePartId: string,
  dto: PartSubstituteUpdateRequestDTO,
): Promise<PartSubstituteResponseDTO> {
  return request<PartSubstituteResponseDTO>(`/${partId}/substitutes/${substitutePartId}`, {
    method: 'PUT',
    body: JSON.stringify(dto),
  });
}

/**
 * 32. Xóa quan hệ thay thế (không xóa bản ghi phụ tùng trong danh mục)
 * DELETE /api/v1/parts/{partId}/substitutes/{substitutePartId}
 */
export async function deleteSubstitute(
  partId: string,
  substitutePartId: string,
  bidirectional = false,
): Promise<void> {
  const query = bidirectional ? '?bidirectional=true' : '';
  return request<void>(`/${partId}/substitutes/${substitutePartId}${query}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// 9. POS Counter Sales (Bán phụ tùng tại quầy)
// ============================================================================

/**
 * 33. Xem trước (Preview) giỏ hàng POS: kiểm tra tồn khả dụng, tính giá niêm yết và tổng tiền tạm tính
 * POST /api/v1/parts/counter-sales/preview
 */
export async function previewCounterSale(
  dto: CounterSalePreviewRequestDTO,
): Promise<CounterSalePreviewResponseDTO> {
  return request<CounterSalePreviewResponseDTO>('/counter-sales/preview', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 34. Tạo mới và xác nhận xuất kho phiếu bán lẻ phụ tùng tại quầy (POS Counter Sale)
 * POST /api/v1/parts/counter-sales
 */
export async function createCounterSale(
  dto: CreateCounterSaleRequestDTO,
): Promise<CounterSaleResponseDTO> {
  return request<CounterSaleResponseDTO>('/counter-sales', {
    method: 'POST',
    body: JSON.stringify(dto),
  });
}

/**
 * 35. Tra cứu chi tiết phiếu bán lẻ theo saleId
 * GET /api/v1/parts/counter-sales/{saleId}
 */
export async function fetchCounterSaleById(saleId: string): Promise<CounterSaleResponseDTO> {
  return request<CounterSaleResponseDTO>(`/counter-sales/${saleId}`, {
    method: 'GET',
  });
}

/**
 * 36. Tra cứu và phân trang danh sách lịch sử bán lẻ phụ tùng tại quầy
 * GET /api/v1/parts/counter-sales
 */
export async function fetchCounterSales(
  params: CounterSaleQueryParams = {},
): Promise<PartsPageResponse<CounterSaleSummaryResponseDTO>> {
  const {
    page = 0,
    size = 20,
    sort,
    sortBy = 'createdAt',
    sortDirection = 'DESC',
    search,
    warehouseStaffId,
    customerId,
  } = params;

  const query = new URLSearchParams();
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) {
    query.set('sort', sort);
  } else {
    query.set('sortBy', sortBy);
    query.set('sortDirection', sortDirection);
  }
  if (search) query.set('search', search);
  if (warehouseStaffId) query.set('warehouseStaffId', warehouseStaffId);
  if (customerId) query.set('customerId', customerId);

  return request<PartsPageResponse<CounterSaleSummaryResponseDTO>>(
    `/counter-sales?${query.toString()}`,
    { method: 'GET' },
  );
}

// ============================================================================
// 8. Lịch hẹn lắp đặt & đơn đặt phụ tùng của khách hàng
// ============================================================================

export type StaffCustomerPartOrderType = 'SERVICE' | 'PICKUP';
export type StaffCustomerPartOrderStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface StaffCustomerPartOrderDTO {
  orderId: string;
  orderNumber: string;
  customerId: string;
  partId: string;
  partNumber: string;
  partName: string;
  unitPrice: number;
  quantity: number;
  totalAmount: number;
  orderType: StaffCustomerPartOrderType;
  contactName: string;
  contactPhone: string;
  vehicleInfo: string;
  appointmentDate?: string | null;
  notes?: string | null;
  status: StaffCustomerPartOrderStatus;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffCustomerPartOrderQueryParams {
  status?: StaffCustomerPartOrderStatus | '';
  orderType?: StaffCustomerPartOrderType | '';
  keyword?: string;
}

function buildAuthHeaders(accessToken?: string): Record<string, string> {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export async function fetchCustomerPartOrders(
  params: StaffCustomerPartOrderQueryParams = {},
  accessToken?: string,
): Promise<StaffCustomerPartOrderDTO[]> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.orderType) query.set('orderType', params.orderType);
  if (params.keyword?.trim()) query.set('keyword', params.keyword.trim());
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<StaffCustomerPartOrderDTO[]>(`/customer-orders${suffix}`, {
    method: 'GET',
    headers: buildAuthHeaders(accessToken),
  });
}

export async function confirmCustomerPartOrder(
  orderId: string,
  accessToken?: string,
): Promise<StaffCustomerPartOrderDTO> {
  return request<StaffCustomerPartOrderDTO>(
    `/customer-orders/${encodeURIComponent(orderId)}/confirm`,
    {
      method: 'PATCH',
      headers: buildAuthHeaders(accessToken),
    },
  );
}

export async function completeCustomerPartOrder(
  orderId: string,
  accessToken?: string,
): Promise<StaffCustomerPartOrderDTO> {
  return request<StaffCustomerPartOrderDTO>(
    `/customer-orders/${encodeURIComponent(orderId)}/complete`,
    {
      method: 'PATCH',
      headers: buildAuthHeaders(accessToken),
    },
  );
}

export async function staffCancelCustomerPartOrder(
  orderId: string,
  cancelReason?: string,
  accessToken?: string,
): Promise<StaffCustomerPartOrderDTO> {
  return request<StaffCustomerPartOrderDTO>(
    `/customer-orders/${encodeURIComponent(orderId)}/staff-cancel`,
    {
      method: 'PATCH',
      headers: buildAuthHeaders(accessToken),
      body: JSON.stringify(cancelReason?.trim() ? { cancelReason: cancelReason.trim() } : {}),
    },
  );
}
