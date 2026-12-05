import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { modelColors, type VehicleModelDetail } from '../../data/catalog';
import { formatPriceShort } from '../../lib/format';
import { Badge } from '../ui/Badge';

export function ModelCard({ model }: { model: VehicleModelDetail }) {
  const colors = modelColors(model);

  return (
    <Link to={`/customer/vehicles/${model.modelCode}`} className="group block">
      <div className="relative overflow-hidden rounded-4xl bg-mist">
        <img
          src={model.cardImage}
          alt={model.name}
          loading="lazy"
          className="aspect-[4/3] w-full object-cover transition-transform duration-[1100ms] ease-out group-hover:scale-[1.05]"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4">
          {model.badge ? <Badge tone="light">{model.badge}</Badge> : <span />}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/25 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </div>

      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">{model.segment}</p>
          <h3 className="mt-1.5 text-xl font-bold tracking-tight text-ink">{model.name}</h3>
          <p className="mt-1 text-[13px] text-muted">
            Từ <span className="font-semibold text-ink">{formatPriceShort(model.priceFrom)}</span>
          </p>

          <div className="mt-3 flex items-center gap-1.5" aria-hidden>
            {colors.slice(0, 6).map((color) => (
              <span
                key={color.code}
                className="size-3.5 rounded-full ring-1 ring-ink/10"
                style={{ backgroundColor: color.hex }}
              />
            ))}
            <span className="ml-1 text-[11px] text-muted">
              {colors.length} màu · {model.trims.length} phiên bản
            </span>
          </div>
        </div>

        <span className="mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-ink/12 text-ink transition-all duration-300 group-hover:border-ink group-hover:bg-ink group-hover:text-white">
          <ArrowUpRight size={18} />
        </span>
      </div>
    </Link>
  );
}
