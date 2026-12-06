import type {
  Activity,
  Backorder,
  Bay,
  JobCard,
  JobStatus,
  Lead,
  Part,
  Payment,
  Quote,
  Requisition,
  StaffMember,
  TestDrive,
  Vehicle,
  VinHold,
} from './types';

const now = new Date();
const iso = (minutesFromNow: number) => new Date(now.getTime() + minutesFromNow * 60000).toISOString();

/* ------------------------------------------------------------------ nhân sự */

export const staff: StaffMember[] = [
  { id: 'u1', name: 'Nguyễn Minh Anh', role: 'CAR_SALES_STAFF', roleLabel: 'Tư vấn bán xe', branch: 'Biên Hòa' },
  { id: 'u2', name: 'Trần Quốc Bảo', role: 'SALES_MANAGER', roleLabel: 'Trưởng phòng kinh doanh', branch: 'Biên Hòa' },
  { id: 'u3', name: 'Lê Thu Hà', role: 'SERVICE_ADVISOR', roleLabel: 'Cố vấn dịch vụ', branch: 'Biên Hòa' },
  { id: 'u4', name: 'Phạm Văn Dũng', role: 'FOREMAN_QC', roleLabel: 'Quản đốc xưởng · QC', branch: 'Biên Hòa' },
  { id: 'u5', name: 'Trần Tuấn Vũ', role: 'TECHNICIAN', roleLabel: 'Kỹ thuật viên', branch: 'Biên Hòa' },
  { id: 'u6', name: 'Đặng Thị Mai', role: 'WAREHOUSE_STAFF', roleLabel: 'Thủ kho phụ tùng', branch: 'Biên Hòa' },
  { id: 'u7', name: 'Bùi Xuân Trường', role: 'VEHICLE_WAREHOUSE', roleLabel: 'Thủ kho xe · PDI', branch: 'Biên Hòa' },
  { id: 'u8', name: 'Nguyễn Thu Hà', role: 'FINANCE_CASHIER', roleLabel: 'Kế toán · Thu quỹ', branch: 'Biên Hòa' },
  { id: 'u9', name: 'Trần Quốc Đạt', role: 'GENERAL_MANAGER', roleLabel: 'Giám đốc đại lý', branch: 'Biên Hòa' },
];

/* -------------------------------------------------------------------- parts */

export const parts: Part[] = [
  { sku: '04152-YZZA1', name: 'Lọc dầu động cơ', unit: 'Cái', price: 185000, stock: 12, min: 40, bin: 'A1-03' },
  { sku: '04465-0K290', name: 'Má phanh trước', unit: 'Bộ', price: 1250000, stock: 6, min: 24, bin: 'B2-11' },
  { sku: '90919-01253', name: 'Bugie iridium', unit: 'Cái', price: 320000, stock: 18, min: 32, bin: 'A4-07' },
  { sku: '08886-81210', name: 'Dầu hộp số CVT', unit: 'Lít', price: 285000, stock: 9, min: 16, bin: 'C1-02' },
  { sku: '17801-0P050', name: 'Lọc gió động cơ', unit: 'Cái', price: 420000, stock: 64, min: 20, bin: 'A2-05' },
  { sku: '08880-10808', name: 'Dầu máy 0W-20', unit: 'Lít', price: 210000, stock: 120, min: 60, bin: 'C2-01' },
  { sku: '85222-0K040', name: 'Gạt mưa trước', unit: 'Bộ', price: 690000, stock: 28, min: 12, bin: 'D1-09' },
  { sku: '28800-0L120', name: 'Ắc quy 80D26L', unit: 'Cái', price: 2450000, stock: 14, min: 8, bin: 'E1-02' },
  { sku: '42611-0K270', name: 'Lốp 225/60R18', unit: 'Cái', price: 3150000, stock: 22, min: 10, bin: 'E2-04' },
  { sku: '08889-80072', name: 'Nước làm mát', unit: 'Lít', price: 165000, stock: 45, min: 20, bin: 'C3-06' },
  { sku: '48530-0K190', name: 'Giảm xóc sau', unit: 'Cái', price: 2890000, stock: 7, min: 10, bin: 'B3-08' },
  { sku: '87139-0K070', name: 'Lọc điều hoà', unit: 'Cái', price: 350000, stock: 55, min: 24, bin: 'A3-12' },
];

/* -------------------------------------------------------------------- leads */

const LEAD_SEED: Array<[string, string, string, Lead['temperature'], number, string, Lead['stage'], Lead['source']]> = [
  ['Trần Minh Khoa', '0903 112 445', 'Camry HEV Premium', 'HOT', 92, 'Nguyễn Minh Anh', 'NEGOTIATING', 'Website'],
  ['Lê Thu Trang', '0918 220 119', 'Corolla Cross 1.8HEV', 'HOT', 87, 'Nguyễn Minh Anh', 'TEST_DRIVE', 'Facebook'],
  ['Phạm Đức Anh', '0977 441 902', 'Hilux Trailhunter', 'HOT', 81, 'Trần Quốc Bảo', 'CONTACTED', 'Showroom'],
  ['Nguyễn Bảo Châu', '0932 876 001', 'Camry 2.0Q', 'WARM', 76, 'Nguyễn Minh Anh', 'WON', 'Zalo'],
  ['Võ Hoàng Nam', '0909 334 778', 'Corolla Cross 1.8V', 'WARM', 71, 'Nguyễn Minh Anh', 'CONTACTED', 'Website'],
  ['Đặng Thuỳ Dương', '0945 667 210', 'Camry 2.5HV', 'WARM', 68, 'Trần Quốc Bảo', 'NEW', 'Giới thiệu'],
  ['Bùi Quốc Huy', '0912 558 334', 'Hilux 2.8 Pro', 'COLD', 54, 'Nguyễn Minh Anh', 'CONTACTED', 'Facebook'],
  ['Ngô Thanh Tùng', '0988 771 226', 'Corolla Cross 1.8HEV', 'COLD', 47, 'Trần Quốc Bảo', 'NEW', 'Website'],
  ['Hoàng Mỹ Linh', '0938 114 552', 'Camry 2.0Q', 'WARM', 73, 'Nguyễn Minh Anh', 'TEST_DRIVE', 'Showroom'],
  ['Đỗ Văn Phúc', '0967 339 118', 'Hilux Adventure', 'COLD', 41, 'Trần Quốc Bảo', 'LOST', 'Zalo'],
  ['Trịnh Khánh An', '0901 445 667', 'Corolla Cross 1.8V', 'HOT', 84, 'Nguyễn Minh Anh', 'NEW', 'Website'],
  ['Lý Gia Bảo', '0939 220 887', 'Camry HEV Luxury', 'WARM', 66, 'Trần Quốc Bảo', 'CONTACTED', 'Giới thiệu'],
];

export const leads: Lead[] = LEAD_SEED.map((seed, index) => ({
  id: `L-${1201 + index}`,
  name: seed[0],
  phone: seed[1],
  interest: seed[2],
  temperature: seed[3],
  score: seed[4],
  owner: seed[5],
  stage: seed[6],
  source: seed[7],
  updatedAt: iso(-(12 + index * 37)),
  note:
    index === 0
      ? 'Khách đã xem xe 2 lần, cần báo giá lăn bánh trước 12h.'
      : index === 1
        ? 'Đã lái thử, chờ quyết định của chồng.'
        : undefined,
}));

/* --------------------------------------------------------------- test drive */

export const testDrives: TestDrive[] = [
  { id: 'TD-4021', customer: 'Lê Thu Trang', phone: '0918 220 119', model: 'Corolla Cross 1.8HEV', date: iso(180), time: '10:30', status: 'CONFIRMED', advisor: 'Nguyễn Minh Anh' },
  { id: 'TD-4022', customer: 'Hoàng Mỹ Linh', phone: '0938 114 552', model: 'Camry 2.0Q', date: iso(300), time: '14:00', status: 'CONFIRMED', advisor: 'Nguyễn Minh Anh' },
  { id: 'TD-4023', customer: 'Trịnh Khánh An', phone: '0901 445 667', model: 'Corolla Cross 1.8V', date: iso(1500), time: '09:00', status: 'PENDING', advisor: 'Trần Quốc Bảo' },
  { id: 'TD-4018', customer: 'Đặng Thuỳ Dương', phone: '0945 667 210', model: 'Camry 2.5HV', date: iso(-1440), time: '15:30', status: 'DONE', advisor: 'Nguyễn Minh Anh' },
  { id: 'TD-4019', customer: 'Bùi Quốc Huy', phone: '0912 558 334', model: 'Hilux 2.8 Pro', date: iso(-2880), time: '08:30', status: 'DONE', advisor: 'Trần Quốc Bảo' },
  { id: 'TD-4020', customer: 'Ngô Thanh Tùng', phone: '0988 771 226', model: 'Corolla Cross 1.8HEV', date: iso(-4320), time: '16:00', status: 'CANCELLED', advisor: 'Nguyễn Minh Anh' },
];

/* ------------------------------------------------------------------ quotes */

export const quotes: Quote[] = [
  { id: 'Q-8801', customer: 'Trần Minh Khoa', model: 'Camry', version: 'HEV Premium 2026', price: 1585000000, discount: 45000000, total: 1540000000, status: 'SENT', createdAt: iso(-240), owner: 'Nguyễn Minh Anh' },
  { id: 'Q-8802', customer: 'Lê Thu Trang', model: 'Corolla Cross', version: '1.8HEV 2026', price: 1005000000, discount: 20000000, total: 985000000, status: 'DRAFT', createdAt: iso(-90), owner: 'Nguyễn Minh Anh' },
  { id: 'Q-8803', customer: 'Nguyễn Bảo Châu', model: 'Camry', version: '2.0Q 2025', price: 1105000000, discount: 35000000, total: 1070000000, status: 'APPROVED', createdAt: iso(-1440), owner: 'Nguyễn Minh Anh' },
  { id: 'Q-8804', customer: 'Phạm Đức Anh', model: 'Hilux', version: 'Trailhunter 4x4 2026', price: 1350000000, discount: 30000000, total: 1320000000, status: 'SENT', createdAt: iso(-2880), owner: 'Trần Quốc Bảo' },
  { id: 'Q-8805', customer: 'Hoàng Mỹ Linh', model: 'Camry', version: '2.0Q 2025', price: 1105000000, discount: 25000000, total: 1080000000, status: 'EXPIRED', createdAt: iso(-5760), owner: 'Nguyễn Minh Anh' },
  { id: 'Q-8806', customer: 'Trịnh Khánh An', model: 'Corolla Cross', version: '1.8V 2026', price: 875000000, discount: 15000000, total: 860000000, status: 'DRAFT', createdAt: iso(-45), owner: 'Nguyễn Minh Anh' },
];

/* --------------------------------------------------------------- VIN holds */

export const vinHolds: VinHold[] = [
  { id: 'H-311', vin: 'MR0KB3CD500123401', model: 'Hilux Trailhunter', color: 'Cam', customer: 'Phạm Đức Anh', status: 'HOLD_PENDING_DEPOSIT', expiresAt: iso(180), advisor: 'Trần Quốc Bảo' },
  { id: 'H-310', vin: 'MR0KB3CD500123388', model: 'Camry HEV Premium', color: 'Trắng ngọc trai', customer: 'Trần Minh Khoa', status: 'DEPOSIT_CONFIRMED', expiresAt: iso(2880), advisor: 'Nguyễn Minh Anh' },
  { id: 'H-309', vin: 'MR0KB3CD500123377', model: 'Corolla Cross 1.8HEV', color: 'Đỏ', customer: 'Lê Thu Trang', status: 'CONTRACT_SIGNED', expiresAt: iso(7200), advisor: 'Nguyễn Minh Anh' },
  { id: 'H-308', vin: 'MR0KB3CD500123362', model: 'Camry 2.0Q', color: 'Đen', customer: 'Nguyễn Bảo Châu', status: 'FULL_PAYMENT', expiresAt: iso(10080), advisor: 'Nguyễn Minh Anh' },
  { id: 'H-307', vin: 'MR0KB3CD500123351', model: 'Hilux 2.8 Pro', color: 'Xám đậm', customer: 'Bùi Quốc Huy', status: 'DELIVERED', expiresAt: iso(-1440), advisor: 'Trần Quốc Bảo' },
  { id: 'H-306', vin: 'MR0KB3CD500123344', model: 'Corolla Cross 1.8V', color: 'Bạc', customer: 'Ngô Thanh Tùng', status: 'CANCELLED', expiresAt: iso(-2880), advisor: 'Nguyễn Minh Anh' },
];

/* ---------------------------------------------------------------- job cards */

const MODELS = [
  { model: 'Camry 2.0Q', year: 2025 },
  { model: 'Camry HEV Premium', year: 2026 },
  { model: 'Corolla Cross 1.8V', year: 2026 },
  { model: 'Corolla Cross 1.8HEV', year: 2026 },
  { model: 'Hilux Adventure', year: 2024 },
  { model: 'Hilux 2.8 Pro', year: 2026 },
];

const CUSTOMERS = [
  ['Trần Minh Khoa', '0903 112 445'],
  ['Lê Thu Trang', '0918 220 119'],
  ['Phạm Đức Anh', '0977 441 902'],
  ['Nguyễn Bảo Châu', '0932 876 001'],
  ['Võ Hoàng Nam', '0909 334 778'],
  ['Đặng Thuỳ Dương', '0945 667 210'],
  ['Bùi Quốc Huy', '0912 558 334'],
  ['Ngô Thanh Tùng', '0988 771 226'],
  ['Hoàng Mỹ Linh', '0938 114 552'],
  ['Đỗ Văn Phúc', '0967 339 118'],
  ['Trịnh Khánh An', '0901 445 667'],
  ['Lý Gia Bảo', '0939 220 887'],
] as const;

const TECHS = ['Ngọc Hà', 'Tuấn Vũ', 'Hoàng Long', 'Phúc Thịnh', 'Minh Hải'];
const ADVISORS = ['Lê Thu Hà', 'Trần Quốc Đạt'];
const TASK_POOL = [
  'Thay dầu động cơ & lọc dầu',
  'Đảo lốp và cân bằng động',
  'Kiểm tra hệ thống phanh',
  'Thay má phanh trước',
  'Vệ sinh khoang máy',
  'Kiểm tra điều hoà',
  'Thay lọc gió động cơ',
  'Cân chỉnh thước lái',
  'Kiểm tra ắc quy',
  'Bổ sung nước làm mát',
];

const BAY_PLAN: Array<{ status: JobStatus; bay?: number }> = [
  ...Array.from({ length: 14 }, (_, i) => ({ status: 'IN_PROGRESS' as JobStatus, bay: i + 1 })),
  ...Array.from({ length: 4 }, (_, i) => ({ status: 'QC_PENDING' as JobStatus, bay: 15 + i })),
  ...Array.from({ length: 4 }, (_, i) => ({ status: 'COMPLETED' as JobStatus, bay: 19 + i })),
  { status: 'INTAKE' },
  { status: 'QUOTED' },
  { status: 'PAYMENT_PENDING' },
  { status: 'CLOSED' },
];

export const jobCards: JobCard[] = BAY_PLAN.map((plan, index) => {
  const car = MODELS[index % MODELS.length];
  const customer = CUSTOMERS[index % CUSTOMERS.length];
  const tech = TECHS[index % TECHS.length];
  const isWorking = plan.status === 'IN_PROGRESS' || plan.status === 'QC_PENDING' || plan.status === 'COMPLETED';

  const tasks = Array.from({ length: 2 + (index % 3) }, (_, k) => ({
    id: `T${index}${k}`,
    name: TASK_POOL[(index + k) % TASK_POOL.length],
    tech: TECHS[(index + k) % TECHS.length],
    status:
      plan.status === 'IN_PROGRESS'
        ? k === 0
          ? ('IN_PROGRESS' as const)
          : ('DISPATCHED' as const)
        : isWorking
          ? ('FINISHED' as const)
          : ('PENDING' as const),
    hours: 0.5 + ((index + k) % 4) * 0.5,
  }));

  const jobParts = Array.from({ length: index % 3 }, (_, k) => {
    const part = parts[(index + k) % parts.length];
    return { sku: part.sku, name: part.name, qty: 1 + (k % 2), price: part.price };
  });

  const labor = 350000 + (index % 4) * 150000;

  return {
    id: `JC-${2481 + index}`,
    vin: `MR0KB3CD5${String(1000000 + index * 7)}`,
    plate: `60A-${100 + index}.${String(10 + index).padStart(2, '0')}`,
    model: car.model,
    year: car.year,
    customer: customer[0],
    phone: customer[1],
    km: 12000 + index * 4300,
    status: plan.status,
    bay: plan.bay,
    advisor: ADVISORS[index % ADVISORS.length],
    tech: plan.status === 'INTAKE' || plan.status === 'QUOTED' ? undefined : tech,
    checkIn: iso(-(45 + index * 33)),
    promise: iso(90 + index * 25),
    tasks,
    parts: jobParts,
    labor,
    note:
      index === 0
        ? 'Khách chờ lấy xe trước 16h, ưu tiên xử lý.'
        : index === 15
          ? 'Phát sinh tiếng ồn gầm — đã báo khách, chờ duyệt thêm.'
          : undefined,
  };
});

export const bays: Bay[] = Array.from({ length: 25 }, (_, index) => {
  const no = index + 1;
  if (no <= 14) return { no, status: 'BUSY', jobId: jobCards[no - 1].id };
  if (no <= 18) return { no, status: 'QC', jobId: jobCards[no - 1].id };
  if (no <= 22) return { no, status: 'DONE', jobId: jobCards[no - 1].id };
  return { no, status: 'FREE' };
});

export function jobTotal(job: JobCard): number {
  return job.labor + job.parts.reduce((sum, part) => sum + part.qty * part.price, 0);
}

/* ------------------------------------------------------------- requisitions */

export const requisitions: Requisition[] = jobCards.slice(0, 6).map((job, index) => ({
  id: `REQ-${9100 + index}`,
  jobId: job.id,
  plate: job.plate,
  model: job.model,
  tech: job.tech ?? TECHS[index % TECHS.length],
  items: job.parts.length
    ? job.parts.map((part) => ({ sku: part.sku, name: part.name, qty: part.qty }))
    : [{ sku: parts[index % parts.length].sku, name: parts[index % parts.length].name, qty: 1 }],
  status: index === 0 ? 'PENDING' : index === 1 ? 'PENDING' : index === 2 ? 'ALLOCATED' : index === 3 ? 'ISSUED' : 'BACKORDERED',
  requestedAt: iso(-(20 + index * 25)),
}));

/* --------------------------------------------------------------- backorders */

export const backorders: Backorder[] = [
  { id: 'BO-501', sku: '04465-0K290', name: 'Má phanh trước', qty: 20, supplier: 'Toyota Việt Nam', eta: iso(2880), status: 'ORDERED' },
  { id: 'BO-502', sku: '04152-YZZA1', name: 'Lọc dầu động cơ', qty: 60, supplier: 'Toyota Việt Nam', eta: iso(4320), status: 'IN_TRANSIT' },
  { id: 'BO-503', sku: '48530-0K190', name: 'Giảm xóc sau', qty: 8, supplier: 'Toyota Việt Nam', eta: iso(10080), status: 'ORDERED' },
  { id: 'BO-504', sku: '08886-81210', name: 'Dầu hộp số CVT', qty: 24, supplier: 'Toyota Việt Nam', eta: iso(-1440), status: 'RECEIVED' },
];

/* ----------------------------------------------------------------- vehicles */

const COLORS = ['Trắng ngọc trai', 'Đen', 'Đỏ', 'Bạc', 'Xám đậm', 'Cam'];
const LOCATIONS = ['Bãi A · Khu 1', 'Bãi A · Khu 2', 'Showroom', 'Bãi B · PDI'];

export const vehicles: Vehicle[] = Array.from({ length: 14 }, (_, index) => {
  const car = MODELS[index % MODELS.length];
  const status: Vehicle['status'] =
    index < 6 ? 'IN_STOCK' : index < 8 ? 'HOLD' : index < 10 ? 'PDI' : index < 12 ? 'INCOMING' : 'SOLD';
  return {
    vin: `MR0KB3CD5${String(2000000 + index * 11)}`,
    model: car.model.split(' ').slice(0, -1).join(' '),
    version: car.model.split(' ').slice(-1)[0] + ' ' + car.year,
    color: COLORS[index % COLORS.length],
    year: car.year,
    price: 875000000 + index * 45000000,
    status,
    location: LOCATIONS[index % LOCATIONS.length],
  };
});

/* ----------------------------------------------------------------- payments */

export const payments: Payment[] = [
  { id: 'P-771', type: 'DEPOSIT', ref: 'H-311', customer: 'Phạm Đức Anh', amount: 50000000, status: 'PENDING', dueAt: iso(120), method: 'Chuyển khoản' },
  { id: 'P-770', type: 'DEPOSIT', ref: 'H-310', customer: 'Trần Minh Khoa', amount: 100000000, status: 'PENDING', dueAt: iso(240), method: 'Tiền mặt' },
  { id: 'P-769', type: 'DEPOSIT', ref: 'H-309', customer: 'Lê Thu Trang', amount: 80000000, status: 'CONFIRMED', dueAt: iso(-180), method: 'Chuyển khoản' },
  { id: 'P-768', type: 'SETTLEMENT', ref: 'JC-2495', customer: 'Trần Minh Khoa', amount: 3260000, status: 'PENDING', dueAt: iso(60), method: 'Tiền mặt' },
  { id: 'P-767', type: 'SETTLEMENT', ref: 'JC-2496', customer: 'Lê Thu Trang', amount: 4820000, status: 'PENDING', dueAt: iso(90), method: 'Thẻ' },
  { id: 'P-766', type: 'SETTLEMENT', ref: 'JC-2497', customer: 'Nguyễn Bảo Châu', amount: 2140000, status: 'PENDING', dueAt: iso(150), method: 'Chuyển khoản' },
  { id: 'P-765', type: 'SETTLEMENT', ref: 'JC-2498', customer: 'Võ Hoàng Nam', amount: 5890000, status: 'CONFIRMED', dueAt: iso(-240), method: 'Tiền mặt' },
  { id: 'P-764', type: 'SETTLEMENT', ref: 'JC-2499', customer: 'Đỗ Văn Phúc', amount: 1730000, status: 'CONFIRMED', dueAt: iso(-600), method: 'Thẻ' },
];

/* ----------------------------------------------------------------- activity */

export const activities: Activity[] = [
  { id: 'A1', who: 'Phạm Văn Dũng', action: 'QC đạt', target: 'JC-2495 · 60A-119.66', at: iso(-8) },
  { id: 'A2', who: 'Nguyễn Thu Hà', action: 'Xác nhận cọc', target: 'H-309 · Corolla Cross 1.8HEV', at: iso(-24) },
  { id: 'A3', who: 'Đặng Thị Mai', action: 'Xuất kho', target: 'REQ-9103 · 4 mã phụ tùng', at: iso(-41) },
  { id: 'A4', who: 'Lê Thu Hà', action: 'Tạo Job Card', target: 'JC-2491 · Camry 2.0Q', at: iso(-66) },
  { id: 'A5', who: 'Nguyễn Minh Anh', action: 'Gửi báo giá', target: 'Q-8801 · Camry HEV Premium', at: iso(-95) },
  { id: 'A6', who: 'Bùi Xuân Trường', action: 'Hoàn tất PDI', target: 'VIN ····24013 · Hilux Pro', at: iso(-130) },
  { id: 'A7', who: 'Trần Quốc Bảo', action: 'Chuyển giai đoạn', target: 'L-1203 · Thương lượng', at: iso(-180) },
  { id: 'A8', who: 'Võ Hoàng Nam', action: 'Hoàn thành task', target: 'JC-2481 · Thay dầu', at: iso(-210) },
];
