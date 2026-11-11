import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  CarFront,
  ChevronRight,
  Clock3,
  Download,
  Edit3,
  Filter,
  Info,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Phone,
  Search,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { customersDemo } from '../../features/sales/mocks/customers-demo';
import type { CustomerCrmDemoRecord } from '../../features/sales/types';
import './customer-detail.css';

const defaultCustomerVehicleImage = new URL(
  '../../../../../public/images/Toyota_Camry/Camry_25HV_2024/exterior/camry-2.jpg',
  import.meta.url,
).href;

function getInitials(name: string) {
  return name.split(' ').slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi');
}

export function CustomerDetailPage() {
  const [customers] = useState(customersDemo);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [segmentFilter, setSegmentFilter] = useState('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const sources = [...new Set(customers.map((customer) => customer.acquisitionSource))];
  const filteredCustomers = customers.filter((customer) => {
    const matchesSearch = [customer.id, customer.fullName, customer.phone, customer.email ?? '']
      .some((value) => value.toLocaleLowerCase('vi').includes(normalizedSearch));
    const status = customer.interactions.length > 1 ? 'Hoạt động' : 'Chờ tư vấn';
    const segment = customer.fullName === 'Trần Thanh Tâm' || customer.fullName === 'Hoàng Thùy Dương' ? 'VIP' : customer.interactions.length > 1 ? 'Thân thiết' : 'Khách hàng';
    return matchesSearch
      && (sourceFilter === 'ALL' || customer.acquisitionSource === sourceFilter)
      && (statusFilter === 'ALL' || status === statusFilter)
      && (segmentFilter === 'ALL' || segment === segmentFilter);
  });
  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const metrics = [
    { label: 'Tổng khách hàng', value: '2.450', hint: '↑ 8.5% so với tháng trước', icon: UsersRound, tone: 'blue' },
    { label: 'Khách hàng mới', value: '368', hint: '↑ 12.3% so với tháng trước', icon: UserRound, tone: 'purple' },
    { label: 'Khách hàng quay lại', value: '842', hint: '↑ 6.7% so với tháng trước', icon: CarFront, tone: 'green' },
    { label: 'Khách hàng VIP', value: '325', hint: '↑ 10.2% so với tháng trước', icon: ArrowUpRight, tone: 'orange' },
  ];

  return (
    <main className={`customer-page${selectedCustomer ? ' customer-page--detail-open' : ''}`}>
      <header className="customer-page__heading">
        <div className="customer-page__heading-copy">
          <span className="customer-page__heading-icon"><UsersRound aria-hidden="true" size={23} /></span>
          <div>
            <p className="customer-page__eyebrow">SALES &amp; CRM</p>
            <h1>Khách hàng</h1>
            <p className="customer-page__subtitle">Hồ sơ liên hệ và nhu cầu xe của khách hàng.</p>
          </div>
        </div>
        <div className="customer-page__heading-actions">
          <button className="customer-date-filter" type="button"><CalendarDays size={15} />Tháng 11, 2026<ChevronRight size={14} /></button>
        </div>
      </header>

      <section aria-label="Tổng quan khách hàng minh họa" className="customer-metrics">
        {metrics.map(({ label, value, hint, icon: Icon, tone }) => (
          <article className={`customer-metric customer-metric--${tone}`} key={label}>
            <span className="customer-metric__icon"><Icon aria-hidden="true" size={20} /></span>
            <span className="customer-metric__content">
              <span>{label}</span>
              <strong>{value}</strong>
              <small>{hint}</small>
            </span>
          </article>
        ))}
      </section>

      <div className="customer-page__notice" role="status">
        <Info aria-hidden="true" size={15} />
        <span>Hồ sơ minh họa độc lập cho Customer CRM. Customer API chưa được kết nối; không có dữ liệu khách hàng thật.</span>
      </div>

      <div className="customer-workspace">
        <section aria-label="Danh sách khách hàng" className="customer-list-panel">
          <div className="customer-list-panel__heading">
            <div>
              <h2>Danh sách khách hàng</h2>
              <span>Quản lý thông tin khách hàng toàn diện</span>
            </div>
            <div className="customer-list-panel__actions"><button type="button"><Download size={15} />Xuất Excel</button><button className="customer-add-button" type="button"><Plus size={16} />Thêm khách hàng</button></div>
          </div>

          <div className="customer-list-toolbar">
            <label className="customer-search">
              <Search aria-hidden="true" size={17} />
              <input
                aria-label="Tìm khách hàng"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm kiếm khách hàng..."
                type="search"
                value={search}
              />
            </label>
            <label className="customer-select-filter">
              <select aria-label="Lọc khách hàng theo nguồn" onChange={(event) => setSourceFilter(event.target.value)} value={sourceFilter}>
                <option value="ALL">Tất cả nguồn</option>
                {sources.map((source) => <option key={source} value={source}>{source}</option>)}
              </select>
            </label>
            <label className="customer-select-filter"><select aria-label="Lọc khách hàng theo trạng thái" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="ALL">Tất cả trạng thái</option><option>Hoạt động</option><option>Chờ tư vấn</option></select></label>
            <label className="customer-select-filter"><select aria-label="Lọc khách hàng theo phân khúc" onChange={(event) => setSegmentFilter(event.target.value)} value={segmentFilter}><option value="ALL">Tất cả phân khúc</option><option>VIP</option><option>Thân thiết</option><option>Khách hàng</option></select></label>
            <button className="customer-filter-button" type="button"><Filter size={15} />Bộ lọc<ChevronRight size={13} /></button>
          </div>

          <div className="customer-table__head"><span>Khách hàng</span><span>SĐT</span><span>Email</span><span>Phân khúc</span><span>Trạng thái</span><span>Nguồn</span><span /></div>
          <div aria-live="polite" className="customer-list customer-table">
            {filteredCustomers.length > 0 ? filteredCustomers.map((customer) => (
              <button
                aria-pressed={selectedCustomerId === customer.id}
                className={`customer-row${selectedCustomerId === customer.id ? ' customer-row--selected' : ''}`}
                key={customer.id}
                onClick={() => setSelectedCustomerId(customer.id)}
                type="button"
              >
                <span className="customer-table__check">□</span><span aria-hidden="true" className={`customer-avatar customer-avatar--${customer.avatarTone}`}>{getInitials(customer.fullName)}</span>
                <span className="customer-row__main">
                  <strong>{customer.fullName}</strong>
                  <small>{customer.id}</small>
                </span>
                <span className="customer-table__phone">{customer.phone}</span>
                <span className="customer-table__email">{customer.email ?? '—'}</span>
                <span className={`customer-segment customer-segment--${customer.interactions.length > 1 ? 'loyal' : 'regular'}`}>{customer.fullName === 'Trần Thanh Tâm' || customer.fullName === 'Hoàng Thùy Dương' ? 'VIP' : customer.interactions.length > 1 ? 'Thân thiết' : 'Khách hàng'}</span>
                <span className={`customer-status customer-status--${customer.interactions.length > 1 ? 'active' : 'pending'}`}><i />{customer.interactions.length > 1 ? 'Hoạt động' : 'Chờ tư vấn'}</span>
                <span className="customer-table__source"><span>{customer.acquisitionSource === 'Facebook' ? 'f' : customer.acquisitionSource === 'Website' ? '◎' : '▣'}</span>{customer.acquisitionSource}</span>
                <MoreHorizontal aria-hidden="true" className="customer-row__chevron" size={17} />
              </button>
            )) : (
              <div className="customer-list-empty">
                <Search aria-hidden="true" size={22} />
                <strong>Không tìm thấy khách hàng</strong>
                <span>Thử đổi từ khóa hoặc nguồn tiếp nhận.</span>
              </div>
            )}
          </div>
          <footer className="customer-pagination">Hiển thị 1–{filteredCustomers.length} / 2.450 khách hàng <span><button type="button">←</button><b>1</b><button type="button">2</button><button type="button">3</button><span>…</span><button type="button">272</button><button type="button">→</button></span></footer>
        </section>

        {selectedCustomer && (
          <CustomerProfile customer={selectedCustomer} />
        )}
      </div>
    </main>
  );
}

function CustomerProfile({ customer }: { customer: CustomerCrmDemoRecord }) {
  const vehicleImage = defaultCustomerVehicleImage;

  return (
    <aside aria-label={`Hồ sơ khách hàng ${customer.fullName}`} className="customer-profile">
      <header className="customer-profile__heading">
        <h2><UsersRound aria-hidden="true" size={18} />Thông tin khách hàng</h2>
        <button className="customer-profile__edit" type="button"><Edit3 size={14} />Chỉnh sửa</button>
      </header>

      <div className="customer-profile__identity">
        <span aria-hidden="true" className="customer-avatar customer-avatar--large">{getInitials(customer.fullName)}</span>
        <div className="customer-profile__contact">
          <h3>{customer.fullName}</h3>
          <p>Khách hàng thân thiết <b>VIP</b></p>
          <a href={`tel:${customer.phone}`}><Phone aria-hidden="true" size={14} />{customer.phone}</a>
          {customer.email && <a href={`mailto:${customer.email}`}><Mail aria-hidden="true" size={14} />{customer.email}</a>}
          <span className="customer-profile__interest"><CarFront aria-hidden="true" size={15} />Quan tâm: <strong>{customer.interestedVehicle}</strong></span>
        </div>
        <div className="customer-profile__vehicle">
          <img alt={`${customer.interestedVehicle} — ảnh tạm`} src={vehicleImage} />
          <span>{customer.interestedVehicle}</span>
        </div>
        <nav className="customer-profile__tabs"><button className="is-active" type="button">Tổng quan</button><button type="button">Lịch sử</button><button type="button">Xe quan tâm</button><button type="button">Ghi chú</button></nav>
      </div>

      <dl className="customer-profile__meta">
        <div><dt><CalendarDays aria-hidden="true" size={14} />Ngày tạo KH</dt><dd>15/03/2025</dd></div>
        <div><dt><ArrowUpRight aria-hidden="true" size={14} />Phân khúc</dt><dd>VIP</dd></div>
        <div><dt><Info aria-hidden="true" size={14} />Nguồn</dt><dd>{customer.acquisitionSource}</dd></div>
        <div><dt><Clock3 aria-hidden="true" size={14} />Lần cuối tương tác</dt><dd>{customer.lastContactLabel}</dd></div>
        <div><dt><UsersRound aria-hidden="true" size={14} />Nhân viên phụ trách</dt><dd>{customer.assignedSalesperson}</dd></div>
      </dl>

      <section className="customer-history">
        <h3><CarFront aria-hidden="true" size={16} />Xe quan tâm gần nhất</h3>
        <div className="customer-profile__vehicle-summary"><img alt={customer.interestedVehicle} src={vehicleImage} /><div><strong>{customer.interestedVehicle}</strong><span>Phiên bản 1.8V</span><a href="#customer-vehicle">Xem chi tiết →</a></div></div>
        <h3 className="customer-history-heading"><Clock3 aria-hidden="true" size={16} />Lịch sử tương tác <span>DEMO</span></h3>
        <ol>
          {customer.interactions.map((interaction, index) => (
            <li className={index === 0 ? 'customer-history__item--current' : ''} key={interaction.id}>
              <time>{interaction.at}</time>
              <span>{interaction.description}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="customer-profile__actions">
        <a href={`tel:${customer.phone}`}><Phone aria-hidden="true" size={15} />Gọi điện</a>
        <Link to="/staff/sales/test-drives"><CalendarDays size={15} />Đặt lịch</Link>
        <a href={customer.email ? `mailto:${customer.email}` : '#'}><MessageCircle size={15} />Gửi SMS</a>
      </div>
    </aside>
  );
}
