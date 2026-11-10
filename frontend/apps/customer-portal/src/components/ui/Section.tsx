import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12', className)}>{children}</div>;
}

export function Eyebrow({
  children,
  tone = 'brand',
  className,
}: {
  children: ReactNode;
  tone?: 'brand' | 'light' | 'muted';
  className?: string;
}) {
  return (
    <p
      className={cn(
        'text-[11px] font-bold tracking-[0.24em] uppercase',
        tone === 'brand' && 'text-brand-600',
        tone === 'light' && 'text-white/60',
        tone === 'muted' && 'text-muted',
        className,
      )}
    >
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  tone = 'light',
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const dark = tone === 'dark';
  return (
    <div className={cn('flex flex-col gap-6 md:flex-row md:items-end md:justify-between', className)}>
      <div className="max-w-2xl">
        {eyebrow ? <Eyebrow tone={dark ? 'light' : 'brand'}>{eyebrow}</Eyebrow> : null}
        <h2
          className={cn(
            'mt-3 text-3xl leading-[1.08] font-extrabold tracking-[-0.03em] sm:text-4xl lg:text-[44px]',
            dark ? 'text-white' : 'text-ink',
          )}
        >
          {title}
        </h2>
        {description ? (
          <p className={cn('mt-4 text-[15px] leading-relaxed', dark ? 'text-white/65' : 'text-muted')}>
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
