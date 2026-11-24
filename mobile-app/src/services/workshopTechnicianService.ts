import type { JobTaskStatus } from '../types/database';
import {
  isWorkshopId,
  isWorkshopVin,
  requestWithWorkshopAuth,
  workshopBaseUrl,
  workshopPhotoUrls,
  type WorkshopCredentials,
  type WorkshopJobCard,
} from './workshopIntakeService';
import type { TechnicianJobTask } from './workshopService';

export const USE_WORKSHOP_TECH_API = __DEV__ &&
  process.env.EXPO_PUBLIC_USE_WORKSHOP_TECH_API?.toLowerCase() === 'true';

type TechnicianSession = {
  technicianId: string;
  auth: WorkshopCredentials;
};

type WorkshopTaskResponse = {
  id: string;
  jobCardId: string;
  technicianId: string | null;
  bayId: number | null;
  bayNumber?: string | null;
  taskName: string;
  standardLaborHours: number;
  hourlyRate: number;
  status: JobTaskStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
};

const taskListPath = '/services/job-cards/technician-tasks';
const statuses: readonly JobTaskStatus[] = ['PENDING', 'DISPATCHED', 'IN_PROGRESS', 'PAUSED', 'FINISHED'];
let session: TechnicianSession | undefined;

function getSession(): TechnicianSession {
  if (!session) throw new Error('Vui lòng đăng nhập Kỹ thuật viên Workshop.');
  return session;
}

function isAssigned(task: WorkshopTaskResponse | null, technicianId: string): boolean {
  return typeof task?.technicianId === 'string' && task.technicianId.toLowerCase() === technicianId;
}

function displayTime(timestamp?: string | null): string | null {
  return timestamp?.match(/(?:^|T)(\d{2}:\d{2})/)?.[1] ?? null;
}

function mapTask(task: WorkshopTaskResponse): TechnicianJobTask {
  if (typeof task?.id !== 'string' || !isWorkshopId(task.id) ||
      typeof task.jobCardId !== 'string' || !isWorkshopId(task.jobCardId) ||
      typeof task.taskName !== 'string' || !statuses.includes(task.status)) {
    throw new Error('Workshop trả về công việc không hợp lệ.');
  }
  return {
    task_id: task.id,
    job_card_id: task.jobCardId,
    technician_id: task.technicianId,
    bay_id: task.bayId ?? null,
    bay_number: task.bayNumber ?? undefined,
    task_name: task.taskName,
    standard_labor_hours: task.standardLaborHours,
    hourly_rate: task.hourlyRate,
    status: task.status,
    started_at: displayTime(task.startedAt),
    finished_at: displayTime(task.finishedAt),
  };
}

async function listAssignedTasks(access: TechnicianSession): Promise<TechnicianJobTask[]> {
  const records = await requestWithWorkshopAuth<WorkshopTaskResponse[]>({
    url: taskListPath,
    params: { technicianId: access.technicianId },
  }, access.auth);
  if (!Array.isArray(records)) throw new Error('Workshop không trả về danh sách công việc.');
  return records.filter((task) => isAssigned(task, access.technicianId)).map(mapTask);
}

async function getCard(id: string, auth: WorkshopCredentials): Promise<WorkshopJobCard | undefined> {
  const card = await requestWithWorkshopAuth<WorkshopJobCard>({
    url: `/services/job-cards/${id}`,
  }, auth).catch(() => undefined);
  return card?.id === id ? card : undefined;
}

async function withCardDetails(tasks: TechnicianJobTask[], auth: WorkshopCredentials): Promise<TechnicianJobTask[]> {
  const cardIds = new Set(tasks.map((task) => task.job_card_id));
  const cards = new Map(await Promise.all([...cardIds].map(async (id) => [id, await getCard(id, auth)] as const)));
  const vins = new Set([...cards.values()].flatMap((card) =>
    typeof card?.vin === 'string' && isWorkshopVin(card.vin) ? [card.vin] : []
  ));
  const plates = new Map(await Promise.all([...vins].map(async (vin) => {
    const vehicle = await requestWithWorkshopAuth<{ vin: string; licensePlate?: string }>({
      url: `/services/vehicles/${encodeURIComponent(vin)}`,
    }, auth).catch(() => undefined);
    return [vin, vehicle?.vin === vin ? vehicle.licensePlate : undefined] as const;
  })));
  return tasks.map((task) => {
    const card = cards.get(task.job_card_id);
    if (!card) return task;
    const photos = Array.isArray(card.intakePhotos) ? card.intakePhotos : [];
    return {
      ...task,
      job_card_number: card.jobCardNumber,
      job_card_status: card.status,
      vin: card.vin,
      license_plate: plates.get(card.vin),
      intake_images: workshopPhotoUrls(photos.filter(
        (url) => typeof url === 'string' && /^https?:\/\//i.test(url),
      )),
      mileage_at_intake: card.intakeOdometer,
      fuel_level: card.fuelLevel,
    };
  });
}

export const workshopTechnicianService = {
  async signIn(username: string, password: string): Promise<void> {
    const technicianId = process.env.EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID?.trim().toLowerCase() ?? '';
    if (!isWorkshopId(technicianId)) throw new Error('Cấu hình UUID Kỹ thuật viên Workshop trước khi đăng nhập.');
    const access = { technicianId, auth: { username, password } };
    await listAssignedTasks(access);
    session = access;
  },

  signOut(): void { session = undefined; },
  hasSession(): boolean { return session !== undefined; },

  async getTechnicianTasks(): Promise<TechnicianJobTask[]> {
    const access = getSession();
    return withCardDetails(await listAssignedTasks(access), access.auth);
  },

  async updateTaskStatus(task: TechnicianJobTask, status: JobTaskStatus): Promise<TechnicianJobTask> {
    const access = getSession();
    if (task.technician_id?.toLowerCase() !== access.technicianId ||
        !isWorkshopId(task.task_id) || !isWorkshopId(task.job_card_id)) {
      throw new Error('Công việc chưa được phân công cho Kỹ thuật viên đang đăng nhập.');
    }
    const result = await requestWithWorkshopAuth<WorkshopTaskResponse>({
      method: 'PATCH',
      url: `/services/job-cards/${task.job_card_id}/tasks/${task.task_id}/status`,
      params: { status },
    }, access.auth);
    if (result?.id !== task.task_id || result.jobCardId !== task.job_card_id ||
        result.status !== status || !isAssigned(result, access.technicianId)) {
      throw new Error('Workshop chưa xác nhận trạng thái mới. Hãy làm mới danh sách công việc.');
    }
    const updated = { ...task, ...mapTask(result) };
    if (status !== 'FINISHED') return updated;
    const card = await getCard(task.job_card_id, access.auth);
    return { ...updated, job_card_status: card?.status };
  },

  socketConnection(): { url: string; authorization: string } {
    const { auth } = getSession();
    const url = new URL('/ws/service-progress', workshopBaseUrl());
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const utf8 = encodeURIComponent(`${auth.username}:${auth.password}`)
      .replace(/%([\dA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return { url: url.href, authorization: `Basic ${btoa(utf8)}` };
  },
};
