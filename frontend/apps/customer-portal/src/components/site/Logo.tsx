import { cn } from '../../lib/cn';

export function Logo({
  className,
  mono = false,
  variant = 'full',
  alt = 'Mekong Auto',
}: {
  className?: string;
  mono?: boolean;
  variant?: 'full' | 'mark';
  alt?: string;
}) {
  const src = variant === 'mark' ? '/images/brand/logo-mark.webp' : '/images/brand/logo-lockup.webp';
  return (
    <img
      src={src}
      alt={alt}
      width={variant === 'mark' ? 128 : 520}
      height={128}
      decoding="async"
      crossOrigin="anonymous"
      draggable={false}
      className={cn('w-auto object-contain', mono && 'brightness-0 invert', className)}
    />
  );
}
