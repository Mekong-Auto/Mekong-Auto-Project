import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';

const START_MINUTES = 8 * 60;
const END_MINUTES = 18 * 60;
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

interface TimeSlotPickerProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * Khung giờ 08:00–18:00, mỗi khung 30 phút (khớp slot tiếp nhận của xưởng).
 * Hiển thị 5 cột × 3 hàng mỗi trang, có nút chuyển trang.
 */
export function TimeSlotPicker({ value, onChange }: TimeSlotPickerProps) {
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
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Khung giờ trước"
        onClick={() => setPage((current) => Math.max(0, current - 1))}
        disabled={page === 0}
        className="hidden size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-30 sm:flex"
      >
        <ChevronLeft size={18} />
      </button>

      <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {visible.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onChange(slot)}
            aria-pressed={value === slot}
            className={cn(
              'h-10 rounded-lg border px-2 text-[12.5px] font-semibold whitespace-nowrap transition-colors',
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
