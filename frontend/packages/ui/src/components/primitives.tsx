import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';
import type { Tone } from './tone';

/* ------------------------------------------------------------------ Button */

type Variant = 'primary' | 'brand' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-2 active:bg-ink-3',
  brand: 'bg-brand-600 text-white hover:bg-brand-700',
  outline: 'border border-line bg-white text-ink hover:border-ink/25 hover:bg-mist/50',
  ghost: 'text-muted hover:bg-mist hover:text-ink',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-[12px]',
  md: 'h-10 px-4 text-[13px]',
  lg: 'h-12 px-6 text-[14px]',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra?: string): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-bold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40',
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button type="button" className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- Badge */

const TONES: Record<Tone, string> = {
  neutral: 'bg-mist text-muted',
  brand: 'bg-brand-50 text-brand-700',
  success: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
  dark: 'bg-ink text-white',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold tracking-[0.06em] uppercase',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Dot({ tone = 'neutral' }: { tone?: Tone }) {
  const colors: Record<Tone, string> = {
    neutral: 'bg-gray-400',
    brand: 'bg-brand-500',
    success: 'bg-emerald-500',
    warn: 'bg-amber-500',
    danger: 'bg-red-500',
    dark: 'bg-ink',
  };
  return <span className={cn('inline-block size-1.5 rounded-full', colors[tone])} />;
}

/* ---------------------------------------------------------------- Surfaces */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-2xl border border-line bg-white', className)}>{children}</div>;
}

export function CardHead({
  title,
  sub,
  action,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3 border-b border-line px-4 py-3', className)}>
      <div className="min-w-0">
        <p className="text-[13.5px] font-extrabold text-ink">{title}</p>
        {sub ? <p className="mt-0.5 text-[11.5px] text-muted">{sub}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  sub,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow text-brand-600">{eyebrow}</p> : null}
        <h1 className="mt-1 text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-ink md:text-[30px]">
          {title}
        </h1>
        {sub ? <p className="mt-1 max-w-2xl text-[12.5px] text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function StatCard({
  label,
  value,
  hint,
  delta,
  tone = 'neutral',
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: { value: string; positive?: boolean };
  tone?: Tone;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        {icon ? (
          <span className={cn('grid size-8 place-items-center rounded-xl', TONES[tone])}>{icon}</span>
        ) : null}
      </div>
      <p className="mt-2 text-[26px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
        {value}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        {delta ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-extrabold',
              delta.positive === false ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700',
            )}
          >
            {delta.positive === false ? '↓' : '↑'} {delta.value}
          </span>
        ) : null}
        {hint ? <span className="text-muted">{hint}</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Avatar */

const AVATAR_COLORS = [
  'bg-brand-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-violet-600',
  'bg-cyan-700',
];

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const parts = name.trim().split(/\s+/);
  const text =
    parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const sizes = { sm: 'size-6 text-[9px]', md: 'size-8 text-[10px]', lg: 'size-11 text-[13px]' };
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-extrabold text-white',
        AVATAR_COLORS[hash % AVATAR_COLORS.length],
        sizes[size],
        className,
      )}
      title={name}
    >
      {text}
    </span>
  );
}

/* ---------------------------------------------------------------- Progress */

export function Progress({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'success' | 'warn' }) {
  const colors = { brand: 'bg-brand-600', success: 'bg-emerald-500', warn: 'bg-amber-500' };
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-mist-2">
      <div
        className={cn('h-full rounded-full transition-[width] duration-500', colors[tone])}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

/* -------------------------------------------------------------- EmptyState */

export function EmptyState({
  icon,
  title,
  sub,
  action,
}: {
  icon?: ReactNode;
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon ? <div className="grid size-12 place-items-center rounded-2xl bg-mist text-muted">{icon}</div> : null}
      <p className="text-[13.5px] font-bold text-ink">{title}</p>
      {sub ? <p className="max-w-sm text-[12px] text-muted">{sub}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* --------------------------------------------------------------- Segmented */

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: Array<{ id: T; label: string; count?: number; tone?: 'default' | 'danger' }>;
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div className={cn('inline-flex gap-1 rounded-full bg-mist p-1', className)}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChange(item.id)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors',
            value === item.id ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          {item.label}
          {typeof item.count === 'number' ? (
            <span
              className={cn(
                'min-w-[16px] rounded-full px-1.5 text-center text-[10px] font-extrabold tabular-nums',
                item.tone === 'danger' ? 'bg-red-500 text-white' : 'bg-mist-2 text-muted',
              )}
            >
              {item.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------- Kbd */

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-bold text-muted">
      {children}
    </kbd>
  );
}
