import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CarFront,
  Clock3,
  Edit3,
  Info,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Phone,
  Search,
  Save,
  UsersRound,
  X,
} from 'lucide-react';
import {
  addDemoCustomerInteraction,
  createDemoCustomerId,
  normalizeDemoPhone,
  saveDemoCustomer,
  useSalesDemoCrmStore,
} from '../../features/sales/mocks/sales-demo-store';
import type { CustomerCrmDemoRecord } from '../../features/sales/types';
import './customer-detail.css';

function getInitials(name: string) {
  return name.split(' ').slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi');
}

function getVehicleImage(vehicle: string) {
  if (vehicle.includes('Corolla Cross')) {
    return '/images/Toyota_Corolla_Cross/General_Illustrations_2023/exterior/1793700058171_281827867772496932_2633334277917370694_0a25214f0cbf28cb08591026d1ba307b.jpg';
  }
  if (vehicle.includes('Hilux')) {
    return '/images/Toyota_Hilux/28_4x4_AT_Adventure_2024/exterior/20221010124839-1.jpeg';
  }
  if (vehicle.includes('Camry')) return '/images/Toyota_Camry/Camry_25HV_2024/exterior/camry-2.jpg';
  return undefined;
}

export function CustomerDetailPage() {
  const { customers, leads } = useSalesDemoCrmStore();
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerCrmDemoRecord | null>(null);
  const [activityNote, setActivityNote] = useState('');
  const [notice, setNotice] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const customerIdFromUrl = searchParams.get('customerId');

  useEffect(() => {
    if (customerIdFromUrl) setSelectedCustomerId(customerIdFromUrl);
  }, [customerIdFromUrl]);

  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const sources = [...new Set([
    ...customers.map((customer) => customer.acquisitionSource),
    ...leads.map((lead) => lead.source),
  ])];
  const vehicles = [...new Set([
    ...customers.map((customer) => customer.interestedVehicle),
    ...leads.map((lead) => lead.interestedVehicle),
  ].filter((vehicle) => vehicle && vehicle !== 'Chưa chọn xe'))];
  const salespeople = [...new Set([
    ...customers.map((customer) => customer.assignedSalesperson),
    ...leads.map((lead) => lead.assignedTo),
  ])];
  const filteredCustomers = customers.filter((customer) => {
    const matchesSearch = [customer.id, customer.fullName, customer.phone, customer.email ?? '']
      .some((value) => value.toLocaleLowerCase('vi').includes(normalizedSearch));
    return matchesSearch
      && (sourceFilter === 'ALL' || customer.acquisitionSource === sourceFilter);
  });
  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const metrics = [
    { label: 'Tổng hồ sơ', value: customers.length, hint: 'Trong bộ dữ liệu demo', icon: UsersRound, tone: 'blue' },
    { label: 'Có email', value: customers.filter((customer) => Boolean(customer.email)).length, hint: 'Trong bộ dữ liệu demo', icon: Mail, tone: 'purple' },
    { label: 'Có xe quan tâm', value: customers.filter((customer) => Boolean(customer.interestedVehicle && customer.interestedVehicle !== 'Chưa chọn xe')).length, hint: 'Trong bộ dữ liệu demo', icon: CarFront, tone: 'green' },
    { label: 'Có tương tác', value: customers.filter((customer) => customer.interactions.length > 0).length, hint: 'Trong bộ dữ liệu demo', icon: MessageCircle, tone: 'orange' },
  ];

  const selectCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setSearchParams({ customerId }, { replace: true });
  };

  const handleCustomerSaved = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setSearchParams({ customerId }, { replace: true });
    setIsCreateOpen(false);
    setEditingCustomer(null);
    setNotice('Đã lưu hồ sơ trong phiên demo.');
    window.setTimeout(() => setNotice(''), 2600);
  };

  const openExistingCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setSearchParams({ customerId }, { replace: true });
    setIsCreateOpen(false);
    setEditingCustomer(null);
  };

  const addInteraction = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCustomer || !activityNote.trim()) return;
    addDemoCustomerInteraction(selectedCustomer.id, `Ghi chú: ${activityNote.trim()}`);
    setActivityNote('');
  };

  return (
    <>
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
          <button className="customer-add-button" onClick={() => setIsCreateOpen(true)} type="button"><Plus size={16} />Thêm khách hàng demo</button>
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
        <span>Customer CRM dùng dữ liệu demo trong bộ nhớ của phiên hiện tại. Chưa có Customer API được xác nhận.</span>
      </div>

      <div className="customer-workspace">
        <section aria-label="Danh sách khách hàng" className="customer-list-panel">
          <div className="customer-list-panel__heading">
            <div>
              <h2>Danh sách khách hàng</h2>
              <span>{filteredCustomers.length} / {customers.length} hồ sơ trong bộ demo</span>
            </div>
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
          </div>

          <div className="customer-table__head"><span /><span>Khách hàng</span><span>Liên hệ</span><span>Xe quan tâm</span><span>Nguồn</span><span>Tương tác</span><span /></div>
          <div aria-live="polite" className="customer-list customer-table">
            {filteredCustomers.length > 0 ? filteredCustomers.map((customer) => (
              <button
                aria-pressed={selectedCustomerId === customer.id}
                className={`customer-row${selectedCustomerId === customer.id ? ' customer-row--selected' : ''}`}
                key={customer.id}
                onClick={() => selectCustomer(customer.id)}
                type="button"
              >
                <span aria-hidden="true" className={`customer-avatar customer-avatar--${customer.avatarTone}`}>{getInitials(customer.fullName)}</span>
                <span className="customer-row__main">
                  <strong>{customer.fullName}</strong>
                  <small>{customer.id}</small>
                </span>
                <span className="customer-table__phone">{customer.phone}<small>{customer.email ?? 'Chưa có email'}</small></span>
                <span className="customer-table__vehicle">{customer.interestedVehicle || 'Chưa ghi nhận'}</span>
                <span className="customer-table__source"><span>{customer.acquisitionSource === 'Facebook' ? 'f' : customer.acquisitionSource === 'Website' ? '◎' : '▣'}</span>{customer.acquisitionSource}</span>
                <span className="customer-table__interactions">{customer.interactions.length}</span>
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
          <footer className="customer-pagination"><span>{filteredCustomers.length} hồ sơ hiển thị</span></footer>
        </section>

        {selectedCustomer && (
          <CustomerProfile
            customer={selectedCustomer}
            note={activityNote}
            onAddInteraction={addInteraction}
            onEdit={() => setEditingCustomer(selectedCustomer)}
            onNoteChange={setActivityNote}
          />
        )}
      </div>
    </main>
      {notice && <div className="customer-toast" role="status">{notice}</div>}
      {(isCreateOpen || editingCustomer) && <CustomerFormModal
        customer={editingCustomer}
        onClose={() => { setIsCreateOpen(false); setEditingCustomer(null); }}
        onOpenExisting={openExistingCustomer}
        onSaved={handleCustomerSaved}
        sources={sources}
        vehicles={vehicles}
        salespeople={salespeople}
      />}
    </>
  );
}

interface CustomerFormModalProps {
  customer: CustomerCrmDemoRecord | null;
  onClose: () => void;
  onOpenExisting: (customerId: string) => void;
  onSaved: (customerId: string) => void;
  sources: string[];
  vehicles: string[];
  salespeople: string[];
}

function CustomerFormModal({
  customer,
  onClose,
  onOpenExisting,
  onSaved,
  sources,
  vehicles,
  salespeople,
}: CustomerFormModalProps) {
  const [fullName, setFullName] = useState(customer?.fullName ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [address, setAddress] = useState(customer?.address ?? '');
  const [source, setSource] = useState(customer?.acquisitionSource ?? sources[0] ?? '');
  const [vehicle, setVehicle] = useState(customer?.interestedVehicle ?? '');
  const [salesperson, setSalesperson] = useState(customer?.assignedSalesperson ?? '');
  const [validationError, setValidationError] = useState('');
  const [duplicateCustomer, setDuplicateCustomer] = useState<CustomerCrmDemoRecord | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedPhone = normalizeDemoPhone(phone);
    if (!fullName.trim()) {
      setValidationError('Vui lòng nhập họ tên khách hàng.');
      return;
    }
    if (!/^[0-9+().\s-]+$/.test(phone.trim()) || normalizedPhone.length < 8) {
      setValidationError('Số điện thoại cần có ít nhất 8 chữ số và chỉ gồm ký tự định dạng hợp lệ.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setValidationError('Email không hợp lệ.');
      return;
    }
    if (!source) {
      setValidationError('Vui lòng chọn nguồn khách hàng.');
      return;
    }

    const result = saveDemoCustomer({
      id: customer?.id ?? createDemoCustomerId(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      avatarTone: customer?.avatarTone ?? 'blue',
      acquisitionSource: source,
      interestedVehicle: vehicle || 'Chưa chọn xe',
      assignedSalesperson: salesperson || 'Chưa phân công',
      sourceLeadIds: customer?.sourceLeadIds,
      lastContactLabel: customer?.lastContactLabel ?? 'Chưa liên hệ',
      lastContactAt: customer?.lastContactAt ?? '',
      interactions: customer?.interactions ?? [],
    });

    if (result.status === 'duplicate') {
      setDuplicateCustomer(result.customer);
      setValidationError('Số điện thoại đã có trong một hồ sơ Customer demo.');
      return;
    }
    onSaved(result.customer.id);
  };

  return <div className="customer-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <form aria-labelledby="customer-form-title" aria-modal="true" className="customer-create-modal" noValidate onSubmit={submit} role="dialog">
      <header>
        <div>
          <p>SALES &amp; CRM · DEMO</p>
          <h2 id="customer-form-title">{customer ? 'Chỉnh sửa hồ sơ khách hàng' : 'Thêm khách hàng'}</h2>
          <span>Thông tin chỉ lưu trong bộ nhớ của phiên demo.</span>
        </div>
        <button aria-label="Đóng" onClick={onClose} type="button"><X size={18} /></button>
      </header>
      <div className="customer-create-body">
        <section className="customer-form-section">
          <h3><span>01</span>Thông tin khách hàng</h3>
          <div className="customer-form-grid">
            <Field label="Mã khách hàng"><input readOnly value={customer?.id ?? 'Tự động tạo khi lưu'} /></Field>
            <Field label="Họ và tên" required><input autoFocus onChange={(event) => setFullName(event.target.value)} placeholder="Nhập họ và tên" value={fullName} /></Field>
            <Field label="Số điện thoại" required><input autoComplete="tel" inputMode="tel" onChange={(event) => setPhone(event.target.value)} placeholder="Ví dụ: 0901 234 567" value={phone} /></Field>
            <Field label="Email"><input autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" type="email" value={email} /></Field>
            <Field label="Địa chỉ" wide><input autoComplete="street-address" onChange={(event) => setAddress(event.target.value)} placeholder="Địa chỉ (không bắt buộc)" value={address} /></Field>
          </div>
        </section>
        <section className="customer-form-section">
          <h3><span>02</span>Thông tin Sales</h3>
          <div className="customer-form-grid">
            <Field label="Nguồn khách hàng" required><select onChange={(event) => setSource(event.target.value)} value={source}><option value="">Chọn nguồn</option>{sources.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field label="Xe quan tâm"><select onChange={(event) => setVehicle(event.target.value)} value={vehicle}><option value="">Chưa chọn xe</option>{vehicle && !vehicles.includes(vehicle) && <option value={vehicle}>{vehicle}</option>}{vehicles.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field label="Nhân viên phụ trách"><select onChange={(event) => setSalesperson(event.target.value)} value={salesperson}><option value="">Chưa phân công</option>{salesperson && !salespeople.includes(salesperson) && <option value={salesperson}>{salesperson}</option>}{salespeople.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
          </div>
        </section>
        {validationError && <p className="customer-form-error" role="alert">{validationError}</p>}
        {duplicateCustomer && <button className="customer-form-duplicate" onClick={() => onOpenExisting(duplicateCustomer.id)} type="button">Mở hồ sơ {duplicateCustomer.id}</button>}
      </div>
      <footer><button onClick={onClose} type="button">Hủy</button><button className="customer-create-submit" type="submit"><Save size={15} />Lưu hồ sơ demo</button></footer>
    </form>
  </div>;
}

function Field({ label, required, wide, children }: { label: string; required?: boolean; wide?: boolean; children: ReactNode }) {
  return <label className={`customer-form-field${wide ? ' is-wide' : ''}`}><span>{label}{required && <b>*</b>}</span>{children}</label>;
}

interface CustomerProfileProps {
  customer: CustomerCrmDemoRecord;
  note: string;
  onAddInteraction: (event: FormEvent<HTMLFormElement>) => void;
  onEdit: () => void;
  onNoteChange: (value: string) => void;
}

function CustomerProfile({ customer, note, onAddInteraction, onEdit, onNoteChange }: CustomerProfileProps) {
  const vehicleImage = getVehicleImage(customer.interestedVehicle);

  return (
    <aside aria-label={`Hồ sơ khách hàng ${customer.fullName}`} className="customer-profile">
      <header className="customer-profile__heading">
        <h2><UsersRound aria-hidden="true" size={18} />Thông tin khách hàng</h2>
        <button className="customer-profile__edit" onClick={onEdit} type="button"><Edit3 size={14} />Chỉnh sửa</button>
      </header>

      <div className="customer-profile__identity">
        <span aria-hidden="true" className={`customer-avatar customer-avatar--large customer-avatar--${customer.avatarTone}`}>{getInitials(customer.fullName)}</span>
        <div className="customer-profile__contact">
          <h3>{customer.fullName}</h3>
          <p>{customer.id}</p>
          <a href={`tel:${customer.phone}`}><Phone aria-hidden="true" size={14} />{customer.phone}</a>
          {customer.email && <a href={`mailto:${customer.email}`}><Mail aria-hidden="true" size={14} />{customer.email}</a>}
          <span className="customer-profile__interest"><CarFront aria-hidden="true" size={15} />Quan tâm: <strong>{customer.interestedVehicle || 'Chưa ghi nhận'}</strong></span>
        </div>
        {vehicleImage && <div className="customer-profile__vehicle"><img src={vehicleImage} alt={`Ảnh ${customer.interestedVehicle}`} /></div>}
      </div>

      <dl className="customer-profile__meta">
        <div><dt><Info aria-hidden="true" size={14} />Nguồn</dt><dd>{customer.acquisitionSource}</dd></div>
        {customer.sourceLeadIds?.map((leadId) => <div key={leadId}><dt><UsersRound aria-hidden="true" size={14} />Lead nguồn</dt><dd>{leadId}</dd></div>)}
        <div><dt><Clock3 aria-hidden="true" size={14} />Lần cuối tương tác</dt><dd>{customer.lastContactLabel || 'Chưa liên hệ'}</dd></div>
        <div><dt><UsersRound aria-hidden="true" size={14} />Nhân viên phụ trách</dt><dd>{customer.assignedSalesperson}</dd></div>
        {customer.address && <div><dt><Info aria-hidden="true" size={14} />Địa chỉ</dt><dd>{customer.address}</dd></div>}
      </dl>

      <section className="customer-history">
        <h3><CarFront aria-hidden="true" size={16} />Xe quan tâm</h3>
        <div className="customer-profile__vehicle-summary"><CarFront aria-hidden="true" size={20} /><div><strong>{customer.interestedVehicle || 'Chưa ghi nhận'}</strong><span>Thông tin demo do Sales ghi nhận</span></div></div>
        <h3 className="customer-history-heading"><Clock3 aria-hidden="true" size={16} />Lịch sử tương tác <span>DEMO</span></h3>
        {customer.interactions.length ? <ol>
          {customer.interactions.map((interaction, index) => (
            <li className={index === 0 ? 'customer-history__item--current' : ''} key={interaction.id}>
              <time>{interaction.at}</time>
              <span>{interaction.description}</span>
            </li>
          ))}
        </ol> : <p className="customer-history__empty">Chưa có tương tác trong phiên demo.</p>}
        <form className="customer-history__note" onSubmit={onAddInteraction}>
          <input aria-label="Ghi chú tương tác khách hàng" onChange={(event) => onNoteChange(event.target.value)} placeholder="Thêm ghi chú tương tác..." value={note} />
          <button aria-label="Lưu ghi chú" disabled={!note.trim()} type="submit"><Plus size={15} /></button>
        </form>
      </section>

      <div className="customer-profile__actions">
        <a href={`tel:${customer.phone}`}><Phone aria-hidden="true" size={15} />Gọi điện</a>
        <Link to={`/staff/sales/test-drives?customerId=${encodeURIComponent(customer.id)}`}><CalendarDays size={15} />Đặt lịch</Link>
        <a href={`sms:${customer.phone}`}><MessageCircle size={15} />Gửi SMS</a>
      </div>
    </aside>
  );
}
