import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ShieldCheck, XCircle } from 'lucide-react';
import { jobCards } from '../../data/mock';
import { Badge, Button, Card, CardHead, PageHeader, Textarea } from '@mekong/ui';
import { formatTime } from '@mekong/ui';
import { cn } from '@mekong/ui';

const CHECKLIST = [
  'Chạy thử 5 km, kiểm tra phanh và vô lăng',
  'Không rò rỉ dầu, nước làm mát',
  'Siết bu lông bánh đúng lực',
  'Vệ sinh khoang máy và nội thất',
  'Đèn, còi, camera hoạt động',
  'Chụp ảnh bàn giao 4 góc xe',
];

export function QcPage() {
  const [jobs, setJobs] = useState(() => jobCards.filter((job) => job.status === 'QC_PENDING'));
  const [selectedId, setSelectedId] = useState<string | null>(jobs[0]?.id ?? null);
  const [checked, setChecked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [flash, setFlash] = useState<string | null>(null);

  const selected = useMemo(() => jobs.find((job) => job.id === selectedId), [jobs, selectedId]);
  const allChecked = checked.length === CHECKLIST.length;

  const pass = () => {
    if (!selected || !allChecked) return;
    setJobs((current) => current.filter((job) => job.id !== selected.id));
    setFlash(`${selected.id} đã QC đạt — chuyển sang bước thanh toán.`);
    setSelectedId(jobs.find((job) => job.id !== selected.id)?.id ?? null);
    setChecked([]);
    setNote('');
    setTimeout(() => setFlash(null), 3500);
  };

  const fail = () => {
    if (!selected || !note.trim()) return;
    setFlash(`${selected.id} không đạt QC — đã gửi trả xưởng kèm ghi chú.`);
    setJobs((current) => current.filter((job) => job.id !== selected.id));
    setSelectedId(jobs.find((job) => job.id !== selected.id)?.id ?? null);
    setChecked([]);
    setNote('');
    setTimeout(() => setFlash(null), 3500);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Quản đốc"
        title="Kiểm định chất lượng"
        sub="Chỉ chuyển xe sang thanh toán khi checklist đạt 100%."
        actions={<Badge tone="warn" className="px-3 py-1.5 text-[11px]">{jobs.length} xe chờ QC</Badge>}
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <Card className="self-start">
          <CardHead title="Xe chờ QC" sub={`${jobs.length} lệnh`} />
          <div className="flex flex-col gap-1.5 p-2">
            {jobs.map((job) => (
              <button
                key={job.id}
                type="button"
                onClick={() => {
                  setSelectedId(job.id);
                  setChecked([]);
                }}
                className={cn(
                  'rounded-xl border p-3 text-left transition-colors',
                  job.id === selectedId ? 'border-ink bg-mist/60' : 'border-line hover:border-ink/20',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] text-muted">{job.id}</span>
                  <Badge tone="warn">K{job.bay}</Badge>
                </div>
                <p className="mt-1 text-[12.5px] font-extrabold text-ink">{job.model}</p>
                <p className="text-[11px] text-muted">
                  {job.plate} · {job.customer}
                </p>
                <p className="mt-1 text-[10.5px] text-muted">Hứa trả {formatTime(job.promise)}</p>
              </button>
            ))}
            {jobs.length === 0 ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Không còn xe nào chờ QC.</p>
            ) : null}
          </div>
        </Card>

        <Card className="self-start">
          <CardHead
            title={selected ? `${selected.id} · ${selected.model}` : 'Chọn một xe'}
            sub={selected ? `${selected.plate} · Khoang ${selected.bay ?? '—'} · ${selected.tech ?? 'Chưa gán'}` : 'Danh sách bên trái'}
            action={<ShieldCheck size={16} className="text-muted" />}
          />
          {selected ? (
            <div className="flex flex-col gap-4 p-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {CHECKLIST.map((item, index) => {
                  const active = checked.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setChecked((current) => (current.includes(item) ? current.filter((entry) => entry !== item) : [...current, item]))
                      }
                      className={cn(
                        'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[11.5px] font-semibold transition-colors',
                        active ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-line bg-white text-ink-3 hover:border-ink/20',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-5 shrink-0 place-items-center rounded-full border text-[10px]',
                          active ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line text-muted',
                        )}
                      >
                        {active ? '✓' : index + 1}
                      </span>
                      {item}
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-ink">Tiến độ checklist</span>
                  <span className="font-bold text-muted">
                    {checked.length}/{CHECKLIST.length}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-mist-2">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-[width]"
                    style={{ width: `${(checked.length / CHECKLIST.length) * 100}%` }}
                  />
                </div>
              </div>

              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ghi chú QC: lỗi phát hiện, hạng mục cần làm lại…"
              />

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={fail} disabled={!note.trim()}>
                  <XCircle size={15} /> Không đạt
                </Button>
                <Button onClick={pass} disabled={!allChecked}>
                  <ClipboardCheck size={15} /> Xác nhận QC đạt
                </Button>
              </div>
            </div>
          ) : (
            <p className="px-4 py-16 text-center text-[12px] text-muted">Chọn một xe bên trái để bắt đầu kiểm định.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
