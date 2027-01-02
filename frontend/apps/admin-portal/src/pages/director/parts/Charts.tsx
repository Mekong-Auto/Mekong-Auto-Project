import { channels, dateVN, daysBetween, shift, sum, type Report, type Summary } from './report';
import { display, compact } from './sheets';
const palette = ['#2555e8', '#008878', '#e78a20'];
export function Trend({
  s,
  data,
  from,
  to,
  warehouse = false,
}: {
  s: Summary;
  data: Report;
  from: string;
  to: string;
  warehouse?: boolean;
}) {
  const length = daysBetween(from, to) + 1;
  const step = Math.ceil(length / 12);
  const buckets = Array.from({ length: Math.ceil(length / step) }, (_, i) => ({
    day: shift(from, i * step),
    end: shift(from, Math.min(length - 1, (i + 1) * step - 1)),
    a: 0,
    b: 0,
  }));
  const point = (date: string) => buckets[Math.floor(daysBetween(from, date.slice(0, 10)) / step)];
  if (warehouse) {
    for (const m of data.movements) {
      const row = point(m.stamp);
      if (row) row[m.qty > 0 ? 'a' : 'b'] += Math.abs(m.qty);
    }
  } else
    for (const sale of s.sales) {
      const row = point(sale.day);
      if (row) {
        row.a += sale.amount;
        if (sale.channel === 'POS') row.b += sale.amount;
      }
    }
  const values = buckets.flatMap((i) => [i.a, i.b]);
  const max = Math.max(1, ...values),
    min = Math.min(0, ...values);
  const y = (v: number) => 164 - ((v - min) / (max - min)) * 144;
  const width = 500 / buckets.length,
    x = (i: number) => 72 + (i + 0.5) * width;
  const names = warehouse ? ['Nhập', 'Xuất'] : ['Tổng doanh số', 'Trong đó tại quầy'];
  return (
    <section className="pd-panel">
      <h2>{warehouse ? 'Số lượng nhập và xuất' : 'Doanh số theo chứng từ (đồng)'}</h2>
      <div className="pd-legend">
        {names.map((n, i) => (
          <span key={n}>
            <i style={{ background: palette[i] }} />
            {n}
          </span>
        ))}{' '}
        · {step} ngày / điểm
      </div>
      {!(warehouse ? data.movements : s.sales).length ? (
        <p className="pd-empty">Chưa phát sinh giao dịch trong kỳ.</p>
      ) : (
        <>
          <svg
            viewBox="-45 0 635 198"
            role="img"
            aria-label={
              names.join(' và ') + (warehouse ? ' theo số lượng' : ' theo kỳ, đơn vị đồng')
            }
          >
            {[0, 1, 2, 3, 4].map((i) => {
              const n = min + ((max - min) * i) / 4;
              return (
                <g key={i}>
                  <text x="64" y={y(n) + 4} textAnchor="end">
                    {compact(n)}
                  </text>
                  <line x1="72" x2="572" y1={y(n)} y2={y(n)} stroke="#e5ebf3" />
                </g>
              );
            })}
            {min < 0 && <line x1="72" x2="572" y1={y(0)} y2={y(0)} stroke="#93a2b7" />}
            {(['a', 'b'] as const).map((k, j) => (
              <g key={k} fill={palette[j]}>
                {!warehouse && (
                  <polyline
                    fill="none"
                    stroke={palette[j]}
                    strokeWidth="3"
                    strokeLinejoin="round"
                    points={buckets.map((r, i) => x(i) + ',' + y(r[k])).join(' ')}
                  />
                )}
                {buckets.map((r, i) => (
                  <g key={i}>
                    <title>
                      {dateVN(r.day)} – {dateVN(r.end)} · {names[j]} {display(r[k])}{' '}
                      {warehouse ? '' : 'đồng'}
                    </title>
                    {warehouse ? (
                      <rect
                        x={x(i) + (j ? 1 : -Math.min(16, width * 0.34) - 1)}
                        width={Math.min(16, width * 0.34)}
                        y={y(r[k])}
                        height={164 - y(r[k])}
                        rx="3"
                      />
                    ) : (
                      <circle cx={x(i)} cy={y(r[k])} r="4" stroke="white" strokeWidth="1.5" />
                    )}
                  </g>
                ))}
              </g>
            ))}
            {buckets.map((r, i) => (
              <text key={i} x={x(i)} y="188" textAnchor="middle">
                {dateVN(r.day).slice(0, 5)}
              </text>
            ))}
          </svg>
          <details>
            <summary>Xem số liệu theo kỳ</summary>
            {buckets.map((r) => (
              <div className="pd-head pd-small" key={r.day}>
                <span>
                  {dateVN(r.day)} – {dateVN(r.end)}
                </span>
                <b>
                  {display(r.a)} / {display(r.b)} {warehouse ? '' : 'đồng'}
                </b>
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  );
}

export function Sources({ s }: { s: Summary }) {
  let start = 0;
  const rows = Object.entries(channels).map(([k, label], index) => {
    const value = sum(
      s.sales.filter((i) => i.channel === k),
      (i) => i.amount,
    );
    const ratio = s.revenue.gross ? (value / s.revenue.gross) * 100 : 0;
    const segment = palette[index] + ' ' + start + '% ' + (start + ratio) + '%';
    start += ratio;
    return { label, value, ratio, segment };
  });
  return (
    <section className="pd-panel">
      <h2>Nguồn doanh thu</h2>
      <p className="pd-small">Phiếu tại quầy và đơn đã hoàn tất</p>
      <div
        className="pd-ring"
        style={{
          background: start
            ? 'conic-gradient(' + rows.map((i) => i.segment).join(',') + ')'
            : '#e8edf5',
        }}
      >
        <b>{compact(s.revenue.gross)} đồng</b>
      </div>
      {rows.map((r, i) => (
        <div key={r.label} className="pd-head pd-small">
          <span>
            <i style={{ background: palette[i] }} />
            {r.label}
          </span>
          <b title={display(r.value) + ' đồng'}>{display(r.ratio)}%</b>
        </div>
      ))}
    </section>
  );
}
export function Top({ s }: { s: Summary }) {
  return (
    <section className="pd-panel">
      <h2>10 phụ tùng bán chạy</h2>
      <p className="pd-small">Theo số lượng bán trong kỳ</p>
      {!s.best.length && <p className="pd-empty">Chưa có lượt bán.</p>}
      {s.best.slice(0, 10).map((i) => (
        <div key={i.sku} className="pd-rank">
          <span title={i.sku}>{i.name}</span>
          <div>
            <div style={{ width: (i.qty / s.best[0].qty) * 100 + '%' }} />
          </div>
          <b>{display(i.qty)}</b>
        </div>
      ))}
    </section>
  );
}
