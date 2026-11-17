import {
  ApiError,
  approveQuotation,
  checkPublicRecall,
  getJobCard as apiGetJobCard,
  getJobTasks,
  listJobCardsByVin,
  listQuotations,
  rejectQuotation,
  workshopHttp,
} from '@mekong/api-client';
import {
  demoJobCard,
  demoVehicle,
  recalls as demoRecalls,
  serviceHistory as demoHistory,
  type CustomerVehicle,
  type JobCard,
  type JobCardStage,
  type JobCardStageKey,
  type JobCardStatus,
  type RecallItem,
  type ServiceHistoryItem,
  type VehicleLookupResult,
} from '../data/account';

export type DataSource = 'api' | 'demo';

type JobTaskStatus = JobCard['tasks'][number]['status'];

interface JobCardApi {
  id: string;
  jobCardNumber: string;
  vin: string;
  serviceType?: string;
  status: string;
  createdAt: string;
  startTime?: string;
  endTime?: string;
  promisedAt?: string;
  bayNumber?: string;
  advisorName?: string;
  technicianNames?: string[];
  statusHistory?: Array<{ status: string; changedAt: string; changedBy?: string }>;
  cancelledReason?: string;
  intakeOdometer?: number;
  initialSymptoms?: string;
}

interface JobTaskApi {
  id: string;
  taskName: string;
  status: string;
  standardLaborHours?: number;
  technicianId?: string;
  bayId?: number;
}

interface QuotationApi {
  id: string;
  status: string;
  totalLaborCost?: number;
  totalPartsCost?: number;
  taxAmount?: number;
  grandTotal?: number;
  customerApprovedAt?: string;
}

interface VehicleProfileApi {
  vin: string;
  brand?: string;
  model?: string;
  variant?: string;
  licensePlate?: string;
  productionYear?: number;
  color?: string;
  currentMileage?: number;
  warrantyEndDate?: string;
  warrantyKmLimit?: number;
}

interface VehicleServiceHistoryApi {
  jobCardId: string;
  jobCardNumber: string;
  completedAt?: string;
  totalAmount?: number;
  services?: string[];
}

interface RecallCheckApi {
  vin: string;
  recallFound: boolean;
  campaigns?: Array<{
    campaignId: string;
    campaignName: string;
    requiredPartCode: string;
    laborHours: number;
  }>;
}

const STAGE_META: Array<{ key: JobCardStageKey; label: string; description: string }> = demoJobCard.stages.map(
  ({ key, label, description }) => ({ key, label, description }),
);

const STAGE_ORDER: JobCardStageKey[] = STAGE_META.map((stage) => stage.key);

const BARE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/** workshop-service lưu timestamp UTC nhưng trả LocalDateTime không kèm offset. */
function asUtc(value?: string): string | undefined {
  return value && BARE_TIMESTAMP.test(value) ? `${value}Z` : value;
}

function buildStages(status: JobCardStageKey, job: JobCardApi): JobCardStage[] {
  const currentIndex = Math.max(0, STAGE_ORDER.indexOf(status));
  const historyAt = new Map(
    (job.statusHistory ?? []).map((entry) => [entry.status, asUtc(entry.changedAt)]),
  );

  return STAGE_META.map((stage, index) => {
    const fallbackAt = asUtc(
      stage.key === 'INTAKE'
        ? job.createdAt
        : stage.key === 'IN_PROGRESS'
          ? job.startTime
          : stage.key === 'COMPLETED' || stage.key === 'CLOSED'
            ? job.endTime
            : undefined,
    );
    const at = historyAt.get(stage.key) ?? fallbackAt;
    return { ...stage, at: index <= currentIndex ? at : undefined };
  });
}

function stageFromStatus(status: string): JobCardStageKey {
  return (STAGE_ORDER as string[]).includes(status) ? (status as JobCardStageKey) : 'INTAKE';
}

function mapTasks(tasks: JobTaskApi[]): JobCard['tasks'] {
  return tasks.map((task) => ({
    id: task.id,
    name: task.taskName,
    status: task.status as JobTaskStatus,
    bay: task.bayId ? `K${task.bayId}` : undefined,
    technician: task.technicianId ? 'Kỹ thuật viên' : undefined,
    hours: task.standardLaborHours ?? 0,
  }));
}

function lastMatchingIndex(
  quotes: QuotationApi[],
  predicate: (quote: QuotationApi) => boolean,
): number {
  for (let index = quotes.length - 1; index >= 0; index -= 1) {
    if (predicate(quotes[index])) return index;
  }
  return -1;
}

function mapQuote(quotes: QuotationApi[]): JobCard['quote'] {
  const actionableIndex = lastMatchingIndex(
    quotes,
    (quote) => quote.status === 'SENT_TO_CUSTOMER' || quote.status === 'PARTIALLY_APPROVED',
  );
  const rejectedIndex = lastMatchingIndex(quotes, (quote) => quote.status === 'REJECTED');
  const approved = quotes
    .map((quote, index) => ({ quote, index }))
    .filter(({ quote }) => quote.status === 'APPROVED')
    .sort(
      (a, b) =>
        (asUtc(b.quote.customerApprovedAt) ?? '').localeCompare(
          asUtc(a.quote.customerApprovedAt) ?? '',
        ) || b.index - a.index,
    )[0];

  let latest: QuotationApi | undefined;
  if (actionableIndex >= 0) {
    latest = quotes[actionableIndex];
  } else if (rejectedIndex >= 0 && (!approved || rejectedIndex > approved.index)) {
    // API trả theo thứ tự tạo; quotation bị từ chối sau cùng là báo giá hiện tại.
    latest = quotes[rejectedIndex];
  } else if (approved) {
    latest = approved.quote;
  } else {
    latest = quotes.at(-1);
  }

  if (!latest) {
    return { id: '', labor: 0, parts: 0, tax: 0, total: 0, approved: false, canApprove: false };
  }

  return {
    id: latest.id,
    labor: Number(latest.totalLaborCost ?? 0),
    parts: Number(latest.totalPartsCost ?? 0),
    tax: Number(latest.taxAmount ?? 0),
    total: Number(latest.grandTotal ?? 0),
    approved: latest.status === 'APPROVED',
    approvedAt: asUtc(latest.customerApprovedAt),
    status: latest.status,
    canApprove: ['SENT_TO_CUSTOMER', 'PARTIALLY_APPROVED'].includes(latest.status),
  };
}

function nextServiceKm(mileage: number): number {
  return Math.max(5_000, Math.ceil((mileage + 1) / 5_000) * 5_000);
}

function mapVehicle(
  profile: VehicleProfileApi,
  mileage: number | undefined,
  jobs: JobCardApi[],
): CustomerVehicle {
  const latestMileage = Math.max(
    0,
    profile.currentMileage ?? 0,
    mileage ?? 0,
    ...jobs.map((job) => job.intakeOdometer ?? 0),
  );
  const model = [profile.brand, profile.model].filter(Boolean).join(' ').trim() || 'Xe theo VIN';

  return {
    vin: profile.vin,
    plate: profile.licensePlate?.trim() || 'Đang cập nhật',
    model,
    variant: profile.variant?.trim() ?? '',
    modelCode: (profile.model ?? '').trim().toLowerCase().replace(/\s+/g, '-'),
    color: profile.color?.trim() || 'Đang cập nhật',
    year: profile.productionYear ?? new Date().getFullYear(),
    // workshop-service chưa trả ngày bàn giao; để trống để UI hiển thị "Chưa cập nhật".
    deliveredAt: '',
    mileage: latestMileage,
    nextServiceKm: nextServiceKm(latestMileage),
    warranty: {
      activatedAt: '',
      expiresAt: profile.warrantyEndDate ?? '',
      kmLimit: profile.warrantyKmLimit ?? 100_000,
      coverage: demoVehicle.warranty.coverage,
    },
  };
}

function mapHistory(history: VehicleServiceHistoryApi[], jobs: JobCardApi[]): ServiceHistoryItem[] {
  const jobById = new Map(jobs.map((job) => [job.id, job]));

  return [...history]
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
    .map((item) => {
      const job = jobById.get(item.jobCardId);
      const services = item.services ?? [];
      return {
        id: item.jobCardId,
        date: asUtc(item.completedAt) ?? '',
        km: job?.intakeOdometer,
        title: services.length > 0 ? services.join(' · ') : `Dịch vụ ${item.jobCardNumber}`,
        type:
          job?.serviceType === 'RECALL'
            ? 'Bảo hành'
            : job?.serviceType === 'PERIODIC_MAINTENANCE'
              ? 'Bảo dưỡng'
              : 'Sửa chữa',
        dealer: 'Mekong Auto',
        cost: Number(item.totalAmount ?? 0),
      };
    });
}

function toJobCardView(
  job: JobCardApi,
  quotes: QuotationApi[],
  tasks: JobTaskApi[],
  vehicle: VehicleProfileApi | null,
  source: DataSource,
): JobCard {
  const profile = vehicle ? mapVehicle(vehicle, job.intakeOdometer, [job]) : null;
  const status = stageFromStatus(job.status);
  const quote = mapQuote(quotes);
  const updatedAt =
    asUtc(job.statusHistory?.at(-1)?.changedAt ?? job.endTime ?? job.startTime ?? job.createdAt) ??
    '';

  return {
    number: job.jobCardNumber,
    vin: job.vin,
    plate: profile?.plate ?? 'Đang cập nhật',
    model: profile ? `${profile.model} ${profile.variant}`.trim() : 'Xe theo VIN',
    status: job.status as JobCardStatus,
    currentStage: status,
    updatedAt,
    eta: asUtc(job.promisedAt),
    advisor: {
      name: job.advisorName?.trim() || 'Cố vấn dịch vụ',
      phone: undefined,
    },
    bay: job.bayNumber?.trim() || '—',
    mileage: job.intakeOdometer ?? profile?.mileage,
    symptoms: job.initialSymptoms ?? '',
    stages: buildStages(status, job),
    tasks: mapTasks(tasks),
    quote,
    hasQuote: quotes.length > 0,
    quoteStatus: quote.status,
    cancelledReason: job.cancelledReason,
    source,
  };
}

function isDemoFallback(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return [0, 401, 502, 503].includes(error.status);
}

function isOptionalFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return [0, 401, 403, 404, 500, 502, 503].includes(error.status);
}

async function optional<T>(task: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (isOptionalFailure(error)) return fallback;
    throw error;
  }
}

async function getVehicleProfile(vin: string): Promise<VehicleProfileApi> {
  const { data } = await workshopHttp.get<VehicleProfileApi>(`/vehicles/${encodeURIComponent(vin)}`);
  return data;
}

async function getServiceHistory(vin: string): Promise<VehicleServiceHistoryApi[]> {
  const { data } = await workshopHttp.get<VehicleServiceHistoryApi[]>(
    `/vehicles/${encodeURIComponent(vin)}/service-history`,
  );
  return data;
}

async function getJobCardList(vin: string): Promise<JobCardApi[]> {
  return (await listJobCardsByVin(vin)) as unknown as JobCardApi[];
}

export async function loadJobCard(
  vin: string,
): Promise<{ jobCard: JobCard | null; source: DataSource }> {
  try {
    const jobs = await getJobCardList(vin);
    if (jobs.length === 0) return { jobCard: null, source: 'api' };

    const latest = [...jobs].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0];

    const [detail, tasks, quotes, vehicle] = await Promise.all([
      apiGetJobCard(latest.id),
      optional(() => getJobTasks(latest.id), [] as JobTaskApi[]),
      optional(() => listQuotations(latest.id), [] as QuotationApi[]),
      optional(() => getVehicleProfile(vin), null as VehicleProfileApi | null),
    ]);

    return {
      jobCard: toJobCardView(
        detail as unknown as JobCardApi,
        quotes as unknown as QuotationApi[],
        tasks as unknown as JobTaskApi[],
        vehicle,
        'api',
      ),
      source: 'api',
    };
  } catch (error) {
    if (isDemoFallback(error)) return { jobCard: demoJobCard, source: 'demo' };
    throw error;
  }
}

function mapRecall(campaigns: NonNullable<RecallCheckApi['campaigns']>): RecallItem[] {
  return campaigns.map((campaign) => ({
    id: campaign.campaignId,
    campaign: campaign.campaignId,
    description: campaign.campaignName,
    requiredPart: campaign.requiredPartCode,
    laborHours: campaign.laborHours,
    status: 'CẦN XỬ LÝ',
    issuedAt: '',
  }));
}

/** Tra cứu công khai: chỉ trả kết quả triệu hồi, không có dữ liệu chủ xe. */
export async function loadPublicLookup(
  vin: string,
): Promise<VehicleLookupResult & { source: DataSource }> {
  try {
    const recall = await checkPublicRecall(vin);
    return {
      found: true,
      query: vin,
      recalls: recall.recallFound ? mapRecall(recall.campaigns ?? []) : [],
      source: 'api',
    };
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      return { found: false, query: vin, recalls: [], source: 'api' };
    }
    throw error;
  }
}

export async function loadLookup(
  vin: string,
  _authenticated = false,
): Promise<VehicleLookupResult & { source: DataSource }> {
  return loadPublicLookup(vin);
}

export async function loadWarranty(vin: string): Promise<{
  vehicle: CustomerVehicle;
  history: ServiceHistoryItem[];
  recalls: RecallItem[];
  source: DataSource;
}> {
  try {
    const profile = await getVehicleProfile(vin);
    const [history, jobs, recall] = await Promise.all([
      optional(() => getServiceHistory(vin), [] as VehicleServiceHistoryApi[]),
      optional(() => getJobCardList(vin), [] as JobCardApi[]),
      optional(
        async () => (await checkPublicRecall(vin)) as unknown as RecallCheckApi,
        null as RecallCheckApi | null,
      ),
    ]);

    return {
      vehicle: mapVehicle(profile, undefined, jobs),
      history: mapHistory(history, jobs),
      recalls: recall?.recallFound ? mapRecall(recall.campaigns ?? []) : [],
      source: 'api',
    };
  } catch (error) {
    if (isDemoFallback(error)) {
      return { vehicle: demoVehicle, history: demoHistory, recalls: demoRecalls, source: 'demo' };
    }
    throw error;
  }
}

/** Khách duyệt / từ chối báo giá — gọi thẳng workshop-service. */
export async function approveQuote(quotationId: string): Promise<void> {
  await approveQuotation(quotationId);
}

export async function rejectQuote(quotationId: string, reason?: string): Promise<void> {
  await rejectQuotation(quotationId, reason);
}
