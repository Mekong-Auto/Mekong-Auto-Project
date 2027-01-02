import type { JobTaskStatus } from '../types/database';
import { identitySession, requireSecureStaffUrl, USE_IDENTITY_WORKSHOP } from './axiosClient';
import {
  isWorkshopId,
  isWorkshopJobTask,
  isWorkshopVin,
  requestWithWorkshopAuth,
  workshopBaseUrl,
  workshopPhotoUrls,
  type WorkshopAuth,
  type WorkshopJobCard,
  type WorkshopJobTask,
} from './workshopIntakeService';
import type { TechnicianJobTask } from './workshopService';

export const USE_WORKSHOP_TECH_API = USE_IDENTITY_WORKSHOP || (__DEV__ &&
  process.env.EXPO_PUBLIC_USE_WORKSHOP_TECH_API?.toLowerCase() === 'true');

type TechnicianSession = {
  technicianId: string;
  auth: WorkshopAuth;
};

const taskListPath = '/services/job-cards/technician-tasks';
let session: TechnicianSession | undefined;

function getSession(): TechnicianSession {
  const technicianId = USE_IDENTITY_WORKSHOP ? identitySession.userId('TECHNICIAN') : undefined;
  if (USE_IDENTITY_WORKSHOP && technicianId) return { technicianId, auth: { role: 'TECHNICIAN' } };
  if (!session) throw new Error('Vui lòng đăng nhập Kỹ thuật viên Workshop.');
  return session;
}

function isAssigned(task: WorkshopJobTask | null, technicianId: string): boolean {
  return typeof task?.technicianId === 'string' && task.technicianId.toLowerCase() === technicianId;
}

function displayTime(timestamp?: string | null): string | null {
  return timestamp?.match(/(?:^|T)(\d{2}:\d{2})/)?.[1] ?? null;
}

function cleanOptional(value?: string | null): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function mapTask(task: WorkshopJobTask): TechnicianJobTask {
  if (!isWorkshopJobTask(task)) {
    throw new Error('Workshop trả về công việc không hợp lệ.');
  }
  const bayNumber = cleanOptional(task.bayNumber);
  const jobCardNumber = cleanOptional(task.jobCardNumber);
  const vin = cleanOptional(task.vin);
  const licensePlate = cleanOptional(task.licensePlate);
  const vehicleModel = cleanOptional(task.vehicleModel);
  const customerName = cleanOptional(task.customerName);
  return {
    task_id: task.id,
    job_card_id: task.jobCardId,
    technician_id: task.technicianId,
    bay_id: task.bayId ?? null,
    ...(bayNumber ? { bay_number: bayNumber } : {}),
    task_name: task.taskName,
    task_type: cleanOptional(task.taskType),
    approval_status: task.approvalStatus,
    notes: cleanOptional(task.notes) ?? null,
    operation_code: cleanOptional(task.operationCode),
    standard_labor_hours: task.standardLaborHours,
    hourly_rate: task.hourlyRate,
    status: task.status,
    started_at: displayTime(task.startedAt),
    finished_at: displayTime(task.finishedAt),
    ...(jobCardNumber ? { job_card_number: jobCardNumber } : {}),
    ...(vin ? { vin } : {}),
    ...(licensePlate ? { license_plate: licensePlate } : {}),
    ...(vehicleModel ? { vehicle_model: vehicleModel } : {}),
    ...(customerName ? { customer_name: customerName } : {}),
  };
}

async function listAssignedTasks(access: TechnicianSession): Promise<TechnicianJobTask[]> {
  const params: Record<string, string | number | boolean> = {
    includeFinished: true,
    size: 200,
  };
  const isIdentityMode = 'role' in access.auth;
  if (!isIdentityMode) {
    params.technicianId = access.technicianId;
  }
  const records = await requestWithWorkshopAuth<WorkshopJobTask[]>({
    url: taskListPath,
    params,
  }, access.auth);
  if (!Array.isArray(records)) throw new Error('Workshop không trả về danh sách công việc.');
  // In Identity JWT mode, backend scopes /technician-tasks strictly to workshop_personnel.personnel_id
  // (which may differ from Identity user.id for Admin-created technicians).
  const visible = isIdentityMode
    ? records.filter((task) => typeof task?.technicianId === 'string' && isWorkshopId(task.technicianId))
    : records.filter((task) => isAssigned(task, access.technicianId));
  return visible.map(mapTask);
}

async function getCard(id: string, auth: WorkshopAuth): Promise<WorkshopJobCard | undefined> {
  const card = await requestWithWorkshopAuth<WorkshopJobCard>({
    url: `/services/job-cards/${id}`,
  }, auth).catch(() => undefined);
  return card?.id === id ? card : undefined;
}

async function withCardDetails(tasks: TechnicianJobTask[], auth: WorkshopAuth): Promise<TechnicianJobTask[]> {
  const cardIds = new Set(tasks.map((task) => task.job_card_id));
  const cards = new Map(await Promise.all([...cardIds].map(async (id) => [id, await getCard(id, auth)] as const)));
  // Skip redundant /services/vehicles/{vin} lookups whenever licensePlate is already provided
  // by TechnicianTaskListResponse (BE-16-06) or JobCardResponse
  const vinsNeedingPlate = new Set(
    tasks.flatMap((task) => {
      const card = cards.get(task.job_card_id);
      if (cleanOptional(card?.licensePlate) || task.license_plate) return [];
      const candidateVin = cleanOptional(card?.vin) ?? task.vin;
      return candidateVin && isWorkshopVin(candidateVin) ? [candidateVin] : [];
    }),
  );
  const plates = new Map(await Promise.all([...vinsNeedingPlate].map(async (vin) => {
    const vehicle = await requestWithWorkshopAuth<{ vin: string; licensePlate?: string }>({
      url: `/services/vehicles/${encodeURIComponent(vin)}`,
    }, auth).catch(() => undefined);
    return [vin, vehicle?.vin === vin ? cleanOptional(vehicle.licensePlate) : undefined] as const;
  })));
  return tasks.map((task) => {
    const card = cards.get(task.job_card_id);
    if (!card) return task;
    const photos = Array.isArray(card.intakePhotos) ? card.intakePhotos : [];
    const resolvedVin = cleanOptional(card.vin) ?? task.vin;
    const resolvedPlate =
      cleanOptional(card.licensePlate) ??
      task.license_plate ??
      (resolvedVin ? plates.get(resolvedVin) : undefined);
    return {
      ...task,
      job_card_number: cleanOptional(card.jobCardNumber) ?? task.job_card_number,
      job_card_status: card.status,
      vin: resolvedVin,
      license_plate: resolvedPlate,
      vehicle_model: cleanOptional(card.vehicleModel) ?? task.vehicle_model,
      customer_name: cleanOptional(card.customerName) ?? task.customer_name,
      intake_images: workshopPhotoUrls(photos.filter(
        (url) => typeof url === 'string' && /^https?:\/\//i.test(url),
      )),
      mileage_at_intake: card.intakeOdometer,
      fuel_level: card.fuelLevel,
    };
  });
}

export const workshopTechnicianService = {
  async verifyIdentityAccess(): Promise<void> {
    await listAssignedTasks(getSession());
  },

  async signIn(username: string, password: string): Promise<void> {
    const technicianId = process.env.EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID?.trim().toLowerCase() ?? '';
    if (!isWorkshopId(technicianId)) throw new Error('Cấu hình UUID Kỹ thuật viên Workshop trước khi đăng nhập.');
    const access = { technicianId, auth: { username, password } };
    await listAssignedTasks(access);
    session = access;
  },

  lockSession(): void {
    session = undefined;
    if (USE_IDENTITY_WORKSHOP) identitySession.lockSession();
  },

  async signOut(): Promise<void> {
    session = undefined;
    if (USE_IDENTITY_WORKSHOP) await identitySession.signOut();
  },
  hasSession(): boolean {
    return USE_IDENTITY_WORKSHOP ? Boolean(identitySession.userId('TECHNICIAN')) : session !== undefined;
  },

  async getTechnicianTasks(): Promise<TechnicianJobTask[]> {
    return listAssignedTasks(getSession());
  },

  async getTaskDetails(tasks: TechnicianJobTask[]): Promise<TechnicianJobTask[]> {
    return withCardDetails(tasks, getSession().auth);
  },

  async updateTaskStatus(task: TechnicianJobTask, status: JobTaskStatus): Promise<TechnicianJobTask> {
    const access = getSession();
    const isIdentityMode = 'role' in access.auth;
    const expectedTechId = isIdentityMode ? task.technician_id?.trim().toLowerCase() : access.technicianId;
    if (
      !expectedTechId ||
      !isWorkshopId(expectedTechId) ||
      (!isIdentityMode && task.technician_id?.toLowerCase() !== access.technicianId) ||
      !isWorkshopId(task.task_id) ||
      !isWorkshopId(task.job_card_id)
    ) {
      throw new Error('Công việc chưa được phân công cho Kỹ thuật viên đang đăng nhập.');
    }
    const result = await requestWithWorkshopAuth<WorkshopJobTask>({
      method: 'PATCH',
      url: `/services/job-cards/${task.job_card_id}/tasks/${task.task_id}/status`,
      params: { status },
    }, access.auth);
    if (result?.id !== task.task_id || result.jobCardId !== task.job_card_id ||
        result.status !== status || !isAssigned(result, expectedTechId)) {
      throw new Error('Workshop chưa xác nhận trạng thái mới. Hãy làm mới danh sách công việc.');
    }
    const updated = { ...task, ...mapTask(result) };
    if (status !== 'FINISHED') return updated;
    const card = await getCard(task.job_card_id, access.auth);
    return { ...updated, job_card_status: card?.status };
  },

  async updateTaskNotes(task: TechnicianJobTask, notes: string): Promise<TechnicianJobTask> {
    const access = getSession();
    const isIdentityMode = 'role' in access.auth;
    const cleanNotes = notes.trim();
    if (cleanNotes.length > 4000) {
      throw new Error('Ghi chú kỹ thuật không được vượt quá 4.000 ký tự.');
    }
    const expectedTechId = isIdentityMode ? task.technician_id?.trim().toLowerCase() : access.technicianId;
    if (
      !expectedTechId ||
      !isWorkshopId(expectedTechId) ||
      (!isIdentityMode && task.technician_id?.toLowerCase() !== access.technicianId) ||
      !isWorkshopId(task.task_id) ||
      !isWorkshopId(task.job_card_id)
    ) {
      throw new Error('Công việc chưa được phân công cho Kỹ thuật viên đang đăng nhập.');
    }
    const result = await requestWithWorkshopAuth<WorkshopJobTask>({
      method: 'PATCH',
      url: `/services/job-cards/${task.job_card_id}/tasks/${task.task_id}`,
      data: { notes: cleanNotes },
    }, access.auth);
    if (result?.id !== task.task_id || result.jobCardId !== task.job_card_id ||
        !isAssigned(result, expectedTechId)) {
      throw new Error('Workshop chưa xác nhận cập nhật ghi chú kỹ thuật. Hãy làm mới danh sách.');
    }
    return { ...task, ...mapTask(result) };
  },

  socketConnection(): { url: string; authorization: string | (() => Promise<string>) } {
    const { auth } = getSession();
    const configuredWs = process.env.EXPO_PUBLIC_WS_URL?.trim();
    let url: URL;
    if (configuredWs) {
      const normalized = configuredWs.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
      const checked = 'role' in auth ? requireSecureStaffUrl(normalized) : normalized;
      url = new URL(checked);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    } else {
      const base = workshopBaseUrl();
      url = new URL('/ws/service-progress', 'role' in auth ? requireSecureStaffUrl(base) : base);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    }
    if ('role' in auth) return { url: url.href, authorization: async () =>
      `Bearer ${await identitySession.accessToken('TECHNICIAN')}` };
    const utf8 = encodeURIComponent(`${auth.username}:${auth.password}`)
      .replace(/%([\dA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return { url: url.href, authorization: `Basic ${btoa(utf8)}` };
  },
};
