import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CarFront,
  CheckCircle2,
  ClipboardList,
  FileText,
  Handshake,
  Heart,
  LoaderCircle,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { salesDashboardDemo } from '../../features/sales/mocks/dashboard-demo';

type DashboardStatus = 'loading' | 'error' | 'ready';

function LoadingState() {
  return (
    <div className="sales-state" role="status">
      <LoaderCircle className="sales-state__spinner" size={24} />
      <span>Đang tải tổng quan kinh doanh...</span>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="sales-state sales-state--error" role="alert">
      <p>Không thể tải dữ liệu tổng quan. Vui lòng thử lại.</p>
      <button className="sales-button sales-button--secondary" onClick={onRetry} type="button">
        Thử lại
      </button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="sales-state">
      <ClipboardList size={25} />
      <span>Chưa có dữ liệu kinh doanh trong khoảng thời gian này.</span>
    </div>
  );
}

function Sparkline({ color, variant }: { color: string; variant: number }) {
  const paths = [
    'M1 22 C9 22 9 10 16 15 S25 24 31 16 40 19 46 12 52 16 59 3',
    'M1 20 C8 20 9 15 15 19 S23 8 30 14 38 20 44 10 52 12 59 2',
    'M1 18 C8 21 9 8 17 12 S26 16 31 9 40 13 46 7 52 9 59 1',
    'M1 22 C8 16 11 22 17 14 S25 18 32 10 39 15 45 8 52 10 59 1',
  ];

  return (
    <svg aria-hidden="true" className="kpi-card__sparkline" viewBox="0 0 60 26">
      <path d={paths[variant % paths.length]} fill="none" stroke={color} strokeLinecap="round" strokeWidth="2" />
    </svg>
  );
}

function SalesChart() {
  const chart = salesDashboardDemo.monthlySales;
  const chartX = chart.map((_, index) => 78 + index * 109);
  const chartY = chart.map(({ vehiclesSold }) => 160 - (vehiclesSold / 40) * 142);
  const linePoints = chartX.map((x, index) => `${x},${chartY[index]}`).join(' ');

  return (
    <div className="sales-chart">
      <div className="sales-chart__legend">
        <span><i className="legend-dot legend-dot--blue" /> Doanh thu (triệu đồng, minh họa)</span>
        <span><i className="legend-dot legend-dot--line" /> Số xe bán ra</span>
      </div>
      <div className="sales-chart__plot">
        <svg aria-label="Biểu đồ minh họa doanh thu và số xe bán ra theo tháng" role="img" viewBox="0 0 680 195">
          <defs>
            <linearGradient id="sales-bar-gradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#58a7ff" />
              <stop offset="100%" stopColor="#3184ed" />
            </linearGradient>
          </defs>
          {[0, 20, 40, 60, 80].map((value, index) => {
            const y = 160 - index * 35.5;
            return (
              <g key={value}>
                <text className="sales-chart__axis-label" textAnchor="end" x="30" y={y + 4}>{value}</text>
                <line className="sales-chart__grid" x1="42" x2="670" y1={y} y2={y} />
              </g>
            );
          })}
          {chart.map((point, index) => {
            const barHeight = (point.revenueMillions / 80) * 142;
            const x = chartX[index];
            const y = 160 - barHeight;
            return (
              <g key={point.label}>
                <rect className="sales-chart__bar" height={barHeight} rx="8" width="46" x={x - 23} y={y} />
                <text className="sales-chart__value" textAnchor="middle" x={x} y={y - 8}>
                  {point.revenueMillions.toFixed(1)}
                </text>
                <text className="sales-chart__month" textAnchor="middle" x={x} y="182">{point.label}</text>
              </g>
            );
          })}
          <polyline className="sales-chart__line" points={linePoints} />
          {chartX.map((x, index) => (
            <circle className="sales-chart__point" cx={x} cy={chartY[index]} key={x} r="3.5" />
          ))}
        </svg>
      </div>
    </div>
  );
}

function ProductMix() {
  const segments = salesDashboardDemo.productMix;
  let start = 0;
  const gradient = segments.map(({ share, color }) => {
    const end = start + share;
    const segment = `${color} ${start}% ${end}%`;
    start = end;
    return segment;
  }).join(', ');

  return (
    <div className="product-mix">
      <div className="product-mix__donut" style={{ background: `conic-gradient(${gradient})` }}>
        <div className="product-mix__center">
          <strong>{salesDashboardDemo.metrics.vehiclesSold}</strong>
          <span>xe</span>
        </div>
      </div>
      <ul className="product-mix__legend">
        {segments.map((item) => (
          <li key={item.name}>
            <span className="product-mix__name">
              <i style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <strong>{item.share}%</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SalesDashboardPage() {
  const [status, setStatus] = useState<DashboardStatus>('loading');

  useEffect(() => {
    const timer = window.setTimeout(() => setStatus('ready'), 350);
    return () => window.clearTimeout(timer);
  }, []);

  const retry = () => {
    setStatus('loading');
    window.setTimeout(() => setStatus('ready'), 350);
  };

  const hasDashboardData = salesDashboardDemo.monthlySales.length > 0;

  return (
    <main className="sales-dashboard">
      <div className="sales-dashboard__welcome">
        <div>
          <p className="sales-dashboard__eyebrow">SALES &amp; CRM</p>
          <h1>Xin chào, Nguyễn Văn Minh!</h1>
          <p className="sales-dashboard__subtitle">Cùng chinh phục mục tiêu kinh doanh hôm nay nhé.</p>
        </div>
        <label className="sales-period">
          <CalendarDays size={16} />
          <select aria-label="Chọn tháng">
            <option>Tháng 5, 2025</option>
            <option>Tháng 4, 2025</option>
            <option>Tháng 3, 2025</option>
          </select>
        </label>
      </div>

      <p className="sales-demo-banner">
        <span>DEMO</span>
        Dữ liệu minh họa — không phải số liệu thực và không lấy từ hệ thống Backend.
      </p>

      {status === 'loading' && <LoadingState />}
      {status === 'error' && <ErrorState onRetry={retry} />}
      {status === 'ready' && !hasDashboardData && <EmptyState />}

      {status === 'ready' && hasDashboardData && (
        <>
          <section aria-label="Chỉ số kinh doanh minh họa" className="sales-kpis">
            <article className="kpi-card kpi-card--blue">
              <span className="kpi-card__icon"><TrendingUp size={23} /></span>
              <div className="kpi-card__content">
                <span className="kpi-card__label">Tổng Leads</span>
                <strong>{salesDashboardDemo.metrics.leads}</strong>
                <small><ArrowUpRight size={14} /> 12.5% <span>minh họa</span></small>
              </div>
              <Sparkline color="#3789fa" variant={0} />
            </article>
            <article className="kpi-card kpi-card--green">
              <span className="kpi-card__icon"><Users size={23} /></span>
              <div className="kpi-card__content">
                <span className="kpi-card__label">Khách hàng mới</span>
                <strong>{salesDashboardDemo.metrics.newCustomers}</strong>
                <small><ArrowUpRight size={14} /> 8.2% <span>minh họa</span></small>
              </div>
              <Sparkline color="#35bc8d" variant={1} />
            </article>
            <article className="kpi-card kpi-card--purple">
              <span className="kpi-card__icon"><CarFront size={24} /></span>
              <div className="kpi-card__content">
                <span className="kpi-card__label">Xe bán ra</span>
                <strong>{salesDashboardDemo.metrics.vehiclesSold}</strong>
                <small><ArrowUpRight size={14} /> 15.0% <span>minh họa</span></small>
              </div>
              <Sparkline color="#9167f6" variant={2} />
            </article>
            <article className="kpi-card kpi-card--orange">
              <span className="kpi-card__icon"><Wallet size={23} /></span>
              <div className="kpi-card__content">
                <span className="kpi-card__label">Doanh thu demo</span>
                <strong>{salesDashboardDemo.metrics.revenueMillions} <small>triệu</small></strong>
                <small><ArrowUpRight size={14} /> 18.7% <span>minh họa</span></small>
              </div>
              <Sparkline color="#ff9f31" variant={3} />
            </article>
          </section>

          <section aria-label="Biểu đồ kinh doanh" className="sales-analytics">
            <article className="sales-panel sales-panel--chart">
              <div className="sales-panel__heading">
                <h2><TrendingUp size={19} /> Doanh số theo tháng</h2>
                <span className="sales-panel__tag">Minh họa</span>
              </div>
              <SalesChart />
            </article>
            <article className="sales-panel sales-panel--mix">
              <div className="sales-panel__heading">
                <h2>Cơ cấu sản phẩm bán ra</h2>
              </div>
              <ProductMix />
            </article>
          </section>

          <section aria-label="Hoạt động kinh doanh" className="sales-activity">
            <article className="sales-panel">
              <div className="sales-panel__heading">
                <h2><span className="heading-medal">★</span> Top nhân viên kinh doanh</h2>
                <button className="sales-text-button" type="button">Xem thêm <ArrowRight size={14} /></button>
              </div>
              <ol className="sales-ranking">
                {salesDashboardDemo.topSalespeople.map((person, index) => (
                  <li key={person.name}>
                    <span className={`sales-ranking__rank sales-ranking__rank--${index + 1}`}>{index + 1}</span>
                    <span className="sales-ranking__avatar" style={{ backgroundColor: person.color }}>
                      {person.initials}
                    </span>
                    <span className="sales-ranking__name">{person.name}</span>
                    <strong>{person.vehiclesSold} xe</strong>
                    <strong>{person.revenueMillions} tr</strong>
                  </li>
                ))}
              </ol>
              <span className="sales-panel__footnote">Thành tích và doanh số trong danh sách là dữ liệu minh họa.</span>
            </article>

            <article className="sales-panel">
              <div className="sales-panel__heading">
                <h2><CalendarDays size={18} /> Lịch hẹn hôm nay</h2>
                <button className="sales-text-button" type="button">Xem tất cả <ArrowRight size={14} /></button>
              </div>
              <ul className="sales-appointments">
                {salesDashboardDemo.appointments.map((appointment) => {
                  const Icon = appointment.kind === 'drive' ? CarFront
                    : appointment.kind === 'quote' ? FileText
                      : appointment.kind === 'contract' ? Handshake
                        : Heart;
                  return (
                    <li key={`${appointment.time}-${appointment.title}`}>
                      <time>{appointment.time}</time>
                      <span className={`sales-appointments__icon sales-appointments__icon--${appointment.kind}`}>
                        <Icon size={17} />
                      </span>
                      <span className="sales-appointments__details">
                        <strong>{appointment.title}</strong>
                        <small>Khách: {appointment.customer}</small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </article>

            <article className="sales-panel">
              <div className="sales-panel__heading">
                <h2><Bell size={18} /> Thông báo mới</h2>
                <button className="sales-text-button" type="button">Xem tất cả <ArrowRight size={14} /></button>
              </div>
              <ul className="sales-notifications">
                {salesDashboardDemo.notifications.map((notification) => (
                  <li key={notification.title}>
                    <span className={`sales-notifications__dot sales-notifications__dot--${notification.kind}`} />
                    <span className="sales-notifications__title">{notification.title}</span>
                    <time>{notification.time}</time>
                    <ArrowRight aria-hidden="true" size={14} />
                  </li>
                ))}
              </ul>
            </article>
          </section>
        </>
      )}

      <footer className="sales-dashboard__footer">
        <span>Mekong Auto 3S © 2025 <b>|</b> Toyota — Drive Your World</span>
        <span className="sales-dashboard__status"><CheckCircle2 size={13} /> Bản xem trước dữ liệu demo</span>
      </footer>
    </main>
  );
}
