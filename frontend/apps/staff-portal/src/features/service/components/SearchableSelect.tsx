import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@mekong/ui';

export type PickerStatus = 'available' | 'busy' | 'inactive' | 'neutral';

export interface PickerOption {
  value: string;
  label: string;
  sublabel?: string;
  leading?: string;
  status?: PickerStatus;
  statusLabel?: string;
  disabled?: boolean;
  keywords?: string;
}

const STATUS_DOT: Record<PickerStatus, string> = {
  available: 'bg-emerald-500',
  busy: 'bg-amber-500',
  inactive: 'bg-slate-300',
  neutral: 'bg-slate-400',
};

const STATUS_BADGE: Record<PickerStatus, string> = {
  available: 'bg-emerald-50 text-emerald-700',
  busy: 'bg-amber-50 text-amber-700',
  inactive: 'bg-mist text-muted',
  neutral: 'bg-mist text-muted',
};

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function SearchableSelect({
  id,
  label,
  required,
  ariaLabel,
  value,
  options,
  placeholder = 'Chọn…',
  searchPlaceholder = 'Tìm kiếm…',
  emptyText = 'Không tìm thấy lựa chọn phù hợp.',
  disabled,
  size = 'md',
  showStatusFilter = false,
  className,
  onChange,
}: {
  id?: string;
  label?: string;
  required?: boolean;
  ariaLabel?: string;
  value: string;
  options: PickerOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  showStatusFilter?: boolean;
  className?: string;
  onChange: (value: string) => void;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PickerStatus>('all');
  const [activeIndex, setActiveIndex] = useState(-1);

  const selected = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  );

  const searched = useMemo(() => {
    const needle = normalize(query);
    return options.filter((option) => {
      if (!needle) return true;
      return normalize(`${option.label} ${option.sublabel ?? ''} ${option.keywords ?? ''}`).includes(
        needle,
      );
    });
  }, [options, query]);

  const filtered = useMemo(() => {
    if (!showStatusFilter || statusFilter === 'all') return searched;
    return searched.filter((option) => (option.status ?? 'neutral') === statusFilter);
  }, [searched, showStatusFilter, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: searched.length };
    for (const option of searched) {
      const status = option.status ?? 'neutral';
      counts[status] = (counts[status] ?? 0) + 1;
    }
    return counts;
  }, [searched]);

  const firstSelectableIndex = (list: PickerOption[]) =>
    list.findIndex((option) => !option.disabled);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setStatusFilter('all');
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(firstSelectableIndex(filtered));
  }, [open, query, statusFilter, filtered]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectOption = (option: PickerOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const moveActive = (direction: 1 | -1) => {
    if (filtered.length === 0) return;
    let index = activeIndex;
    for (let step = 0; step < filtered.length; step += 1) {
      index = (index + direction + filtered.length) % filtered.length;
      if (!filtered[index].disabled) {
        setActiveIndex(index);
        return;
      }
    }
  };

  const onSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = filtered[activeIndex];
      if (option) selectOption(option);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const statusFilters: { value: 'all' | PickerStatus; label: string }[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'available', label: 'Sẵn sàng' },
    { value: 'busy', label: 'Đang bận' },
    { value: 'inactive', label: 'Ngừng HĐ' },
  ];

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      {label ? (
        <label
          htmlFor={inputId}
          className="mb-1.5 flex items-center gap-1 text-[11.5px] font-bold text-ink"
        >
          {label}
          {required ? <span className="text-red-500">*</span> : null}
        </label>
      ) : null}
      <button
        ref={triggerRef}
        type="button"
        id={inputId}
        aria-label={!label ? ariaLabel : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'flex w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-[13px] text-ink transition-colors focus:border-ink focus:outline-none disabled:cursor-not-allowed disabled:bg-mist',
          size === 'sm' ? 'h-9 text-[12px]' : 'h-11',
          open && 'border-ink',
        )}
      >
        {selected?.leading ? (
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink/5 text-[9.5px] font-extrabold text-ink">
            {selected.leading}
          </span>
        ) : null}
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-muted/70')}>
          {selected ? selected.label : placeholder}
        </span>
        {selected?.status && selected.status !== 'neutral' ? (
          <span
            className={cn('size-2 shrink-0 rounded-full', STATUS_DOT[selected.status])}
            aria-hidden
          />
        ) : null}
        <ChevronDown
          size={15}
          className={cn('shrink-0 text-muted transition-transform', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div className="absolute top-full left-0 z-40 mt-1.5 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-2 shadow-2xl">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder={searchPlaceholder}
              className="h-10 w-full rounded-xl border border-line bg-mist/40 pr-8 pl-8 text-[12.5px] text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                aria-label="Xóa tìm kiếm"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>

          {showStatusFilter ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {statusFilters
                .filter(
                  (filter) =>
                    filter.value === 'all' ||
                    (statusCounts[filter.value] ?? 0) > 0 ||
                    filter.value === statusFilter,
                )
                .map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    aria-pressed={statusFilter === filter.value}
                    onClick={() => setStatusFilter(filter.value)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors',
                      statusFilter === filter.value
                        ? 'bg-ink text-white'
                        : 'bg-mist text-muted hover:text-ink',
                    )}
                  >
                    {filter.label} ({statusCounts[filter.value] ?? 0})
                  </button>
                ))}
            </div>
          ) : null}

          <div
            id={listId}
            role="listbox"
            aria-label={label ? `Danh sách ${label}` : ariaLabel}
            className="mt-2 max-h-64 overflow-y-auto"
          >
            {filtered.length === 0 ? (
              <p className="px-2.5 py-4 text-center text-[11.5px] text-muted">{emptyText}</p>
            ) : (
              filtered.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;
                const status = option.status ?? 'neutral';
                return (
                  <button
                    key={option.value || '__empty__'}
                    type="button"
                    role="option"
                    id={`${listId}-option-${index}`}
                    aria-selected={isSelected}
                    disabled={option.disabled}
                    onMouseEnter={() => {
                      if (!option.disabled) setActiveIndex(index);
                    }}
                    onClick={() => selectOption(option)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                      isSelected
                        ? 'bg-ink/[0.06]'
                        : isActive && !option.disabled
                          ? 'bg-mist'
                          : 'bg-transparent',
                      option.disabled
                        ? 'cursor-not-allowed opacity-55'
                        : 'cursor-pointer hover:bg-mist',
                    )}
                  >
                    {option.leading ? (
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink/5 text-[10.5px] font-extrabold text-ink">
                        {option.leading}
                      </span>
                    ) : (
                      <span
                        className={cn(
                          'ml-1.5 size-2.5 shrink-0 rounded-full',
                          STATUS_DOT[status],
                        )}
                        aria-hidden
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-bold text-ink">
                        {option.label}
                      </span>
                      {option.sublabel ? (
                        <span className="block truncate text-[10.5px] text-muted">
                          {option.sublabel}
                        </span>
                      ) : null}
                    </span>
                    {option.statusLabel ? (
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold whitespace-nowrap',
                          STATUS_BADGE[status],
                        )}
                      >
                        {option.statusLabel}
                      </span>
                    ) : null}
                    {isSelected ? <Check size={14} className="shrink-0 text-ink" /> : null}
                  </button>
                );
              })
            )}
          </div>
          <p className="mt-1.5 border-t border-line px-1 pt-1.5 text-[10px] text-muted">
            Gõ để tìm không dấu · ↑↓ để di chuyển · Enter để chọn
          </p>
        </div>
      ) : null}
    </div>
  );
}
