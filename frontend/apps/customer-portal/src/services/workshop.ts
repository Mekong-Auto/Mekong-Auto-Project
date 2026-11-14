import {
  ApiError,
  approveQuotation,
  checkPublicRecall,
  checkRecall,
  getJobCard as apiGetJobCard,
  getJobTasks,
  listJobCardsByVin,
  listQuotations,
  listWarrantyClaims,
  rejectQuotation,
  type WorkshopJobCard,
  type WorkshopJobTask,
  type WorkshopQuotation,
} from '@mekong/api-client';
import {
  demoJobCard,
  demoVehicle,
  recalls as demoRecalls,
  serviceHistory as demoHistory,
  type JobCard,
  type JobCardStage,
  type JobCardStageKey,
  type RecallItem,
  type ServiceHistoryItem,
  type VehicleLookupResult,
} from '../data/account';

export type DataSource = 'api' | 'demo';

/**
 * Danh mục VIN mẫu của đại lý (dữ liệu seed workshop).
 * Khi BE có API hồ sơ xe công khai, thay bằng dữ liệu trả về.
 */
const VEHICLE_DIRECTORY: Record<string, { model: string; year: number }> = {
  RL4BZ3CDX00000001: { model: 'Toyota Vios', year: 2026 },
  RL4BZ3CDX00000002: { model: 'Toyota Fortuner', year: 2026 },
  RL4BZ3CDX00000003: { model: 'Toyota Hilux', year: 2026 },
};

const STAGE_META: Array<{ key: JobCardStageKey; label: string; description: string }> = demoJobCard.stages.map(
  ({ key, label, description }) => ({ key, label, description }),
);

const STAGE_ORDER: JobCardStageKey[] = STAGE_META.map((stage) => stage.key);

function buildStages(status: JobCardStageKey, job: WorkshopJobCard): JobCardStage[] {
  const currentIndex = Math.max(0, STAGE_ORDER.indexOf(status));
  return STAGE_META.map((stage, index) => {
    let at: string | undefined;
    if (index === 0) at = job.createdAt;
    if (stage.key === 'IN_PROGRESS') at = job.startTime;
    if ((stage.key === 'COMPLETED' || stage.key === 'CLOSED') && job.endTime) at = job.endTime;
    if (index === currentIndex && !at) at = job.startTime ?? job.createdAt;
    return { ...stage, at: index <= currentIndex ? at : undefined };
  });
}

function stageFromStatus(status: string): JobCardStageKey {
  return (STAGE_ORDER as string[]).includes(status) ? (status as JobCardStageKey) : 'INTAKE';
}

function mapTasks(tasks: WorkshopJobTask[]): JobCard['tasks'] {
  return tasks.map((task) => ({
    id: task.id,
    name: task.taskName,
    status: task.status,
    bay: task.bayId ? `K${task.bayId}` : undefined,
    technician: task.technicianId ? 'Kỹ thuật viên' : undefined,
    hours: task.standardLaborHours ?? 0,
  }));
}

function mapQuote(quotes: WorkshopQuotation[]): JobCard['quote'] {
  const pending = quotes.find((quote) =>
    ['DRAFT', 'SENT_TO_CUSTOMER', 'PARTIALLY_APPROVED'].includes(quote.status),
  );
  const approved = [...quotes]
    .filter((quote) => quote.status === 'APPROVED')
    .sort((a, b) => (b.customerApprovedAt ?? '').localeCompare(a.customerApprovedAt ?? ''))[0];
  const latest = pending ?? approved ?? quotes[0];
  if (!latest) {
    return { id: '', labor: 0, parts: 0, tax: 0, total: 0, approved: false };
  }
  return {
    id: latest.id,
    labor: Number(latest.totalLaborCost ?? 0),
    parts: Number(latest.totalPartsCost ?? 0),
    tax: Number(latest.taxAmount ?? 0),
    total: Number(latest.grandTotal ?? 0),
    approved: latest.status === 'APPROVED',
    approvedAt: latest.customerApprovedAt,
  };
}

function toVehicleProfile(vin: string, odometer?: number) {
  if (vin === demoVehicle.vin) {
    return { ...demoVehicle, mileage: odometer ?? demoVehicle.mileage };
  }
  return {
    ...demoVehicle,
    vin,
    plate: 'Đang cập nhật',
    mileage: odometer ?? demoVehicle.mileage,
    model: 'Xe theo VIN',
    variant: '',
    modelCode: 'hilux',
  };
}

function latestQuoteStatus(quotes: WorkshopQuotation[]): string | undefined {
  const pending = quotes.find((quote) =>
    ['DRAFT', 'SENT_TO_CUSTOMER', 'PARTIALLY_APPROVED'].includes(quote.status),
  );
  return (pending ?? quotes[0])?.status;
}

function toJobCardView(
  job: WorkshopJobCard,
  quotes: WorkshopQuotation[],
  tasks: WorkshopJobTask[],
  source: DataSource,
): JobCard {
  const profile = toVehicleProfile(job.vin, job.intakeOdometer);
  const symptomsModel = job.initialSymptoms?.split(':')[0]?.trim() ?? '';
  const displayModel =
    job.vin === demoVehicle.vin
      ? `${profile.model} ${profile.variant}`.trim()
      : symptomsModel || 'Xe theo VIN';
  const status = stageFromStatus(job.status);
  const estimate = new Date(new Date(job.startTime ?? job.createdAt).getTime() + 4 * 3600 * 1000).toISOString();

  return {
    number: job.jobCardNumber,
    vin: job.vin,
    plate: profile.plate,
    model: displayModel,
    currentStage: status,
    updatedAt: job.endTime ?? job.startTime ?? job.createdAt,
    eta: estimate,
    advisor: demoJobCard.advisor,
    bay: '—',
    mileage: job.intakeOdometer,
    symptoms: job.initialSymptoms,
    stages: buildStages(status, job),
    tasks: mapTasks(tasks),
    quote: mapQuote(quotes),
    hasQuote: quotes.length > 0,
    quoteStatus: latestQuoteStatus(quotes),
    source,
  };
}

/** Lỗi "mềm" — BE chưa mở quyền hoặc chưa chạy: dùng dữ liệu demo để UI vẫn hoạt động. */
function isSoftFailure(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return [0, 401, 403, 404, 500, 502].includes(error.status);
}

async function safe<T>(task: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (isSoftFailure(error)) return fallback;
    throw error;
  }
}

export async function loadJobCard(vin: string): Promise<{ jobCard: JobCard; source: DataSource }> {
  try {
    const list = await listJobCardsByVin(vin);
    if (list.length > 0) {
      const latest = [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )[0];
      const [detail, tasks, quotes] = await Promise.all([
        apiGetJobCard(latest.id),
        safe(() => getJobTasks(latest.id), [] as WorkshopJobTask[]),
        safe(() => listQuotations(latest.id), [] as WorkshopQuotation[]),
      ]);
      return { jobCard: toJobCardView(detail, quotes, tasks, 'api'), source: 'api' };
    }
  } catch {
    // rơi xuống dữ liệu demo
  }
  return { jobCard: demoJobCard, source: 'demo' };
}

const RECALL_FALLBACK: RecallItem[] = demoRecalls;

function mapRecall(campaigns: Array<{ campaignId: string; campaignName: string; requiredPartCode: string; laborHours: number }>): RecallItem[] {
  return campaigns.map((campaign) => ({
    id: campaign.campaignId,
    campaign: campaign.campaignId,
    description: campaign.campaignName,
    requiredPart: campaign.requiredPartCode,
    laborHours: campaign.laborHours,
    status: 'CẦN XỬ LÝ',
    issuedAt: new Date().toISOString().slice(0, 10),
  }));
}

/** Tra cứu công khai: chỉ trả kết quả triệu hồi, không có dữ liệu chủ xe. */
async function loadPublicLookup(
  vin: string,
): Promise<VehicleLookupResult & { source: DataSource }> {
  try {
    const recall = await checkPublicRecall(vin);
    const recalls = recall.recallFound ? mapRecall(recall.campaigns) : [];
    const summary = VEHICLE_DIRECTORY[vin];
    if (!summary && recalls.length === 0) {
      return { found: false, mode: 'public', query: vin, recalls: [], history: [], source: 'api' };
    }
    return {
      found: true,
      mode: 'public',
      query: vin,
      vehicleSummary: summary,
      recalls,
      history: [],
      source: 'api',
    };
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      return { found: false, mode: 'public', query: vin, recalls: [], history: [], source: 'api' };
    }
    throw error;
  }
}

export async function loadLookup(
  vin: string,
  authenticated = false,
): Promise<VehicleLookupResult & { source: DataSource }> {
  if (!authenticated) {
    return loadPublicLookup(vin);
  }

  try {
    const [jobs, claims] = await Promise.all([
      listJobCardsByVin(vin),
      safe(() => listWarrantyClaims(vin), []),
    ]);
    const recall = await safe(() => checkRecall(vin), null);

    const sorted = [...jobs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const active = sorted.find((job) => !['COMPLETED', 'CLOSED'].includes(job.status));
    const history: ServiceHistoryItem[] = sorted
      .filter((job) => ['COMPLETED', 'CLOSED'].includes(job.status))
      .map((job) => ({
        id: job.id,
        date: (job.endTime ?? job.createdAt).slice(0, 10),
        km: job.intakeOdometer,
        title: `Dịch vụ ${job.jobCardNumber}`,
        type: job.serviceType === 'PERIODIC_MAINTENANCE' ? 'Bảo dưỡng' : 'Sửa chữa',
        dealer: 'Mekong Auto Biên Hòa',
        cost: 0,
      }));

    if (jobs.length === 0 && claims.length === 0) {
      // Không có dữ liệu hồ sơ: nếu là VIN demo thì giữ trải nghiệm demo,
      // ngược lại coi như VIN không thuộc tài khoản và chỉ trả kết quả triệu hồi.
      if (vin === demoVehicle.vin) {
        return { ...fallbackLookup(vin), mode: 'owner', source: 'demo' };
      }
      const publicResult = await loadPublicLookup(vin);
      return { ...publicResult, notOwner: true };
    }

    const profile = toVehicleProfile(vin, active?.intakeOdometer);
    const symptomsModel = active?.initialSymptoms?.split(':')[0]?.trim();
    if (symptomsModel && vin !== demoVehicle.vin) profile.model = symptomsModel;

    return {
      found: true,
      mode: 'owner',
      profileKnown: vin === demoVehicle.vin,
      vehicleSummary: VEHICLE_DIRECTORY[vin] ?? (symptomsModel ? { model: symptomsModel } : undefined),
      query: vin,
      vehicle: profile,
      recalls: recall?.recallFound ? mapRecall(recall.campaigns) : [],
      history,
      activeJobCard: active
        ? toJobCardView(active, [], [], 'api')
        : undefined,
      source: 'api',
    };
  } catch {
    if (vin === demoVehicle.vin) {
      return { ...fallbackLookup(vin), mode: 'owner', source: 'demo' };
    }
    return loadPublicLookup(vin);
  }
}

function fallbackLookup(vin: string): VehicleLookupResult {
  return {
    found: true,
    mode: 'owner',
    query: vin,
    vehicle: toVehicleProfile(vin),
    recalls: RECALL_FALLBACK,
    history: demoHistory,
    activeJobCard: demoJobCard,
  };
}

export async function loadWarranty(vin: string): Promise<{
  vehicle: ReturnType<typeof toVehicleProfile>;
  history: ServiceHistoryItem[];
  recalls: RecallItem[];
  source: DataSource;
}> {
  const lookup = await loadLookup(vin, true);
  return {
    vehicle: lookup.vehicle ?? toVehicleProfile(vin),
    history: lookup.history,
    recalls: lookup.recalls,
    source: lookup.source,
  };
}

/** Khách duyệt / từ chối báo giá — gọi thẳng workshop-service. */
export async function approveQuote(quotationId: string): Promise<void> {
  await approveQuotation(quotationId);
}

export async function rejectQuote(quotationId: string, reason?: string): Promise<void> {
  await rejectQuotation(quotationId, reason);
}
