import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '@mekong/ui';

type OptionItem = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SelectChangeEvent = {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
};

export type DropdownSelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'children' | 'value' | 'defaultValue' | 'multiple' | 'size' | 'onChange'
> & {
  value?: string | number;
  onChange?: (event: SelectChangeEvent) => void;
  children?: ReactNode;
  placeholder?: string;
  searchable?: boolean;
  menuClassName?: string;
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

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

function collectOptions(nodes: ReactNode, out: OptionItem[] = []): OptionItem[] {
  Children.forEach(nodes, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) {
      collectOptions((child.props as { children?: ReactNode }).children, out);
      return;
    }
    if (child.type === 'option') {
      const props = child.props as {
        value?: string | number;
        children?: ReactNode;
        disabled?: boolean;
      };
      const label = textOf(props.children).replace(/\s+/g, ' ').trim();
      const value = props.value !== undefined ? String(props.value) : label;
      out.push({ value, label, disabled: props.disabled });
      return;
    }
    if (child.type === 'optgroup') {
      collectOptions((child.props as { children?: ReactNode }).children, out);
    }
  });
  return out;
}

export function DropdownSelect({
  value,
  onChange,
  children,
  className,
  placeholder = 'Chọn…',
  searchable,
  menuClassName,
  disabled,
  required,
  name,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
}: DropdownSelectProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [alignRight, setAlignRight] = useState(false);

  const options = useMemo(() => collectOptions(children), [children]);
  const valueStr = value === undefined || value === null ? '' : String(value);
  const selected = useMemo(
    () => options.find((option) => option.value === valueStr) ?? (value === undefined ? options[0] : undefined),
    [options, value, valueStr],
  );
  const canSearch = searchable ?? options.length > 8;

  const filtered = useMemo(() => {
    const needle = normalize(query);
    if (!needle) return options;
    return options.filter((option) => normalize(option.label).includes(needle));
  }, [options, query]);

  const enabledIndexes = useMemo(
    () => filtered.map((option, index) => (option.disabled ? -1 : index)).filter((index) => index >= 0),
    [filtered],
  );

  const selectedIndex = useMemo(
    () => filtered.findIndex((option) => option.value === selected?.value),
    [filtered, selected],
  );

  const classNameStr = typeof className === 'string' ? className : '';
  const hasCustomLook =
    typeof className === 'string' &&
    /(?:^|\s)(?:border|rounded|bg-|h-\d|px-)/.test(className);
  const rootGrows = /(?:^|\s)flex-1(?:\s|$)/.test(classNameStr);
  const rootFullWidth = hasCustomLook && classNameStr.includes('w-full');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? -1));
    const rect = triggerRef.current?.getBoundingClientRect();
    setAlignRight(Boolean(rect && rect.left > window.innerWidth / 2 && rect.right > window.innerWidth - 280));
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
    // selectedIndex/enabledIndexes chỉ dùng để khởi tạo khi mở popup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && canSearch) searchRef.current?.focus();
  }, [canSearch, open]);

  const openMenu = () => {
    if (!disabled) setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) triggerRef.current?.focus();
  };

  const commit = (nextValue: string) => {
    const event: SelectChangeEvent = {
      target: { value: nextValue, name },
      currentTarget: { value: nextValue, name },
    };
    onChange?.(event);
    closeMenu(true);
  };

  const moveActive = (direction: 1 | -1) => {
    if (!enabledIndexes.length) return;
    const currentPos = enabledIndexes.indexOf(activeIndex);
    const nextPos =
      currentPos < 0
        ? direction === 1
          ? 0
          : enabledIndexes.length - 1
        : (currentPos + direction + enabledIndexes.length) % enabledIndexes.length;
    const nextIndex = enabledIndexes[nextPos];
    setActiveIndex(nextIndex);
    document.getElementById(`${triggerId}-option-${nextIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (event.key === 'ArrowDown') {
        moveActive(1);
      } else if (event.key === 'ArrowUp') {
        moveActive(-1);
      } else if (activeIndex >= 0 && filtered[activeIndex] && !filtered[activeIndex].disabled) {
        commit(filtered[activeIndex].value);
      }
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  const triggerClassName = cn(
    hasCustomLook
      ? 'inline-flex items-center justify-between gap-2 text-left font-medium transition-colors focus:outline-none'
      : 'flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 text-left text-[13px] font-medium text-ink transition-colors focus:border-ink focus:outline-none disabled:bg-mist disabled:text-muted',
    hasCustomLook && 'disabled:cursor-not-allowed disabled:opacity-60',
    className,
    rootGrows && 'w-full',
    open && 'ring-2 ring-ink/10',
  );

  return (
    <div
      ref={rootRef}
      className={cn(
        'relative',
        rootGrows && 'min-w-0 flex-1',
        rootFullWidth && 'w-full',
      )}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${triggerId}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={triggerClassName}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'opacity-60')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={14}
          className={cn('shrink-0 opacity-55 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div
          className={cn(
            'fade-in absolute top-full z-50 mt-1 min-w-full w-max max-w-[360px] rounded-xl border border-line bg-white p-1 shadow-xl',
            alignRight ? 'right-0' : 'left-0',
            menuClassName,
          )}
        >
          {canSearch ? (
            <div className="relative mb-1 border-b border-line/70 pb-1">
              <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(-1);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    moveActive(1);
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    moveActive(-1);
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                    if (activeIndex >= 0 && filtered[activeIndex] && !filtered[activeIndex].disabled) {
                      commit(filtered[activeIndex].value);
                    }
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    closeMenu(true);
                  }
                }}
                placeholder="Tìm kiếm…"
                className="h-8 w-full rounded-lg bg-mist/60 pr-2 pl-8 text-[12px] text-ink placeholder:text-muted/70 focus:outline-none"
              />
            </div>
          ) : null}

          <div role="listbox" id={listboxId} aria-label={ariaLabel ?? undefined} className="max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-2 py-2 text-[11.5px] text-muted">Không có lựa chọn phù hợp.</p>
            ) : (
              filtered.map((option, index) => {
                const isSelected = option.value === selected?.value;
                return (
                  <button
                    key={`${option.value}-${index}`}
                    id={`${triggerId}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={option.disabled}
                    onMouseEnter={() => !option.disabled && setActiveIndex(index)}
                    onClick={() => commit(option.value)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-ink transition-colors',
                      option.disabled
                        ? 'cursor-not-allowed text-muted/50'
                        : index === activeIndex
                          ? 'bg-mist'
                          : 'hover:bg-mist',
                      isSelected && 'font-bold',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate whitespace-normal">{option.label}</span>
                    {isSelected ? <Check size={13} className="shrink-0 text-ink" /> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      <select
        aria-hidden="true"
        tabIndex={-1}
        name={name}
        value={value === undefined ? (options[0]?.value ?? '') : valueStr}
        disabled={disabled}
        required={required}
        onChange={(event) => {
          const next = event.target.value;
          onChange?.({
            target: { value: next, name },
            currentTarget: { value: next, name },
          });
        }}
        className="sr-only"
      >
        {children}
      </select>
    </div>
  );
}
