/** Dữ liệu trình diễn cho khu vực tài khoản khách hàng (thay bằng API khi backend sẵn sàng). */

export interface CustomerProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  memberSince: string;
}

export const demoCustomer: CustomerProfile = {
  id: 'cus-0001',
  fullName: 'Nguyễn Minh Anh',
  phone: '0909 123 456',
  email: 'minhanh.nguyen@example.com',
  memberSince: '2025-03-12',
};

export interface CustomerVehicle {
  vin: string;
  plate: string;
  model: string;
  variant: string;
  modelCode: string;
  color: string;
  year: number;
  deliveredAt: string;
  mileage: number;
  nextServiceKm: number;
  warranty: {
    activatedAt: string;
    expiresAt: string;
    kmLimit: number;
    coverage: string[];
  };
}

export const demoVehicle: CustomerVehicle = {
  vin: 'MK2026VN0001234',
  plate: '60A-123.45',
  model: 'Toyota Camry',
  variant: '2.0Q',
  modelCode: 'camry',
  color: 'Trắng ngọc trai',
  year: 2025,
  deliveredAt: '2025-03-12',
  mileage: 18_420,
  nextServiceKm: 20_000,
  warranty: {
    activatedAt: '2025-03-12',
    expiresAt: '2028-03-12',
    kmLimit: 100_000,
    coverage: [
      'Bảo hành 3 năm hoặc 100.000 km',
      'Bảo hành hệ thống hybrid 5 năm',
      'Hỗ trợ cứu hộ 24/7 trong 3 năm',
    ],
  },
};

export type JobCardStageKey =
  | 'INTAKE'
  | 'QUOTED'
  | 'CUSTOMER_APPROVED'
  | 'IN_PROGRESS'
  | 'QC_PENDING'
  | 'QC_PASSED'
  | 'PAYMENT_PENDING'
  | 'COMPLETED'
  | 'CLOSED';

export type JobCardStatus =
  | JobCardStageKey
  | 'INSPECTING'
  | 'WAITING_PARTS'
  | 'INSPECTION_COMPLETED'
  | 'CANCELLED';

export interface JobCardStage {
  key: JobCardStageKey;
  label: string;
  description: string;
  at?: string;
}

export type JobTaskStatus = 'PENDING' | 'DISPATCHED' | 'IN_PROGRESS' | 'PAUSED' | 'FINISHED' | 'CANCELLED';

export type JobTaskApprovalStatus =
  | 'NOT_REQUIRED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED';

export interface JobTask {
  id: string;
  name: string;
  status: JobTaskStatus;
  bay?: string;
  technician?: string;
  hours: number;
  /** Hạng mục cần khách duyệt/từ chối trước khi xưởng thực hiện. */
  approvalStatus?: JobTaskApprovalStatus | string | null;
  notes?: string | null;
}

export interface JobCard {
  /** ID phiếu sửa chữa trên workshop-service (dùng cho thao tác duyệt hạng mục). */
  id: string;
  number: string;
  vin: string;
  plate: string;
  model: string;
  status: JobCardStatus;
  currentStage: JobCardStageKey;
  updatedAt: string;
  eta?: string;
  advisor: { name: string; phone?: string };
  bay: string;
  mileage?: number;
  symptoms: string;
  stages: JobCardStage[];
  tasks: JobTask[];
  quote: {
    id: string;
    labor: number;
    parts: number;
    tax: number;
    total: number;
    approved: boolean;
    approvedAt?: string;
    status?: string;
    /** Chỉ báo giá đã gửi khách mới được phép duyệt/từ chối. */
    canApprove?: boolean;
  };
  /** Có báo giá từ workshop-service hay chưa. */
  hasQuote?: boolean;
  quoteStatus?: string;
  /** Lịch sử các vòng báo giá (bản gốc + phát sinh/điều chỉnh), sắp theo phiên bản. */
  quoteHistory?: Array<{
    version: number;
    status: string;
    labor: number;
    parts: number;
    tax: number;
    total: number;
    approvedAt?: string;
  }>;
  cancelledReason?: string;
  /** Nguồn dữ liệu: API thật hay dữ liệu demo. */
  source?: 'api' | 'demo';
}

export interface VehicleLookupResult {
  found: boolean;
  query: string;
  /** Tra cứu công khai chỉ trả về chiến dịch triệu hồi, không trả hồ sơ chủ xe. */
  recalls: RecallItem[];
  source?: 'api' | 'demo';
}

export const demoJobCard: JobCard = {
  id: 'demo-job-card',
  number: 'JC-2026-0842',
  vin: 'MK2026VN0001234',
  plate: '60A-123.45',
  model: 'Toyota Camry 2.0Q',
  status: 'IN_PROGRESS',
  currentStage: 'IN_PROGRESS',
  updatedAt: '2026-11-09T11:42:00+07:00',
  eta: '2026-11-09T15:30:00+07:00',
  advisor: { name: 'Nguyễn Minh Tuấn', phone: '0912 345 678' },
  bay: 'BAY-07',
  mileage: 18_420,
  symptoms: 'Tiếng kêu nhẹ khi phanh ở tốc độ thấp, vô lăng rung khi vào cua gấp.',
  stages: [
    { key: 'INTAKE', label: 'Tiếp nhận xe', description: 'Ghi nhận hiện trạng, số km và hình ảnh', at: '2026-11-09T08:05:00+07:00' },
    { key: 'QUOTED', label: 'Lập báo giá', description: 'Cố vấn dịch vụ gửi báo giá chi tiết', at: '2026-11-09T08:32:00+07:00' },
    {
      key: 'CUSTOMER_APPROVED',
      label: 'Khách duyệt báo giá',
      description: 'Bạn đã phê duyệt hạng mục sửa chữa',
      at: '2026-11-09T08:48:00+07:00',
    },
    { key: 'IN_PROGRESS', label: 'Đang sửa chữa', description: 'Kỹ thuật viên đang thực hiện tại khoang', at: '2026-11-09T09:05:00+07:00' },
    { key: 'QC_PENDING', label: 'Chờ nghiệm thu', description: 'Quản đốc kiểm tra chất lượng hai lớp' },
    { key: 'QC_PASSED', label: 'Đạt QC', description: 'Xe đạt tiêu chuẩn trước khi thanh toán' },
    { key: 'PAYMENT_PENDING', label: 'Chờ thanh toán', description: 'Quyết toán tại quầy thu ngân' },
    { key: 'COMPLETED', label: 'Hoàn tất', description: 'Bàn giao xe và cập nhật sổ bảo hành' },
    { key: 'CLOSED', label: 'Đóng hồ sơ', description: 'Hồ sơ dịch vụ được lưu theo số VIN' },
  ],
  tasks: [
    { id: 't1', name: 'Kiểm tra và thay má phanh trước', status: 'IN_PROGRESS', bay: 'BAY-07', technician: 'Trần Văn Lâm', hours: 2 },
    { id: 't2', name: 'Cân bằng động bánh trước', status: 'FINISHED', bay: 'BAY-07', technician: 'Trần Văn Lâm', hours: 1 },
    { id: 't3', name: 'Thay dầu động cơ & lọc dầu', status: 'FINISHED', bay: 'BAY-07', technician: 'Nguyễn Hữu Phúc', hours: 0.5 },
    { id: 't4', name: 'Kiểm tra hệ thống treo', status: 'PENDING', bay: 'BAY-07', technician: 'Nguyễn Hữu Phúc', hours: 1 },
  ],
  quote: {
    id: 'SQ-2026-0842',
    labor: 1_250_000,
    parts: 2_480_000,
    tax: 373_000,
    total: 4_103_000,
    approved: true,
    approvedAt: '2026-11-09T08:48:00+07:00',
    status: 'APPROVED',
    canApprove: false,
  },
  hasQuote: true,
  quoteStatus: 'APPROVED',
  source: 'demo',
};

export interface ServiceHistoryItem {
  id: string;
  date: string;
  km?: number;
  title: string;
  type: 'Bảo dưỡng' | 'Sửa chữa' | 'Bảo hành';
  dealer: string;
  cost: number;
}

export const serviceHistory: ServiceHistoryItem[] = [
  { id: 'sh1', date: '2026-09-18', km: 15_800, title: 'Bảo dưỡng mốc 15.000 km', type: 'Bảo dưỡng', dealer: 'Mekong Auto Biên Hòa', cost: 1_390_000 },
  { id: 'sh2', date: '2026-04-02', km: 9_900, title: 'Bảo dưỡng mốc 10.000 km', type: 'Bảo dưỡng', dealer: 'Mekong Auto Biên Hòa', cost: 1_390_000 },
  { id: 'sh3', date: '2025-11-21', km: 4_950, title: 'Bảo dưỡng mốc 5.000 km', type: 'Bảo dưỡng', dealer: 'Mekong Auto Biên Hòa', cost: 890_000 },
  { id: 'sh4', date: '2025-07-09', km: 2_100, title: 'Cân chỉnh thước lái (bảo hành)', type: 'Bảo hành', dealer: 'Mekong Auto Biên Hòa', cost: 0 },
];

export interface RecallItem {
  id: string;
  campaign: string;
  description: string;
  requiredPart: string;
  laborHours: number;
  status: 'CẦN XỬ LÝ' | 'ĐÃ XỬ LÝ';
  issuedAt: string;
  /** Cách khắc phục do hãng quy định cho chiến dịch (xem lib/remedy.ts). */
  remedyType?: string;
}

export const recalls: RecallItem[] = [
  {
    id: 'rc1',
    campaign: 'RC-2026-TAKATA-01',
    description: 'Thay thế cụm bơm khí túi khí phía người lái',
    requiredPart: 'AIRBAG-MODULE-01',
    laborHours: 1.5,
    status: 'CẦN XỬ LÝ',
    issuedAt: '2026-10-28',
  },
];

export interface ReviewItem {
  id: string;
  author: string;
  vehicle: string;
  rating: number;
  date: string;
  service: string;
  content: string;
}

export const reviews: ReviewItem[] = [
  {
    id: 'rv1',
    author: 'Trần Quốc Huy',
    vehicle: 'Camry 2.5HV',
    rating: 5,
    date: '2026-10-30',
    service: 'Bảo dưỡng định kỳ',
    content:
      'Đặt lịch online, đến là có khoang ngay. Theo dõi được tiến độ nên không phải ngồi chờ mòn mỏi như trước.',
  },
  {
    id: 'rv2',
    author: 'Nguyễn Thu Hà',
    vehicle: 'Corolla Cross 1.8V',
    rating: 5,
    date: '2026-10-12',
    service: 'Sửa chữa chung',
    content: 'Báo giá rõ từng hạng mục, không phát sinh. Nhân viên giải thích kỹ nên mình yên tâm duyệt.',
  },
  {
    id: 'rv3',
    author: 'Phạm Văn Dũng',
    vehicle: 'Hilux 4x4',
    rating: 4,
    date: '2026-09-27',
    service: 'Bảo dưỡng định kỳ',
    content: 'Xe tải chạy công trường, đặt lịch nhanh hơn trước rất nhiều. Mong sớm có thêm nhắc bảo hiểm.',
  },
  {
    id: 'rv4',
    author: 'Lê Hoàng Nam',
    vehicle: 'Camry 2.0Q',
    rating: 5,
    date: '2026-09-05',
    service: 'Đồng sơn',
    content: 'Màu sơn chuẩn, giao xe đúng hẹn. Có ảnh hiện trạng trước và sau nên rất minh bạch.',
  },
];

export const ratingBreakdown = [
  { label: 'Chất lượng kỹ thuật', score: 4.9 },
  { label: 'Tư vấn & giải thích', score: 4.8 },
  { label: 'Thời gian chờ', score: 4.7 },
  { label: 'Cơ sở vật chất', score: 4.9 },
];

export const ratingDistribution = [
  { stars: 5, count: 812 },
  { stars: 4, count: 121 },
  { stars: 3, count: 34 },
  { stars: 2, count: 9 },
  { stars: 1, count: 5 },
];
