import { useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { leadSchema } from '@mekong/validation';
import {
  CalendarDays,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Filter,
  FileText,
  FileCheck2,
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
import { leadsDemo } from '../../features/sales/mocks/leads-demo';
import type { LeadPipelineDemoRecord } from '../../features/sales/types';
import './lead-pipeline.css';

type PipelineStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'WON';
type LeadStatusFilter = 'ALL' | 'Mới' | 'Chưa liên hệ' | 'Đang tư vấn' | 'Lái thử' | 'Đã báo giá' | 'Đã chuyển đổi';
type CreateLeadFormValues = {
  fullName: string;
  phone: string;
  email: string;
  source: string;
  interestedVehicle: string;
};

function initialPipelineStage(status: string): PipelineStage {
  if (status === 'Đang tư vấn') return 'CONTACTED';
  if (status === 'Lái thử' || status === 'Đã báo giá') return 'QUALIFIED';
  if (status === 'Đã chuyển đổi') return 'WON';
  return 'NEW';
}

function getInitials(name: string) {
  return name.split(' ').slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi');
}

export function LeadPipelinePage() {
  const [leads, setLeads] = useState<LeadPipelineDemoRecord[]>(leadsDemo);
  const [stages, setStages] = useState<Record<string, PipelineStage>>(() => Object.fromEntries(
    leadsDemo.map((lead) => [lead.id, initialPipelineStage(lead.status)]),
  ) as Record<string, PipelineStage>);
  const [search, setSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [activityTargetId, setActivityTargetId] = useState(leadsDemo[0]?.id ?? '');
  const [activityNote, setActivityNote] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatusFilter>('ALL');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [createStage, setCreateStage] = useState<PipelineStage>('NEW');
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
    const now = new Date();
    const dateLabel = new Intl.DateTimeFormat('vi-VN').format(now);
    const timeLabel = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    setLeads((current) => current.map((lead) => lead.id === leadId
      ? { ...lead, activities: [{ id: `ACT-${Date.now()}`, at: `${dateLabel} ${timeLabel}`, description }, ...lead.activities] }
      : lead));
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
      customerId: `CUS-DEMO-${timestamp}`,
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

    setLeads((current) => [newLead, ...current]);
    setStages((current) => ({ ...current, [id]: createStage }));
    setSelectedLeadId(id);
    setActivityTargetId(id);
    setSearch('');
    setIsCreateDialogOpen(false);
    form.reset();
  });

  const openCreateDialog = (stage: PipelineStage = 'NEW') => {
    setCreateStage(stage);
    form.reset();
    setIsCreateDialogOpen(true);
  };

  const metricCards = [
    { label: 'Tổng Lead', value: leads.length, hint: '↑ 12% so với tháng trước', tone: 'blue' },
    { label: 'Lead mới', value: leads.filter((lead) => lead.status === 'Mới').length, hint: '↑ 8% so với tháng trước', tone: 'green' },
    { label: 'Đang tư vấn', value: leads.filter((lead) => lead.status === 'Đang tư vấn').length, hint: '↑ 6% so với tháng trước', tone: 'orange' },
    { label: 'Đã chuyển đổi', value: leads.filter((lead) => lead.status === 'Đã chuyển đổi').length, hint: '↑ 14% so với tháng trước', tone: 'purple' },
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
          <button className="lead-date-filter" type="button"><CalendarDays size={15} />Tháng 11, 2026<ChevronRight size={14} /></button>
          <button className="lead-page__create" onClick={() => openCreateDialog()} type="button"><Plus aria-hidden="true" size={17} />Tạo Lead</button>
        </div>
      </header>

      <div className="lead-page__notice" role="status"><Info aria-hidden="true" size={15} /><span>Dữ liệu minh họa · Các thao tác chỉ lưu trong phiên demo, chưa đồng bộ với Backend.</span></div>
      <section className="lead-metrics" aria-label="Tổng quan Lead">{metricCards.map((metric) => <article className={`lead-metric lead-metric--${metric.tone}`} key={metric.label}><span className="lead-metric__icon">{metric.tone === 'blue' ? <UsersRound size={20} /> : metric.tone === 'green' ? <UserRound size={20} /> : metric.tone === 'orange' ? <MessageSquareText size={20} /> : <CheckCircle2 size={20} />}</span><span className="lead-metric__content"><span>{metric.label}</span><strong>{metric.value}</strong><small>{metric.hint}</small></span></article>)}</section>

      <div className="lead-workspace">
        <section className="lead-list-panel" aria-label="Danh sách Lead">
          <header className="lead-list-panel__heading"><div><h2>Danh sách Lead</h2><span>Hiển thị {filteredLeads.length} / {leads.length} Lead</span></div><button className="lead-filter-trigger" type="button"><Filter size={15} />Bộ lọc</button></header>
          <div className="lead-list-toolbar"><label className="lead-search"><Search size={16} /><input aria-label="Tìm Lead" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên, số điện thoại hoặc mã Lead..." type="search" value={search} /></label></div>
          <nav className="lead-status-tabs" aria-label="Lọc trạng thái Lead">{(['ALL', 'Mới', 'Chưa liên hệ', 'Đang tư vấn', 'Lái thử', 'Đã báo giá', 'Đã chuyển đổi'] as LeadStatusFilter[]).map((filter) => <button className={statusFilter === filter ? 'is-active' : ''} key={filter} onClick={() => setStatusFilter(filter)} type="button">{filter === 'ALL' ? 'Tất cả' : filter}</button>)}</nav>
          <div className="lead-list"><div className="lead-list__count">Hiển thị {filteredLeads.length} / {leads.length} Lead <button onClick={() => { setSearch(''); setStatusFilter('ALL'); }} type="button">Xóa lọc</button></div>{filteredLeads.map((lead) => <button className={`lead-list-item${selectedLeadId === lead.id ? ' is-selected' : ''}`} key={lead.id} onClick={() => selectLead(lead.id)} type="button"><span className={`lead-avatar lead-avatar--${lead.avatarTone}`}>{getInitials(lead.customerName)}</span><span className="lead-list-item__main"><strong>{lead.customerName}</strong><small>{lead.id} · {lead.customerPhone}</small><small><CarFront size={11} /> {lead.interestedVehicle} · {lead.source}</small></span><span className={`lead-status lead-status--${(stages[lead.id] ?? 'NEW').toLowerCase()}`}>{lead.status}</span><span className="lead-list-item__date">{lead.receivedOn}<ChevronRight size={16} /></span></button>)}</div>
        </section>
        {selectedLead && <aside className="lead-detail-panel" aria-label="Chi tiết Lead"><header className="lead-detail-panel__heading"><div><UsersRound size={18} /><h2>Chi tiết Lead</h2></div><span className="lead-detail-panel__new">Mới</span></header><div className="lead-detail__profile"><span className={`lead-detail__avatar lead-avatar--${selectedLead.avatarTone}`}>{getInitials(selectedLead.customerName)}</span><div><h3>{selectedLead.customerName}</h3><p>{selectedLead.id}</p><p><Phone size={13} />{selectedLead.customerPhone} <Mail size={13} />{selectedLead.customerEmail ?? 'Chưa có email'}</p><p><CarFront size={13} />Quan tâm: <b>{selectedLead.interestedVehicle}</b></p></div></div><dl className="lead-detail__meta"><div><dt><UserRound size={14} />Phụ trách</dt><dd>{selectedLead.assignedTo}</dd></div><div><dt><CalendarDays size={14} />Ngày tiếp nhận</dt><dd>{selectedLead.receivedOn}</dd></div><div><dt><Send size={14} />Nguồn</dt><dd>{selectedLead.source}</dd></div></dl><section className="lead-history"><h3>Lịch sử chăm sóc</h3>{selectedLead.activities.map((activity) => <div className="lead-history__item" key={activity.id}><span /><time>{activity.at}</time><p>{activity.description}</p></div>)}</section><div className="lead-detail__actions"><a href={`tel:${selectedLead.customerPhone}`}><Phone size={16} />Gọi điện</a><Link to="/staff/sales/test-drives"><CalendarDays size={16} />Đặt lịch</Link><a href={selectedLead.customerEmail ? `mailto:${selectedLead.customerEmail}` : '#'} aria-disabled={!selectedLead.customerEmail}><Mail size={16} />Gửi Email</a><Link className="lead-contract-action" to={`/staff/sales/contracts/new?customer=${encodeURIComponent(selectedLead.customerName)}&vehicle=${encodeURIComponent(selectedLead.interestedVehicle)}`}><FileCheck2 size={16} />Tạo hợp đồng</Link><button onClick={() => openCreateDialog()} type="button"><FileText size={16} />Cập nhật</button></div><form className="lead-detail__note" onSubmit={saveNote}><input aria-label="Ghi chú chăm sóc" onChange={(event) => setActivityNote(event.target.value)} placeholder="Thêm ghi chú chăm sóc..." value={activityNote} /><button disabled={!activityNote.trim()} type="submit"><Plus size={15} /></button></form></aside>}
      </div>

      {isCreateDialogOpen && (
        <div className="lead-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setIsCreateDialogOpen(false); form.reset(); } }}>
          <section aria-labelledby="lead-create-title" aria-modal="true" className="lead-create-dialog" role="dialog">
            <header className="lead-create-dialog__heading"><div><span className="lead-create-dialog__icon"><Plus aria-hidden="true" size={19} /></span><div><p>SALES &amp; CRM · DEMO</p><h2 id="lead-create-title">Tạo Lead mới</h2></div></div><button aria-label="Đóng form tạo Lead" className="lead-detail-panel__close" onClick={() => { setIsCreateDialogOpen(false); form.reset(); }} type="button"><X size={17} /></button></header>
            <p className="lead-create-dialog__note"><Info aria-hidden="true" size={15} />Lead chỉ lưu trong phiên demo này.</p>
            <form className="lead-create-form" onSubmit={createLead} noValidate>
              <label><span>Họ và tên <b>*</b></span><input {...form.register('fullName', { required: 'Vui lòng nhập họ tên khách hàng.' })} aria-invalid={Boolean(form.formState.errors.fullName)} autoFocus placeholder="Nhập họ tên khách hàng" />{form.formState.errors.fullName && <small>{form.formState.errors.fullName.message}</small>}</label>
              <div className="lead-create-form__row">
                <label><span>Số điện thoại <b>*</b></span><input {...form.register('phone', { required: 'Vui lòng nhập số điện thoại.', minLength: { value: 8, message: 'Số điện thoại cần có ít nhất 8 ký tự.' } })} aria-invalid={Boolean(form.formState.errors.phone)} inputMode="tel" placeholder="Ví dụ: 0901 234 567" />{form.formState.errors.phone && <small>{form.formState.errors.phone.message}</small>}</label>
                <label><span>Email</span><input {...form.register('email')} autoComplete="email" placeholder="name@example.com" type="email" /></label>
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
