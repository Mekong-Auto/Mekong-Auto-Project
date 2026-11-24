import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const toISO = (date: Date) => format(date, 'yyyy-MM-dd');
const fromISO = (value: string): Date | null => {
  if (!value) return null;
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export function DatePicker({
  id,
  label,
  value,
  onChange,
  min,
  placeholder = 'Chọn ngày',
  className,
}: {
  id?: string;
  /** Nhãn đọc cho trình đọc màn hình (field name) */
  label?: string;
  value: string;
  onChange: (iso: string) => void;
  /** Ngày sớm nhất được chọn, dạng yyyy-MM-dd */
  min?: string;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');
  const selected = useMemo(() => fromISO(value), [value]);
  const minDate = useMemo(() => (min ? startOfDay(parseISO(min)) : null), [min]);
  const [view, setView] = useState<Date>(() => selected ?? new Date());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setView(selected ?? new Date());
  }, [open, selected]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(view), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(view), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [view]);

  const isDisabled = (day: Date) => (minDate ? isBefore(day, minDate) : false);

  // Mở lên trên nếu không đủ chỗ phía dưới để tránh popover bị cắt khỏi màn hình
  const toggle = () => {
    if (!open) {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) {
        const below = window.innerHeight - rect.bottom - 16;
        const above = rect.top - 16;
        setPlacement(below >= 360 || below >= above ? 'bottom' : 'top');
      }
    }
    setOpen((prev) => !prev);
  };
  const today = startOfDay(new Date());

  const pick = (day: Date) => {
    if (isDisabled(day)) return;
    onChange(toISO(day));
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        id={id}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label ? `${label}: ${selected ? format(selected, 'dd/MM/yyyy') : 'chưa chọn'}` : undefined}
        className={cn(
          'flex h-12 w-full items-center justify-between gap-3 rounded-2xl border bg-white px-4 text-left text-[15px] transition-colors',
          open ? 'border-ink' : 'border-line hover:border-ink/20',
          selected ? 'text-ink' : 'text-muted/60',
        )}
      >
        <span>{selected ? format(selected, 'dd/MM/yyyy') : placeholder}</span>
        <CalendarDays size={17} className="shrink-0 text-muted" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Chọn ngày"
          className={cn(
            'absolute left-0 z-[60] w-[19rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-120px)] overflow-y-auto rounded-2xl border border-line bg-white p-3 shadow-[0_24px_60px_-18px_rgba(10,12,16,0.35)]',
            placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => setView((prev) => subMonths(prev, 1))}
              className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <ChevronLeft size={16} />
            </button>
            <p className="text-[13px] font-bold text-ink">
              Tháng {format(view, 'M')}, {format(view, 'yyyy')}
            </p>
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => setView((prev) => addMonths(prev, 1))}
              className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1">
            {WEEKDAYS.map((label) => (
              <span
                key={label}
                className="py-1 text-center text-[10.5px] font-semibold tracking-wide text-muted uppercase"
              >
                {label}
              </span>
            ))}

            {days.map((day) => {
              const inMonth = isSameMonth(day, view);
              const disabled = isDisabled(day);
              const active = selected ? isSameDay(day, selected) : false;
              const isToday = isSameDay(day, today);

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  disabled={disabled || !inMonth}
                  onClick={() => pick(day)}
                  aria-label={format(day, 'dd/MM/yyyy')}
                  aria-pressed={active}
                  className={cn(
                    'flex h-9 items-center justify-center rounded-full text-[12.5px] font-semibold transition-colors',
                    !inMonth && 'invisible',
                    inMonth && disabled && 'cursor-not-allowed text-muted/35',
                    inMonth && !disabled && !active && 'text-ink hover:bg-mist',
                    active && 'bg-ink text-white',
                    !active && isToday && inMonth && !disabled && 'ring-1 ring-ink/25',
                  )}
                >
                  {format(day, 'd')}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="rounded-full px-2 py-1 text-[12px] font-semibold text-muted transition-colors hover:text-ink"
            >
              Xoá
            </button>
            <button
              type="button"
              onClick={() => {
                if (isDisabled(today)) return;
                onChange(toISO(today));
                setOpen(false);
              }}
              className="rounded-full px-2 py-1 text-[12px] font-semibold text-brand-600 transition-colors hover:text-brand-700"
            >
              Hôm nay
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
