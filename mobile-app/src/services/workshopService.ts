// src/services/workshopService.ts
import axios from 'axios';
import {
  CustomerVehicle,
  RecallAlert,
  JobCard,
  JobTask,
  JobTaskStatus,
} from '../types/database';

// Đổi thành false khi Backend (SV04) đã bật server chạy thật
const USE_MOCK_DATA = true;
const API_BASE_URL = 'http://10.0.2.2:8080/api/v1';

// Dữ liệu giả lập khớp chuẩn bảng customer_vehicles
const MOCK_VEHICLES: Record<string, CustomerVehicle> = {
  'VN1MEKONG20260001': {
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
  'VN1MEKONG20260002': {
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

// Dữ liệu giả lập khớp chuẩn bảng recall_campaigns & recall_vins
const MOCK_RECALLS: Record<string, RecallAlert> = {
  'VN1MEKONG20260001': {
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
    task_name: '[TRIỆU HỒI RC-2026-AIRBAG] Kiểm tra giắc cảm biến & cập nhật ECU túi khí + Bảo dưỡng 10.000km',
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
  // 1. Tra cứu hồ sơ xe theo VIN: GET /api/v1/vehicles/{vin}
  async getVehicleByVin(vin: string): Promise<CustomerVehicle> {
    const cleanVin = vin.trim().toUpperCase();
    if (USE_MOCK_DATA) {
      await new Promise((r) => setTimeout(r, 400));
      const found = MOCK_VEHICLES[cleanVin];
      if (!found) {
        throw new Error('Không tìm thấy hồ sơ VIN này trong hệ thống!');
      }
      return found;
    }
    const res = await axios.get(`${API_BASE_URL}/vehicles/${cleanVin}`);
    return res.data;
  },

  // 2. Kiểm tra cảnh báo triệu hồi: GET /api/v1/services/recalls/check/{vin}
  async checkRecallByVin(vin: string): Promise<RecallAlert | null> {
    const cleanVin = vin.trim().toUpperCase();
    if (USE_MOCK_DATA) {
      await new Promise((r) => setTimeout(r, 300));
      return MOCK_RECALLS[cleanVin] || null;
    }
    const res = await axios.get(`${API_BASE_URL}/services/recalls/check/${cleanVin}`);
    return res.data;
  },

  // 3. Gửi phiếu tiếp nhận xe (Lập Job Card): POST /api/v1/services/reception
  async createReception(payload: Partial<JobCard>): Promise<{ job_card_number: string }> {
    if (USE_MOCK_DATA) {
      await new Promise((r) => setTimeout(r, 600));
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const jobCardNumber = `JC-2026-${randomNum}`;
      const vehicleInfo = payload.vin ? MOCK_VEHICLES[payload.vin] : undefined;

      // Tự động đẩy công việc mới này sang màn hình Kỹ thuật viên
      const newTask: JobTask = {
        task_id: `task-${randomNum}`,
        job_card_id: `jc-uuid-${randomNum}`,
        job_card_number: jobCardNumber,
        vin: payload.vin || 'VN1MEKONG2026XXXX',
        license_plate: vehicleInfo?.license_plate || '60A-999.99',
        bay_id: 3,
        bay_number: 'BAY-03 (Bảo dưỡng định kỳ)',
        technician_id: 'tech-uuid-01',
        task_name: payload.initial_symptoms || 'Bảo dưỡng định kỳ & kiểm tra tổng quát',
        standard_labor_hours: 1.5,
        hourly_rate: 350000,
        status: 'DISPATCHED',
        started_at: null,
        finished_at: null,
      };
      MOCK_TECH_TASKS = [newTask, ...MOCK_TECH_TASKS];

      return { job_card_number: jobCardNumber };
    }
    const res = await axios.post(`${API_BASE_URL}/services/reception`, payload);
    return res.data;
  },

  // 4. Lấy danh sách công việc của Kỹ thuật viên tại khoang xưởng
  async getTechnicianTasks(): Promise<JobTask[]> {
    if (USE_MOCK_DATA) {
      await new Promise((r) => setTimeout(r, 350));
      return [...MOCK_TECH_TASKS];
    }
    const res = await axios.get(`${API_BASE_URL}/services/job-cards/technician-tasks`);
    return res.data;
  },

  // 5. Cập nhật tiến độ sửa chữa (Real-time): PUT /api/v1/services/job-cards/{id}/status
  async updateTaskStatus(
    taskId: string,
    jobCardId: string,
    newStatus: JobTaskStatus
  ): Promise<JobTask> {
    if (USE_MOCK_DATA) {
      await new Promise((r) => setTimeout(r, 400));
      const nowTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });

      MOCK_TECH_TASKS = MOCK_TECH_TASKS.map((t) => {
        if (t.task_id === taskId) {
          return {
            ...t,
            status: newStatus,
            started_at: newStatus === 'IN_PROGRESS' && !t.started_at ? nowTime : t.started_at,
            finished_at: newStatus === 'FINISHED' ? nowTime : t.finished_at,
          };
        }
        return t;
      });

      const updated = MOCK_TECH_TASKS.find((t) => t.task_id === taskId)!;
      return updated;
    }
    const res = await axios.put(`${API_BASE_URL}/services/job-cards/${jobCardId}/status`, {
      task_id: taskId,
      status: newStatus,
    });
    return res.data;
  },
};