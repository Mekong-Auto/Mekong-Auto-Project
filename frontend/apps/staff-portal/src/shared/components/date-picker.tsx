import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@mekong/ui';
import { DropdownSelect } from './dropdown-select';

type DatePickerProps = {
  value: string;
  onChange: (value: string) => void;
  mode?: 'date' | 'datetime';
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  size?: 'sm' | 'md';
  clearable?: boolean;
  className?: string;
};

const WEEKDAYS_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAYS_LONG = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
const MONTH_NAMES = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function toIsoDate(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function todayIso() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function nowDateTime() {
  const now = new Date();
  return `${todayIso()}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function parseValue(value: string): { date: string; time: string } | null {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return null;
  return {
    date: match[1],
    time: match[2] && match[3] ? `${match[2]}:${match[3]}` : '',
  };
}

function displayValue(value: string, mode: 'date' | 'datetime') {
  const parsed = parseValue(value);
  if (!parsed) return '';
  const [year, month, day] = parsed.date.split('-');
  const dateLabel = `${day}/${month}/${year}`;
  return mode === 'datetime' && parsed.time ? `${dateLabel} · ${parsed.time}` : dateLabel;
}

function boundDate(bound?: string) {
  const parsed = bound ? parseValue(bound) : null;
  return parsed?.date ?? '';
}

function boundTime(bound?: string) {
  const parsed = bound ? parseValue(bound) : null;
  return parsed && bound && bound.length >= 16 ? parsed.time : '';
}

export function DatePicker({
  value,
  onChange,
  mode = 'date',
  min,
  max,
  disabled,
  required,
  placeholder,
  ariaLabel,
  id,
  size = 'md',
  clearable = true,
  className,
}: DatePickerProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const parsed = parseValue(value);
  const selectedDate = parsed?.date ?? '';
  const selectedTime = parsed?.time ?? '';

  const [viewYear, setViewYear] = useState(() => {
    const base = selectedDate || boundDate(min) || todayIso();
    return Number(base.slice(0, 4));
  });
  const [viewMonth, setViewMonth] = useState(() => {
    const base = selectedDate || boundDate(min) || todayIso();
    return Number(base.slice(5, 7)) - 1;
  });

  const today = todayIso();
  const minDate = boundDate(min);
  const maxDate = boundDate(max);
  const minTime = boundTime(min);
  const maxTime = boundTime(max);
  const currentYear = Number(today.slice(0, 4));

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const openPicker = () => {
    if (disabled) return;
    if (!open) {
      const base = selectedDate || (minDate && today < minDate ? minDate : today);
      setViewYear(Number(base.slice(0, 4)));
      setViewMonth(Number(base.slice(5, 7)) - 1);
    }
    setOpen((current) => !current);
  };

  const years = useMemo(() => {
    const minYear = minDate ? Number(minDate.slice(0, 4)) - 1 : currentYear - 10;
    const maxYear = maxDate ? Number(maxDate.slice(0, 4)) + 1 : currentYear + 10;
    const from = Math.min(minYear, viewYear);
    const to = Math.max(maxYear, viewYear);
    return Array.from({ length: to - from + 1 }, (_, index) => from + index);
  }, [currentYear, maxDate, minDate, viewYear]);

  const cells = useMemo(() => {
    const firstWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - firstWeekday + 1;
      if (day < 1 || day > daysInMonth) return null;
      const iso = toIsoDate(viewYear, viewMonth + 1, day);
      return {
        day,
        iso,
        weekday: WEEKDAYS_LONG[(firstWeekday + index) % 7],
      };
    });
  }, [viewMonth, viewYear]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const emit = (dateValue: string, timeValue?: string) => {
    if (mode === 'date') {
      onChange(dateValue);
      setOpen(false);
      return;
    }
    let time = timeValue || selectedTime || '09:00';
    if (!timeValue && !selectedTime) {
      if (dateValue === today) time = nowDateTime().slice(11, 16);
      else if (dateValue === minDate && minTime) time = minTime;
    }
    let candidate = `${dateValue}T${time}`;
    const minBound = min ? min.slice(0, 16) : '';
    const maxBound = max ? max.slice(0, 16) : '';
    if (minBound && candidate < minBound) candidate = minBound;
    if (maxBound && candidate > maxBound) candidate = maxBound;
    onChange(candidate);
  };

  const selectToday = () => {
    if (mode === 'date') {
      emit(today);
      return;
    }
    const now = nowDateTime();
    let candidate = now;
    if (min && candidate < min.slice(0, 16)) candidate = min.slice(0, 16);
    if (max && candidate > max.slice(0, 16)) candidate = max.slice(0, 16);
    onChange(candidate);
    setViewYear(Number(candidate.slice(0, 4)));
    setViewMonth(Number(candidate.slice(5, 7)) - 1);
  };

  const hour = Number(selectedTime.slice(0, 2));
  const minute = Number(selectedTime.slice(3, 5));
  const activeHour = Number.isFinite(hour) && selectedTime ? hour : null;
  const activeMinute = Number.isFinite(minute) && selectedTime ? minute : null;
  const dateMinTime = selectedDate && minDate === selectedDate ? minTime : '';
  const dateMaxTime = selectedDate && maxDate === selectedDate ? maxTime : '';

  const isTimeDisabled = (hh: number, mm: number) => {
    const candidate = `${pad(hh)}:${pad(mm)}`;
    if (dateMinTime && candidate < dateMinTime) return true;
    if (dateMaxTime && candidate > dateMaxTime) return true;
    return false;
  };

  const emitTime = (hh: number, mm: number) => {
    const dateValue = selectedDate || (minDate && today < minDate ? minDate : today);
    emit(dateValue, `${pad(hh)}:${pad(mm)}`);
  };

  const shown = displayValue(value, mode);
  const defaultPlaceholder =
    placeholder ?? (mode === 'datetime' ? 'Chọn ngày giờ' : 'Chọn ngày');
  const triggerSizing =
    size === 'sm'
      ? 'h-8 rounded-lg px-2.5 text-[11.5px]'
      : 'h-11 rounded-xl px-3 text-[13px]';

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-required={required || undefined}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            openPicker();
          }
        }}
        className={cn(
          'flex w-full items-center gap-2 border border-line bg-white text-left font-medium text-ink transition-colors hover:border-ink/35 focus:border-ink focus:outline-none disabled:cursor-not-allowed disabled:bg-mist',
          triggerSizing,
          value && clearable && !disabled ? 'pr-8' : '',
        )}
      >
        <CalendarDays size={size === 'sm' ? 13 : 15} className="shrink-0 text-muted" />
        <span className={cn('min-w-0 flex-1 truncate tabular-nums', !shown && 'text-muted/70')}>
          {shown || defaultPlaceholder}
        </span>
      </button>

      {value && clearable && !disabled ? (
        <button
          type="button"
          aria-label="Xoá ngày đã chọn"
          onClick={() => {
            onChange('');
            setOpen(false);
          }}
          className="absolute top-1/2 right-2 grid size-5 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
        >
          <X size={12} />
        </button>
      ) : null}

      {open ? (
        <div
          role="dialog"
          aria-label={mode === 'datetime' ? 'Chọn ngày giờ' : 'Chọn ngày'}
          className="fade-in absolute top-full left-0 z-50 mt-1.5 w-[304px] rounded-2xl border border-line bg-white p-3 shadow-xl"
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => shiftMonth(-1)}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <ChevronLeft size={17} />
            </button>
            <div className="flex items-center gap-1.5">
              <DropdownSelect
                aria-label="Tháng"
                searchable={false}
                value={viewMonth + 1}
                onChange={(event) => setViewMonth(Number(event.target.value) - 1)}
                className="h-8 rounded-lg border border-line bg-white px-2 text-[12px] font-bold text-ink focus:border-ink focus:outline-none"
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </DropdownSelect>
              <DropdownSelect
                aria-label="Năm"
                value={viewYear}
                onChange={(event) => setViewYear(Number(event.target.value))}
                className="h-8 rounded-lg border border-line bg-white px-2 text-[12px] font-bold text-ink tabular-nums focus:border-ink focus:outline-none"
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </DropdownSelect>
            </div>
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => shiftMonth(1)}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS_SHORT.map((weekday) => (
              <span key={weekday} className="py-1 text-[10px] font-extrabold tracking-wide text-muted uppercase">
                {weekday}
              </span>
            ))}
            {cells.map((cell, index) => {
              if (!cell) return <span key={`empty-${index}`} />;
              const outOfRange =
                Boolean(minDate && cell.iso < minDate) || Boolean(maxDate && cell.iso > maxDate);
              const selected = cell.iso === selectedDate;
              const isToday = cell.iso === today;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  aria-label={`${cell.weekday}, ${displayValue(cell.iso, 'date')}`}
                  aria-pressed={selected}
                  disabled={outOfRange}
                  onClick={() => emit(cell.iso)}
                  className={cn(
                    'grid h-8 place-items-center rounded-lg text-[12px] font-semibold tabular-nums transition-colors',
                    selected
                      ? 'bg-ink text-white'
                      : isToday
                        ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100'
                        : 'text-ink hover:bg-mist',
                    outOfRange && 'cursor-not-allowed text-muted/35 line-through hover:bg-transparent',
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {mode === 'datetime' ? (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line/70 pt-3">
              <label className="block text-[10.5px] font-bold text-muted">
                Giờ
                <DropdownSelect
                  aria-label="Giờ"
                  searchable={false}
                  disabled={!selectedDate}
                  value={activeHour ?? ''}
                  onChange={(event) => emitTime(Number(event.target.value), activeMinute ?? 0)}
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2 text-[12px] font-bold text-ink tabular-nums focus:border-ink focus:outline-none disabled:bg-mist disabled:text-muted"
                >
                  {!selectedDate ? <option value="">--</option> : null}
                  {Array.from({ length: 24 }, (_, hh) => (
                    <option
                      key={hh}
                      value={hh}
                      disabled={
                        selectedDate
                          ? isTimeDisabled(hh, 0) &&
                            isTimeDisabled(hh, 59)
                          : false
                      }
                    >
                      {pad(hh)}
                    </option>
                  ))}
                </DropdownSelect>
              </label>
              <label className="block text-[10.5px] font-bold text-muted">
                Phút
                <DropdownSelect
                  aria-label="Phút"
                  searchable={false}
                  disabled={!selectedDate}
                  value={activeMinute ?? ''}
                  onChange={(event) => emitTime(activeHour ?? 0, Number(event.target.value))}
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2 text-[12px] font-bold text-ink tabular-nums focus:border-ink focus:outline-none disabled:bg-mist disabled:text-muted"
                >
                  {!selectedDate ? <option value="">--</option> : null}
                  {Array.from({ length: 60 }, (_, mm) => (
                    <option
                      key={mm}
                      value={mm}
                      disabled={isTimeDisabled(activeHour ?? 0, mm)}
                    >
                      {pad(mm)}
                    </option>
                  ))}
                </DropdownSelect>
              </label>
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-3">
            <button
              type="button"
              onClick={selectToday}
              disabled={Boolean(minDate && today < minDate) || Boolean(maxDate && today > maxDate)}
              className="h-8 rounded-lg px-2.5 text-[11.5px] font-bold text-ink-3 transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:text-muted/40"
            >
              {mode === 'datetime' ? 'Bây giờ' : 'Hôm nay'}
            </button>
            {mode === 'datetime' ? (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-8 rounded-lg bg-ink px-3.5 text-[11.5px] font-bold text-white transition-colors hover:bg-ink/90"
              >
                Xong
              </button>
            ) : (
              <span className="text-[10.5px] font-medium text-muted">Chọn một ngày</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
