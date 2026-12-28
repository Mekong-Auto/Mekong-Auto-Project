import {
  ApiError,
  approveQuotation,
  checkPublicRecall,
  decideJobTaskApproval,
  getCustomerVehicleLifecycle,
  getJobCard as apiGetJobCard,
  getJobTasks,
  listJobCardsByVin,
  listQuotations,
  rejectQuotation,
  workshopHttp,
  type CustomerVehicleLifecycle,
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
  advisorPhone?: string;
  technicianNames?: string[];
  statusHistory?: Array<{ status: string; changedAt: string; changedBy?: string }>;
  cancelledReason?: string;
  intakeOdometer?: number;
  initialSymptoms?: string;
  currentQuotationId?: string;
}

interface JobTaskApi {
  id: string;
  taskName: string;
  status: string;
  standardLaborHours?: number;
  technicianId?: string;
  technicianName?: string;
  bayId?: number;
  bayNumber?: string;
  /** NOT_REQUIRED | PENDING_APPROVAL | APPROVED | REJECTED */
  approvalStatus?: string | null;
  notes?: string | null;
}

interface QuotationApi {
  id: string;
  status: string;
  totalLaborCost?: number;
  totalPartsCost?: number;
  taxAmount?: number;
  grandTotal?: number;
  customerApprovedAt?: string;
  customerRejectedAt?: string;
  quotationVersion?: number;
  updatedAt?: string;
  /** workshop-service đánh dấu báo giá đang có hiệu lực bằng cờ `current`. */
  current?: boolean;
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
  deliveredAt?: string;
  modelCode?: string;
  nextServiceKm?: number;
}

interface VehicleServiceHistoryApi {
  jobCardId: string;
  jobCardNumber: string;
  completedAt?: string;
  totalAmount?: number;
  services?: string[];
  intakeOdometer?: number;
  serviceType?: string;
  dealerName?: string;
}

interface RecallCheckApi {
  vin: string;
  recallFound: boolean;
  campaigns?: Array<{
    campaignId: string;
    campaignName: string;
    requiredPartCode: string;
    laborHours: number;
    issuedAt?: string;
    /** REPLACE_ALL | INSPECT_AND_REPLACE | SOFTWARE_UPDATE | INSPECT_ONLY — optional, BE bổ sung sau. */
    remedyType?: string;
  }>;
}

const STAGE_META: Array<{ key: JobCardStageKey; label: string; description: string }> = demoJobCard.stages.map(
  ({ key, label, description }) => ({ key, label, description }),
);

const STAGE_ORDER: JobCardStageKey[] = STAGE_META.map((stage) => stage.key);

const BARE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/** workshop-service hiện trả timestamp có offset; chỉ thêm Z cho dữ liệu cũ không kèm offset. */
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
  if (status === 'WAITING_PARTS') return 'IN_PROGRESS';
  if (status === 'INSPECTING') return 'INTAKE';
  if (status === 'INSPECTION_COMPLETED') return 'COMPLETED';
  return (STAGE_ORDER as string[]).includes(status) ? (status as JobCardStageKey) : 'INTAKE';
}

function mapTasks(tasks: JobTaskApi[]): JobCard['tasks'] {
  return tasks.map((task) => ({
    id: task.id,
    name: task.taskName,
    status: task.status as JobTaskStatus,
    bay: task.bayNumber?.trim() || (task.bayId ? `K${task.bayId}` : undefined),
    technician: task.technicianName?.trim() || (task.technicianId ? 'Kỹ thuật viên' : undefined),
    hours: task.standardLaborHours ?? 0,
    approvalStatus: task.approvalStatus ?? null,
    notes: task.notes ?? null,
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

function mapQuoteHistory(quotes: QuotationApi[]): NonNullable<JobCard['quoteHistory']> {
  return quotes
    .map((quote) => ({
      version: quote.quotationVersion ?? 0,
      status: quote.status,
      labor: quote.totalLaborCost ?? 0,
      parts: quote.totalPartsCost ?? 0,
      tax: quote.taxAmount ?? 0,
      total: quote.grandTotal ?? 0,
      approvedAt: asUtc(quote.customerApprovedAt),
    }))
    .sort((a, b) => a.version - b.version);
}

function mapQuote(
  quotes: QuotationApi[],
  currentQuotationId?: string,
): JobCard['quote'] {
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
  const flagged = quotes.find((quote) => quote.current === true);
  const byId = currentQuotationId
    ? quotes.find((quote) => quote.id === currentQuotationId)
    : undefined;
  if (byId) {
    latest = byId;
  } else if (flagged) {
    latest = flagged;
  } else if (actionableIndex >= 0) {
    latest = quotes[actionableIndex];
  } else if (rejectedIndex >= 0 && (!approved || rejectedIndex > approved.index)) {
    // Fallback cho dữ liệu cũ chưa có cờ current: báo giá bị từ chối sau cùng là hiện tại.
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
    modelCode:
      profile.modelCode?.trim().toLowerCase() ||
      (profile.model ?? '').trim().toLowerCase().replace(/\s+/g, '-'),
    color: profile.color?.trim() || 'Đang cập nhật',
    year: profile.productionYear ?? new Date().getFullYear(),
    deliveredAt: profile.deliveredAt ?? '',
    mileage: latestMileage,
    nextServiceKm: profile.nextServiceKm ?? nextServiceKm(latestMileage),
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
      const serviceType = item.serviceType ?? job?.serviceType;
      return {
        id: item.jobCardId,
        date: asUtc(item.completedAt) ?? '',
        km: item.intakeOdometer ?? job?.intakeOdometer,
        title: services.length > 0 ? services.join(' · ') : `Dịch vụ ${item.jobCardNumber}`,
        type:
          serviceType === 'RECALL'
            ? 'Bảo hành'
            : serviceType === 'PERIODIC_MAINTENANCE'
              ? 'Bảo dưỡng'
              : 'Sửa chữa',
        dealer: item.dealerName?.trim() || 'Mekong Auto',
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
  const visibleQuotes = quotes.filter((quote) => quote.status !== 'DRAFT');
  const quote = mapQuote(visibleQuotes, job.currentQuotationId);
  const updatedAt =
    asUtc(job.statusHistory?.at(-1)?.changedAt ?? job.endTime ?? job.startTime ?? job.createdAt) ??
    '';

  return {
    id: job.id,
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
      phone: job.advisorPhone?.trim() || undefined,
    },
    bay: job.bayNumber?.trim() || '—',
    mileage: job.intakeOdometer ?? profile?.mileage,
    symptoms: job.initialSymptoms ?? '',
    stages: buildStages(status, job),
    tasks: mapTasks(tasks),
    quote,
    hasQuote: visibleQuotes.length > 0,
    quoteStatus: quote.status,
    quoteHistory: visibleQuotes.length > 0 ? mapQuoteHistory(visibleQuotes) : undefined,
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

/** Mã dòng xe chuẩn (COROLLA-CROSS…) để gọi danh mục có thao tác riêng của dòng xe. */
export async function getVehicleModelCode(vin: string): Promise<string | null> {
  const profile = await getVehicleProfile(vin);
  return profile.modelCode?.trim() || null;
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
      optional(
        async () => (await getJobTasks(latest.id)) as unknown as JobTaskApi[],
        [] as JobTaskApi[],
      ),
      optional(
        async () => (await listQuotations(latest.id)) as unknown as QuotationApi[],
        [] as QuotationApi[],
      ),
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
    issuedAt: campaign.issuedAt ?? '',
    remedyType: campaign.remedyType,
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

/** Khách duyệt / từ chối hạng mục đang PENDING_APPROVAL; từ chối bắt buộc lý do. */
export async function decideTaskApproval(
  jobCardId: string,
  taskId: string,
  status: 'APPROVED' | 'REJECTED',
  reason?: string,
): Promise<void> {
  await decideJobTaskApproval(jobCardId, taskId, status, reason);
}

export interface MaintenanceReminder {
  vin: string;
  brand?: string;
  model?: string;
  currentMileage?: number;
  expectedMileage?: number;
  expectedDate?: string;
  status?: 'OVERDUE' | 'DUE_SOON' | 'UPCOMING' | string;
}

/** GET /maintenance-reminders/mine — nhắc bảo dưỡng do BE tính theo gói bảo dưỡng. */
export async function listMyMaintenanceReminders(): Promise<MaintenanceReminder[]> {
  const { data } = await workshopHttp.get<MaintenanceReminder[]>('/maintenance-reminders/mine');
  return data;
}

export interface WarrantyClaimItem {
  id: number;
  vin: string;
  customerName?: string | null;
  issueDescription?: string | null;
  status?: string | null;
  claimDate?: string | null;
  evidenceImages?: string | null;
}

/** GET /warranty-claims/mine — hồ sơ bảo hành hãng của các xe thuộc tài khoản. */
export async function listMyWarrantyClaims(): Promise<WarrantyClaimItem[]> {
  const { data } = await workshopHttp.get<WarrantyClaimItem[]>('/warranty-claims/mine');
  return data;
}

export interface JobCardSummary {
  id: string;
  jobCardNumber: string;
  status: string;
  serviceType?: string;
  createdAt?: string;
  endTime?: string;
}

/** Danh sách job card của VIN (BE giới hạn theo khách đang đăng nhập). */
export async function listJobCardSummaries(vin: string): Promise<JobCardSummary[]> {
  const { data } = await workshopHttp.get<JobCardSummary[]>('/job-cards', { params: { vin } });
  return data;
}

export interface CsatSurvey {
  jobCardId: string;
  rating: number;
  comment?: string;
  createdAt?: string;
}

/** GET /job-cards/{id}/csat — 404 khi job card chưa được đánh giá. */
export async function getCsatSurvey(jobCardId: string): Promise<CsatSurvey | null> {
  try {
    const { data } = await workshopHttp.get<CsatSurvey>(`/job-cards/${jobCardId}/csat`);
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** GET /vehicles/{vin}/lifecycle — hồ sơ vòng đời xe 360° cho chủ xe đăng nhập. */
export async function getMyVehicleLifecycle(
  vin: string,
  params: { fromDate?: string; toDate?: string } = {},
): Promise<CustomerVehicleLifecycle> {
  return getCustomerVehicleLifecycle(vin, params);
}

/** POST /job-cards/{id}/csat — chỉ job card COMPLETED và mỗi job card một lần. */
export async function submitCsatSurvey(
  jobCardId: string,
  rating: number,
  comment?: string,
): Promise<CsatSurvey> {
  const { data } = await workshopHttp.post<CsatSurvey>(`/job-cards/${jobCardId}/csat`, {
    rating,
    comment,
  });
  return data;
}
