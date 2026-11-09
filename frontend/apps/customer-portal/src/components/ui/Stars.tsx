import { Star } from 'lucide-react';
import { cn } from '../../lib/cn';

export function Stars({
  value,
  size = 14,
  className,
  onSelect,
}: {
  value: number;
  size?: number;
  className?: string;
  onSelect?: (value: number) => void;
}) {
  return (
    <div className={cn('flex items-center gap-0.5', className)} role="img" aria-label={`${value} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const active = value >= star;
        const icon = (
          <Star
            size={size}
            className={cn('transition-colors', active ? 'text-amber-500' : 'text-ink/15')}
            fill={active ? 'currentColor' : 'none'}
            strokeWidth={1.5}
          />
        );
        return onSelect ? (
          <button
            key={star}
            type="button"
            aria-label={`${star} sao`}
            onClick={() => onSelect(star)}
            className="rounded p-0.5 transition-transform hover:scale-110"
          >
            {icon}
          </button>
        ) : (
          <span key={star}>{icon}</span>
        );
      })}
    </div>
  );
}
