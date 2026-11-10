import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { leadSchema } from '@mekong/validation';
import {
  ArrowUpRight,
  CalendarDays,
  CarFront,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Info,
  Mail,
  PencilLine,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  UsersRound,
  X,
} from 'lucide-react';
import { leadsDemo } from '../../features/sales/mocks/leads-demo';
import type { LeadPipelineDemoRecord } from '../../features/sales/types';
import './lead-pipeline.css';

const defaultLeadVehicleImage = new URL(
  '../../../../../public/images/Toyota_Camry/Camry_25HV_2024/exterior/camry-2.jpg',
  import.meta.url,
).href;

type LeadFilter = 'ALL' | string;
type CreateLeadFormValues = {
  fullName: string;
  phone: string;
  email: string;
  source: string;
  interestedVehicle: string;
};

const statusClassNames: Record<string, string> = {
  'Mới': 'new',
  'Chưa liên hệ': 'waiting',
  'Đang tư vấn': 'working',
  'Lái thử': 'drive',
  'Đã báo giá': 'quote',
  'Đã chuyển đổi': 'converted',
};

const temperatureLabels = { HOT: 'Hot', WARM: 'Warm', COLD: 'Cold' } as const;

function getInitials(name: string) {
  return name.split(' ').slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi');
}

export function LeadPipelinePage() {
  const [leads, setLeads] = useState<LeadPipelineDemoRecord[]>(leadsDemo);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadFilter>('ALL');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const createForm = useForm<CreateLeadFormValues>({
    defaultValues: { fullName: '', phone: '', email: '', source: '', interestedVehicle: '' },
  });
  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const statuses = [...new Set(leads.map((lead) => lead.status))];
  const sources = [...new Set(leads.map((lead) => lead.source))];
  const vehicles = [...new Set(leads.map((lead) => lead.interestedVehicle).filter(Boolean))];
  const filteredLeads = leads.filter((lead) => {
    const matchesSearch = [lead.id, lead.customerId, lead.customerName, lead.customerPhone, lead.source, lead.interestedVehicle]
      .some((value) => value.toLocaleLowerCase('vi').includes(normalizedSearch));
    const matchesStatus = statusFilter === 'ALL' || lead.status === statusFilter;
    return matchesSearch && matchesStatus;
  });
  const selectedLead = leads.find((lead) => lead.id === selectedLeadId) ?? null;
  const metrics = [
    { label: 'Tổng Lead', value: leads.length, icon: UsersRound, tone: 'blue' },
    { label: 'Lead mới', value: leads.filter((lead) => lead.status === 'Mới').length, icon: Plus, tone: 'green' },
    { label: 'Đang tư vấn', value: leads.filter((lead) => lead.status === 'Đang tư vấn').length, icon: Phone, tone: 'orange' },
    { label: 'Đã chuyển đổi', value: leads.filter((lead) => lead.status === 'Đã chuyển đổi').length, icon: ArrowUpRight, tone: 'purple' },
  ];

  const createLead = createForm.handleSubmit((values) => {
    const parsedLead = leadSchema.safeParse({
      fullName: values.fullName.trim(),
      phone: values.phone.trim(),
      source: values.source,
    });

    if (!parsedLead.success) {
      for (const issue of parsedLead.error.issues) {
        const field = issue.path[0];
        const message = field === 'fullName'
          ? 'Vui lòng nhập họ tên khách hàng.'
          : field === 'phone'
            ? 'Số điện thoại cần có ít nhất 8 ký tự.'
            : 'Vui lòng chọn nguồn Lead.';

        if (field === 'fullName' || field === 'phone' || field === 'source') {
          createForm.setError(field, { type: 'schema', message });
        }
      }
      return;
    }

    const createdAt = new Date();
    const timestamp = createdAt.getTime();
    const dateLabel = new Intl.DateTimeFormat('vi-VN').format(createdAt);
    const timeLabel = new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(createdAt);
    const leadId = `LD-DEMO-${timestamp}`;
    const newLead: LeadPipelineDemoRecord = {
      id: leadId,
      customerId: `CUS-DEMO-${timestamp}`,
      customerName: parsedLead.data.fullName,
      customerPhone: parsedLead.data.phone,
      customerEmail: values.email.trim() || undefined,
      interestedVehicle: values.interestedVehicle || 'Chưa chọn xe',
      assignedTo: 'Chưa phân công',
      receivedOn: dateLabel,
      source: parsedLead.data.source,
      status: 'Mới',
      avatarTone: 'blue',
      activities: [{
        id: `${leadId}-1`,
        at: `${dateLabel} ${timeLabel}`,
        description: 'Lead mới tạo trên giao diện demo',
      }],
    };

    setLeads((currentLeads) => [newLead, ...currentLeads]);
    setSearch('');
    setStatusFilter('ALL');
    setSelectedLeadId(newLead.id);
    setIsCreateDialogOpen(false);
    createForm.reset();
  });

  useEffect(() => {
    if (!isFilterOpen) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !filterMenuRef.current?.contains(event.target)) {
        setIsFilterOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFilterOpen(false);
        filterButtonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterOpen]);

  return (
    <main className={`lead-page${selectedLead ? ' lead-page--detail-open' : ''}`}>
      <header className="lead-page__heading">
        <div className="lead-page__heading-copy">
          <span className="lead-page__heading-icon"><UsersRound aria-hidden="true" size={23} /></span>
          <div>
            <p className="lead-page__eyebrow">SALES &amp; CRM</p>
            <h1>Lead Pipeline</h1>
            <p className="lead-page__subtitle">Theo dõi và quản lý cơ hội bán hàng.</p>
          </div>
        </div>
        <div className="lead-page__heading-actions">
          <span className="lead-demo-badge">DEMO · Dữ liệu minh họa</span>
          <button
            className="lead-page__create"
            onClick={() => {
              createForm.reset();
              setIsCreateDialogOpen(true);
            }}
            type="button"
          >
            <Plus aria-hidden="true" size={17} />
            Tạo Lead
          </button>
        </div>
      </header>

      <section aria-label="Tổng quan Lead minh họa" className="lead-metrics">
        {metrics.map(({ label, value, icon: Icon, tone }) => (
          <article className={`lead-metric lead-metric--${tone}`} key={label}>
            <span className="lead-metric__icon"><Icon aria-hidden="true" size={20} /></span>
            <span className="lead-metric__content">
              <span>{label}</span>
              <strong>{value}</strong>
              <small>Giá trị minh họa</small>
            </span>
          </article>
        ))}
      </section>

      <div className="lead-page__notice" role="status">
        <Info aria-hidden="true" size={15} />
        <span>Dữ liệu demo để xem trước giao diện. API Lead chưa được kết nối; các thao tác ghi vẫn tắt.</span>
      </div>

      <div className="lead-workspace">
        <section aria-label="Danh sách Lead" className="lead-list-panel">
          <div className="lead-list-panel__heading">
            <div>
              <h2>Danh sách khách hàng</h2>
              <span>Hiển thị {filteredLeads.length} / {leads.length} Lead demo</span>
            </div>
          </div>

          <div className="lead-list-toolbar">
            <label className="lead-search">
              <Search aria-hidden="true" size={17} />
              <input
                aria-label="Tìm Lead"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm tên, số điện thoại hoặc mã Lead..."
                type="search"
                value={search}
              />
            </label>
            <div className="lead-filter-control" ref={filterMenuRef}>
              <button
                aria-controls="lead-status-filter-menu"
                aria-expanded={isFilterOpen}
                aria-haspopup="true"
                className="lead-filter-trigger"
                onClick={() => setIsFilterOpen((open) => !open)}
                ref={filterButtonRef}
                type="button"
              >
                <SlidersHorizontal aria-hidden="true" size={15} />
                <span>Bộ lọc</span>
                {statusFilter !== 'ALL' && <span className="lead-filter-trigger__value">{statusFilter}</span>}
                <ChevronDown aria-hidden="true" size={14} />
              </button>
              {isFilterOpen && (
                <div aria-label="Lọc Lead theo trạng thái" className="lead-filter-popover" id="lead-status-filter-menu" role="group">
                  <div className="lead-filter-popover__heading">
                    <strong>Trạng thái Lead</strong>
                    <button onClick={() => setStatusFilter('ALL')} type="button">Xóa lọc</button>
                  </div>
                  <button
                    aria-pressed={statusFilter === 'ALL'}
                    className={statusFilter === 'ALL' ? 'is-selected' : ''}
                    onClick={() => { setStatusFilter('ALL'); setIsFilterOpen(false); }}
                    type="button"
                  >
                    <span>Tất cả</span><span>{leads.length}</span>
                    {statusFilter === 'ALL' && <Check aria-hidden="true" size={15} />}
                  </button>
                  {statuses.map((status) => {
                    const count = leads.filter((lead) => lead.status === status).length;
                    const isSelected = statusFilter === status;
                    return (
                      <button
                        aria-pressed={isSelected}
                        className={isSelected ? 'is-selected' : ''}
                        key={status}
                        onClick={() => { setStatusFilter(status); setIsFilterOpen(false); }}
                        type="button"
                      >
                        <span>{status}</span><span>{count}</span>
                        {isSelected && <Check aria-hidden="true" size={15} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div aria-label="Lọc theo trạng thái demo" className="lead-status-filters">
            <button aria-pressed={statusFilter === 'ALL'} className={statusFilter === 'ALL' ? 'is-active' : ''} onClick={() => setStatusFilter('ALL')} type="button">Tất cả</button>
            {statuses.map((status) => (
              <button aria-pressed={statusFilter === status} className={statusFilter === status ? 'is-active' : ''} key={status} onClick={() => setStatusFilter(status)} type="button">{status}</button>
            ))}
          </div>

          <div aria-live="polite" className="lead-list">
            {filteredLeads.length > 0 ? filteredLeads.map((lead) => (
              <button
                aria-pressed={selectedLeadId === lead.id}
                className={`lead-row${selectedLeadId === lead.id ? ' lead-row--selected' : ''}`}
                key={lead.id}
                onClick={() => setSelectedLeadId(lead.id)}
                type="button"
              >
                <span aria-hidden="true" className={`lead-avatar lead-avatar--${lead.avatarTone}`}>{getInitials(lead.customerName)}</span>
                <span className="lead-row__main">
                  <strong>{lead.customerName}</strong>
                  <small><CarFront aria-hidden="true" size={13} />{lead.interestedVehicle}<i />{lead.source}</small>
                </span>
                <span className={`lead-status lead-status--${statusClassNames[lead.status] ?? 'other'}`}>{lead.status}</span>
                <span className="lead-row__date">{lead.receivedOn}</span>
                <ChevronRight aria-hidden="true" className="lead-row__chevron" size={16} />
              </button>
            )) : (
              <div className="lead-list-empty">
                <Search aria-hidden="true" size={22} />
                <strong>Không tìm thấy Lead phù hợp</strong>
                <span>Thử đổi từ khóa hoặc bộ lọc để xem thêm kết quả.</span>
              </div>
            )}
          </div>
        </section>

        {selectedLead && (
          <LeadDetailPanel lead={selectedLead} onClose={() => setSelectedLeadId(null)} />
        )}
      </div>

      {isCreateDialogOpen && (
        <div
          className="lead-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setIsCreateDialogOpen(false);
              createForm.reset();
            }
          }}
        >
          <section aria-labelledby="lead-create-title" aria-modal="true" className="lead-create-dialog" role="dialog">
            <header className="lead-create-dialog__heading">
              <div>
                <span className="lead-create-dialog__icon"><Plus aria-hidden="true" size={19} /></span>
                <div>
                  <p>SALES &amp; CRM · DEMO</p>
                  <h2 id="lead-create-title">Tạo Lead mới</h2>
                </div>
              </div>
              <button
                aria-label="Đóng form tạo Lead"
                className="lead-detail-panel__close"
                onClick={() => {
                  setIsCreateDialogOpen(false);
                  createForm.reset();
                }}
                type="button"
              >
                <X size={17} />
              </button>
            </header>

            <p className="lead-create-dialog__note"><Info aria-hidden="true" size={15} />Hồ sơ sau khi thêm chỉ tồn tại trong phiên demo này.</p>

            <form className="lead-create-form" onSubmit={createLead} noValidate>
              <label>
                <span>Họ và tên <b>*</b></span>
                <input
                  {...createForm.register('fullName', { required: 'Vui lòng nhập họ tên khách hàng.' })}
                  aria-invalid={Boolean(createForm.formState.errors.fullName)}
                  autoFocus
                  placeholder="Nhập họ tên khách hàng"
                />
                {createForm.formState.errors.fullName && <small>{createForm.formState.errors.fullName.message}</small>}
              </label>

              <div className="lead-create-form__row">
                <label>
                  <span>Số điện thoại <b>*</b></span>
                  <input
                    {...createForm.register('phone', {
                      required: 'Vui lòng nhập số điện thoại.',
                      minLength: { value: 8, message: 'Số điện thoại cần có ít nhất 8 ký tự.' },
                    })}
                    aria-invalid={Boolean(createForm.formState.errors.phone)}
                    inputMode="tel"
                    placeholder="Ví dụ: 0901 234 567"
                  />
                  {createForm.formState.errors.phone && <small>{createForm.formState.errors.phone.message}</small>}
                </label>
                <label>
                  <span>Email</span>
                  <input {...createForm.register('email')} autoComplete="email" placeholder="name@example.com" type="email" />
                </label>
              </div>

              <div className="lead-create-form__row">
                <label>
                  <span>Nguồn Lead <b>*</b></span>
                  <select {...createForm.register('source', { required: 'Vui lòng chọn nguồn Lead.' })} aria-invalid={Boolean(createForm.formState.errors.source)}>
                    <option value="">Chọn nguồn</option>
                    {sources.map((source) => <option key={source} value={source}>{source}</option>)}
                  </select>
                  {createForm.formState.errors.source && <small>{createForm.formState.errors.source.message}</small>}
                </label>
                <label>
                  <span>Xe quan tâm</span>
                  <select {...createForm.register('interestedVehicle')}>
                    <option value="">Chọn mẫu xe</option>
                    {vehicles.map((vehicle) => <option key={vehicle} value={vehicle}>{vehicle}</option>)}
                  </select>
                </label>
              </div>

              <footer className="lead-create-form__actions">
                <button
                  className="lead-create-form__cancel"
                  onClick={() => {
                    setIsCreateDialogOpen(false);
                    createForm.reset();
                  }}
                  type="button"
                >
                  Hủy
                </button>
                <button className="lead-page__create" type="submit"><Plus aria-hidden="true" size={16} />Thêm Lead demo</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function LeadDetailPanel({ lead, onClose }: { lead: LeadPipelineDemoRecord; onClose: () => void }) {
  const vehicleImage = lead.vehicleImage ?? defaultLeadVehicleImage;

  return (
    <aside aria-label={`Chi tiết Lead ${lead.id}`} className="lead-detail-panel">
      <header className="lead-detail-panel__heading">
        <h2><UsersRound aria-hidden="true" size={18} />Chi tiết Lead</h2>
        <button aria-label="Đóng chi tiết Lead" className="lead-detail-panel__close" onClick={onClose} type="button"><X size={17} /></button>
      </header>

      <div className="lead-detail-profile">
        <span aria-hidden="true" className={`lead-avatar lead-avatar--large lead-avatar--${lead.avatarTone}`}>{getInitials(lead.customerName)}</span>
        <div className="lead-detail-profile__identity">
          <span className={`lead-status lead-status--${statusClassNames[lead.status] ?? 'other'}`}>{lead.status}</span>
          <h3>{lead.customerName}</h3>
          <p>{lead.id}</p>
          <a href={`tel:${lead.customerPhone}`}><Phone aria-hidden="true" size={14} />{lead.customerPhone}</a>
          {lead.customerEmail && <a href={`mailto:${lead.customerEmail}`}><Mail aria-hidden="true" size={14} />{lead.customerEmail}</a>}
          <span className="lead-detail-profile__interest"><CarFront aria-hidden="true" size={15} />Quan tâm: <strong>{lead.interestedVehicle}</strong></span>
        </div>
        <div className="lead-detail-vehicle">
          <img alt={`${lead.interestedVehicle} — ảnh tạm`} src={vehicleImage} />
          <span>{lead.interestedVehicle}</span>
        </div>
      </div>

      <dl className="lead-detail-meta">
        <div><dt><UsersRound aria-hidden="true" size={14} />Phụ trách</dt><dd>{lead.assignedTo}</dd></div>
        <div><dt><CalendarDays aria-hidden="true" size={14} />Ngày tiếp nhận</dt><dd>{lead.receivedOn}</dd></div>
        <div><dt><ArrowUpRight aria-hidden="true" size={14} />Nguồn</dt><dd>{lead.source}</dd></div>
        <div><dt><Info aria-hidden="true" size={14} />Điểm AI</dt><dd>{lead.score ?? '—'} <span className={`lead-temperature lead-temperature--${lead.temperature?.toLowerCase() ?? 'none'}`}>{lead.temperature ? temperatureLabels[lead.temperature] : 'Chưa đánh giá'}</span></dd></div>
      </dl>

      <section className="lead-history">
        <h3><Clock3 aria-hidden="true" size={16} />Lịch sử chăm sóc <span>DEMO</span></h3>
        <ol>
          {lead.activities.map((activity, index) => (
            <li className={index === 0 ? 'lead-history__item--current' : ''} key={activity.id}>
              <time>{activity.at}</time>
              <span>{activity.description}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="lead-detail-actions">
        <button disabled title="Chưa kết nối thao tác gọi điện" type="button"><Phone size={15} />Gọi điện</button>
        <button disabled title="Chưa có API lịch hẹn Lead" type="button"><CalendarDays size={15} />Đặt lịch</button>
        <button disabled title="Chưa kết nối email" type="button"><Mail size={15} />Gửi Email</button>
        <button disabled title="Chưa có API cập nhật Lead" type="button"><PencilLine size={15} />Cập nhật</button>
      </div>
    </aside>
  );
}
