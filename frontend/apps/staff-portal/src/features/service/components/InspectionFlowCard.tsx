import { DropdownSelect as Select } from '../../../shared/components/dropdown-select';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, ClipboardCheck, Plus, Send, ShieldCheck, Trash2, Wrench } from 'lucide-react';
import {
  createStaffJobTask,
  foremanAcceptStaffInspectionReport,
  getStaffInspectionReport,
  updateStaffInspectionReportItem,
  updateStaffJobCardTask,
  type StaffInspectionReportItem,
  type StaffJobTask,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Field, Input, formatDateTime, formatVND } from '@mekong/ui';
import { cn } from '@mekong/ui';
import {
  INSPECTION_RESULT_LABEL,
  OUT_OF_SCOPE_BRIEF,
  OUT_OF_SCOPE_GROUP_CODE,
  OUT_OF_SCOPE_GROUP_NAME,
  REPAIR_CHOICE_LABEL,
  WORK_AUTH_LABEL,
  describeInspectionDiscount,
  encodeInspectionResults,
  inspectionFeeQuote,
  inspectionGroupBrief,
  inspectionGroupsFor,
  inspectionPackageOf,
  inspectionPriceFor,
  inspectionProgress,
  inspectionScopeNote,
  parseInspectionGroupTag,
  parseInspectionProposal,
  parseInspectionResults,
  repairChoiceKey,
  type InspectionGroup,
  type InspectionPackage,
  type InspectionResult,
  type InspectionResultStatus,
  type InspectionResolution,
  type RepairChoice,
  type RepairChoiceStatus,
  type WorkAuthorization,
} from '../workflow/inspection';
import { isDiagnosisTask, type FlowMeta } from '../workflow/reception-flow';
import { useInspectionCatalog } from '../workflow/useInspectionCatalog';
import type { InspectionCatalog } from '../workflow/inspection';

/**
 * Thẻ xử lý nhánh "Chỉ kiểm tra" trên Job Card.
 *
 * - Nhập kết quả theo từng nhóm hệ thống của gói (Đạt / Cần xử lý / Chưa kiểm tra).
 * - Ghi nhận phát hiện ngoài phạm vi gói, không tự đưa vào báo giá.
 * - Khách quyết từng hạng mục: đồng ý sửa / từ chối / hẹn sửa sau.
 * - Quản đốc nghiệm thu trước khi cố vấn chốt với khách.
 * - Chốt chỉ kiểm tra, hẹn sửa sau, hoặc đồng ý sửa (mở báo giá).
 *
 * Kết quả và nghiệm thu ghi vào báo cáo kiểm tra của BE (InspectionReport API);
 * ghi chú hạng mục DIAGNOSIS vẫn được đồng bộ để BE đối chiếu khi quyết toán chỉ kiểm tra.
 * Phát hiện ngoài gói, đề xuất sửa, quyết định khách và phí thu vẫn giữ trong marker [WORKSHOP-FLOW]
 * cho đến khi BE có mô hình tương ứng.
 */

export interface InspectionFlowCardProps {
  jobCardId: string;
  status: string;
  packageCode: string;
  systems: string[];
  tasks: StaffJobTask[];
  meta: FlowMeta;
  disabled?: boolean;
  /** Vai trò người xem để fallback khi báo cáo chưa tải được (không truyền = giữ tương thích cũ). */
  viewerRoles?: string[];
  onReload: () => void;
  onNotify?: (message: string) => void;
  onPatchMeta: (patch: Partial<FlowMeta>) => Promise<void>;
  onCompleteInspection: () => Promise<void>;
  onOpenQuotation: () => void;
}

const ROLE_UPDATE_ITEMS = [
  'TECHNICIAN',
  'FOREMAN_QC',
  'SERVICE_ADVISOR',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
];
const ROLE_FOREMAN_ACCEPT = ['FOREMAN_QC', 'ADMIN', 'SYSTEM_ADMIN', 'GENERAL_MANAGER', 'MANAGER', 'GM'];
const ROLE_GENERATE_REPAIR = [
  'FOREMAN_QC',
  'SERVICE_ADVISOR',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
];
const ROLE_CHECKOUT = ['SERVICE_ADVISOR', 'FOREMAN_QC'];

const normalizeRole = (role: string) => role.replace(/^ROLE_/i, '').toUpperCase();

const RESULT_STATUSES: InspectionResultStatus[] = ['NOT_CHECKED', 'PASS', 'NEEDS_WORK'];
const CHOICE_STATUSES: RepairChoiceStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'DEFERRED'];

function rowKey(groupCode: string, item: string): string {
  return repairChoiceKey(groupCode, item);
}

function emptyRow(groupCode: string, item: string): InspectionResult {
  return { groupCode, item, status: 'NOT_CHECKED', note: '', proposal: '' };
}

function emptyExtra(): InspectionResult {
  return { groupCode: OUT_OF_SCOPE_GROUP_CODE, item: '', status: 'NEEDS_WORK', note: '', proposal: '' };
}

function newAuthId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function choiceTone(status: RepairChoiceStatus): 'success' | 'danger' | 'warn' | 'neutral' {
  if (status === 'APPROVED') return 'success';
  if (status === 'REJECTED') return 'danger';
  if (status === 'DEFERRED') return 'warn';
  return 'neutral';
}

function reportStatusOf(status?: string | null): InspectionResultStatus {
  const normalized = (status ?? '').trim().toUpperCase();
  if (normalized === 'PASS' || normalized === 'NEEDS_WORK' || normalized === 'NOT_CHECKED') {
    return normalized;
  }
  return 'NOT_CHECKED';
}

function reportItemKey(groupCode: string, item: string): string {
  return `${groupCode}|${item}`;
}

export function InspectionFlowCard(props: InspectionFlowCardProps) {
  const { catalog } = useInspectionCatalog();
  const pkg = inspectionPackageOf(props.packageCode, catalog);
  if (!pkg) return null;
  return <InspectionFlowCardBody {...props} pkg={pkg} catalog={catalog} />;
}

interface InspectionFlowCardBodyProps extends InspectionFlowCardProps {
  pkg: InspectionPackage;
  catalog: InspectionCatalog;
}

function InspectionFlowCardBody(props: InspectionFlowCardBodyProps) {
  const { jobCardId, status, systems, tasks, meta, disabled, onReload, pkg, catalog } = props;
  const systemKey = systems.join(',');
  const groups = useMemo(
    () => inspectionGroupsFor(pkg, systemKey ? systemKey.split(',') : [], catalog),
    [pkg, systemKey, catalog],
  );
  const [rows, setRows] = useState<Record<string, InspectionResult>>({});
  const [extras, setExtras] = useState<InspectionResult[]>([]);
  const [choices, setChoices] = useState<Record<string, RepairChoiceStatus>>({});
  const [authForm, setAuthForm] = useState({ reason: '', amount: '' });
  const [feeInput, setFeeInput] = useState('');
  const [feeReason, setFeeReason] = useState('');
  const [deferredNote, setDeferredNote] = useState('');
  const [tasksCreatedAt, setTasksCreatedAt] = useState(meta.repairTasksAt ?? '');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();
  const reportQuery = useQuery({
    queryKey: ['staff-inspection-report', jobCardId, pkg.code, systemKey],
    queryFn: () => getStaffInspectionReport(jobCardId),
    enabled: Boolean(jobCardId && pkg.code),
    retry: false,
    staleTime: 15_000,
  });
  const report = reportQuery.data;
  const reportItemMap = useMemo(() => {
    const map = new Map<string, StaffInspectionReportItem>();
    for (const item of report?.items ?? []) {
      map.set(reportItemKey(item.systemGroupCode, item.itemName), item);
    }
    return map;
  }, [report]);
  const reportSignature = `${report?.id ?? ''}|${report?.status ?? ''}|${report?.foremanAcceptedAt ?? ''}|${(report?.items ?? [])
    .map((item) => `${item.id}:${item.systemGroupCode}:${item.itemName}:${item.status}:${item.findings ?? ''}`)
    .join('|')}`;

  const diagnosisSignature = tasks
    .filter(isDiagnosisTask)
    .map((task) => `${task.id}:${task.status}:${task.notes ?? ''}`)
    .join('|');
  const choiceSignature = (meta.repairChoices ?? [])
    .map((choice) => `${choice.groupCode}:${choice.item}:${choice.status}`)
    .join('|');

  const groupTask = useMemo(() => {
    const map = new Map<string, StaffJobTask>();
    for (const task of tasks) {
      if (!isDiagnosisTask(task) || task.status === 'CANCELLED') continue;
      const code = parseInspectionGroupTag(task.notes);
      if (code && !map.has(code)) map.set(code, task);
    }
    return map;
  }, [tasks]);

  useEffect(() => {
    const next: Record<string, InspectionResult> = {};
    for (const group of groups) {
      const parsed = parseInspectionResults(groupTask.get(group.code)?.notes);
      for (const item of group.items) {
        const legacy = parsed.results.find((row) => row.item === item) ?? emptyRow(group.code, item);
        const reportItem = reportItemMap.get(reportItemKey(group.code, item));
        next[rowKey(group.code, item)] = reportItem
          ? {
              ...legacy,
              status: reportStatusOf(reportItem.status),
              note: reportItem.findings ?? '',
            }
          : legacy;
      }
    }
    setRows(next);
    const extraParsed = parseInspectionResults(groupTask.get(OUT_OF_SCOPE_GROUP_CODE)?.notes);
    setExtras(
      extraParsed.results.map((row) => ({ ...row, groupCode: OUT_OF_SCOPE_GROUP_CODE })),
    );
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagnosisSignature, reportSignature, pkg.code, systems.join(','), groups.length]);

  useEffect(() => {
    const next: Record<string, RepairChoiceStatus> = {};
    for (const choice of meta.repairChoices ?? []) {
      next[repairChoiceKey(choice.groupCode, choice.item)] = choice.status;
    }
    setChoices(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choiceSignature, jobCardId]);

  useEffect(() => {
    setFeeInput(meta.inspectionFee != null ? String(meta.inspectionFee) : '');
  }, [meta.inspectionFee]);

  useEffect(() => {
    setFeeReason(meta.feeOverrideReason ?? '');
  }, [meta.feeOverrideReason]);

  useEffect(() => {
    setDeferredNote(meta.resolutionNote ?? '');
  }, [meta.resolutionNote]);

  useEffect(() => {
    setTasksCreatedAt(meta.repairTasksAt ?? '');
  }, [meta.repairTasksAt, jobCardId]);

  const allResults = groups.flatMap((group) =>
    group.items.map((item) => rows[rowKey(group.code, item)] ?? emptyRow(group.code, item)),
  );
  const progress = inspectionProgress(allResults, groups);
  const packageNeedsWork = allResults.filter((row) => row.status === 'NEEDS_WORK');
  const extraFindings = extras.filter((row) => row.item.trim().length > 0);
  const findings = [...packageNeedsWork, ...extraFindings];
  const choiceOf = (row: InspectionResult): RepairChoiceStatus =>
    choices[repairChoiceKey(row.groupCode, row.item)] ?? 'PENDING';
  const approvedFindings = findings.filter((row) => choiceOf(row) === 'APPROVED');
  const rejectedCount = findings.filter((row) => choiceOf(row) === 'REJECTED').length;
  const deferredCount = findings.filter((row) => choiceOf(row) === 'DEFERRED').length;
  const unaskedCount = findings.filter((row) => choiceOf(row) === 'PENDING').length;
  const resolvedQuote = inspectionFeeQuote(
    pkg,
    (meta.resolution ?? 'PENDING') as InspectionResolution,
    groups.length,
  );
  const fullQuote = inspectionFeeQuote(pkg, 'PENDING', groups.length);
  const whatIfRepair = inspectionFeeQuote(pkg, 'REPAIR', groups.length);
  const resolution = meta.resolution ?? 'PENDING';
  const tasksCreated = Boolean(tasksCreatedAt);
  const roleCan = (allowedRoles: string[]) => {
    if (!props.viewerRoles) return true;
    const roles = new Set(props.viewerRoles.map(normalizeRole));
    return allowedRoles.some((role) => roles.has(role));
  };
  // Chỉ có vai trò kỹ thuật viên: ẩn khối nghiệm thu/quyết định khách/uỷ quyền và không tạo task mới.
  const isTechnicianOnlyViewer =
    Boolean(props.viewerRoles) &&
    roleCan(['TECHNICIAN']) &&
    !roleCan([
      'FOREMAN_QC',
      'SERVICE_ADVISOR',
      'WARRANTY_SPECIALIST',
      'ADMIN',
      'SYSTEM_ADMIN',
      'GENERAL_MANAGER',
      'MANAGER',
      'GM',
    ]);
  // BE chỉ cho SERVICE_ADVISOR và FOREMAN_QC gọi PATCH /job-cards/{id} & POST /job-cards/{id}/tasks.
  const canPatchJobMeta = !props.viewerRoles || roleCan(['SERVICE_ADVISOR', 'FOREMAN_QC']);
  const reportAccepted = report ? Boolean(report.foremanAcceptedAt || report.status === 'ACCEPTED') : false;
  // Báo cáo BE là nguồn sự thật khi đã tải được; marker chỉ dùng cho bản ghi cũ chưa có báo cáo.
  const foremanAccepted = report ? reportAccepted : Boolean(meta.foremanAccepted);
  const foremanAcceptedAt = report ? report.foremanAcceptedAt : meta.foremanAcceptedAt;
  const flowClosed = Boolean(disabled) || status === 'INSPECTION_COMPLETED';
  const canUpdateItems =
    typeof report?.canUpdateItems === 'boolean'
      ? report.canUpdateItems
      : !flowClosed && roleCan(ROLE_UPDATE_ITEMS);
  const canForemanAccept =
    (typeof report?.canForemanAccept === 'boolean'
      ? report.canForemanAccept
      : !flowClosed && roleCan(ROLE_FOREMAN_ACCEPT)) && (Boolean(report) || canPatchJobMeta);
  const canGenerateRepairTasks =
    (typeof report?.canGenerateRepairTasks === 'boolean'
      ? report.canGenerateRepairTasks
      : !flowClosed && roleCan(ROLE_GENERATE_REPAIR)) && canPatchJobMeta;
  const canCheckout =
    (typeof report?.canCheckout === 'boolean' ? report.canCheckout : !flowClosed && roleCan(ROLE_CHECKOUT)) &&
    canPatchJobMeta;
  const reportItemsEmpty = Boolean(report) && (report?.items.length ?? 0) === 0;
  const reportHasUnchecked = Boolean(report) && (report?.items ?? []).some((item) => reportStatusOf(item.status) === 'NOT_CHECKED');
  const reportIncomplete = reportItemsEmpty || reportHasUnchecked;
  const resultsLocked = flowClosed || resolution !== 'PENDING' || foremanAccepted || !canUpdateItems;
  const decisionsLocked = flowClosed || resolution !== 'PENDING' || tasksCreated || !canPatchJobMeta;
  const enteredFee = Number(feeInput.replace(/[^\d]/g, ''));
  const feeOverridden =
    feeInput.trim() !== '' && Number.isFinite(enteredFee) && enteredFee !== resolvedQuote.payable;

  const currentPackageSignature = groups
    .map((group) =>
      encodeInspectionResults(
        group.items.map((item) => rows[rowKey(group.code, item)] ?? emptyRow(group.code, item)),
      ),
    )
    .join('||');
  const savedPackageSignature = groups
    .map((group) => {
      const legacyResults = parseInspectionResults(groupTask.get(group.code)?.notes).results;
      return encodeInspectionResults(
        group.items.map((item) => {
          const legacy = legacyResults.find((row) => row.item === item) ?? emptyRow(group.code, item);
          const reportItem = reportItemMap.get(reportItemKey(group.code, item));
          return reportItem
            ? {
                ...legacy,
                status: reportStatusOf(reportItem.status),
                note: reportItem.findings ?? '',
              }
            : legacy;
        }),
      );
    })
    .join('||');
  const currentExtraSignature = encodeInspectionResults(extraFindings);
  const savedExtraSignature = encodeInspectionResults(
    parseInspectionResults(groupTask.get(OUT_OF_SCOPE_GROUP_CODE)?.notes).results,
  );
  const resultsSaved =
    progress.checked > 0 &&
    currentPackageSignature === savedPackageSignature &&
    currentExtraSignature === savedExtraSignature;

  const setRow = (groupCode: string, item: string, patch: Partial<InspectionResult>) => {
    const key = rowKey(groupCode, item);
    setRows((current) => ({
      ...current,
      [key]: {
        ...(current[key] ?? emptyRow(groupCode, item)),
        ...patch,
      },
    }));
    if (patch.status && patch.status !== 'NEEDS_WORK') {
      setChoices((current) => {
        if (!(key in current)) return current;
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  };

  const setChoice = (row: InspectionResult, status: RepairChoiceStatus) => {
    setChoices((current) => ({
      ...current,
      [repairChoiceKey(row.groupCode, row.item)]: status,
    }));
  };

  const updateExtra = (index: number, patch: Partial<InspectionResult>) => {
    setExtras((current) =>
      current.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  };

  const removeExtra = (index: number) => {
    setExtras((current) => current.filter((_, position) => position !== index));
  };

  const buildChoiceList = (): RepairChoice[] => {
    const now = new Date().toISOString();
    const list: RepairChoice[] = [];
    for (const row of findings) {
      const status = choiceOf(row);
      if (status === 'PENDING') continue;
      list.push({
        groupCode: row.groupCode,
        item: row.item.trim(),
        status,
        decidedAt: now,
      });
    }
    return list;
  };

  const saveResultsMutation = useMutation({
    mutationFn: async () => {
      if (!canUpdateItems) throw new Error('Bạn không có quyền cập nhật kết quả kiểm tra hoặc kết quả đã bị khoá.');
      if (progress.checked === 0) throw new Error('Chưa nhập kết quả nào — đánh dấu ít nhất một hạng mục.');
      // Báo cáo BE là nguồn chính; đồng bộ notes task chỉ để tương thích luồng cũ / checklist hiển thị.
      // KTV được PATCH notes task có sẵn nhưng BE không cho POST tạo task mới.
      const syncTaskNotes =
        !report || !props.viewerRoles || roleCan(['FOREMAN_QC', 'SERVICE_ADVISOR']) || isTechnicianOnlyViewer;
      let saved = 0;
      for (const group of groups) {
        const groupRows = group.items.map(
          (item) => rows[rowKey(group.code, item)] ?? emptyRow(group.code, item),
        );
        const block = encodeInspectionResults(groupRows);
        if (!block) continue;
        const task = groupTask.get(group.code);
        const brief = task
          ? parseInspectionResults(task.notes).body
          : inspectionGroupBrief({
              packageName: pkg.name,
              group,
              deepScan: pkg.deepScan,
              symptoms: undefined,
              note: meta.advisorNote,
            });
        const notes = [brief.trim(), block].filter(Boolean).join('\n\n');
        if (syncTaskNotes) {
          if (task) {
            try {
              await updateStaffJobCardTask(jobCardId, task.id, { notes });
            } catch (syncError) {
              // KTV có thể không phải người được gán task nhóm; khi đã có báo cáo thì lỗi đồng bộ notes không chặn lưu kết quả.
              if (!report) throw syncError;
            }
          } else if (!isTechnicianOnlyViewer) {
            await createStaffJobTask(jobCardId, {
              taskName: `Kiểm tra · ${group.name}`.slice(0, 128),
              standardLaborHours: 0,
              hourlyRate: 0,
              taskType: 'DIAGNOSIS',
              approvalStatus: 'NOT_REQUIRED',
              sourceType: 'ADVISOR_ADDED',
              notes,
            });
          }
        }
        if (report) {
          for (const item of group.items) {
            const row = rows[rowKey(group.code, item)] ?? emptyRow(group.code, item);
            const reportItem = reportItemMap.get(reportItemKey(group.code, item));
            if (!reportItem) continue;
            const nextStatus = reportStatusOf(row.status);
            const nextFindings = row.note.trim();
            if (
              reportStatusOf(reportItem.status) === nextStatus &&
              (reportItem.findings ?? '').trim() === nextFindings
            ) {
              continue;
            }
            await updateStaffInspectionReportItem(jobCardId, report.id, reportItem.id, {
              status: nextStatus,
              findings: nextFindings || undefined,
              ...(reportItem.assignedTechnicianId
                ? { assignedTechnicianId: reportItem.assignedTechnicianId }
                : {}),
            });
          }
        }
        saved += 1;
      }

      const extraBlock = encodeInspectionResults(
        extras
          .filter((row) => row.item.trim().length > 0)
          .map((row) => ({ ...row, groupCode: OUT_OF_SCOPE_GROUP_CODE })),
      );
      const otherTask = groupTask.get(OUT_OF_SCOPE_GROUP_CODE);
      if (extraBlock && syncTaskNotes) {
        const notes = `${OUT_OF_SCOPE_BRIEF}\n\n${extraBlock}`;
        if (otherTask) {
          try {
            await updateStaffJobCardTask(jobCardId, otherTask.id, { notes });
          } catch (syncError) {
            if (!report) throw syncError;
          }
        } else if (!isTechnicianOnlyViewer) {
          await createStaffJobTask(jobCardId, {
            taskName: OUT_OF_SCOPE_GROUP_NAME,
            standardLaborHours: 0,
            hourlyRate: 0,
            taskType: 'DIAGNOSIS',
            approvalStatus: 'NOT_REQUIRED',
            sourceType: 'ADVISOR_ADDED',
            notes,
          });
        }
      }

      if (canPatchJobMeta) {
        await props.onPatchMeta({ repairChoices: buildChoiceList() });
      }
      return saved;
    },
    onSuccess: async (saved) => {
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['staff-inspection-report', jobCardId] });
      onReload();
      props.onNotify?.(`Đã lưu kết quả kiểm tra cho ${saved} nhóm hệ thống.`);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không lưu được kết quả kiểm tra.');
    },
  });

  const createRepairMutation = useMutation({
    mutationFn: async () => {
      if (!canGenerateRepairTasks) {
        throw new Error('Bạn không có quyền tạo hạng mục sửa từ kết quả kiểm tra.');
      }
      if (!foremanAccepted) throw new Error('Quản đốc cần nghiệm thu kết quả trước khi tạo hạng mục sửa.');
      if (tasksCreated) throw new Error('Đã tạo hạng mục sửa từ kết quả kiểm tra.');
      if (approvedFindings.length === 0) {
        throw new Error('Chọn ít nhất một hạng mục khách đồng ý sửa trước khi tạo việc.');
      }
      const fallbackRate = tasks.find((task) => task.hourlyRate > 0)?.hourlyRate ?? 0;
      let created = 0;
      for (const row of approvedFindings) {
        const group = groups.find((item) => item.code === row.groupCode);
        const proposal = parseInspectionProposal(row.proposal);
        const name = proposal?.name ?? `${row.item} (${group?.name ?? OUT_OF_SCOPE_GROUP_NAME})`;
        const hours = proposal?.hours ?? 1;
        const rate = proposal?.rate ?? fallbackRate;
        if (!rate) {
          throw new Error(`Chưa có đơn giá cho "${name}" — nhập đơn giá trong đề xuất sửa.`);
        }
        const reportItem = reportItemMap.get(reportItemKey(row.groupCode, row.item));
        await createStaffJobTask(jobCardId, {
          taskName: name.slice(0, 128),
          standardLaborHours: hours,
          hourlyRate: rate,
          taskType: 'REPAIR',
          approvalStatus: 'PENDING_APPROVAL',
          ...(reportItem
            ? {
                sourceType: 'DIAGNOSIS_FINDING' as const,
                reportItemId: reportItem.id,
                approvalOrigin: 'INSPECTION_FINDING' as const,
              }
            : {
                // Phát hiện ngoài gói chưa có dòng báo cáo BE tương ứng nên dùng nguồn cố vấn thêm.
                sourceType: 'ADVISOR_ADDED' as const,
                approvalOrigin: 'EXTRA_WORK' as const,
              }),
          notes: [
            'Khách đồng ý sửa sau khi kiểm tra',
            row.groupCode === OUT_OF_SCOPE_GROUP_CODE
              ? 'Phát hiện ngoài phạm vi gói'
              : `Nhóm: ${group?.name ?? row.groupCode}`,
            row.note.trim() ? `Hiện trạng: ${row.note.trim()}` : '',
            row.proposal.trim() ? `Đề xuất: ${row.proposal.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        });
        created += 1;
      }
      const now = new Date().toISOString();
      await props.onPatchMeta({ repairTasksAt: now, repairChoices: buildChoiceList() });
      return created;
    },
    onSuccess: (created) => {
      setError('');
      setTasksCreatedAt(new Date().toISOString());
      onReload();
      props.onNotify?.(
        `Đã tạo ${created} hạng mục sửa — khách duyệt từng mục trên cổng khách hàng trước khi xưởng làm.`,
      );
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không tạo được hạng mục sửa từ kết quả.');
    },
  });

  const completeInspectionMutation = useMutation({
    mutationFn: async (input: { resolution: 'INSPECTION_ONLY' | 'REPAIR'; deferred?: boolean }) => {
      if (!foremanAccepted) throw new Error('Quản đốc cần nghiệm thu kết quả trước khi chốt với khách.');
      if (reportIncomplete) {
        throw new Error('Còn hạng mục kiểm tra chưa có kết quả — cập nhật đủ trước khi chốt.');
      }
      if (input.resolution === 'INSPECTION_ONLY' && !canCheckout) {
        throw new Error('Bạn không có quyền hoàn tất kiểm tra.');
      }
      if (input.resolution === 'REPAIR' && approvedFindings.length === 0) {
        throw new Error('Chưa có hạng mục khách đồng ý sửa — không thể chốt đồng ý sửa.');
      }
      if (input.resolution === 'REPAIR' && !tasksCreated) {
        throw new Error('Tạo hạng mục sửa khách đã đồng ý trước khi chuyển sang báo giá.');
      }
      if (input.resolution === 'INSPECTION_ONLY' && approvedFindings.length > 0) {
        throw new Error('Đã có hạng mục khách đồng ý sửa — chọn «Đồng ý sửa» hoặc đổi quyết định của khách.');
      }
      const quote = inspectionFeeQuote(pkg, input.resolution, groups.length);
      const payable =
        meta.feeOverrideReason && meta.inspectionFee != null ? meta.inspectionFee : quote.payable;
      await props.onPatchMeta({
        resolution: input.resolution,
        resolutionAt: new Date().toISOString(),
        inspectionPackage: pkg.code,
        inspectionSystems: groups.map((group) => group.code),
        inspectionFee: payable,
        deferredRepair: input.deferred ? true : undefined,
        resolutionNote: input.deferred
          ? deferredNote.trim() || 'Khách hẹn sửa ngày khác.'
          : undefined,
        repairChoices: buildChoiceList(),
      });
      if (input.resolution === 'INSPECTION_ONLY') {
        await props.onCompleteInspection();
      } else {
        props.onOpenQuotation();
      }
      return quote;
    },
    onSuccess: () => {
      setError('');
      onReload();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không chốt được quyết định của khách.');
    },
  });

  const acceptMutation = useMutation({
    mutationFn: async () => {
      if (!canForemanAccept) {
        throw new Error('Bạn không có quyền nghiệm thu báo cáo kiểm tra.');
      }
      if (report) {
        if (reportIncomplete) {
          throw new Error('Còn hạng mục kiểm tra chưa có kết quả — cập nhật đủ trước khi nghiệm thu.');
        }
        if (typeof report.canForemanAccept !== 'boolean' && !resultsSaved && !reportAccepted) {
          throw new Error('Lưu kết quả kiểm tra trước khi quản đốc nghiệm thu.');
        }
        const accepted = await foremanAcceptStaffInspectionReport(jobCardId, report.id);
        // BE tự chuyển task DIAGNOSIS đang làm sang FINISHED và trả capability mới.
        queryClient.setQueryData(['staff-inspection-report', jobCardId, pkg.code, systemKey], accepted);
        return;
      }
      await props.onPatchMeta({
        foremanAccepted: true,
        foremanAcceptedAt: new Date().toISOString(),
      });
    },
    onSuccess: async () => {
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['staff-inspection-report', jobCardId] });
      await queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', jobCardId] });
      onReload();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không ghi nhận được nghiệm thu.');
    },
  });

  // Khách đổi ý khi chưa thu phí/chưa trả xe: mở lại quyết định nhưng giữ kết quả đã nghiệm thu.
  const reopenMutation = useMutation({
    mutationFn: () =>
      props.onPatchMeta({
        resolution: 'PENDING',
        resolutionAt: undefined,
        deferredRepair: undefined,
        resolutionNote: undefined,
        inspectionFee: undefined,
        feeOverrideReason: undefined,
      }),
    onSuccess: () => {
      setError('');
      onReload();
      props.onNotify?.('Đã mở lại quyết định — kết quả kiểm tra và nghiệm thu vẫn giữ nguyên.');
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không mở lại được quyết định.');
    },
  });

  const saveFeeMutation = useMutation({
    mutationFn: async () => {
      const amount = Number(feeInput.replace(/[^\d]/g, ''));
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Phí thu không hợp lệ.');
      const override = amount !== resolvedQuote.payable;
      if (override && !feeReason.trim()) {
        throw new Error('Thu khác chính sách cần ghi lý do và người có thẩm quyền duyệt.');
      }
      await props.onPatchMeta({
        inspectionFee: Math.round(amount),
        feeOverrideReason: override ? feeReason.trim() : undefined,
      });
      return amount;
    },
    onSuccess: () => {
      setError('');
      onReload();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không lưu được phí kiểm tra.');
    },
  });

  const addAuthMutation = useMutation({
    mutationFn: async () => {
      const reason = authForm.reason.trim();
      const amount = Number(authForm.amount.replace(/[^\d]/g, ''));
      if (!reason) throw new Error('Nhập nội dung phát sinh cần khách duyệt.');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Nhập số tiền phát sinh.');
      const entry: WorkAuthorization = {
        id: newAuthId(),
        reason,
        amount,
        status: 'PENDING',
        requestedAt: new Date().toISOString(),
      };
      await props.onPatchMeta({ workAuth: [...(meta.workAuth ?? []), entry] });
      return entry;
    },
    onSuccess: () => {
      setAuthForm({ reason: '', amount: '' });
      setError('');
      onReload();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không thêm được uỷ quyền phát sinh.');
    },
  });

  const decideAuthMutation = useMutation({
    mutationFn: async (input: { id: string; status: 'APPROVED' | 'REJECTED' }) => {
      const next = (meta.workAuth ?? []).map((entry) =>
        entry.id === input.id
          ? { ...entry, status: input.status, decidedAt: new Date().toISOString() }
          : entry,
      );
      await props.onPatchMeta({ workAuth: next });
    },
    onSuccess: () => {
      setError('');
      onReload();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Không ghi nhận được quyết định.');
    },
  });

  const summaryTone: 'success' | 'brand' | 'warn' =
    progress.checked >= progress.total && progress.total > 0
      ? 'success'
      : progress.checked > 0
        ? 'brand'
        : 'warn';

  const renderChoice = (row: InspectionResult) => (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Khách quyết</span>
      <Select
        className="w-44"
        value={choiceOf(row)}
        disabled={decisionsLocked}
        onChange={(event) => setChoice(row, event.target.value as RepairChoiceStatus)}
      >
        {CHOICE_STATUSES.map((value) => (
          <option key={value} value={value}>
            {REPAIR_CHOICE_LABEL[value]}
          </option>
        ))}
      </Select>
      {choiceOf(row) !== 'PENDING' ? (
        <Badge tone={choiceTone(choiceOf(row))}>{REPAIR_CHOICE_LABEL[choiceOf(row)]}</Badge>
      ) : null}
    </div>
  );

  const renderGroup = (group: InspectionGroup) => (
    <div key={group.code} className="rounded-xl border border-line">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-mist/50 px-3 py-2">
        <div>
          <p className="text-[11.5px] font-extrabold text-ink">{group.name}</p>
          <p className="text-[10px] text-muted">{group.summary}</p>
        </div>
        <Badge tone="neutral">{group.items.length} mục</Badge>
      </div>
      <ul className="divide-y divide-line/70">
        {group.items.map((item) => {
          const row = rows[rowKey(group.code, item)] ?? emptyRow(group.code, item);
          return (
            <li key={item} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-[11.5px] font-semibold text-ink">{item}</span>
                <Select
                  className="w-36"
                  value={row.status}
                  disabled={resultsLocked}
                  onChange={(event) =>
                    setRow(group.code, item, {
                      status: event.target.value as InspectionResultStatus,
                    })
                  }
                >
                  {RESULT_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {INSPECTION_RESULT_LABEL[value]}
                    </option>
                  ))}
                </Select>
              </div>
              {row.status !== 'NOT_CHECKED' ? (
                <div className="mt-1.5 grid gap-1.5">
                  <Input
                    value={row.note}
                    disabled={resultsLocked}
                    placeholder="Hiện trạng / số đo / lưu ý"
                    onChange={(event) => setRow(group.code, item, { note: event.target.value })}
                  />
                  {row.status === 'NEEDS_WORK' ? (
                    <>
                      <Input
                        value={row.proposal}
                        disabled={resultsLocked}
                        placeholder="Đề xuất sửa: Tên hạng mục | giờ công | đơn giá"
                        onChange={(event) => setRow(group.code, item, { proposal: event.target.value })}
                      />
                      {renderChoice({ ...row, groupCode: group.code, item })}
                    </>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <Card>
      <CardHead
        title={`Kiểm tra theo gói · ${pkg.name}`}
        sub={`${pkg.summary} · ${formatVND(inspectionPriceFor(pkg, groups.length))} (${groups.length} hệ thống) · ${pkg.durationMinutes} phút`}
        action={
          <Badge tone={summaryTone}>
            {progress.checked}/{progress.total} mục đã kiểm tra
          </Badge>
        }
      />
      <div className="grid gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
          <span>
            Hệ thống:{' '}
            <strong className="text-ink">
              {groups.map((group) => group.name).join(', ') || '—'}
            </strong>
          </span>
          <span>
            Đạt: <strong className="text-emerald-700">{progress.pass}</strong>
          </span>
          <span>{inspectionScopeNote(pkg)}</span>
          <span>
            Cần xử lý: <strong className="text-amber-700">{progress.needsWork}</strong>
          </span>
          {extraFindings.length > 0 ? (
            <span>
              Ngoài gói: <strong className="text-amber-700">{extraFindings.length}</strong>
            </span>
          ) : null}
          {pkg.deepScan ? <span className="font-semibold text-brand-700">Có đọc lỗi / đo dữ liệu</span> : null}
        </div>

        {resolution === 'INSPECTION_ONLY' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-emerald-800">
              {meta.deferredRepair
                ? `Khách đã chốt chỉ kiểm tra và hẹn sửa ngày khác${meta.resolutionNote ? ` — ${meta.resolutionNote}` : ''}. Kết quả được giữ nguyên.`
                : 'Khách đã chốt chỉ kiểm tra — kết quả được giữ nguyên.'}
            </p>
            {!flowClosed && !tasksCreated && !isTechnicianOnlyViewer && canPatchJobMeta ? (
              <Button
                size="sm"
                variant="outline"
                disabled={reopenMutation.isPending}
                onClick={() => reopenMutation.mutate()}
              >
                {reopenMutation.isPending ? 'Đang mở…' : 'Mở lại quyết định'}
              </Button>
            ) : null}
          </div>
        ) : null}
        {resolution === 'REPAIR' ? (
          <p className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-[11px] font-semibold text-brand-800">
            Khách đã chốt đồng ý sửa — hoàn tất báo giá cho các hạng mục đã duyệt.
          </p>
        ) : null}

        <div className="grid gap-2 lg:grid-cols-2">{groups.map(renderGroup)}</div>

        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/40 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-800">
                Phát hiện ngoài phạm vi gói
              </p>
              <p className="mt-0.5 text-[10.5px] text-muted">
                Ghi nhận khi thấy vấn đề ngoài gói. Không tự đưa vào báo giá; khách quyết riêng từng mục.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={resultsLocked}
              onClick={() => setExtras((current) => [...current, emptyExtra()])}
            >
              <Plus size={12} /> Thêm phát hiện
            </Button>
          </div>
          {extras.length > 0 ? (
            <ul className="mt-2 grid gap-2">
              {extras.map((row, index) => (
                <li key={index} className="rounded-lg border border-line bg-white px-2.5 py-2">
                  <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <Input
                      value={row.item}
                      disabled={resultsLocked}
                      placeholder="Nội dung phát hiện (VD: cao su chân máy nứt)"
                      onChange={(event) => updateExtra(index, { item: event.target.value })}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={resultsLocked}
                      onClick={() => removeExtra(index)}
                    >
                      <Trash2 size={12} /> Bỏ
                    </Button>
                  </div>
                  <Input
                    className="mt-1.5"
                    value={row.note}
                    disabled={resultsLocked}
                    placeholder="Hiện trạng / số đo"
                    onChange={(event) => updateExtra(index, { note: event.target.value })}
                  />
                  <Input
                    className="mt-1.5"
                    value={row.proposal}
                    disabled={resultsLocked}
                    placeholder="Đề xuất sửa: Tên hạng mục | giờ công | đơn giá"
                    onChange={(event) => updateExtra(index, { proposal: event.target.value })}
                  />
                  {row.item.trim() ? renderChoice({ ...row, item: row.item.trim() }) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={resultsLocked || saveResultsMutation.isPending}
            onClick={() => saveResultsMutation.mutate()}
          >
            <ClipboardCheck size={12} /> {saveResultsMutation.isPending ? 'Đang lưu…' : 'Lưu kết quả kiểm tra'}
          </Button>
          {!isTechnicianOnlyViewer ? (
            <Button
              size="sm"
              disabled={
                decisionsLocked ||
                !foremanAccepted ||
                !canGenerateRepairTasks ||
                approvedFindings.length === 0 ||
                tasksCreated ||
                createRepairMutation.isPending
              }
              onClick={() => createRepairMutation.mutate()}
            >
              <Wrench size={12} />{' '}
              {createRepairMutation.isPending
                ? 'Đang tạo…'
                : tasksCreated
                  ? 'Đã tạo hạng mục sửa'
                  : `Tạo ${approvedFindings.length} hạng mục khách đã đồng ý`}
            </Button>
          ) : null}
        </div>
        <p className="text-[10.5px] leading-relaxed text-muted">
          {isTechnicianOnlyViewer
            ? 'Nhập kết quả và ghi chú hiện trạng cho từng hạng mục được giao rồi bấm «Lưu kết quả kiểm tra». Quản đốc sẽ nghiệm thu và cố vấn chốt phương án với khách.'
            : 'Chọn quyết định của khách cho từng mục «Cần xử lý» trước. Hạng mục sửa được tạo với trạng thái chờ khách duyệt trên cổng khách hàng; chỉ mục khách duyệt mới được thi công và vào báo giá.'}
        </p>

        {!isTechnicianOnlyViewer ? (
        <div className="rounded-xl border border-line bg-mist/40 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">
                Quản đốc nghiệm thu kết quả
              </p>
              <p className="mt-0.5 text-[10.5px] text-muted">
                Xác nhận đã kiểm tra đủ nhóm/hạng mục và số liệu đúng trước khi chốt với khách.
              </p>
            </div>
            {foremanAccepted ? (
              <Badge tone="success">
                Đã nghiệm thu
                {foremanAcceptedAt ? ` · ${formatDateTime(foremanAcceptedAt)}` : ''}
              </Badge>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={
                  disabled ||
                  !canForemanAccept ||
                  !resultsSaved ||
                  reportIncomplete ||
                  acceptMutation.isPending
                }
                onClick={() => acceptMutation.mutate()}
              >
                <ShieldCheck size={12} /> {acceptMutation.isPending ? 'Đang ghi…' : 'Nghiệm thu kết quả'}
              </Button>
            )}
          </div>
          {!foremanAccepted && reportIncomplete ? (
            <p className="mt-1.5 text-[10.5px] font-semibold text-amber-700">
              Còn {(report?.items ?? []).filter((item) => reportStatusOf(item.status) === 'NOT_CHECKED').length || (report?.items.length === 0 ? 1 : 0)} hạng mục chưa
              kiểm tra — cập nhật đủ trước khi quản đốc nghiệm thu.
            </p>
          ) : null}
          {!foremanAccepted && !canForemanAccept ? (
            <p className="mt-1.5 text-[10.5px] font-semibold text-amber-700">
              Vai trò hiện tại không được nghiệm thu báo cáo kiểm tra (chỉ quản đốc/quản lý).
            </p>
          ) : null}
          {!foremanAccepted && !reportIncomplete && progress.checked > 0 && !resultsSaved ? (
            <p className="mt-1.5 text-[10.5px] font-semibold text-amber-700">
              Lưu kết quả kiểm tra trước khi quản đốc nghiệm thu.
            </p>
          ) : null}
          {!foremanAccepted && resultsSaved && !reportIncomplete ? (
            <p className="mt-1.5 text-[10.5px] font-semibold text-amber-700">
              Cần nghiệm thu trước khi hỏi khách chốt phương án.
            </p>
          ) : null}
        </div>
        ) : foremanAccepted ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10.5px] font-semibold text-emerald-800">
            Quản đốc đã nghiệm thu kết quả kiểm tra
            {foremanAcceptedAt ? ` · ${formatDateTime(foremanAcceptedAt)}` : ''}.
          </p>
        ) : null}

        {!isTechnicianOnlyViewer ? (
        <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-3">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand-700">
            Quyết định của khách sau kiểm tra
          </p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted">
            <span>
              Đồng ý sửa: <strong className="text-emerald-700">{approvedFindings.length}</strong>
            </span>
            <span>
              Từ chối: <strong className="text-red-700">{rejectedCount}</strong>
            </span>
            <span>
              Hẹn sau: <strong className="text-amber-700">{deferredCount}</strong>
            </span>
            <span>
              Chưa hỏi: <strong className="text-ink">{unaskedCount}</strong>
            </span>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <div
              className={cn(
                'rounded-xl border bg-white p-3',
                resolution === 'INSPECTION_ONLY' ? 'border-emerald-300' : 'border-line',
              )}
            >
              <p className="text-[12px] font-extrabold text-ink">Chỉ kiểm tra</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                Trả xe với kết quả kiểm tra. Thu phí gói, không tạo báo giá sửa.
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-ink">{formatVND(fullQuote.payable)}</p>
              <Button
                size="sm"
                className="mt-2 w-full"
                variant={resolution === 'INSPECTION_ONLY' ? 'outline' : 'primary'}
                disabled={
                  flowClosed ||
                  resolution !== 'PENDING' ||
                  !foremanAccepted ||
                  !canCheckout ||
                  reportIncomplete ||
                  progress.checked === 0 ||
                  approvedFindings.length > 0 ||
                  completeInspectionMutation.isPending
                }
                onClick={() => completeInspectionMutation.mutate({ resolution: 'INSPECTION_ONLY' })}
              >
                <CheckCircle2 size={12} />{' '}
                {resolution === 'INSPECTION_ONLY' && !meta.deferredRepair
                  ? 'Đã chốt chỉ kiểm tra'
                  : 'Chốt chỉ kiểm tra'}
              </Button>
            </div>
            <div
              className={cn(
                'rounded-xl border bg-white p-3',
                resolution === 'REPAIR' ? 'border-emerald-300' : 'border-line',
              )}
            >
              <p className="text-[12px] font-extrabold text-ink">Đồng ý sửa</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                {describeInspectionDiscount(pkg.repairDiscount)} khi khách đồng ý sửa.
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-ink">{formatVND(whatIfRepair.payable)}</p>
              <Button
                size="sm"
                className="mt-2 w-full"
                variant={resolution === 'REPAIR' ? 'outline' : 'primary'}
                disabled={
                  flowClosed ||
                  resolution !== 'PENDING' ||
                  !foremanAccepted ||
                  !canGenerateRepairTasks ||
                  approvedFindings.length === 0 ||
                  !tasksCreated ||
                  completeInspectionMutation.isPending
                }
                onClick={() => completeInspectionMutation.mutate({ resolution: 'REPAIR' })}
              >
                <Send size={12} /> {resolution === 'REPAIR' ? 'Đã chuyển sửa — mở báo giá' : 'Chốt đồng ý sửa'}
              </Button>
            </div>
            <div
              className={cn(
                'rounded-xl border bg-white p-3',
                meta.deferredRepair ? 'border-amber-300' : 'border-line',
              )}
            >
              <p className="text-[12px] font-extrabold text-ink">Hẹn ngày khác sửa</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                Trả kết quả và thu phí kiểm tra; giữ khuyến nghị để mở Job Card mới khi khách quay lại.
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-ink">{formatVND(fullQuote.payable)}</p>
              <Input
                className="mt-1.5"
                value={deferredNote}
                disabled={flowClosed || resolution !== 'PENDING'}
                placeholder="Ghi chú hẹn sửa (tuỳ chọn)"
                onChange={(event) => setDeferredNote(event.target.value)}
              />
              <Button
                size="sm"
                className="mt-2 w-full"
                variant={meta.deferredRepair ? 'outline' : 'primary'}
                disabled={
                  flowClosed ||
                  resolution !== 'PENDING' ||
                  !foremanAccepted ||
                  !canCheckout ||
                  reportIncomplete ||
                  progress.checked === 0 ||
                  approvedFindings.length > 0 ||
                  completeInspectionMutation.isPending
                }
                onClick={() => completeInspectionMutation.mutate({ resolution: 'INSPECTION_ONLY', deferred: true })}
              >
                <CalendarClock size={12} />{' '}
                {meta.deferredRepair ? 'Đã chốt hẹn sửa sau' : 'Chốt hẹn sửa sau'}
              </Button>
            </div>
          </div>
          {approvedFindings.length > 0 && !tasksCreated ? (
            <p className="mt-1.5 text-[10.5px] font-semibold text-amber-700">
              Còn {approvedFindings.length} hạng mục khách đã đồng ý nhưng chưa tạo việc sửa.
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Field label="Phí kiểm tra thu thực tế" hint={`Gợi ý: ${formatVND(resolvedQuote.payable)}`}>
              <Input
                className="w-40"
                inputMode="numeric"
                value={feeInput}
                disabled={flowClosed || !canPatchJobMeta || resolution === 'INSPECTION_ONLY'}
                onChange={(event) => setFeeInput(event.target.value)}
                placeholder={String(resolvedQuote.payable)}
              />
            </Field>
            {feeOverridden || meta.feeOverrideReason ? (
              <Field label="Lý do thu khác chính sách" required>
                <Input
                  className="w-64"
                  value={feeReason}
                  disabled={flowClosed || !canPatchJobMeta || resolution === 'INSPECTION_ONLY'}
                  placeholder="VD: quản lý duyệt miễn phí cho khách quen"
                  onChange={(event) => setFeeReason(event.target.value)}
                />
              </Field>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={flowClosed || !canPatchJobMeta || resolution === 'INSPECTION_ONLY' || saveFeeMutation.isPending}
              onClick={() => saveFeeMutation.mutate()}
            >
              {saveFeeMutation.isPending ? 'Đang lưu…' : 'Lưu phí'}
            </Button>
            <span className="text-[10.5px] text-muted">Chính sách: {resolvedQuote.policy}</span>
          </div>
          {meta.feeOverrideReason ? (
            <p className="mt-1 text-[10.5px] text-amber-700">
              Đã ghi nhận thu khác chính sách — cần quản lý duyệt và lưu audit ở BE.
            </p>
          ) : null}
        </div>
        ) : null}

        {!isTechnicianOnlyViewer ? (
        <div className="rounded-xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">
              Uỷ quyền phát sinh giữa chừng
            </p>
            <Badge tone="neutral">{(meta.workAuth ?? []).length} lần</Badge>
          </div>
          <p className="mt-0.5 text-[10.5px] text-muted">
            Dùng khi phát sinh ngoài phương án khách đã duyệt. Ghi nhận ý khách trước khi làm.
          </p>
          {(meta.workAuth ?? []).length > 0 ? (
            <ul className="mt-2 grid gap-1.5">
              {(meta.workAuth ?? []).map((entry) => (
                <li key={entry.id} className="rounded-lg border border-line px-2.5 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="min-w-0 flex-1 font-semibold text-ink">{entry.reason}</span>
                    <span className="font-bold tabular-nums text-ink">{formatVND(entry.amount)}</span>
                    <Badge
                      tone={
                        entry.status === 'APPROVED' ? 'success' : entry.status === 'REJECTED' ? 'danger' : 'warn'
                      }
                    >
                      {WORK_AUTH_LABEL[entry.status]}
                    </Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-muted">
                      Xin lúc {formatDateTime(entry.requestedAt)}
                      {entry.decidedAt ? ` · chốt ${formatDateTime(entry.decidedAt)}` : ''}
                    </span>
                    {entry.status === 'PENDING' && canPatchJobMeta ? (
                      <span className="ml-auto flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={flowClosed || decideAuthMutation.isPending}
                          onClick={() => decideAuthMutation.mutate({ id: entry.id, status: 'APPROVED' })}
                        >
                          Khách đồng ý
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={flowClosed || decideAuthMutation.isPending}
                          onClick={() => decideAuthMutation.mutate({ id: entry.id, status: 'REJECTED' })}
                        >
                          Từ chối
                        </Button>
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {canPatchJobMeta ? (
          <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto] sm:items-end">
            <Field label="Nội dung phát sinh">
              <Input
                value={authForm.reason}
                disabled={flowClosed}
                placeholder="VD: thay thêm lọc gió động cơ"
                onChange={(event) => setAuthForm((current) => ({ ...current, reason: event.target.value }))}
              />
            </Field>
            <Field label="Số tiền">
              <Input
                inputMode="numeric"
                value={authForm.amount}
                disabled={flowClosed}
                placeholder="500000"
                onChange={(event) => setAuthForm((current) => ({ ...current, amount: event.target.value }))}
              />
            </Field>
            <Button
              size="sm"
              variant="outline"
              disabled={flowClosed || addAuthMutation.isPending}
              onClick={() => addAuthMutation.mutate()}
            >
              <Plus size={12} /> {addAuthMutation.isPending ? 'Đang thêm…' : 'Xin ý khách'}
            </Button>
          </div>
          ) : null}
        </div>
        ) : null}
      </div>
    </Card>
  );
}
