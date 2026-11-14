import { useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { leadSchema } from '@mekong/validation';
import {
  CalendarDays,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Info,
  Mail,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  Send,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  addDemoLead,
  addDemoLeadActivity,
  convertLeadToCustomer,
  normalizeDemoPhone,
  updateDemoLeadStatus,
  useSalesDemoCrmStore,
} from '../../features/sales/mocks/sales-demo-store';
import type { LeadPipelineDemoRecord } from '../../features/sales/types';
import './lead-pipeline.css';

type LeadStatusFilter = 'ALL' | 'Mới' | 'Chưa liên hệ' | 'Đang tư vấn' | 'Lái thử' | 'Đã báo giá' | 'Đã chuyển đổi';
const editableLeadStatuses: Exclude<LeadStatusFilter, 'ALL' | 'Đã chuyển đổi'>[] = [
  'Mới',
  'Chưa liên hệ',
  'Đang tư vấn',
  'Lái thử',
  'Đã báo giá',
];
type CreateLeadFormValues = {
  fullName: string;
  phone: string;
  email: string;
  source: string;
  interestedVehicle: string;
};

function leadStatusClass(status: string) {
  if (status === 'Chưa liên hệ') return 'waiting';
  if (status === 'Đang tư vấn') return 'working';
  if (status === 'Lái thử') return 'drive';
  if (status === 'Đã báo giá') return 'quote';
  if (status === 'Đã chuyển đổi') return 'converted';
  return 'new';
}

function getInitials(name: string) {
  return name.split(' ').slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi');
}

export function LeadPipelinePage() {
  const { leads } = useSalesDemoCrmStore();
  const [search, setSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [activityTargetId, setActivityTargetId] = useState(leads[0]?.id ?? '');
  const [activityNote, setActivityNote] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatusFilter>('ALL');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const form = useForm<CreateLeadFormValues>({
    defaultValues: { fullName: '', phone: '', email: '', source: '', interestedVehicle: '' },
  });

  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const sources = [...new Set(leads.map((lead) => lead.source))];
  const vehicles = [...new Set(leads.map((lead) => lead.interestedVehicle).filter(Boolean))];
  const filteredLeads = leads.filter((lead) => [
    lead.customerName,
    lead.customerPhone,
    lead.customerEmail ?? '',
    lead.interestedVehicle,
    lead.source,
  ].some((value) => value.toLocaleLowerCase('vi').includes(normalizedSearch))
    && (statusFilter === 'ALL' || lead.status === statusFilter));
  const selectedLead = leads.find((lead) => lead.id === selectedLeadId) ?? null;
  const activityTarget = leads.find((lead) => lead.id === activityTargetId) ?? leads[0];
  const addActivity = (leadId: string, description: string) => {
    addDemoLeadActivity(leadId, description);
  };

  const selectLead = (leadId: string) => {
    setSelectedLeadId((current) => current === leadId ? null : leadId);
    setActivityTargetId(leadId);
  };

  const saveNote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activityTarget || !activityNote.trim()) return;
    addActivity(activityTarget.id, `Ghi chú: ${activityNote.trim()}`);
    setActivityNote('');
  };

  const createLead = form.handleSubmit((values) => {
    const parsed = leadSchema.safeParse({
      fullName: values.fullName.trim(),
      phone: values.phone.trim(),
      source: values.source,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'fullName' || field === 'phone' || field === 'source') {
          form.setError(field, { type: 'schema', message: field === 'fullName'
            ? 'Vui lòng nhập họ tên khách hàng.'
            : field === 'phone' ? 'Số điện thoại cần có ít nhất 8 ký tự.' : 'Vui lòng chọn nguồn Lead.' });
        }
      }
      return;
    }

    const now = new Date();
    const timestamp = now.getTime();
    const dateLabel = new Intl.DateTimeFormat('vi-VN').format(now);
    const timeLabel = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    const id = `LD-DEMO-${timestamp}`;
    const newLead: LeadPipelineDemoRecord = {
      id,
      customerId: '',
      customerName: parsed.data.fullName,
      customerPhone: parsed.data.phone,
      customerEmail: values.email.trim() || undefined,
      interestedVehicle: values.interestedVehicle || 'Chưa chọn xe',
      assignedTo: 'Chưa phân công',
      receivedOn: dateLabel,
      source: parsed.data.source,
      status: 'Mới',
      avatarTone: 'blue',
      activities: [{ id: `${id}-1`, at: `${dateLabel} ${timeLabel}`, description: 'Lead mới tạo trên giao diện demo' }],
    };

    addDemoLead(newLead);
    setSelectedLeadId(id);
    setActivityTargetId(id);
    setSearch('');
    setIsCreateDialogOpen(false);
    form.reset();
  });

  const openCreateDialog = () => {
    form.reset();
    setIsCreateDialogOpen(true);
  };

  const convertLead = (lead: LeadPipelineDemoRecord) => {
    const result = convertLeadToCustomer(lead.id);
    if (!result) {
      setActionNotice('Không tìm thấy Lead trong bộ dữ liệu demo.');
      return;
    }
    setActionNotice(result.created
      ? 'Đã tạo Customer demo và liên kết với Lead.'
      : 'Đã liên kết Lead với hồ sơ Customer có cùng số điện thoại.');
  };

  const metricCards = [
    { label: 'Tổng Lead', value: leads.length, hint: 'Trong bộ dữ liệu demo', tone: 'blue' },
    { label: 'Lead mới', value: leads.filter((lead) => lead.status === 'Mới').length, hint: 'Trong bộ dữ liệu demo', tone: 'green' },
    { label: 'Đang tư vấn', value: leads.filter((lead) => lead.status === 'Đang tư vấn').length, hint: 'Trong bộ dữ liệu demo', tone: 'orange' },
    { label: 'Đã chuyển đổi', value: leads.filter((lead) => lead.status === 'Đã chuyển đổi').length, hint: 'Trong bộ dữ liệu demo', tone: 'purple' },
  ];

  return (
    <main className={`lead-page${selectedLead ? ' lead-page--detail-open' : ''}`}>
      <header className="lead-page__heading">
        <div className="lead-page__heading-copy">
          <span className="lead-page__heading-icon"><UsersRound aria-hidden="true" size={23} /></span>
          <div>
            <p className="lead-page__eyebrow">Sales &gt; Leads</p>
            <h1>Lead Pipeline</h1>
            <p className="lead-page__subtitle">Quản lý khách hàng tiềm năng và theo dõi hành trình chăm sóc</p>
          </div>
        </div>
        <div className="lead-page__heading-actions">
          <button className="lead-page__create" onClick={() => openCreateDialog()} type="button"><Plus aria-hidden="true" size={17} />Tạo Lead</button>
        </div>
      </header>

      <div className="lead-page__notice" role="status"><Info aria-hidden="true" size={15} /><span>Dữ liệu minh họa · Các thao tác chỉ lưu trong phiên demo, chưa đồng bộ với Backend.{actionNotice && <strong className="lead-page__action-notice"> {actionNotice}</strong>}</span></div>
      <section className="lead-metrics" aria-label="Tổng quan Lead">{metricCards.map((metric) => <article className={`lead-metric lead-metric--${metric.tone}`} key={metric.label}><span className="lead-metric__icon">{metric.tone === 'blue' ? <UsersRound size={20} /> : metric.tone === 'green' ? <UserRound size={20} /> : metric.tone === 'orange' ? <MessageSquareText size={20} /> : <CheckCircle2 size={20} />}</span><span className="lead-metric__content"><span>{metric.label}</span><strong>{metric.value}</strong><small>{metric.hint}</small></span></article>)}</section>

      <div className="lead-workspace">
        <section className="lead-list-panel" aria-label="Danh sách Lead">
          <header className="lead-list-panel__heading"><div><h2>Danh sách Lead</h2><span>Hiển thị {filteredLeads.length} / {leads.length} Lead</span></div></header>
          <div className="lead-list-toolbar"><label className="lead-search"><Search size={16} /><input aria-label="Tìm Lead" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên, số điện thoại hoặc mã Lead..." type="search" value={search} /></label></div>
          <nav className="lead-status-tabs" aria-label="Lọc trạng thái Lead">{(['ALL', 'Mới', 'Chưa liên hệ', 'Đang tư vấn', 'Lái thử', 'Đã báo giá', 'Đã chuyển đổi'] as LeadStatusFilter[]).map((filter) => <button className={statusFilter === filter ? 'is-active' : ''} key={filter} onClick={() => setStatusFilter(filter)} type="button">{filter === 'ALL' ? 'Tất cả' : filter}</button>)}</nav>
          <div className="lead-list"><div className="lead-list__count">Hiển thị {filteredLeads.length} / {leads.length} Lead <button onClick={() => { setSearch(''); setStatusFilter('ALL'); }} type="button">Xóa lọc</button></div>{filteredLeads.length ? filteredLeads.map((lead) => <button className={`lead-list-item${selectedLeadId === lead.id ? ' is-selected' : ''}`} key={lead.id} onClick={() => selectLead(lead.id)} type="button"><span className={`lead-avatar lead-avatar--${lead.avatarTone}`}>{getInitials(lead.customerName)}</span><span className="lead-list-item__main"><strong>{lead.customerName}</strong><small>{lead.id} · {lead.customerPhone}</small><small><CarFront size={11} /> {lead.interestedVehicle} · {lead.source}</small></span><span className={`lead-status lead-status--${leadStatusClass(lead.status)}`}>{lead.status}</span><span className="lead-list-item__date">{lead.receivedOn}<ChevronRight size={16} /></span></button>) : <div className="lead-list__empty" role="status"><strong>Không tìm thấy Lead</strong><span>Thử đổi từ khóa hoặc trạng thái lọc.</span></div>}</div>
        </section>
        {selectedLead && <aside className="lead-detail-panel" aria-label="Chi tiết Lead"><header className="lead-detail-panel__heading"><div><UsersRound size={18} /><h2>Chi tiết Lead</h2></div><span className={`lead-status lead-status--${leadStatusClass(selectedLead.status)}`}>{selectedLead.status}</span></header><div className="lead-detail__profile"><span className={`lead-detail__avatar lead-avatar--${selectedLead.avatarTone}`}>{getInitials(selectedLead.customerName)}</span><div><h3>{selectedLead.customerName}</h3><p>{selectedLead.id}</p><p><Phone size={13} />{selectedLead.customerPhone} <Mail size={13} />{selectedLead.customerEmail ?? 'Chưa có email'}</p><p><CarFront size={13} />Quan tâm: <b>{selectedLead.interestedVehicle}</b></p></div></div><dl className="lead-detail__meta"><div><dt><UserRound size={14} />Phụ trách</dt><dd>{selectedLead.assignedTo}</dd></div><div><dt><CalendarDays size={14} />Ngày tiếp nhận</dt><dd>{selectedLead.receivedOn}</dd></div><div><dt><Send size={14} />Nguồn</dt><dd>{selectedLead.source}</dd></div></dl><label className="lead-detail__status-control"><span>Trạng thái</span><select aria-label="Cập nhật trạng thái Lead" disabled={selectedLead.status === 'Đã chuyển đổi'} onChange={(event) => updateDemoLeadStatus(selectedLead.id, event.target.value)} value={selectedLead.status}>{editableLeadStatuses.map((status) => <option key={status} value={status}>{status}</option>)}{selectedLead.status === 'Đã chuyển đổi' && <option value="Đã chuyển đổi">Đã chuyển đổi</option>}</select></label><section className="lead-history"><h3>Lịch sử chăm sóc</h3>{selectedLead.activities.length ? selectedLead.activities.map((activity) => <div className="lead-history__item" key={activity.id}><span /><time>{activity.at}</time><p>{activity.description}</p></div>) : <p className="lead-history__empty">Chưa có hoạt động chăm sóc.</p>}</section><div className="lead-detail__actions"><a href={`tel:${selectedLead.customerPhone}`}><Phone size={16} />Gọi điện</a>        <Link to={`/staff/sales/test-drives?leadId=${encodeURIComponent(selectedLead.id)}`}><CalendarDays size={16} />Đặt lịch</Link>{selectedLead.status === 'Đã chuyển đổi' ? <Link className="lead-contract-action" to={`/staff/sales/customers?customerId=${encodeURIComponent(selectedLead.customerId)}`}><UsersRound size={16} />Mở hồ sơ khách hàng</Link> : <button className="lead-contract-action" onClick={() => convertLead(selectedLead)} type="button"><UsersRound size={16} />Chuyển thành Customer demo</button>}<a href={selectedLead.customerEmail ? `mailto:${selectedLead.customerEmail}` : undefined} aria-disabled={!selectedLead.customerEmail}><Mail size={16} />Gửi Email</a></div><form className="lead-detail__note" onSubmit={saveNote}><input aria-label="Ghi chú chăm sóc" onChange={(event) => setActivityNote(event.target.value)} placeholder="Thêm ghi chú chăm sóc..." value={activityNote} /><button disabled={!activityNote.trim()} type="submit"><Plus size={15} /></button></form></aside>}
      </div>

      {isCreateDialogOpen && (
        <div className="lead-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setIsCreateDialogOpen(false); form.reset(); } }}>
          <section aria-labelledby="lead-create-title" aria-modal="true" className="lead-create-dialog" role="dialog">
            <header className="lead-create-dialog__heading"><div><span className="lead-create-dialog__icon"><Plus aria-hidden="true" size={19} /></span><div><p>SALES &amp; CRM · DEMO</p><h2 id="lead-create-title">Tạo Lead mới</h2></div></div><button aria-label="Đóng form tạo Lead" className="lead-detail-panel__close" onClick={() => { setIsCreateDialogOpen(false); form.reset(); }} type="button"><X size={17} /></button></header>
            <p className="lead-create-dialog__note"><Info aria-hidden="true" size={15} />Lead chỉ lưu trong phiên demo này.</p>
            <form className="lead-create-form" onSubmit={createLead} noValidate>
              <label><span>Họ và tên <b>*</b></span><input {...form.register('fullName', { required: 'Vui lòng nhập họ tên khách hàng.' })} aria-invalid={Boolean(form.formState.errors.fullName)} autoFocus placeholder="Nhập họ tên khách hàng" />{form.formState.errors.fullName && <small>{form.formState.errors.fullName.message}</small>}</label>
              <div className="lead-create-form__row">
                <label><span>Số điện thoại <b>*</b></span><input {...form.register('phone', {
                  required: 'Vui lòng nhập số điện thoại.',
                  validate: (value) => /^[0-9+().\s-]+$/.test(value.trim()) && normalizeDemoPhone(value).length >= 8
                    || 'Số điện thoại cần có ít nhất 8 chữ số và chỉ gồm ký tự định dạng hợp lệ.',
                })} aria-invalid={Boolean(form.formState.errors.phone)} inputMode="tel" placeholder="Ví dụ: 0901 234 567" />{form.formState.errors.phone && <small>{form.formState.errors.phone.message}</small>}</label>
                <label><span>Email</span><input {...form.register('email', { pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Email không hợp lệ.' } })} aria-invalid={Boolean(form.formState.errors.email)} autoComplete="email" placeholder="name@example.com" type="email" />{form.formState.errors.email && <small>{form.formState.errors.email.message}</small>}</label>
              </div>
              <div className="lead-create-form__row">
                <label><span>Nguồn Lead <b>*</b></span><select {...form.register('source', { required: 'Vui lòng chọn nguồn Lead.' })} aria-invalid={Boolean(form.formState.errors.source)}><option value="">Chọn nguồn</option>{sources.map((source) => <option key={source} value={source}>{source}</option>)}</select>{form.formState.errors.source && <small>{form.formState.errors.source.message}</small>}</label>
                <label><span>Xe quan tâm</span><select {...form.register('interestedVehicle')}><option value="">Chọn mẫu xe</option>{vehicles.map((vehicle) => <option key={vehicle} value={vehicle}>{vehicle}</option>)}</select></label>
              </div>
              <footer className="lead-create-form__actions"><button className="lead-create-form__cancel" onClick={() => { setIsCreateDialogOpen(false); form.reset(); }} type="button">Hủy</button><button className="lead-page__create" type="submit"><Plus aria-hidden="true" size={16} />Thêm Lead demo</button></footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
