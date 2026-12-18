import { useEffect, useMemo, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '../lib/cn';

const FIELD_BASE =
  'w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink placeholder:text-muted/60 transition-colors focus:border-ink focus:outline-none disabled:bg-mist';

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(FIELD_BASE, 'h-11', className)} {...rest} />;
}

export function Select({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <select className={cn(FIELD_BASE, 'h-11 pr-8', className)} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(FIELD_BASE, 'min-h-24 py-2.5', className)} {...rest} />;
}

export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 flex items-center gap-1 text-[11.5px] font-bold text-ink">
        {label}
        {required ? <span className="text-red-500">*</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Tìm kiếm…',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('relative', className)}>
      <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-full border border-line bg-white pr-3 pl-9 text-[12.5px] text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
      />
    </div>
  );
}

const SLOT_START_MINUTES = 8 * 60;
const SLOT_END_MINUTES = 17 * 60 + 30;
const SLOT_STEP_MINUTES = 30;
const SLOT_PAGE_SIZE = 15;

function hhmm(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Khung giờ 08:00–17:30, mỗi khung 30 phút — khớp giờ đóng cửa xưởng (17:30). */
export const TIME_SLOTS = Array.from(
  { length: (SLOT_END_MINUTES - SLOT_START_MINUTES) / SLOT_STEP_MINUTES },
  (_, index) => {
    const start = SLOT_START_MINUTES + index * SLOT_STEP_MINUTES;
    return `${hhmm(start)} – ${hhmm(start + SLOT_STEP_MINUTES)}`;
  },
);

/** Tách giờ bắt đầu "HH:MM" từ nhãn khung "HH:MM – HH:MM". */
export function slotStartTime(slot: string): string {
  const match = slot.match(/(\d{1,2}):(\d{2})/);
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '08:00';
}

export function TimeSlotPicker({
  value,
  onChange,
  className,
  slots = TIME_SLOTS,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  slots?: string[];
}) {
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(slots.length / SLOT_PAGE_SIZE));

  useEffect(() => {
    const index = slots.indexOf(value);
    setPage(index >= 0 ? Math.floor(index / SLOT_PAGE_SIZE) : 0);
  }, [value, slots]);

  const visible = useMemo(
    () => slots.slice(page * SLOT_PAGE_SIZE, page * SLOT_PAGE_SIZE + SLOT_PAGE_SIZE),
    [page, slots],
  );

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <button
        type="button"
        aria-label="Khung giờ trước"
        onClick={() => setPage((current) => Math.max(0, current - 1))}
        disabled={page === 0}
        className="hidden size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-30 sm:flex"
      >
        <ChevronLeft size={18} />
      </button>

      <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
        {visible.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onChange(slot)}
            aria-pressed={value === slot}
            className={cn(
              'h-9 rounded-lg border px-1 text-[11.5px] font-semibold whitespace-nowrap transition-colors',
              value === slot
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-white text-ink hover:border-ink/40',
            )}
          >
            {slot}
          </button>
        ))}
      </div>

      <button
        type="button"
        aria-label="Khung giờ tiếp theo"
        onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
        disabled={page >= pageCount - 1}
        className="hidden size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-30 sm:flex"
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
