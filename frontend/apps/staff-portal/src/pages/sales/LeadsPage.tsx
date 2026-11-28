import { useMemo, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Filter, Flame, Phone, Plus, Snowflake, Sun } from 'lucide-react';
import { leads as seedLeads } from '../../data/mock';
import type { Lead, LeadStage, LeadTemperature } from '../../data/types';
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  buttonClass,
} from '@mekong/ui';
import { formatDateTime, relativeTime } from '@mekong/ui';
import { cn } from '@mekong/ui';

const COLUMNS: Array<{ stage: LeadStage; label: string }> = [
  { stage: 'NEW', label: 'Mới' },
  { stage: 'CONTACTED', label: 'Đang chăm sóc' },
  { stage: 'TEST_DRIVE', label: 'Đã lái thử' },
  { stage: 'NEGOTIATING', label: 'Thương lượng' },
  { stage: 'WON', label: 'Đã chốt' },
];

const TEMP_ICON: Record<LeadTemperature, typeof Flame> = { HOT: Flame, WARM: Sun, COLD: Snowflake };

export function LeadsPage() {
  const [board, setBoard] = useState<Lead[]>(seedLeads);
  const [query, setQuery] = useState('');
  const [temperature, setTemperature] = useState<'ALL' | LeadTemperature>('ALL');
  const [selected, setSelected] = useState<Lead | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: '', phone: '', interest: 'Camry 2.0Q' });
  const [dragging, setDragging] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      board.filter(
        (lead) =>
          (temperature === 'ALL' || lead.temperature === temperature) &&
          (lead.name.toLowerCase().includes(query.toLowerCase()) ||
            lead.phone.includes(query) ||
            lead.interest.toLowerCase().includes(query.toLowerCase())),
      ),
    [board, query, temperature],
  );

  const moveLead = (id: string, stage: LeadStage) => {
    setBoard((rows) => rows.map((lead) => (lead.id === id ? { ...lead, stage, updatedAt: new Date().toISOString() } : lead)));
    setSelected((lead) => (lead && lead.id === id ? { ...lead, stage } : lead));
  };

  const onDrop = (event: DragEvent, stage: LeadStage) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || dragging;
    if (id) moveLead(id, stage);
    setDragging(null);
  };

  const addLead = () => {
    if (!draft.name || !draft.phone) return;
    const lead: Lead = {
      id: `L-${1300 + board.length}`,
      name: draft.name,
      phone: draft.phone,
      interest: draft.interest,
      temperature: 'WARM',
      score: 60,
      owner: 'Nguyễn Minh Anh',
      stage: 'NEW',
      source: 'Showroom',
      updatedAt: new Date().toISOString(),
    };
    setBoard((rows) => [lead, ...rows]);
    setCreating(false);
    setDraft({ name: '', phone: '', interest: 'Camry 2.0Q' });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Khách tiềm năng"
        sub="Kéo thả thẻ để chuyển giai đoạn. Điểm AI càng cao càng cần gọi sớm."
        actions={
          <>
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-white px-3 py-2 text-[11.5px] font-bold text-muted sm:flex">
              <Filter size={13} /> {filtered.length} khách
            </span>
            <Button onClick={() => setCreating(true)}>
              <Plus size={15} /> Thêm khách
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo tên, SĐT, dòng xe…" className="w-full sm:w-72" />
        <div className="flex gap-1 rounded-full bg-white p-1 ring-1 ring-line">
          {(['ALL', 'HOT', 'WARM', 'COLD'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTemperature(item)}
              className={cn(
                'rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors',
                temperature === item ? 'bg-ink text-white' : 'text-muted hover:text-ink',
              )}
            >
              {item === 'ALL' ? 'Tất cả' : item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-5">
        {COLUMNS.map((column) => {
          const items = filtered.filter((lead) => lead.stage === column.stage);
          return (
            <section
              key={column.stage}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDrop(event, column.stage)}
              className="flex min-h-[420px] flex-col rounded-2xl border border-line bg-mist/60 p-2"
            >
              <header className="flex items-center justify-between px-1.5 py-1.5">
                <p className="text-[10.5px] font-extrabold tracking-[0.12em] text-muted uppercase">{column.label}</p>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-muted">
                  {items.length}
                </span>
              </header>

              <div className="flex flex-1 flex-col gap-2">
                {items.map((lead) => {
                  const TempIcon = TEMP_ICON[lead.temperature];
                  return (
                    <article
                      key={lead.id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', lead.id);
                        setDragging(lead.id);
                      }}
                      onClick={() => setSelected(lead)}
                      className="cursor-grab rounded-xl border border-line bg-white p-3 transition-shadow hover:shadow-md active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-extrabold text-ink">{lead.name}</p>
                          <p className="mt-0.5 truncate text-[11px] text-muted">{lead.interest}</p>
                        </div>
                        <span
                          className={cn(
                            'grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-extrabold',
                            lead.temperature === 'HOT'
                              ? 'bg-red-50 text-red-600'
                              : lead.temperature === 'WARM'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-mist text-muted',
                          )}
                          title={`Điểm AI ${lead.score}`}
                        >
                          {lead.score}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-muted">
                        <TempIcon size={11} />
                        {lead.temperature} · {lead.source}
                        <span className="ml-auto">{relativeTime(lead.updatedAt)}</span>
                      </div>

                      <div className="mt-2 flex items-center gap-1.5 border-t border-line/70 pt-2">
                        <Avatar name={lead.owner} size="sm" />
                        <span className="truncate text-[10.5px] font-semibold text-muted">{lead.owner}</span>

                      </div>
                    </article>
                  );
                })}
                {items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line/80 px-2 py-6 text-center text-[10.5px] text-muted">
                    Kéo thẻ vào đây
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        sub={selected ? `${selected.interest} · ${selected.source}` : undefined}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <a href={`tel:${selected?.phone.replace(/\s/g, '')}`} className={buttonClass('outline')}>
              <Phone size={14} /> Gọi điện
            </a>
            <Link to="/staff/sales/test-drives" className={buttonClass('outline')}>
              Đặt lái thử
            </Link>
            <Link to="/staff/sales/quotes" className={buttonClass('primary')}>
              Tạo báo giá <ArrowUpRight size={14} />
            </Link>
          </div>
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-xl bg-mist p-3">
              <Avatar name={selected.name} size="lg" />
              <div>
                <p className="text-[13px] font-extrabold text-ink">{selected.phone}</p>
                <p className="text-[11px] text-muted">Phụ trách: {selected.owner}</p>
              </div>
              <Badge tone={selected.temperature === 'HOT' ? 'danger' : selected.temperature === 'WARM' ? 'warn' : 'neutral'} className="ml-auto">
                {selected.temperature} · {selected.score}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-extrabold tracking-wide text-muted uppercase">Xe quan tâm</p>
                <p className="mt-1 text-[12px] font-bold text-ink">{selected.interest}</p>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-extrabold tracking-wide text-muted uppercase">Cập nhật</p>
                <p className="mt-1 text-[12px] font-bold text-ink">{formatDateTime(selected.updatedAt)}</p>
              </div>
            </div>

            <Field label="Chuyển giai đoạn">
              <Select value={selected.stage} onChange={(event) => moveLead(selected.id, event.target.value as LeadStage)}>
                {COLUMNS.map((column) => (
                  <option key={column.stage} value={column.stage}>
                    {column.label}
                  </option>
                ))}
              </Select>
            </Field>

            {selected.note ? (
              <div className="rounded-xl bg-amber-50 p-3 text-[11.5px] leading-relaxed text-amber-800">{selected.note}</div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Thêm khách tiềm năng"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreating(false)}>
              Huỷ
            </Button>
            <Button onClick={addLead}>Lưu khách</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Họ tên" required>
            <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Nguyễn Văn A" />
          </Field>
          <Field label="Số điện thoại" required>
            <Input value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="0909 123 456" />
          </Field>
          <Field label="Dòng xe quan tâm">
            <Select value={draft.interest} onChange={(event) => setDraft({ ...draft, interest: event.target.value })}>
              {['Camry 2.0Q', 'Camry HEV Premium', 'Corolla Cross 1.8V', 'Corolla Cross 1.8HEV', 'Hilux 2.8 Pro', 'Hilux Trailhunter'].map(
                (model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ),
              )}
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
