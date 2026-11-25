import { z } from 'zod';

export const backorderSchema = z.object({
  partId: z.string().min(1, 'Mã ID phụ tùng không được để trống'),
  quantityOrdered: z.number().int().positive('Số lượng đặt phải là số nguyên dương'),
});

export const createPartSchema = z.object({
  partNumber: z.string().trim().min(1, 'Mã SKU phụ tùng không được để trống').max(64),
  partName: z.string().trim().min(1, 'Tên phụ tùng không được để trống').max(255),
  unit: z.string().trim().min(1, 'Đơn vị tính không được để trống').max(32),
  unitCost: z.number().min(0, 'Giá vốn không được âm'),
  retailPrice: z.number().min(0, 'Giá bán lẻ không được âm'),
  warrantyMonths: z.number().int().min(0, 'Bảo hành tối thiểu 0 tháng').optional(),
  minSafetyStock: z.number().int().min(0, 'Tồn an toàn tối thiểu là 0').optional(),
  warehouseLocation: z.string().trim().max(64).optional(),
  initialQuantity: z.number().int().min(0, 'Số lượng khởi tạo không được âm').optional(),
});

export const updatePartSchema = z.object({
  partName: z.string().trim().min(1, 'Tên phụ tùng không được để trống').max(255).optional(),
  unit: z.string().trim().min(1, 'Đơn vị tính không được để trống').max(32).optional(),
  unitCost: z.number().min(0, 'Giá vốn không được âm').optional(),
  retailPrice: z.number().min(0, 'Giá bán lẻ không được âm').optional(),
  warrantyMonths: z.number().int().min(0).optional(),
  minSafetyStock: z.number().int().min(0).optional(),
  warehouseLocation: z.string().trim().max(64).optional(),
  status: z.enum(['ACTIVE', 'DISCONTINUED']).optional(),
});

export const stockInboundSchema = z.object({
  quantity: z.number().int().positive('Số lượng nhập kho phải lớn hơn 0'),
  unitCost: z.number().min(0, 'Đơn giá vốn đợt nhập không được âm'),
  warehouseLocation: z.string().trim().max(64).optional(),
  referenceNumber: z.string().trim().max(64).optional(),
  notes: z.string().trim().max(255).optional(),
  performedBy: z.string().uuid().optional(),
});

export const partReservationItemSchema = z.object({
  partNumber: z.string().trim().min(1, 'Mã phụ tùng không được để trống'),
  quantity: z.number().int().positive('Số lượng giữ chỗ phải lớn hơn 0'),
});

export const partReservationSchema = z.object({
  quotationId: z.string().uuid('ID báo giá không đúng định dạng UUID'),
  quotationVersion: z.number().int().min(1, 'Phiên bản báo giá phải lớn hơn hoặc bằng 1'),
  items: z.array(partReservationItemSchema).min(1, 'Danh sách phụ tùng giữ chỗ không được để trống'),
  notes: z.string().trim().max(255).optional(),
});

export const partOutboundIssueItemSchema = z.object({
  partNumber: z.string().trim().min(1, 'Mã phụ tùng không được để trống'),
  quantity: z.number().int().positive('Số lượng xuất kho phải lớn hơn 0'),
});

export const partOutboundIssueSchema = z.object({
  quotationId: z.string().uuid('ID báo giá không đúng định dạng UUID'),
  quotationVersion: z.number().int().min(1, 'Phiên bản báo giá phải >= 1'),
  requestId: z.string().uuid('RequestId phải là UUID hợp lệ'),
  items: z.array(partOutboundIssueItemSchema).min(1, 'Danh sách xuất kho không được để trống'),
  notes: z.string().trim().max(255).optional(),
  performedBy: z.string().uuid().optional(),
});

export const partPurchaseOrderItemSchema = z.object({
  partNumber: z.string().trim().min(1, 'Mã phụ tùng không được để trống'),
  quantity: z.number().int().positive('Số lượng đặt hàng phải lớn hơn 0'),
});

export const partPurchaseOrderCreateSchema = z.object({
  requestId: z.string().uuid().optional(),
  expectedDeliveryDate: z.string().optional(),
  notes: z.string().trim().max(255).optional(),
  createdBy: z.string().uuid().optional(),
  items: z.array(partPurchaseOrderItemSchema).min(1, 'Danh sách phụ tùng không được để trống'),
});

export const partPurchaseOrderReceiveItemSchema = z.object({
  poItemId: z.number().int().optional(),
  partId: z.string().uuid().optional(),
  partNumber: z.string().trim().optional(),
  quantity: z.number().int().positive('Số lượng nhận phải lớn hơn 0'),
  unitCost: z.number().min(0, 'Đơn giá vốn đợt nhận không được âm'),
  warehouseLocation: z.string().trim().max(64).optional(),
});

export const partPurchaseOrderReceiveSchema = z.object({
  requestId: z.string().uuid().optional(),
  referenceNumber: z.string().trim().max(64).optional(),
  performedBy: z.string().uuid().optional(),
  notes: z.string().trim().max(255).optional(),
  items: z.array(partPurchaseOrderReceiveItemSchema).min(1, 'Danh sách nhận hàng không được để trống'),
});

export const partSubstituteCreateSchema = z.object({
  substitutePartId: z.string().uuid('ID phụ tùng thay thế phải là UUID hợp lệ'),
  notes: z.string().trim().max(128, 'Ghi chú không được vượt quá 128 ký tự').optional(),
  bidirectional: z.boolean().optional(),
});

export const partSubstituteUpdateSchema = z.object({
  notes: z.string().trim().max(128, 'Ghi chú không được vượt quá 128 ký tự').optional(),
});

export const counterSaleItemSchema = z.object({
  partId: z.string().uuid('partId phải là UUID hợp lệ'),
  quantity: z.number().int().positive('Số lượng bán tối thiểu là 1'),
  expectedUnitPrice: z.number().min(0).optional(),
  unitPrice: z.number().min(0).optional(),
});

export const counterSalePreviewSchema = z.object({
  items: z.array(counterSaleItemSchema).min(1, 'Danh sách giỏ hàng không được để trống'),
});

export const createCounterSaleSchema = z.object({
  requestId: z.string().trim().optional(),
  customerId: z.string().uuid().optional(),
  warehouseStaffId: z.string().uuid('Mã nhân viên bán hàng phải là UUID hợp lệ'),
  items: z.array(counterSaleItemSchema).min(1, 'Danh sách phụ tùng không được để trống'),
});
