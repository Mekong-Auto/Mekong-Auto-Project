import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { getStaffServiceBays, listStaffJobCards, listStaffTechnicians } from '@mekong/api-client';
import { Badge, Button, Card, CardHead, EmptyState, Field, PageHeader, Select } from '@mekong/ui';
import { cn } from '@mekong/ui';
import {
  WEEK_BLOCKS,
  currentBlockId,
  readTechLevels,
  readWeekRoster,
  shiftWeekKey,
  toDateKey,
  weekLabel,
  weekStartOf,
  writeTechLevels,
  writeWeekRoster,
  type BlockId,
  type TechLevel,
  type WeekRoster,
} from '../../features/service/dispatch/roster-store';

const OPEN_STATUSES = ['INTAKE', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'QC_PENDING', 'QC_PASSED', 'PAYMENT_PENDING'];

export function DispatchPage() {
  const [weekKey, setWeekKey] = useState(() => toDateKey(weekStartOf()));
  const [roster, setRoster] = useState<WeekRoster>(() => readWeekRoster(toDateKey(weekStartOf())));
  const [levels, setLevels] = useState<Record<string, TechLevel>>(() => readTechLevels());
  const [leadBay, setLeadBay] = useState('');
  const [leadTech, setLeadTech] = useState('');
  const [helperBlock, setHelperBlock] = useState<BlockId>(currentBlockId());
  const [helperBay, setHelperBay] = useState('');
  const [helperTech, setHelperTech] = useState('');
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    setRoster(readWeekRoster(weekKey));
  }, [weekKey]);

  const baysQuery = useQuery({
    queryKey: ['staff-service-bays'],
    queryFn: () => getStaffServiceBays(),
    staleTime: 30_000,
    retry: false,
  });
  const techniciansQuery = useQuery({
    queryKey: ['staff-technicians'],
    queryFn: () => listStaffTechnicians(),
    staleTime: 60_000,
    retry: false,
  });
  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 30_000,
  });

  const bays = useMemo(() => [...(baysQuery.data ?? [])].sort((a, b) => a.id - b.id), [baysQuery.data]);
  const technicians = useMemo(() => techniciansQuery.data ?? [], [techniciansQuery.data]);

  const techNameById = useMemo(
    () => new Map(technicians.map((technician) => [technician.id, technician.fullName])),
    [technicians],
  );

  const levelGroups = useMemo(
    () => ({
      lead: technicians.filter((technician) => levels[technician.id] === 'LEAD'),
      helper: technicians.filter((technician) => levels[technician.id] === 'HELPER'),
      untagged: technicians.filter((technician) => !levels[technician.id]),
    }),
    [technicians, levels],
  );

  const staffedBayCount = useMemo(
    () => Object.values(roster.bays).filter((slot) => slot.leadId).length,
    [roster],
  );

  const currentJobByBay = useMemo(() => {
    const map = new Map<string, string>();
    for (const job of jobsQuery.data ?? []) {
      if (!OPEN_STATUSES.includes(job.status)) continue;
      if (job.bayNumber && !map.has(job.bayNumber)) map.set(job.bayNumber, job.jobCardNumber);
    }
    return map;
  }, [jobsQuery.data]);

  const activeBlock = currentBlockId();

  const notify = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3600);
  };

  const saveRoster = (next: WeekRoster) => {
    setRoster(next);
    writeWeekRoster(weekKey, next);
  };

  const setLevel = (techId: string, level: TechLevel) => {
    const next = { ...levels };
    delete next[techId];
    if (levels[techId] !== level) next[techId] = level;
    setLevels(next);
    writeTechLevels(next);
  };

  const prefillLead = (bayNumber: string) => {
    setLeadBay(bayNumber);
    document.getElementById('lead-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const prefillHelper = (bayNumber: string, block: BlockId) => {
    setHelperBay(bayNumber);
    setHelperBlock(block);
    document.getElementById('helper-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const assignLead = () => {
    if (!leadBay || !leadTech) return;
    const techName = techNameById.get(leadTech) ?? 'KTV';
    const slot = roster.bays[leadBay] ?? {};
    const next = { ...roster, bays: { ...roster.bays, [leadBay]: { ...slot, leadId: leadTech } } };
    const warnings: string[] = [];
    const duplicate = Object.entries(roster.bays).find(([bay, other]) => bay !== leadBay && other.leadId === leadTech);
    if (duplicate) warnings.push(`${techName} đang là thợ chính khoang ${duplicate[0].replace('BAY-', '')}.`);

    saveRoster(next);
    notify(
      `Đã xếp ${techName} làm thợ chính · Khoang ${leadBay.replace('BAY-', '')} · cả tuần.${
        warnings.length ? ` Lưu ý: ${warnings.join(' ')}` : ''
      }`,
    );
    setLeadTech('');
  };

  const assignHelper = () => {
    if (!helperBay || !helperTech) return;
    const techName = techNameById.get(helperTech) ?? 'KTV';
    const slot = roster.bays[helperBay] ?? {};
    const next = {
      ...roster,
      bays: {
        ...roster.bays,
        [helperBay]: { ...slot, helpers: { ...(slot.helpers ?? {}), [helperBlock]: helperTech } },
      },
    };
    const warnings: string[] = [];
    const duplicate = Object.entries(roster.bays).find(
      ([bay, other]) => bay !== helperBay && other.helpers?.[helperBlock] === helperTech,
    );
    if (duplicate) warnings.push(`${techName} đang là thợ phụ khoang ${duplicate[0].replace('BAY-', '')} cùng block.`);

    saveRoster(next);
    notify(
      `Đã xếp ${techName} làm thợ phụ · Khoang ${helperBay.replace('BAY-', '')} · ${blockLabel(helperBlock)}.${
        warnings.length ? ` Lưu ý: ${warnings.join(' ')}` : ''
      }`,
    );
    setHelperTech('');
  };

  const clearBayField = (bayNumber: string, field: 'leadId' | BlockId) => {
    const slot = roster.bays[bayNumber];
    if (!slot) return;
    const techId = field === 'leadId' ? slot.leadId : slot.helpers?.[field];
    const techName = techId ? techNameById.get(techId) ?? 'KTV' : null;

    const updated = { ...slot };
    if (field === 'leadId') {
      delete updated.leadId;
    } else {
      const helpers = { ...(updated.helpers ?? {}) };
      delete helpers[field];
      updated.helpers = Object.keys(helpers).length > 0 ? helpers : undefined;
    }

    const baysNext = { ...roster.bays };
    if (!updated.leadId && !updated.helpers) delete baysNext[bayNumber];
    else baysNext[bayNumber] = updated;
    saveRoster({ ...roster, bays: baysNext });

    if (techName) {
      const where = field === 'leadId' ? 'thợ chính cả tuần' : blockLabel(field);
      notify(`Đã gỡ ${techName} khỏi Khoang ${bayNumber.replace('BAY-', '')} · ${where}.`);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Quản đốc"
        title="Xếp lịch KTV tuần"
        sub="KTV được chia thợ chính / thợ phụ. Thợ chính cố định cả tuần cho một khoang; thợ phụ đổi theo block T2–T4 và T5–CN. Gán xe vào khoang hằng ngày làm ở Điều phối 25 khoang."
        actions={
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setWeekKey(shiftWeekKey(weekKey, -1))}>
              <ChevronLeft size={14} />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setWeekKey(toDateKey(weekStartOf()))}>
              Tuần này
            </Button>
            <Button size="sm" variant="outline" onClick={() => setWeekKey(shiftWeekKey(weekKey, 1))}>
              <ChevronRight size={14} />
            </Button>
          </div>
        }
      />

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-800">
        <Info size={14} className="mt-0.5 shrink-0" />
        <p>
          Lịch tuần và cấp bậc KTV đang lưu tạm trên trình duyệt vì BE chưa có API lịch phân công (BE-P3-21).
          Phân công thực tế vẫn ghi trên Job Card.
        </p>
      </div>

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} className="shrink-0" /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="flex flex-col gap-4">
          <div id="lead-form">
            <Card>
              <CardHead
                title="Phân thợ chính · cả tuần"
                sub="Mỗi khoang 1 thợ chính, giữ đến hết tuần — tuần sau mới đổi người."
              />
              <div className="flex flex-wrap items-end gap-2 px-4 py-3">
                <Field label="Khoang">
                  <Select
                    className="w-36"
                    value={leadBay}
                    onChange={(event) => setLeadBay(event.target.value)}
                    disabled={baysQuery.isPending}
                  >
                    <option value="">Chọn khoang…</option>
                    {bays.map((bay) => (
                      <option key={bay.id} value={bay.bayNumber}>
                        {bay.bayNumber}
                        {roster.bays[bay.bayNumber]?.leadId ? ' · đã có chính' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Thợ chính">
                  <Select
                    className="w-56"
                    value={leadTech}
                    onChange={(event) => setLeadTech(event.target.value)}
                    disabled={techniciansQuery.isPending}
                  >
                    <option value="">Chọn thợ chính…</option>
                    {levelGroups.lead.map((technician) => (
                      <option key={technician.id} value={technician.id}>
                        {technician.fullName}
                      </option>
                    ))}
                    {levelGroups.untagged.length > 0 ? (
                      <optgroup label="Chưa phân loại (kiểm tra lại)">
                        {levelGroups.untagged.map((technician) => (
                          <option key={technician.id} value={technician.id}>
                            {technician.fullName}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                  </Select>
                </Field>
                <Button disabled={!leadBay || !leadTech} onClick={assignLead}>
                  <Plus size={14} /> Gán thợ chính
                </Button>
              </div>
              <p className="border-t border-line px-4 py-2 text-[10.5px] text-muted">
                Chỉ chọn từ nhóm Thợ chính. Người chưa phân loại vẫn chọn được nhưng nên gắn lại ở danh sách bên phải.
              </p>
            </Card>
          </div>

          <div id="helper-form">
            <Card>
              <CardHead
                title="Phân thợ phụ · theo block"
                sub="Thợ phụ đổi theo block T2–T4 / T5–T7, giữ theo xe nếu xe làm dài ngày."
              />
              <div className="flex flex-wrap items-end gap-2 px-4 py-3">
                <Field label="Block">
                  <Select
                    className="w-40"
                    value={helperBlock}
                    onChange={(event) => setHelperBlock(event.target.value as BlockId)}
                  >
                    {WEEK_BLOCKS.map((block) => (
                      <option key={block.id} value={block.id}>
                        {block.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Khoang">
                  <Select
                    className="w-36"
                    value={helperBay}
                    onChange={(event) => setHelperBay(event.target.value)}
                    disabled={baysQuery.isPending}
                  >
                    <option value="">Chọn khoang…</option>
                    {bays.map((bay) => (
                      <option key={bay.id} value={bay.bayNumber}>
                        {bay.bayNumber}
                        {roster.bays[bay.bayNumber]?.helpers?.[helperBlock] ? ' · đã có phụ' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Thợ phụ">
                  <Select
                    className="w-56"
                    value={helperTech}
                    onChange={(event) => setHelperTech(event.target.value)}
                    disabled={techniciansQuery.isPending}
                  >
                    <option value="">Chọn thợ phụ…</option>
                    {levelGroups.helper.map((technician) => (
                      <option key={technician.id} value={technician.id}>
                        {technician.fullName}
                      </option>
                    ))}
                    {levelGroups.untagged.length > 0 ? (
                      <optgroup label="Chưa phân loại (kiểm tra lại)">
                        {levelGroups.untagged.map((technician) => (
                          <option key={technician.id} value={technician.id}>
                            {technician.fullName}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                  </Select>
                </Field>
                <Button disabled={!helperBay || !helperTech} onClick={assignHelper}>
                  <Plus size={14} /> Gán thợ phụ
                </Button>
              </div>
              <p className="border-t border-line px-4 py-2 text-[10.5px] text-muted">
                Chỉ chọn từ nhóm Thợ phụ. Bấm dấu + ở ô Phụ trong lưới khoang để điền sẵn khoang & block.
              </p>
            </Card>
          </div>
        </div>

        <Card>
          <CardHead
            title="Danh sách KTV"
            sub="Phân loại cố định mỗi người vào một nhóm — chuyển nhóm khi tay nghề thay đổi"
          />
          {techniciansQuery.isPending ? (
            <div className="flex items-center justify-center gap-3 p-8 text-[12px] font-semibold text-muted">
              <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
              Đang tải kỹ thuật viên…
            </div>
          ) : techniciansQuery.isError ? (
            <EmptyState title="Không tải được kỹ thuật viên" sub="Kiểm tra kết nối workshop-service." />
          ) : technicians.length === 0 ? (
            <EmptyState title="Chưa có kỹ thuật viên" sub="Workshop-service chưa trả danh sách KTV." />
          ) : (
            <>
              <div className="divide-y divide-line/70">
                <TechGroup
                  title="Thợ chính"
                  count={levelGroups.lead.length}
                  empty="Chưa gắn ai làm thợ chính."
                >
                  {levelGroups.lead.map((technician) => (
                    <TechRow key={technician.id} name={technician.fullName}>
                      <MiniButton onClick={() => setLevel(technician.id, 'HELPER')}>→ Thợ phụ</MiniButton>
                      <IconButton label={`Bỏ phân loại ${technician.fullName}`} onClick={() => setLevel(technician.id, 'LEAD')} />
                    </TechRow>
                  ))}
                </TechGroup>
                <TechGroup
                  title="Thợ phụ"
                  count={levelGroups.helper.length}
                  empty="Chưa gắn ai làm thợ phụ."
                >
                  {levelGroups.helper.map((technician) => (
                    <TechRow key={technician.id} name={technician.fullName}>
                      <MiniButton onClick={() => setLevel(technician.id, 'LEAD')}>→ Thợ chính</MiniButton>
                      <IconButton label={`Bỏ phân loại ${technician.fullName}`} onClick={() => setLevel(technician.id, 'HELPER')} />
                    </TechRow>
                  ))}
                </TechGroup>
                <TechGroup
                  title="Chưa phân loại"
                  count={levelGroups.untagged.length}
                  empty="Đã phân loại đủ mọi người."
                  tone="warn"
                >
                  {levelGroups.untagged.map((technician) => (
                    <TechRow key={technician.id} name={technician.fullName}>
                      <MiniButton onClick={() => setLevel(technician.id, 'LEAD')}>Thợ chính</MiniButton>
                      <MiniButton onClick={() => setLevel(technician.id, 'HELPER')}>Thợ phụ</MiniButton>
                    </TechRow>
                  ))}
                </TechGroup>
              </div>
              <p className="border-t border-line px-4 py-2 text-[10.5px] text-muted">
                {levelGroups.lead.length} thợ chính · {levelGroups.helper.length} thợ phụ ·{' '}
                {levelGroups.untagged.length} chưa phân loại
              </p>
            </>
          )}
        </Card>
      </div>

      <Card>
        <CardHead
          title={`Lịch tuần ${weekLabel(weekKey)}`}
          sub={`${staffedBayCount}/${bays.length || 25} khoang có thợ chính · thợ phụ đổi theo block`}
        />
        {baysQuery.isPending || techniciansQuery.isPending ? (
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải khoang & kỹ thuật viên…
          </div>
        ) : bays.length === 0 ? (
          <EmptyState title="Chưa có khoang" sub="Workshop-service chưa trả danh sách khoang." />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {bays.map((bay) => {
              const slot = roster.bays[bay.bayNumber];
              const jobNumber = currentJobByBay.get(bay.bayNumber);
              return (
                <div key={bay.id} className="rounded-xl border border-line bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11.5px] font-extrabold text-ink">Khoang {bay.bayNumber.replace('BAY-', '')}</p>
                      <p className="text-[9.5px] text-muted">
                        {bay.status === 'BUSY' ? 'Đang dùng' : bay.status === 'INACTIVE' ? 'Tạm ngưng' : 'Sẵn sàng'}
                      </p>
                    </div>
                    {jobNumber ? (
                      <span className="truncate font-mono text-[9.5px] font-bold text-brand-600">{jobNumber}</span>
                    ) : null}
                  </div>

                  <div className="mt-2 flex flex-col gap-1.5">
                    <SlotRow
                      label="Chính · cả tuần"
                      techId={slot?.leadId}
                      techNameById={techNameById}
                      onAdd={() => prefillLead(bay.bayNumber)}
                      onClear={() => clearBayField(bay.bayNumber, 'leadId')}
                    />
                    {WEEK_BLOCKS.map((block) => (
                      <div key={block.id} className="rounded-lg border border-line/70 px-2 py-1.5">
                        <div className="flex items-center gap-1">
                          <CalendarDays size={11} className="text-muted" />
                          <span className="text-[9.5px] font-extrabold tracking-[0.08em] text-muted uppercase">
                            {block.label}
                          </span>
                          {block.id === activeBlock ? <Badge tone="brand">hôm nay</Badge> : null}
                        </div>
                        <div className="mt-1">
                          <SlotRow
                            label="Phụ"
                            techId={slot?.helpers?.[block.id]}
                            techNameById={techNameById}
                            onAdd={() => prefillHelper(bay.bayNumber, block.id)}
                            onClear={() => clearBayField(bay.bayNumber, block.id)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
          <Users size={11} className="mr-1 inline" /> Thợ chính cố định cả tuần; thợ phụ theo block T2–T4 và T5–CN,
          giữ theo xe nếu xe làm dài ngày.
        </p>
      </Card>
    </div>
  );
}

function blockLabel(blockId: BlockId): string {
  return WEEK_BLOCKS.find((block) => block.id === blockId)?.label ?? blockId;
}

function TechGroup({
  title,
  count,
  empty,
  tone,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  tone?: 'warn';
  children: ReactNode;
}) {
  const hasChildren = count > 0;
  return (
    <div className="px-4 py-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold tracking-[0.08em] text-muted uppercase">
        {title}
        <span
          className={cn(
            'rounded-full px-1.5 py-0.5 text-[9px] font-bold normal-case tracking-normal',
            tone === 'warn' && count > 0 ? 'bg-amber-100 text-amber-800' : 'bg-mist text-ink',
          )}
        >
          {count}
        </span>
      </p>
      {hasChildren ? (
        <div className="flex flex-col gap-1">{children}</div>
      ) : (
        <p className="text-[10.5px] text-muted">{empty}</p>
      )}
    </div>
  );
}

function TechRow({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md px-1 py-0.5">
      <p className="truncate text-[12px] font-semibold text-ink">{name}</p>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </div>
  );
}

function MiniButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-line bg-white px-2 py-1 text-[10px] font-bold text-muted transition-colors hover:border-ink/30 hover:text-ink"
    >
      {children}
    </button>
  );
}

function IconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title="Bỏ phân loại"
      onClick={onClick}
      className="rounded-md p-1 text-muted transition-colors hover:text-red-600"
    >
      <X size={11} />
    </button>
  );
}

function SlotRow({
  label,
  techId,
  techNameById,
  onAdd,
  onClear,
}: {
  label: string;
  techId?: string;
  techNameById: Map<string, string>;
  onAdd: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 text-[11px]">
      <span className="w-24 shrink-0 text-[9px] font-extrabold tracking-[0.08em] text-muted uppercase">{label}</span>
      {techId ? (
        <span className="flex min-w-0 flex-1 items-center justify-between gap-1 rounded-md bg-brand-50 px-2 py-1 text-ink">
          <span className="truncate font-semibold">{techNameById.get(techId) ?? 'KTV đã xoá'}</span>
          <button
            type="button"
            aria-label={`Gỡ ${techNameById.get(techId) ?? 'KTV'} khỏi ${label}`}
            onClick={onClear}
            className="shrink-0 text-muted transition-colors hover:text-red-600"
          >
            <X size={11} />
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={onAdd}
          className="flex min-w-0 flex-1 items-center justify-between gap-1 rounded-md border border-dashed border-line px-2 py-1 text-[10.5px] text-muted transition-colors hover:border-ink/30 hover:text-ink"
        >
          Chưa xếp
          <Plus size={11} />
        </button>
      )}
    </div>
  );
}
