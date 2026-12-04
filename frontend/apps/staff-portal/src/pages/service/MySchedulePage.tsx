import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck2, ChevronLeft, ChevronRight, Clock, Info, Warehouse, Wrench } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  describeWorkshopError,
  listStaffJobCards,
  listStaffTechnicianTasks,
  listStaffTechnicians,
  type StaffJobCard,
  type StaffJobTask,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Dot, EmptyState, PageHeader, Select, buttonClass } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import {
  WEEK_BLOCKS,
  readWeekRoster,
  shiftWeekKey,
  toDateKey,
  weekStartOf,
} from '../../features/service/dispatch/roster-store';

const TASK_ORDER: Record<string, number> = { IN_PROGRESS: 0, PAUSED: 1, DISPATCHED: 2, PENDING: 3, FINISHED: 4 };

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const BLOCK_DAYS: Record<string, number[]> = {
  B1: [0, 1, 2],
  B2: [3, 4, 5, 6],
};

/* ------------------------------------------------------------------ Themes */

type ThemeId = 'paper' | 'candy' | 'navy' | 'night';
const THEME_KEY = 'mekong.workshop.scheduleTheme.v1';

interface ScheduleTheme {
  label: string;
  dot: string;
  head: string;
  headToday: string;
  headName: string;
  headNameToday: string;
  headDate: string;
  headDateToday: string;
  headPill: string;
  todayPill: string;
  cell: string;
  cellToday: string;
  divider: string;
  frame: string;
  card: string;
  dayCards?: string[];
  number: string;
  dayNumbers?: string[];
  title: string;
  chip: string;
  chipHover: string;
  code: string;
  task: string;
  time: string;
  emptyBox: string;
  emptyText: string;
  note: string;
}

const THEMES: Record<ThemeId, ScheduleTheme> = {
  paper: {
    label: 'Sáng',
    dot: 'bg-slate-300',
    head: 'bg-white',
    headToday: 'bg-brand-600',
    headName: 'text-ink',
    headNameToday: 'text-white',
    headDate: 'text-muted',
    headDateToday: 'text-white/80',
    headPill: 'bg-mist text-muted',
    todayPill: 'bg-white text-brand-700',
    cell: 'bg-white',
    cellToday: 'bg-brand-50/50',
    divider: 'border-line/60',
    frame: 'border-line',
    card: 'border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]',
    number: 'bg-brand-600 text-white',
    title: 'text-ink',
    chip: 'bg-mist/70',
    chipHover: 'hover:bg-mist',
    code: 'text-ink',
    task: 'text-muted',
    time: 'text-muted',
    emptyBox: 'border-line/80',
    emptyText: 'text-muted/70',
    note: 'text-muted',
  },
  candy: {
    label: 'Pastel',
    dot: 'bg-violet-400',
    head: 'bg-white',
    headToday: 'bg-violet-600',
    headName: 'text-slate-700',
    headNameToday: 'text-white',
    headDate: 'text-slate-400',
    headDateToday: 'text-white/80',
    headPill: 'bg-slate-100 text-slate-500',
    todayPill: 'bg-white text-violet-700',
    cell: 'bg-slate-50/70',
    cellToday: 'bg-violet-50/70',
    divider: 'border-white',
    frame: 'border-slate-200',
    card: 'border-line bg-white',
    dayCards: [
      'border-violet-200 bg-violet-50',
      'border-sky-200 bg-sky-50',
      'border-emerald-200 bg-emerald-50',
      'border-amber-200 bg-amber-50',
      'border-rose-200 bg-rose-50',
      'border-cyan-200 bg-cyan-50',
      'border-indigo-200 bg-indigo-50',
    ],
    number: 'bg-slate-700 text-white',
    dayNumbers: [
      'bg-violet-500 text-white',
      'bg-sky-500 text-white',
      'bg-emerald-500 text-white',
      'bg-amber-500 text-white',
      'bg-rose-500 text-white',
      'bg-cyan-600 text-white',
      'bg-indigo-500 text-white',
    ],
    title: 'text-slate-800',
    chip: 'bg-white/80',
    chipHover: 'hover:bg-white',
    code: 'text-slate-800',
    task: 'text-slate-500',
    time: 'text-slate-500',
    emptyBox: 'border-slate-200',
    emptyText: 'text-slate-400',
    note: 'text-slate-500',
  },
  navy: {
    label: 'Navy',
    dot: 'bg-[#12305a]',
    head: 'bg-[#0f2747]',
    headToday: 'bg-brand-600',
    headName: 'text-white',
    headNameToday: 'text-white',
    headDate: 'text-white/55',
    headDateToday: 'text-white/85',
    headPill: 'bg-white/10 text-white/80',
    todayPill: 'bg-white text-brand-700',
    cell: 'bg-[#f5f7fb]',
    cellToday: 'bg-brand-50',
    divider: 'border-[#e3e9f2]',
    frame: 'border-[#dbe4f0]',
    card: 'border-[#dbe4f0] bg-white',
    number: 'bg-[#12305a] text-white',
    title: 'text-[#0f2747]',
    chip: 'bg-[#eef3fa]',
    chipHover: 'hover:bg-[#e4ecf8]',
    code: 'text-[#0f2747]',
    task: 'text-slate-500',
    time: 'text-slate-500',
    emptyBox: 'border-[#dbe4f0]',
    emptyText: 'text-slate-400',
    note: 'text-slate-500',
  },
  night: {
    label: 'Tối',
    dot: 'bg-[#0e1626]',
    head: 'bg-[#0b1220]',
    headToday: 'bg-brand-600',
    headName: 'text-slate-100',
    headNameToday: 'text-white',
    headDate: 'text-slate-400',
    headDateToday: 'text-white/80',
    headPill: 'bg-white/10 text-slate-200',
    todayPill: 'bg-white text-brand-700',
    cell: 'bg-[#0e1626]',
    cellToday: 'bg-[#13203a]',
    divider: 'border-[#1b2740]',
    frame: 'border-[#1b2740]',
    card: 'border-white/10 bg-[#16213a]',
    number: 'bg-brand-500 text-white',
    title: 'text-slate-100',
    chip: 'bg-white/5',
    chipHover: 'hover:bg-white/10',
    code: 'text-slate-100',
    task: 'text-slate-400',
    time: 'text-slate-400',
    emptyBox: 'border-white/10',
    emptyText: 'text-slate-500',
    note: 'text-slate-400',
  },
};

const THEME_ORDER: ThemeId[] = ['paper', 'candy', 'navy', 'night'];

interface WeekDay {
  key: string;
  name: string;
  dateLabel: string;
  isToday: boolean;
}

interface DayCard {
  key: string;
  bayNumber: string;
  title: string;
  number: string;
}

interface JobGroup {
  jobCardId: string;
  job: StaffJobCard | undefined;
  tasks: StaffJobTask[];
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function timeOf(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Ngày xếp lịch: ưu tiên hẹn trả, thiếu thì lấy lúc bắt đầu/tạo job để thẻ vẫn có việc. */
function scheduleMsOf(job?: StaffJobCard): number | null {
  for (const raw of [job?.promisedAt, job?.startTime, job?.createdAt]) {
    if (!raw) continue;
    const ms = new Date(raw).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}

function buildWeekDays(weekKey: string): WeekDay[] {
  const [year, month, day] = weekKey.split('-').map(Number);
  const start = new Date(year, month - 1, day);
  const todayKey = toDateKey(new Date());
  return DAY_NAMES.map((name, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return {
      key: toDateKey(date),
      name,
      dateLabel: `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`,
      isToday: toDateKey(date) === todayKey,
    };
  });
}

function groupByJob(tasks: StaffJobTask[], jobById: Map<string, StaffJobCard>): JobGroup[] {
  const groups = new Map<string, JobGroup>();
  for (const task of tasks) {
    const group = groups.get(task.jobCardId);
    if (group) {
      group.tasks.push(task);
    } else {
      groups.set(task.jobCardId, { jobCardId: task.jobCardId, job: jobById.get(task.jobCardId), tasks: [task] });
    }
  }
  return [...groups.values()].sort(
    (a, b) => (scheduleMsOf(a.job) ?? Number.MAX_SAFE_INTEGER) - (scheduleMsOf(b.job) ?? Number.MAX_SAFE_INTEGER),
  );
}

export function MySchedulePage() {
  const { user } = useAuth();
  const [techId, setTechId] = useState(() => {
    try {
      return localStorage.getItem('mekong.workshop.myTechId') ?? '';
    } catch {
      return '';
    }
  });
  const [weekKey, setWeekKey] = useState(() => toDateKey(weekStartOf()));
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as ThemeId | null;
      return saved && THEME_ORDER.includes(saved) ? saved : 'paper';
    } catch {
      return 'paper';
    }
  });

  const chooseTheme = (id: ThemeId) => {
    setThemeId(id);
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {
      // Bỏ qua khi trình duyệt chặn lưu.
    }
  };

  const theme = THEMES[themeId];

  const techniciansQuery = useQuery({
    queryKey: ['staff-technicians'],
    queryFn: () => listStaffTechnicians(),
    staleTime: 60_000,
    retry: false,
  });
  const tasksQuery = useQuery({
    queryKey: ['staff-technician-tasks'],
    queryFn: () => listStaffTechnicianTasks(),
    staleTime: 30_000,
  });
  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 30_000,
  });

  const technicians = useMemo(() => techniciansQuery.data ?? [], [techniciansQuery.data]);
  const effectiveTechId =
    techId || technicians.find((technician) => technician.fullName === user?.displayName)?.id || '';
  const technician = technicians.find((item) => item.id === effectiveTechId);

  const chooseTechnician = (id: string) => {
    setTechId(id);
    try {
      localStorage.setItem('mekong.workshop.myTechId', id);
    } catch {
      // Bỏ qua khi trình duyệt chặn lưu.
    }
  };

  const roster = useMemo(() => readWeekRoster(weekKey), [weekKey]);
  const weekDays = useMemo(() => buildWeekDays(weekKey), [weekKey]);
  const weekStartMs = useMemo(() => {
    const [year, month, day] = weekKey.split('-').map(Number);
    return new Date(year, month - 1, day).getTime();
  }, [weekKey]);
  const weekEndMs = weekStartMs + 7 * 24 * 60 * 60 * 1000;

  const cardsByDay = useMemo<DayCard[][]>(() => {
    const result: DayCard[][] = weekDays.map(() => []);
    if (!effectiveTechId) return result;

    const addCard = (dayIndex: number, card: DayCard) => {
      if (!result[dayIndex].some((existing) => existing.bayNumber === card.bayNumber)) {
        result[dayIndex].push(card);
      }
    };

    for (const bayNumber of Object.keys(roster.bays).sort()) {
      const slot = roster.bays[bayNumber];
      const number = bayNumber.replace('BAY-', '');
      const card: DayCard = { key: bayNumber, bayNumber, number, title: `Khoang ${number}` };
      if (slot.leadId === effectiveTechId) {
        weekDays.forEach((_, index) => addCard(index, card));
      }
      for (const block of WEEK_BLOCKS) {
        if (slot.helpers?.[block.id] !== effectiveTechId) continue;
        for (const index of BLOCK_DAYS[block.id] ?? []) addCard(index, card);
      }
    }
    return result;
  }, [roster, effectiveTechId, weekDays]);

  const myTasks = (tasksQuery.data ?? [])
    .filter((task) => task.technicianId === effectiveTechId)
    .sort((a, b) => (TASK_ORDER[a.status] ?? 9) - (TASK_ORDER[b.status] ?? 9));
  const activeTasks = myTasks.filter((task) => task.status !== 'FINISHED');

  const jobById = useMemo(
    () => new Map((jobsQuery.data ?? []).map((job) => [job.id, job])),
    [jobsQuery.data],
  );

  const tasksByCell = useMemo(() => {
    const map = new Map<string, StaffJobTask[]>();
    for (const task of myTasks) {
      const job = jobById.get(task.jobCardId);
      const bayNumber = task.bayNumber ?? job?.bayNumber;
      const scheduledMs = scheduleMsOf(job);
      if (scheduledMs === null || !bayNumber) continue;
      if (scheduledMs < weekStartMs || scheduledMs >= weekEndMs) continue;
      const key = `${bayNumber}|${toDateKey(new Date(scheduledMs))}`;
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [myTasks, jobById, weekStartMs, weekEndMs]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, StaffJobTask[]>();
    for (const task of myTasks) {
      const job = jobById.get(task.jobCardId);
      const scheduledMs = scheduleMsOf(job);
      if (scheduledMs === null || scheduledMs < weekStartMs || scheduledMs >= weekEndMs) continue;
      const key = toDateKey(new Date(scheduledMs));
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [myTasks, jobById, weekStartMs, weekEndMs]);

  const jobCountByDay = useMemo(
    () =>
      weekDays.map((day) => {
        const jobs = new Set<string>();
        for (const task of tasksByDay.get(day.key) ?? []) jobs.add(task.jobCardId);
        return jobs.size;
      }),
    [weekDays, tasksByDay],
  );

  const distinctBays = useMemo(() => {
    const set = new Set<string>();
    for (const cards of cardsByDay) for (const card of cards) set.add(card.bayNumber);
    return set.size;
  }, [cardsByDay]);

  const activeHours = useMemo(
    () => activeTasks.reduce((sum, task) => sum + (Number(task.standardLaborHours) || 0), 0),
    [activeTasks],
  );
  const workingDays = cardsByDay.filter((cards) => cards.length > 0).length;
  const hasCards = workingDays > 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Lịch làm của tôi"
        sub="Bảng tuần T2 → CN: thẻ là khoang được phân trong ngày, kèm job card, việc và giờ hẹn trả."
        actions={
          <Link to="/staff/service/tasks" className={buttonClass('outline')}>
            <Wrench size={14} /> Mở việc của tôi
          </Link>
        }
      />

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-800">
        <Info size={14} className="mt-0.5 shrink-0" />
        <p>
          Lịch tuần đang lưu tạm trên trình duyệt (chờ BE-P3-21). Vì chưa có mapping tài khoản ↔ KTV, chọn tên của
          bạn để xem đúng lịch; khi BE xong sẽ tự nhận theo đăng nhập.
        </p>
      </div>

      {effectiveTechId && hasCards ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={<Warehouse size={15} />} label="Khoang tuần này" value={String(distinctBays)} />
          <StatTile icon={<Wrench size={15} />} label="Việc chưa xong" value={String(activeTasks.length)} />
          <StatTile
            icon={<Clock size={15} />}
            label="Giờ công đang giữ"
            value={`${activeHours.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}h`}
          />
          <StatTile icon={<CalendarCheck2 size={15} />} label="Ngày có lịch" value={`${workingDays}/7`} />
        </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <p className="mb-1 text-[10.5px] font-bold tracking-[0.06em] text-muted uppercase">Kỹ thuật viên</p>
              <Select
                className="w-full sm:w-64"
                value={effectiveTechId}
                onChange={(event) => chooseTechnician(event.target.value)}
              >
                <option value="">Chọn kỹ thuật viên…</option>
                {technicians.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fullName}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <p className="mb-1 text-[10.5px] font-bold tracking-[0.06em] text-muted uppercase">Tuần</p>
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
            </div>
          </div>
          <p className="text-[10.5px] font-semibold text-muted">
            {technician ? `Lịch của ${technician.fullName}` : 'Chọn kỹ thuật viên để xem lịch'}
          </p>
        </div>

        {techniciansQuery.isPending ? (
          <p className="border-t border-line px-4 py-8 text-center text-[11.5px] text-muted">Đang tải kỹ thuật viên…</p>
        ) : techniciansQuery.isError ? (
          <EmptyState
            title="Không tải được kỹ thuật viên"
            sub={describeWorkshopError(techniciansQuery.error, 'Workshop-service không phản hồi.')}
          />
        ) : !effectiveTechId ? (
          <EmptyState title="Chưa chọn kỹ thuật viên" sub="Chọn tên ở ô phía trên để xem thời khóa biểu." />
        ) : !hasCards ? (
          <EmptyState
            title="Tuần này chưa có lịch"
            sub={`${technician?.fullName ?? 'Bạn'} chưa được quản đốc xếp khoang trong tuần này.`}
          />
        ) : (
          <div className="border-t border-line px-2 pb-3 pt-3 sm:px-3">
            <div className="overflow-x-auto">
              <div className="min-w-[1080px]">
                <div className="grid grid-cols-7 overflow-hidden rounded-t-2xl">
                  {weekDays.map((day, index) => (
                    <div
                      key={day.key}
                      className={`flex items-center justify-center gap-2 border-b px-2 py-2.5 ${
                        day.isToday ? `${theme.headToday} border-transparent` : `${theme.head} ${theme.divider}`
                      } ${index === 0 ? 'rounded-tl-2xl' : ''} ${index === 6 ? 'rounded-tr-2xl' : ''}`}
                    >
                      <div className="text-center">
                        <p className={`text-[11px] font-extrabold ${day.isToday ? theme.headNameToday : theme.headName}`}>
                          {day.name}
                        </p>
                        <p
                          className={`text-[9.5px] ${day.isToday ? theme.headDateToday : theme.headDate}`}
                        >
                          {day.dateLabel}
                        </p>
                      </div>
                      {jobCountByDay[index] > 0 ? (
                        <span className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${theme.headPill}`}>
                          {jobCountByDay[index]} việc
                        </span>
                      ) : null}
                      {day.isToday ? (
                        <span className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-extrabold ${theme.todayPill}`}>
                          hôm nay
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
                <div className={`grid grid-cols-7 overflow-hidden rounded-b-2xl border border-t-0 ${theme.frame}`}>
                  {weekDays.map((day, dayIndex) => {
                    const dayCards = cardsByDay[dayIndex];
                    const dayTasks = tasksByDay.get(day.key) ?? [];
                    const shownJobs = new Set<string>();
                    for (const card of dayCards) {
                      for (const task of tasksByCell.get(`${card.bayNumber}|${day.key}`) ?? []) {
                        shownJobs.add(task.jobCardId);
                      }
                    }
                    const leftover = dayTasks.filter((task) => !shownJobs.has(task.jobCardId));
                    const leftoverByBay = new Map<string, StaffJobTask[]>();
                    for (const task of leftover) {
                      const bayNumber = task.bayNumber ?? jobById.get(task.jobCardId)?.bayNumber ?? '';
                      const list = leftoverByBay.get(bayNumber) ?? [];
                      list.push(task);
                      leftoverByBay.set(bayNumber, list);
                    }
                    return (
                      <div
                        key={day.key}
                        className={`min-h-[264px] border-l px-1.5 py-2 first:border-l-0 ${
                          day.isToday ? theme.cellToday : theme.cell
                        } ${theme.divider}`}
                      >
                        <div className="flex flex-col gap-1.5">
                          {dayCards.length === 0 && leftover.length === 0 ? (
                            <div className={`mt-6 rounded-lg border border-dashed py-5 text-center ${theme.emptyBox}`}>
                              <p className={`text-[9.5px] font-semibold ${theme.emptyText}`}>Không xếp</p>
                            </div>
                          ) : null}
                          {dayCards.map((card) => (
                            <BayCard
                              key={card.key}
                              card={card}
                              dayIndex={dayIndex}
                              theme={theme}
                              tasks={tasksByCell.get(`${card.bayNumber}|${day.key}`) ?? []}
                              jobById={jobById}
                            />
                          ))}
                          {[...leftoverByBay.entries()].map(([bayNumber, tasks]) => {
                            const number = bayNumber.replace('BAY-', '');
                            return (
                              <BayCard
                                key={`${day.key}-${bayNumber || 'other'}`}
                                card={{
                                  key: `${day.key}-${bayNumber || 'other'}`,
                                  bayNumber,
                                  number,
                                  title: number ? `Khoang ${number}` : 'Việc khác',
                                }}
                                dayIndex={dayIndex}
                                theme={theme}
                                tasks={tasks}
                                jobById={jobById}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <p className={`px-1 pt-2 text-[10.5px] ${theme.note}`}>
              Vai trò chính/phụ hiển thị theo tài khoản đăng nhập. Ô trống là ngày nghỉ hoặc không thuộc phân công.
            </p>
          </div>
        )}
      </Card>

      <Card>
        <CardHead
          title="Việc đang giao cho tôi"
          sub={effectiveTechId ? `${activeTasks.length} hạng mục chưa xong` : 'Chọn tên để xem việc'}
        />
        {tasksQuery.isPending ? (
          <p className="px-4 py-8 text-center text-[11.5px] text-muted">Đang tải hạng mục…</p>
        ) : tasksQuery.isError ? (
          <EmptyState
            title="Không tải được hạng mục"
            sub={describeWorkshopError(tasksQuery.error, 'Workshop-service không phản hồi.')}
          />
        ) : !effectiveTechId ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-muted">Chọn tên kỹ thuật viên ở trên.</p>
        ) : activeTasks.length === 0 ? (
          <EmptyState title="Không có việc đang chờ" sub="Các hạng mục được giao sẽ hiện ở đây và trong màn Việc của tôi." />
        ) : (
          <div className="divide-y divide-line/70">
            {activeTasks.map((task) => (
              <Link
                key={task.id}
                to={`/staff/service/job-cards/${task.jobCardId}`}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-mist/60"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-bold text-ink">{task.taskName}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {jobById.get(task.jobCardId)?.jobCardNumber ?? task.jobCardId.slice(0, 8)} ·{' '}
                    {task.bayNumber ?? 'chưa có khoang'} · {task.standardLaborHours} giờ
                    {task.startedAt ? ` · bắt đầu ${formatDateTime(task.startedAt)}` : ''}
                  </p>
                </div>
                <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {import.meta.env.DEV ? (
        <div className="fixed right-4 bottom-4 z-40 rounded-2xl border border-line bg-white/95 p-2 shadow-xl backdrop-blur">
          <p className="px-1 pb-1 text-[9px] font-extrabold tracking-[0.08em] text-muted uppercase">Màu lịch (thử)</p>
          <div className="flex items-center gap-1">
            {THEME_ORDER.map((id) => {
              const item = THEMES[id];
              const active = themeId === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={item.label}
                  onClick={() => chooseTheme(id)}
                  className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-1 transition-colors ${
                    active ? 'bg-mist' : 'hover:bg-mist/60'
                  }`}
                >
                  <span
                    className={`block size-6 rounded-full ring-2 ${
                      active ? 'ring-brand-500' : 'ring-transparent'
                    } ${item.dot}`}
                  />
                  <span className={`text-[8.5px] font-bold ${active ? 'text-ink' : 'text-muted'}`}>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold tracking-[0.06em] text-muted uppercase">{label}</p>
        <p className="text-[16px] font-extrabold leading-tight text-ink">{value}</p>
      </div>
    </div>
  );
}

function BayCard({
  card,
  dayIndex,
  theme,
  tasks,
  jobById,
}: {
  card: DayCard;
  dayIndex: number;
  theme: ScheduleTheme;
  tasks: StaffJobTask[];
  jobById: Map<string, StaffJobCard>;
}) {
  const groups = groupByJob(tasks, jobById);
  const cardTint = theme.dayCards?.[dayIndex] ?? theme.card;
  const numberTint = theme.dayNumbers?.[dayIndex] ?? theme.number;
  return (
    <div className={`rounded-xl border p-1.5 ${cardTint}`}>
      <div className="flex items-center gap-1.5 px-0.5">
        {card.number ? (
          <span
            className={`flex size-5 shrink-0 items-center justify-center rounded-md text-[9px] font-extrabold ${numberTint}`}
          >
            {card.number}
          </span>
        ) : (
          <span className={`flex size-5 shrink-0 items-center justify-center rounded-md text-[9px] font-extrabold ${theme.chip} ${theme.task}`}>
            ?
          </span>
        )}
        <p className={`truncate text-[10.5px] font-extrabold ${theme.title}`}>{card.title}</p>
      </div>
      {groups.length > 0 ? (
        <div className="mt-1 flex flex-col gap-1">
          {groups.slice(0, 2).map((group) => (
            <Link
              key={group.jobCardId}
              to={`/staff/service/job-cards/${group.jobCardId}`}
              className={`rounded-lg px-1.5 py-1 transition-colors ${theme.chip} ${theme.chipHover}`}
              title={`${group.job?.jobCardNumber ?? group.jobCardId} · ${group.tasks.map((task) => task.taskName).join(', ')}`}
            >
              <span className="flex items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-1">
                  <Dot
                    tone={
                      group.tasks.some((task) => task.status === 'IN_PROGRESS')
                        ? 'success'
                        : group.tasks.some((task) => task.status === 'PAUSED')
                          ? 'warn'
                          : 'neutral'
                    }
                  />
                  <span className={`truncate font-mono text-[9px] font-bold ${theme.code}`}>
                    {group.job?.jobCardNumber ?? group.jobCardId.slice(0, 8)}
                  </span>
                </span>
                {timeOf(group.job?.promisedAt) ? (
                  <span className={`shrink-0 text-[8.5px] font-bold ${theme.time}`}>{timeOf(group.job?.promisedAt)}</span>
                ) : null}
              </span>
              <span className={`mt-0.5 block truncate text-[9px] ${theme.task}`}>
                {group.tasks.map((task) => task.taskName).join(' · ')}
              </span>
            </Link>
          ))}
          {groups.length > 2 ? (
            <span className={`px-0.5 text-[8.5px] font-bold ${theme.task}`}>+{groups.length - 2} job khác</span>
          ) : null}
        </div>
      ) : (
        <p className={`mt-1 px-0.5 text-[8.5px] ${theme.emptyText}`}>Chưa có job hẹn ngày này</p>
      )}
    </div>
  );
}
