import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

const START_MINUTES = 8 * 60;
const END_MINUTES = 17 * 60 + 30;
const STEP_MINUTES = 30;
const PAGE_SIZE = 15;

function hhmm(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export const TIME_SLOTS = Array.from(
  { length: (END_MINUTES - START_MINUTES) / STEP_MINUTES },
  (_, index) => {
    const start = START_MINUTES + index * STEP_MINUTES;
    return `${hhmm(start)} – ${hhmm(start + STEP_MINUTES)}`;
  },
);

export interface SlotStatus {
  state: 'available' | 'blocked';
  reason?: string;
}

interface TimeSlotPickerProps {
  value: string;
  onChange: (value: string) => void;
  /** Trạng thái kiểm tra khung giờ từ BE; khung `blocked` bị tô xám và không bấm được. */
  statusBySlot?: Record<string, SlotStatus | undefined>;
  checking?: boolean;
}

/**
 * Khung giờ 08:00–17:30, mỗi khung 30 phút (xưởng đóng cửa 17:30).
 * Hiển thị 5 cột × 3 hàng mỗi trang, có nút chuyển trang.
 */
export function TimeSlotPicker({ value, onChange, statusBySlot, checking = false }: TimeSlotPickerProps) {
  const [page, setPage] = useState(0);
  const pageCount = Math.ceil(TIME_SLOTS.length / PAGE_SIZE);

  useEffect(() => {
    const index = TIME_SLOTS.indexOf(value);
    if (index >= 0) setPage(Math.floor(index / PAGE_SIZE));
  }, [value]);

  const visible = useMemo(
    () => TIME_SLOTS.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE),
    [page],
  );

  return (
    <div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Khung giờ trước"
          onClick={() => setPage((current) => Math.max(0, current - 1))}
          disabled={page === 0}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-30"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {visible.map((slot) => {
            const blocked = statusBySlot?.[slot]?.state === 'blocked';
            const selected = value === slot;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => onChange(slot)}
                disabled={blocked}
                aria-pressed={selected}
                aria-disabled={blocked}
                title={blocked ? statusBySlot?.[slot]?.reason : undefined}
                className={cn(
                  'h-10 rounded-lg border px-2 text-[12.5px] font-semibold whitespace-nowrap transition-colors',
                  blocked
                    ? 'cursor-not-allowed border-line/60 bg-mist/60 text-muted/60 line-through'
                    : selected
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-white text-ink hover:border-ink/40',
                )}
              >
                {slot}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="Khung giờ tiếp theo"
          onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
          disabled={page >= pageCount - 1}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-30"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {checking ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted">
          <LoaderCircle size={12} className="animate-spin" />
          Đang kiểm tra khung giờ trống…
        </p>
      ) : statusBySlot ? (
        <p className="mt-2 text-[11px] text-muted">
          Khung <span className="font-semibold text-ink-2 line-through">gạch ngang</span> đã đầy khoang,
          ngoài giờ hoặc ngày nghỉ — chọn khung khác.
        </p>
      ) : null}
    </div>
  );
}
