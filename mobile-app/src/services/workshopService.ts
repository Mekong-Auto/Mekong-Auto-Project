// src/services/workshopService.ts
import {
  CustomerVehicle,
  RecallAlert,
  JobCard,
  JobTask,
  JobTaskStatus,
} from '../types/database';
import {
  axiosClient,
  resolveServiceUrl,
  USE_MOCK_API,
} from './axiosClient';

/**
 * Chuẩn hóa chuỗi thời gian TIMESTAMPTZ (ISO-8601 từ PostgreSQL) về giờ HH:mm hiển thị trên Mobile
 */
const formatTimeDisplay = (rawTime?: string | null): string | null => {
  if (!rawTime) return null;
  if (/^\d{2}:\d{2}$/.test(rawTime)) return rawTime;
  const parsed = new Date(rawTime);
  if (isNaN(parsed.getTime())) return rawTime;
  return parsed.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

// Dữ liệu giả lập khớp chuẩn bảng customer_vehicles (mekong_workshop)
const MOCK_VEHICLES: Record<string, CustomerVehicle> = {
  VN1MEKONG20260001: {
    vin: 'VN1MEKONG20260001',
    license_plate: '60A-888.99',
    customer_id: 'cust-uuid-001',
    customer_name: 'Nguyễn Văn An',
    customer_phone: '0909123456',
    brand: 'Mekong Motors',
    model: 'CROSS-2026 1.8 HEV Hybrid',
    production_year: 2025,
    current_mileage: 9850,
  },
  VN1MEKONG20260002: {
    vin: 'VN1MEKONG20260002',
    license_plate: '51K-666.88',
    customer_id: 'cust-uuid-002',
    customer_name: 'Trần Thị Bích',
    customer_phone: '0918654321',
    brand: 'Mekong Motors',
    model: 'SEDAN-LUX 2.0 Turbo',
    production_year: 2026,
    current_mileage: 4900,
  },
};

// Dữ liệu giả lập khớp chuẩn bảng recall_campaigns & recall_vins (mekong_finance)
const MOCK_RECALLS: Record<string, RecallAlert> = {
  VN1MEKONG20260001: {
    campaign_id: 1,
    campaign_code: 'RC-2026-AIRBAG',
    title: 'Triệu hồi kiểm tra & cập nhật ECU túi khí trước',
    description:
      'Cần kiểm tra giắc cắm cảm biến túi khí ghế phụ và cập nhật phần mềm điều khiển miễn phí theo tiêu chuẩn hãng.',
    vin: 'VN1MEKONG20260001',
    is_serviced: false,
  },
};

// Danh sách công việc tại khoang xưởng của Kỹ thuật viên (Bảng job_tasks & service_bays)
let MOCK_TECH_TASKS: JobTask[] = [
  {
    task_id: 'task-001',
    job_card_id: 'jc-uuid-1024',
    job_card_number: 'JC-2026-1024',
    vin: 'VN1MEKONG20260001',
    license_plate: '60A-888.99',
    bay_id: 1,
    bay_number: 'BAY-01 (Sửa chữa nhanh)',
    technician_id: 'tech-uuid-01',
    task_name:
      '[TRIỆU HỒI RC-2026-AIRBAG] Kiểm tra giắc cảm biến & cập nhật ECU túi khí + Bảo dưỡng 10.000km',
    standard_labor_hours: 1.5,
    hourly_rate: 350000,
    status: 'DISPATCHED',
    started_at: null,
    finished_at: null,
  },
  {
    task_id: 'task-002',
    job_card_id: 'jc-uuid-1020',
    job_card_number: 'JC-2026-1020',
    vin: 'VN1MEKONG20260088',
    license_plate: '60C-123.45',
    bay_id: 5,
    bay_number: 'BAY-05 (Đồng sơn)',
    technician_id: 'tech-uuid-01',
    task_name: 'Thay dầu hộp số tự động, cân chỉnh thước lái điện tử',
    standard_labor_hours: 2.0,
    hourly_rate: 400000,
    status: 'IN_PROGRESS',
    started_at: '08:30',
    finished_at: null,
  },
];

export const workshopService = {
  // 1. Tra cứu hồ sơ xe theo VIN: GET /api/v1/vehicles/{vin} (SV04)
  async getVehicleByVin(vin: string): Promise<CustomerVehicle> {
    const cleanVin = vin.trim().toUpperCase();
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 380));
      const found = MOCK_VEHICLES[cleanVin];
      if (!found) {
        throw new Error('Không tìm thấy hồ sơ VIN này trong hệ thống!');
      }
      return found;
    }
    const url = resolveServiceUrl('workshop', `/vehicles/${cleanVin}`);
    const res = await axiosClient.get<
      CustomerVehicle & { customer?: { full_name?: string; phone?: string } }
    >(url);
    const data = res.data;
    return {
      ...data,
      customer_name: data.customer_name ?? data.customer?.full_name ?? 'Khách hàng',
      customer_phone: data.customer_phone ?? data.customer?.phone ?? '',
    };
  },

  // 2. Kiểm tra cảnh báo triệu hồi: GET /api/v1/services/recalls/check/{vin} (SV04)
  async checkRecallByVin(vin: string): Promise<RecallAlert | null> {
    const cleanVin = vin.trim().toUpperCase();
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 300));
      return MOCK_RECALLS[cleanVin] || null;
    }
    const url = resolveServiceUrl('finance', `/services/recalls/check/${cleanVin}`);
    const res = await axiosClient.get<RecallAlert | null>(url);
    return res.data;
  },

  // 3. Gửi phiếu tiếp nhận xe (Lập Job Card): POST /api/v1/services/reception (SV04)
  async createReception(
    payload: Partial<JobCard>
  ): Promise<{ job_card_number: string }> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 550));
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const jobCardNumber = `JC-2026-${randomNum}`;
      const vehicleInfo = payload.vin ? MOCK_VEHICLES[payload.vin] : undefined;

      const newTask: JobTask = {
        task_id: `task-${randomNum}`,
        job_card_id: `jc-uuid-${randomNum}`,
        job_card_number: jobCardNumber,
        vin: payload.vin || 'VN1MEKONG2026XXXX',
        license_plate: vehicleInfo?.license_plate || '60A-999.99',
        bay_id: 3,
        bay_number: 'BAY-03 (Bảo dưỡng định kỳ)',
        technician_id: 'tech-uuid-01',
        task_name:
          payload.initial_symptoms || 'Bảo dưỡng định kỳ & kiểm tra tổng quát',
        standard_labor_hours: 1.5,
        hourly_rate: 350000,
        status: 'DISPATCHED',
        started_at: null,
        finished_at: null,
      };
      MOCK_TECH_TASKS = [newTask, ...MOCK_TECH_TASKS];

      return { job_card_number: jobCardNumber };
    }
    const url = resolveServiceUrl('workshop', '/services/reception');
    const res = await axiosClient.post<{ job_card_number: string }>(url, payload);
    return res.data;
  },

  // 4. Lấy danh sách công việc của Kỹ thuật viên tại khoang xưởng
  async getTechnicianTasks(): Promise<JobTask[]> {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 320));
      return [...MOCK_TECH_TASKS];
    }
    const url = resolveServiceUrl('workshop', '/services/job-cards/technician-tasks');
    const res = await axiosClient.get<JobTask[]>(url);
    return res.data.map((item) => ({
      ...item,
      started_at: formatTimeDisplay(item.started_at),
      finished_at: formatTimeDisplay(item.finished_at),
    }));
  },

  // 5. Thêm nhanh Task mới được đẩy về từ WebSocket (/ws/service-progress)
  prependRealtimeTask(newTask: JobTask): JobTask[] {
    const exists = MOCK_TECH_TASKS.some((t) => t.task_id === newTask.task_id);
    if (!exists) {
      MOCK_TECH_TASKS = [newTask, ...MOCK_TECH_TASKS];
    }
    return [...MOCK_TECH_TASKS];
  },

  // 6. Cập nhật tiến độ sửa chữa (Real-time): PUT /api/v1/services/job-cards/{id}/status (SV04)
  async updateTaskStatus(
    taskId: string,
    jobCardId: string,
    newStatus: JobTaskStatus
  ): Promise<JobTask> {
    const nowIso = new Date().toISOString();
    const nowTime = formatTimeDisplay(nowIso);

    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 380));
      MOCK_TECH_TASKS = MOCK_TECH_TASKS.map((t) => {
        if (t.task_id === taskId) {
          return {
            ...t,
            status: newStatus,
            started_at:
              newStatus === 'IN_PROGRESS' && !t.started_at ? nowTime : t.started_at,
            finished_at: newStatus === 'FINISHED' ? nowTime : t.finished_at,
          };
        }
        return t;
      });

      const updated = MOCK_TECH_TASKS.find((t) => t.task_id === taskId)!;
      return updated;
    }

    const url = resolveServiceUrl(
      'workshop',
      `/services/job-cards/${jobCardId}/status`
    );
    const res = await axiosClient.put<JobTask>(url, {
      task_id: taskId,
      status: newStatus,
      timestamp: nowIso,
    });
    return {
      ...res.data,
      started_at: formatTimeDisplay(res.data.started_at),
      finished_at: formatTimeDisplay(res.data.finished_at),
    };
  },
};