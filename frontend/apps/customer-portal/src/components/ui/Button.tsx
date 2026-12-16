import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'brand' | 'danger' | 'outline' | 'ghost' | 'light' | 'outlineLight';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 select-none whitespace-nowrap';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-3 active:scale-[0.98]',
  brand: 'bg-brand-600 text-white hover:bg-brand-700 active:scale-[0.98]',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:scale-[0.98]',
  outline: 'border border-ink/15 bg-transparent text-ink hover:border-ink hover:bg-ink hover:text-white',
  ghost: 'text-ink hover:bg-ink/5',
  light: 'bg-white text-ink hover:bg-brand-50 active:scale-[0.98]',
  outlineLight: 'border border-white/35 text-white hover:bg-white hover:text-ink',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-10 px-4 text-[13px]',
  md: 'h-12 px-6 text-sm',
  lg: 'h-14 px-8 text-[15px]',
};

export function buttonStyles(options: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  className?: string;
} = {}): string {
  const { variant = 'primary', size = 'md', full = false, className } = options;
  return cn(base, variants[variant], sizes[size], full && 'w-full', className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
}

export function Button({ variant, size, full, className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles({ variant, size, full, className })} {...props} />;
}
