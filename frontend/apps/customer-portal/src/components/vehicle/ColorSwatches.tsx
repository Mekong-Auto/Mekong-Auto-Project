import { Check } from 'lucide-react';
import type { ColorOption } from '../../data/catalog';
import { cn } from '../../lib/cn';

export function ColorSwatches({
  colors,
  value,
  onChange,
  tone = 'light',
}: {
  colors: ColorOption[];
  value: string;
  onChange: (code: string) => void;
  tone?: 'light' | 'dark';
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {colors.map((color) => {
        const active = color.code === value;
        return (
          <button
            key={color.code}
            type="button"
            onClick={() => onChange(color.code)}
            aria-label={`Màu ${color.name}`}
            aria-pressed={active}
            title={color.name}
            className={cn(
              'relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-all duration-300',
              active
                ? tone === 'dark'
                  ? 'ring-2 ring-white ring-offset-2 ring-offset-ink'
                  : 'ring-2 ring-ink ring-offset-2 ring-offset-white'
                : tone === 'dark'
                  ? 'ring-1 ring-white/30 hover:ring-white/75'
                  : 'ring-1 ring-ink/15 hover:ring-ink/40',
            )}
          >
            <span
              className={cn(
                'size-7 rounded-full ring-1 ring-inset',
                tone === 'dark' ? 'ring-white/20' : 'ring-ink/15',
              )}
              style={{ backgroundColor: color.hex }}
            />
            {active ? (
              <Check
                size={13}
                strokeWidth={3}
                className={cn(
                  'pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
                  isLight(color.hex) ? 'text-ink' : 'text-white',
                )}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Ước lượng độ sáng để chọn màu dấu ✓ phù hợp. */
function isLight(hex: string): boolean {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150;
}
