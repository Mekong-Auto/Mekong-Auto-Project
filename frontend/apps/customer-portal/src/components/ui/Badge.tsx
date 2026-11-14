import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral' | 'dark' | 'light';

const tones: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-700 ring-1 ring-brand-100',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
  warning: 'bg-amber-50 text-amber-800 ring-1 ring-amber-100',
  danger: 'bg-red-50 text-red-700 ring-1 ring-red-100',
  neutral: 'bg-mist text-ink-2 ring-1 ring-line',
  dark: 'bg-ink text-white',
  light: 'bg-white/12 text-white ring-1 ring-white/20 backdrop-blur',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.04em] uppercase',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
