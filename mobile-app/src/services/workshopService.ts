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
 * Mở rộng kiểu JobTask để mang theo dữ liệu đối chiếu tiếp nhận từ Cố vấn dịch vụ
 * (ảnh vết trầy xước intake_images, số ODO và mức nhiên liệu lúc vào xưởng)
 */
export type TechnicianJobTask = JobTask & {
  operation_code?: string;
  intake_images?: string[];
  mileage_at_intake?: number;
  fuel_level?: string;
  job_card_status?: string;
  vehicle_model?: string;
  customer_name?: string;
};

/**
 * Mở rộng kiểu payload tiếp nhận xe để tương thích mọi tên trường ODO trong JobCard
 */
export type ReceptionPayload = Partial<JobCard> & {
  task_name?: string;
  service_type?: string;
  mileage_at_intake?: number;
  odo_in?: number;
  mileage_in?: number;
  current_mileage?: number;
  intake_images?: string[];
  fuel_level?: string;
};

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

// Giữ VIN mẫu đồng nhất với seed Workshop 048 + 052 (0001 thuộc 37 VIN triệu hồi, 0050 là Fortuner không triệu hồi).
export const WORKSHOP_SAMPLE_VINS = {
  recall: 'RL4BZ3CDX00000001',
  standard: 'RL4BZ3CDX00000050',
} as const;

const MOCK_VEHICLES: Record<string, CustomerVehicle> = {
  [WORKSHOP_SAMPLE_VINS.recall]: {
    vin: WORKSHOP_SAMPLE_VINS.recall,
    license_plate: '51A-TEST01',
    customer_name: 'Khách hàng demo',
    brand: 'Toyota',
    model: 'Vios',
    production_year: 2026,
    current_mileage: 15000,
    color: 'Bạc',
  },
  [WORKSHOP_SAMPLE_VINS.standard]: {
    vin: WORKSHOP_SAMPLE_VINS.standard,
    license_plate: '51A-DT050',
    customer_name: 'Khách hàng demo',
    brand: 'Toyota',
    model: 'Fortuner',
    production_year: 2026,
    current_mileage: 10000,
    color: 'Trắng',
  },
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
  [WORKSHOP_SAMPLE_VINS.recall]: {
    campaign_id: 2,
    campaign_code: 'RC-2026-TAKATA-01',
    title: 'Chiến dịch thay thế cụm bơm khí túi khí phía người lái',
    description: 'Mã phụ tùng: AIRBAG-MODULE-01',
    vin: WORKSHOP_SAMPLE_VINS.recall,
    is_serviced: false,
  },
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
let MOCK_TECH_TASKS: TechnicianJobTask[] = [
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
    mileage_at_intake: 9850,
    fuel_level: '3/4',
    intake_images: [],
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
    mileage_at_intake: 20400,
    fuel_level: '1/2',
    intake_images: [],
  },
];

export const workshopService = {
  // 1. Tra cứu hồ sơ xe theo VIN: GET /api/v1/vehicles/{vin} (SV04)
  async getVehicleByVin(vin: string, demo = USE_MOCK_API): Promise<CustomerVehicle> {
    const cleanVin = vin.trim().toUpperCase();
    if (demo) {
      await new Promise((r) => setTimeout(r, 380));
      const found = MOCK_VEHICLES[cleanVin];
      if (!found) {
        throw new Error(
          `VIN này chưa có trong dữ liệu demo. Chọn VIN mẫu trên màn hình hoặc nhập ${WORKSHOP_SAMPLE_VINS.recall}.`
        );
      }
      return found;
    }
    const url = resolveServiceUrl('workshop', `/services/vehicles/${cleanVin}`);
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
  async checkRecallByVin(vin: string, demo = USE_MOCK_API): Promise<RecallAlert | null> {
    const cleanVin = vin.trim().toUpperCase();
    if (demo) {
      await new Promise((r) => setTimeout(r, 300));
      return MOCK_RECALLS[cleanVin] || null;
    }
    const url = resolveServiceUrl('workshop', `/services/public/recalls/check/${cleanVin}`);
    const res = await axiosClient.get<RecallAlert | null>(url);
    return res.data;
  },

  // 3. Gửi phiếu tiếp nhận xe (Lập Job Card): POST /api/v1/services/reception (SV04)
  async createReception(
    payload: ReceptionPayload,
    demo = USE_MOCK_API,
  ): Promise<{ job_card_number: string }> {
    if (demo) {
      await new Promise((r) => setTimeout(r, 550));
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const jobCardNumber = `JC-2026-${randomNum}`;
      const vehicleInfo = payload.vin ? MOCK_VEHICLES[payload.vin] : undefined;

      const resolvedMileage =
        payload.mileage_at_intake ??
        payload.odo_in ??
        payload.mileage_in ??
        payload.current_mileage ??
        vehicleInfo?.current_mileage;

      const newTask: TechnicianJobTask = {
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
        intake_images: payload.intake_images ? [...payload.intake_images] : [],
        mileage_at_intake: resolvedMileage,
        fuel_level: payload.fuel_level,
      };
      MOCK_TECH_TASKS = [newTask, ...MOCK_TECH_TASKS];

      return { job_card_number: jobCardNumber };
    }
    const url = resolveServiceUrl('workshop', '/services/job-cards');
    const res = await axiosClient.post<{
      jobCardNumber?: string;
      job_card_number?: string;
    }>(url, {
      vin: payload.vin,
      customerId: payload.customer_id,
      intakeOdometer: payload.mileage_at_intake ?? payload.odo_in ?? payload.mileage_in ?? payload.current_mileage,
      fuelLevel: payload.fuel_level,
      intakeImages: payload.intake_images ? JSON.stringify(payload.intake_images) : '[]',
      initialSymptoms: payload.initial_symptoms ?? payload.task_name,
      serviceType: payload.service_type ?? 'GENERAL_REPAIR',
      serviceAdvisorId: payload.service_advisor_id,
      foremanId: payload.foreman_id,
    });
    return {
      job_card_number: res.data.job_card_number ?? res.data.jobCardNumber ?? '',
    };
  },

  // 4. Lấy danh sách công việc của Kỹ thuật viên tại khoang xưởng
  async getTechnicianTasks(demo = USE_MOCK_API): Promise<TechnicianJobTask[]> {
    if (demo) {
      await new Promise((r) => setTimeout(r, 320));
      return [...MOCK_TECH_TASKS];
    }
    const url = resolveServiceUrl('workshop', '/services/job-cards/technician-tasks');
    const res = await axiosClient.get<TechnicianJobTask[]>(url);
    return res.data.map((item) => ({
      ...item,
      started_at: formatTimeDisplay(item.started_at),
      finished_at: formatTimeDisplay(item.finished_at),
    }));
  },

  // 5. Thêm nhanh Task mới được đẩy về từ WebSocket (/ws/service-progress)
  prependRealtimeTask(newTask: TechnicianJobTask): TechnicianJobTask[] {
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
    newStatus: JobTaskStatus,
    demo = USE_MOCK_API,
  ): Promise<TechnicianJobTask> {
    const nowIso = new Date().toISOString();
    const nowTime = formatTimeDisplay(nowIso);

    if (demo) {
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
      `/services/job-cards/${jobCardId}/tasks/${taskId}/status?status=${encodeURIComponent(newStatus)}`
    );
    const res = await axiosClient.patch<any>(url);
    return {
      task_id: res.data.id ?? res.data.task_id ?? taskId,
      job_card_id: res.data.jobCardId ?? res.data.job_card_id ?? jobCardId,
      job_card_number: res.data.jobCardNumber ?? res.data.job_card_number ?? '',
      vin: res.data.vin ?? '',
      license_plate: res.data.licensePlate ?? res.data.license_plate ?? '',
      task_name: res.data.taskName ?? res.data.task_name ?? '',
      standard_labor_hours: res.data.standardLaborHours ?? res.data.standard_labor_hours ?? 0,
      hourly_rate: res.data.hourlyRate ?? res.data.hourly_rate ?? 0,
      status: res.data.status ?? newStatus,
      started_at: formatTimeDisplay(res.data.startedAt ?? res.data.started_at),
      finished_at: formatTimeDisplay(res.data.finishedAt ?? res.data.finished_at),
      bay_id: res.data.bayId ?? res.data.bay_id,
      bay_number: res.data.bayNumber ?? res.data.bay_number,
      technician_id: res.data.technicianId ?? res.data.technician_id,
    };
  },

  async getWarrantyPolicy(vin: string, demo = USE_MOCK_API) {
    if (!demo) return null;
    const found = MOCK_VEHICLES[vin.trim().toUpperCase()];
    const mileage = found?.current_mileage ?? 18500;
    const kmLimit = 100000;
    const kmRemaining = Math.max(0, kmLimit - mileage);
    return {
      eligible: kmRemaining > 0,
      endDate: '2029-12-31',
      kmLimit,
      currentMileage: mileage,
      kmRemaining,
      reason: kmRemaining > 0
        ? 'Xe còn trong thời hạn bảo hành 3 năm / 100.000 km chính hãng.'
        : 'Xe đã vượt giới hạn km bảo hành tiêu chuẩn.',
    };
  },

  async getVehicleServiceHistory(vin: string, demo = USE_MOCK_API) {
    if (!demo) return [];
    const upper = vin.trim().toUpperCase();
    const found = MOCK_VEHICLES[upper];
    if (!found) return [];
    return [
      {
        jobCardId: `demo-hist-${upper.slice(-4)}`,
        jobCardNumber: `JC-HIST-${upper.slice(-4)}`,
        status: 'COMPLETED',
        completedAt: '2026-10-15T09:30:00+07:00',
        totalAmount: 1850000,
        services: ['Bảo dưỡng định kỳ 10.000 km', 'Thay dầu động cơ & lọc dầu'],
        intakeOdometer: Math.max(5000, found.current_mileage - 5000),
        serviceType: 'PERIODIC_MAINTENANCE',
        dealerName: 'Mekong Auto 3S',
      },
    ];
  },

  async getVehicleLifecycle(vin: string, demo = USE_MOCK_API) {
    if (!demo) return null;
    const upper = vin.trim().toUpperCase();
    const found = MOCK_VEHICLES[upper];
    if (!found) return null;
    const recall = MOCK_RECALLS[upper];
    const events = [
      ...(recall
        ? [
            {
              eventType: 'RECALL_CAMPAIGN' as const,
              occurredAt: '2026-12-01T08:00:00+07:00',
              referenceId: `demo-recall-${recall.campaign_id}`,
              referenceCode: recall.campaign_code,
              status: recall.is_serviced ? 'COMPLETED' : 'NOT_STARTED',
              title: `Chiến dịch triệu hồi ${recall.campaign_code}`,
              summary: `${recall.title} · ${recall.is_serviced ? 'Đã hoàn tất xử lý' : 'Chưa hoàn tất'}`,
              metadata: { campaignCode: recall.campaign_code },
              details: null,
            },
          ]
        : []),
      {
        eventType: 'JOB_CARD' as const,
        occurredAt: '2026-10-15T11:20:00+07:00',
        referenceId: `demo-hist-${upper.slice(-4)}`,
        referenceCode: `JC-HIST-${upper.slice(-4)}`,
        status: 'COMPLETED',
        title: `Lệnh sửa chữa JC-HIST-${upper.slice(-4)}`,
        summary: 'Loại: PERIODIC_MAINTENANCE · Thanh toán: CUSTOMER · Trạng thái: COMPLETED',
        metadata: {
          serviceType: 'PERIODIC_MAINTENANCE',
          billingMode: 'CUSTOMER',
          intakeOdometer: Math.max(5000, found.current_mileage - 5000),
          approvedQuotationTotal: 1850000,
        },
        details: {
          bay: 'BAY-03',
          bayName: 'Khoang BAY-03',
          qcResult: 'PASSED',
          technicianNames: ['KTV Nguyễn Minh Quân'],
        },
      },
      {
        eventType: 'APPOINTMENT' as const,
        occurredAt: '2026-10-14T15:00:00+07:00',
        referenceId: `demo-appt-${upper.slice(-4)}`,
        referenceCode: `APT-${upper.slice(-4)}`,
        status: 'ARRIVED',
        title: 'Lịch hẹn dịch vụ (PERIODIC_MAINTENANCE)',
        summary: 'Khách đặt lịch bảo dưỡng mốc 10.000 km tại xưởng Mekong Auto 3S.',
        metadata: { serviceType: 'PERIODIC_MAINTENANCE' },
        details: null,
      },
      {
        eventType: 'PRE_DELIVERY_ACCESSORY' as const,
        occurredAt: '2026-02-12T16:15:00+07:00',
        referenceId: `demo-acc-${upper.slice(-4)}`,
        referenceCode: `ACC-${upper.slice(-4)}`,
        status: 'COMPLETED',
        title: 'Lắp phụ kiện trước bàn giao',
        summary: 'Phim cách nhiệt 3M, camera hành trình & thảm sàn 5D · Đã nghiệm thu QC.',
        metadata: null,
        details: null,
      },
      {
        eventType: 'SALES_DELIVERY_SYNC' as const,
        occurredAt: '2026-02-15T09:00:00+07:00',
        referenceId: upper,
        referenceCode: upper,
        status: 'DELIVERED',
        title: 'Tiếp nhận / đồng bộ bàn giao xe mới từ Sales',
        summary: `Bàn giao xe ${found.brand} ${found.model} (${found.license_plate}) và kích hoạt bảo hành hãng.`,
        metadata: null,
        details: null,
      },
    ];
    return {
      generatedAt: '2026-12-24T17:00:00+07:00',
      fromDate: null,
      toDate: null,
      sortOrder: 'DESC',
      totalEvents: events.length,
      deliveredAt: '2026-02-15',
      events,
    };
  },
};
