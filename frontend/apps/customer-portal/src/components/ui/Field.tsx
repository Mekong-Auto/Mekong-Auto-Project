import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn';

const control =
  'w-full rounded-2xl border border-line bg-white px-4 text-[15px] text-ink transition-colors duration-200 placeholder:text-muted/50 hover:border-ink/20 focus:border-ink focus:outline-none';

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={htmlFor} className="flex items-center gap-1 text-[13px] font-semibold text-ink-2">
        {label}
        {required ? <span className="text-brand-600">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-[12px] font-medium text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-[12px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-12', className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select className={cn(control, 'h-12 appearance-none pr-10', className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(control, 'min-h-28 resize-y py-3', className)} {...props} />;
}

export function Checkbox({
  label,
  className,
  ...props
}: { label: ReactNode } & ComponentProps<'input'>) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed text-muted', className)}>
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 rounded border-line text-brand-600 accent-ink"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}
