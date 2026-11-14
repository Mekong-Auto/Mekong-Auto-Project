import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfToday,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { vi } from 'date-fns/locale';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  addDemoLeadActivity,
  useSalesDemoCrmStore,
} from '../../features/sales/mocks/sales-demo-store';
import {
  addTestDriveDemoAppointment,
  rescheduleTestDriveDemoAppointment,
  saveTestDriveDemoFeedback,
  setTestDriveDemoStatus,
  useTestDriveDemoStore,
} from '../../features/sales/mocks/test-drive-demo-store';
import {
  buildTestDriveDemoAppointment,
  hasTestDriveScheduleConflict,
  type TestDriveAppointmentInput,
  type TestDriveTerminalStatus,
} from '../../features/sales/mocks/test-drives-demo';
import type { CustomerCrmDemoRecord, LeadPipelineDemoRecord, TestDriveDemoRecord, TestDriveStatus } from '../../features/sales/types';
import './test-drive.css';

const testDriveVehicleImage = new URL(
  '../../../../../public/images/Toyota_Camry/Camry_25HV_2024/exterior/camry-2.jpg',
  import.meta.url,
).href;

const statusLabels: Record<TestDriveStatus, string> = {
  SCHEDULED: 'Đã lên lịch',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
};

const statusStyles: Record<TestDriveStatus, string> = {
  SCHEDULED: 'scheduled',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const timeSlots = Array.from({ length: 16 }, (_, index) => index);
const viewLabels = { DAY: 'Ngày', WEEK: 'Tuần', MONTH: 'Tháng' } as const;
type CalendarView = keyof typeof viewLabels;
type StatusFilter = 'ALL' | TestDriveStatus;
type BookingForm = TestDriveAppointmentInput;

function getAppointmentPosition(time: string, durationMinutes: number) {
  const [hours, minutes] = time.split(':').map(Number);
  return {
    top: ((hours - 9) * 60 + minutes) / 30 * 40,
    height: Math.max(durationMinutes / 30 * 40 - 4, 36),
  };
}

function formatWeekRange(date: Date) {
  const monday = startOfWeek(date, { weekStartsOn: 1 });
  const sunday = addDays(monday, 6);
  return `${format(monday, 'd MMM', { locale: vi })} – ${format(sunday, 'd MMM yyyy', { locale: vi })}`;
}

export function TestDrivePage() {
  const { appointments } = useTestDriveDemoStore();
  const { customers, leads } = useSalesDemoCrmStore();
  const [selectedDate, setSelectedDate] = useState(startOfToday());
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(new Date()));
  const [calendarView, setCalendarView] = useState<CalendarView>('WEEK');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [dialogAppointment, setDialogAppointment] = useState<TestDriveDemoRecord | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [searchParams] = useSearchParams();
  const requestedLeadId = searchParams.get('leadId');
  const requestedCustomerId = searchParams.get('customerId');
  const linkedLeads = useMemo(() => leads.filter((lead) => customers.some((customer) => customer.id === lead.customerId)), [customers, leads]);
  const vehicleOptions = [...new Set(linkedLeads.map((lead) => lead.interestedVehicle).filter((vehicle) => vehicle && vehicle !== 'Chưa chọn xe'))];

  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const visibleAppointments = useMemo(() => appointments.filter((appointment) => {
    const matchesStatus = statusFilter === 'ALL' || appointment.status === statusFilter;
    const matchesSearch = [appointment.customerName, appointment.customerPhone, appointment.vehicle, appointment.advisor]
      .some((value) => value.toLocaleLowerCase('vi').includes(normalizedSearch));
    return matchesStatus && matchesSearch;
  }), [appointments, normalizedSearch, statusFilter]);

  const monthStart = startOfMonth(calendarMonth);
  const miniCalendarDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: addDays(startOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 }), 6),
  });
  const monthCalendarDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: addDays(startOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 }), 6),
  });
  const firstDayOfWeek = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const visibleDays = calendarView === 'DAY'
    ? [selectedDate]
    : calendarView === 'WEEK'
      ? Array.from({ length: 7 }, (_, index) => addDays(firstDayOfWeek, index))
      : [];
  const selectedDayAppointments = visibleAppointments.filter((appointment) => appointment.date === format(selectedDate, 'yyyy-MM-dd'));
  const currentPeriodLabel = calendarView === 'MONTH'
    ? format(calendarMonth, 'LLLL yyyy', { locale: vi })
    : calendarView === 'DAY'
      ? format(selectedDate, 'EEEE, d MMMM yyyy', { locale: vi })
      : formatWeekRange(selectedDate);

  const selectDate = (date: Date) => {
    setSelectedDate(date);
    setCalendarMonth(startOfMonth(date));
  };

  const navigatePeriod = (direction: -1 | 1) => {
    if (calendarView === 'MONTH') {
      const nextMonth = direction === 1 ? addMonths(calendarMonth, 1) : subMonths(calendarMonth, 1);
      setCalendarMonth(nextMonth);
      setSelectedDate((current) => addMonths(current, direction));
      return;
    }
    setSelectedDate((current) => addDays(current, calendarView === 'WEEK' ? direction * 7 : direction));
  };

  const openNewBooking = () => {
    setDialogAppointment(null);
    setIsDialogOpen(true);
  };

  const saveBooking = (values: BookingForm): string | null => {
    const appointment = buildTestDriveDemoAppointment(values, leads, customers, dialogAppointment
      ? () => dialogAppointment.id
      : undefined);
    if (!appointment) return 'Lead phải được liên kết với Customer trước khi đặt lịch lái thử.';
    if (hasTestDriveScheduleConflict(values, appointments, dialogAppointment?.id)) {
      return 'Khung giờ này bị trùng với lịch lái thử đang hoạt động của Lead hoặc xe đã chọn.';
    }

    if (dialogAppointment) {
      const updated = rescheduleTestDriveDemoAppointment(
        dialogAppointment.id,
        appointment,
        appointment.customerName,
        appointment.customerPhone,
        appointment.advisor,
      );
      if (!updated) return 'Chỉ có thể đổi lịch khi trạng thái là Đã lên lịch.';
      addDemoLeadActivity(updated.leadId, `Đã đổi lịch lái thử demo sang ${updated.date} ${updated.time}.`);
      setActionNotice('Đã cập nhật lịch hẹn trong phiên demo.');
    } else {
      addTestDriveDemoAppointment(appointment);
      addDemoLeadActivity(appointment.leadId, `Đã đặt lịch lái thử demo ngày ${appointment.date} lúc ${appointment.time}.`);
      setActionNotice('Đã tạo lịch hẹn trong phiên demo.');
    }

    selectDate(parseISO(values.date));
    setIsDialogOpen(false);
    setDialogAppointment(null);
    return null;
  };

  const updateAppointmentStatus = (appointmentId: string, status: TestDriveTerminalStatus, feedbackNotes = '') => {
    const updated = setTestDriveDemoStatus(appointmentId, status, feedbackNotes);
    if (!updated) {
      setActionNotice('Không thể thay đổi trạng thái của lịch này.');
      return null;
    }
    const activity = status === 'COMPLETED'
      ? `Đã hoàn thành buổi lái thử.${feedbackNotes.trim() ? ` Phản hồi: ${feedbackNotes.trim()}` : ''}`
      : 'Lịch lái thử đã được hủy.';
    addDemoLeadActivity(updated.leadId, activity);
    setDialogAppointment(updated);
    setActionNotice(status === 'COMPLETED' ? 'Đã ghi nhận hoàn thành lịch demo.' : 'Đã hủy lịch demo.');
    return updated;
  };

  const updateAppointmentFeedback = (appointmentId: string, feedbackNotes: string) => {
    const updated = saveTestDriveDemoFeedback(appointmentId, feedbackNotes);
    if (!updated) {
      setActionNotice('Chỉ có thể cập nhật phản hồi cho lịch đã hoàn thành.');
      return null;
    }
    setDialogAppointment(updated);
    setActionNotice('Đã lưu phản hồi trong phiên demo.');
    return updated;
  };

  const openAppointment = (appointment: TestDriveDemoRecord) => {
    setDialogAppointment(appointment);
    setIsDialogOpen(true);
  };

  return (
    <main className="test-drive-page">
      <header className="test-drive-page__heading">
        <div>
          <p className="test-drive-page__eyebrow">SALES &amp; CRM · DEMO</p>
          <h1>Lịch hẹn lái thử</h1>
          <p className="test-drive-page__subtitle">Điều phối lịch trải nghiệm xe và theo dõi xác nhận.</p>
        </div>
        <button className="test-drive-page__create" onClick={openNewBooking} type="button">
          <Plus aria-hidden="true" size={17} />Đặt lịch lái thử
        </button>
      </header>

      <div className="test-drive-page__notice" role="status">
        <Info aria-hidden="true" size={15} />
        <span>Lịch hẹn demo trong bộ nhớ phiên này; chưa có Test Drive/Vehicle API để xác nhận xe, kiểm tra trùng lịch hoặc tải ảnh GPLX.{actionNotice && <strong className="test-drive-page__action-notice"> {actionNotice}</strong>}</span>
      </div>

      <div className="test-drive-layout">
        <aside className="test-drive-rail">
          <section aria-label="Chọn ngày" className="test-drive-mini-calendar">
            <div className="test-drive-mini-calendar__header">
              <strong>{format(calendarMonth, 'LLLL yyyy', { locale: vi })}</strong>
              <div>
                <button aria-label="Tháng trước" onClick={() => setCalendarMonth((month) => subMonths(month, 1))} type="button"><ChevronLeft size={15} /></button>
                <button aria-label="Tháng sau" onClick={() => setCalendarMonth((month) => addMonths(month, 1))} type="button"><ChevronRight size={15} /></button>
              </div>
            </div>
            <div className="test-drive-mini-calendar__grid">
              {weekDays.map((day) => <span className="test-drive-mini-calendar__weekday" key={day}>{day}</span>)}
              {miniCalendarDays.map((day) => {
                const hasAppointments = appointments.some((appointment) => appointment.date === format(day, 'yyyy-MM-dd'));
                return (
                  <button
                    aria-label={format(day, 'd MMMM yyyy', { locale: vi })}
                    aria-pressed={isSameDay(day, selectedDate)}
                    className={`test-drive-mini-calendar__day${!isSameMonth(day, calendarMonth) ? ' is-outside' : ''}${isSameDay(day, selectedDate) ? ' is-selected' : ''}${isToday(day) ? ' is-today' : ''}`}
                    key={day.toISOString()}
                    onClick={() => selectDate(day)}
                    type="button"
                  >
                    {format(day, 'd')}
                    {hasAppointments && <i />}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="test-drive-vehicle-card">
            <img alt="Toyota Camry — ảnh minh họa" src={testDriveVehicleImage} />
            <div className="test-drive-vehicle-card__caption">
              <span>XE TRẢI NGHIỆM</span>
              <strong>Toyota Camry</strong>
              <small>Ảnh minh họa · Có thể thay đổi</small>
            </div>
          </section>

          <section className="test-drive-upcoming">
            <div className="test-drive-upcoming__heading">
              <h2>Trong ngày</h2>
              <span>{selectedDayAppointments.length}</span>
            </div>
            {selectedDayAppointments.length > 0 ? selectedDayAppointments.map((appointment) => (
              <button className="test-drive-upcoming__item" key={appointment.id} onClick={() => openAppointment(appointment)} type="button">
                <time>{appointment.time}</time>
                <span><strong>{appointment.customerName}</strong><small>{appointment.vehicle}</small></span>
              </button>
            )) : <p className="test-drive-upcoming__empty">Chưa có lịch hẹn trong ngày.</p>}
          </section>
        </aside>

        <section aria-label="Lịch lái thử" className="test-drive-calendar-panel">
          <div className="test-drive-calendar-toolbar">
            <div className="test-drive-calendar-toolbar__period">
              <div className="test-drive-calendar-toolbar__arrows">
                <button aria-label="Khoảng thời gian trước" onClick={() => navigatePeriod(-1)} type="button"><ChevronLeft size={16} /></button>
                <button aria-label="Khoảng thời gian sau" onClick={() => navigatePeriod(1)} type="button"><ChevronRight size={16} /></button>
              </div>
              <button className="test-drive-today" onClick={() => selectDate(startOfToday())} type="button">Hôm nay</button>
              <h2>{currentPeriodLabel}</h2>
            </div>
            <div aria-label="Chế độ xem lịch" className="test-drive-view-switch" role="group">
              {(Object.keys(viewLabels) as CalendarView[]).map((view) => (
                <button aria-pressed={calendarView === view} className={calendarView === view ? 'is-active' : ''} key={view} onClick={() => setCalendarView(view)} type="button">{viewLabels[view]}</button>
              ))}
            </div>
          </div>

          <div className="test-drive-filters" aria-label="Lọc trạng thái lịch hẹn">
            {(['ALL', 'SCHEDULED', 'COMPLETED', 'CANCELLED'] as const).map((status) => {
              const count = status === 'ALL' ? appointments.length : appointments.filter((appointment) => appointment.status === status).length;
              return (
                <button aria-pressed={statusFilter === status} className={`test-drive-filter${statusFilter === status ? ' is-active' : ''}`} key={status} onClick={() => setStatusFilter(status)} type="button">
                  <span>{status === 'ALL' ? 'Tất cả' : statusLabels[status]}</span><b>{count}</b>
                </button>
              );
            })}
            <label className="test-drive-search"><Search aria-hidden="true" size={14} /><input aria-label="Tìm lịch hẹn" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm khách, xe..." value={search} /></label>
          </div>

          {calendarView === 'MONTH' ? (
            <MonthCalendar
              appointments={visibleAppointments}
              days={monthCalendarDays}
              month={calendarMonth}
              selectedDate={selectedDate}
              onSelectDate={selectDate}
              onSelectAppointment={openAppointment}
            />
          ) : (
            <div className="test-drive-week-scroll">
              <div className={`test-drive-week-grid${calendarView === 'DAY' ? ' test-drive-week-grid--day' : ''}`} style={{ '--day-count': visibleDays.length } as React.CSSProperties}>
                <div className="test-drive-week-grid__header">
                  <span className="test-drive-time-gutter" />
                  {visibleDays.map((day) => (
                    <button className={`test-drive-day-heading${isSameDay(day, selectedDate) ? ' is-selected' : ''}${isToday(day) ? ' is-today' : ''}`} key={day.toISOString()} onClick={() => selectDate(day)} type="button">
                      <span>{format(day, 'EEE', { locale: vi })}</span><strong>{format(day, 'd')}</strong>
                    </button>
                  ))}
                </div>
                <div className="test-drive-week-grid__body">
                  <div className="test-drive-time-rail">
                    {timeSlots.map((slot) => <span key={slot}>{slot % 2 === 0 ? `${String(9 + slot / 2).padStart(2, '0')}:00` : ''}</span>)}
                  </div>
                  <div className="test-drive-day-columns">
                    {visibleDays.map((day) => {
                      const dayAppointments = visibleAppointments.filter((appointment) => appointment.date === format(day, 'yyyy-MM-dd'));
                      return (
                        <div className="test-drive-day-column" key={day.toISOString()}>
                          <div aria-hidden="true" className="test-drive-day-column__slots">{timeSlots.map((slot) => <span key={slot} />)}</div>
                          {dayAppointments.map((appointment) => {
                            const position = getAppointmentPosition(appointment.time, appointment.durationMinutes);
                            return (
                              <button
                                className={`test-drive-event test-drive-event--${statusStyles[appointment.status]}`}
                                key={appointment.id}
                                onClick={() => openAppointment(appointment)}
                                style={{ top: position.top, height: position.height }}
                                type="button"
                              >
                                <strong>{appointment.vehicle}</strong>
                                <span>{appointment.time} · {appointment.customerName}</span>
                                <i>{statusLabels[appointment.status]}</i>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {isDialogOpen && (
        <AppointmentDialog
          appointment={dialogAppointment}
          customers={customers}
          leads={linkedLeads}
          vehicleOptions={vehicleOptions}
          defaultDate={format(selectedDate, 'yyyy-MM-dd')}
          defaultLeadId={requestedLeadId}
          defaultCustomerId={requestedCustomerId}
          onClose={() => { setIsDialogOpen(false); setDialogAppointment(null); }}
          onSave={saveBooking}
          onStatusChange={updateAppointmentStatus}
          onFeedbackSave={updateAppointmentFeedback}
        />
      )}
    </main>
  );
}

function MonthCalendar({
  appointments,
  days,
  month,
  selectedDate,
  onSelectDate,
  onSelectAppointment,
}: {
  appointments: TestDriveDemoRecord[];
  days: Date[];
  month: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onSelectAppointment: (appointment: TestDriveDemoRecord) => void;
}) {
  return (
    <div className="test-drive-month-view">
      <div className="test-drive-month-view__weekdays">{weekDays.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="test-drive-month-view__grid">
        {days.map((day) => {
          const dayAppointments = appointments.filter((appointment) => appointment.date === format(day, 'yyyy-MM-dd'));
          return (
            <div className={`test-drive-month-cell${!isSameMonth(day, month) ? ' is-outside' : ''}${isSameDay(day, selectedDate) ? ' is-selected' : ''}`} key={day.toISOString()}>
              <button className="test-drive-month-cell__day" onClick={() => onSelectDate(day)} type="button">{format(day, 'd')}</button>
              {dayAppointments.slice(0, 3).map((appointment) => (
                <button className={`test-drive-month-event test-drive-month-event--${statusStyles[appointment.status]}`} key={appointment.id} onClick={() => onSelectAppointment(appointment)} type="button">
                  {appointment.time} · {appointment.customerName}
                </button>
              ))}
              {dayAppointments.length > 3 && <span className="test-drive-month-cell__more">+{dayAppointments.length - 3} lịch khác</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AppointmentDialog({
  appointment,
  leads,
  customers,
  vehicleOptions,
  defaultDate,
  defaultLeadId,
  defaultCustomerId,
  onClose,
  onSave,
  onStatusChange,
  onFeedbackSave,
}: {
  appointment: TestDriveDemoRecord | null;
  leads: LeadPipelineDemoRecord[];
  customers: CustomerCrmDemoRecord[];
  vehicleOptions: string[];
  defaultDate: string;
  defaultLeadId: string | null;
  defaultCustomerId: string | null;
  onClose: () => void;
  onSave: (values: BookingForm) => string | null;
  onStatusChange: (appointmentId: string, status: TestDriveTerminalStatus, feedbackNotes?: string) => TestDriveDemoRecord | null;
  onFeedbackSave: (appointmentId: string, feedbackNotes: string) => TestDriveDemoRecord | null;
}) {
  const requestedLeadId = appointment?.leadId ?? defaultLeadId
    ?? (defaultCustomerId ? leads.find((lead) => lead.customerId === defaultCustomerId)?.id : undefined);
  const hasRequestedCustomerOrLead = Boolean(appointment || defaultLeadId || defaultCustomerId);
  const initialLead = hasRequestedCustomerOrLead
    ? leads.find((lead) => lead.id === requestedLeadId)
    : leads[0];
  const [leadId, setLeadId] = useState(initialLead?.id ?? '');
  const [vehicle, setVehicle] = useState(appointment?.vehicle ?? initialLead?.interestedVehicle ?? '');
  const [date, setDate] = useState(appointment?.date ?? defaultDate);
  const [time, setTime] = useState(appointment?.time ?? '09:00');
  const [durationMinutes, setDurationMinutes] = useState(appointment?.durationMinutes ?? 60);
  const [feedbackNotes, setFeedbackNotes] = useState(appointment?.feedbackNotes ?? '');
  const [error, setError] = useState('');
  const selectedLead = leads.find((lead) => lead.id === leadId);
  const linkedCustomer = customers.find((customer) => customer.id === selectedLead?.customerId);
  const canEditSchedule = !appointment || appointment.status === 'SCHEDULED';
  const canComplete = appointment?.status === 'SCHEDULED';
  const canEditFeedback = appointment?.status === 'COMPLETED';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedLead || !linkedCustomer) {
      setError('Chọn Lead đã liên kết với Customer trước khi đặt lịch.');
      return;
    }
    if (!vehicle || !date || !time) {
      setError('Vui lòng nhập đầy đủ mẫu xe, ngày và giờ.');
      return;
    }
    const saveError = onSave({
      leadId: selectedLead.id,
      customerId: linkedCustomer.id,
      vehicle,
      date,
      time,
      durationMinutes,
    });
    if (saveError) setError(saveError);
  };

  const changeStatus = (status: TestDriveTerminalStatus) => {
    if (!appointment) return;
    const updated = onStatusChange(appointment.id, status, feedbackNotes);
    if (!updated) setError('Không thể thay đổi trạng thái của lịch này.');
  };

  const saveFeedback = () => {
    if (!appointment) return;
    const updated = onFeedbackSave(appointment.id, feedbackNotes);
    if (!updated) setError('Không thể lưu phản hồi cho lịch này.');
  };

  return (
    <div className="test-drive-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="test-drive-dialog-title" aria-modal="true" className="test-drive-dialog" role="dialog">
        <header className="test-drive-dialog__header">
          <div>
            <p>LỊCH HẸN LÁI THỬ · DEMO</p>
            <h2 id="test-drive-dialog-title">{appointment ? 'Chi tiết lịch hẹn' : 'Đặt lịch lái thử'}</h2>
            {appointment && <span className={`test-drive-status test-drive-status--${statusStyles[appointment.status]}`}>{statusLabels[appointment.status]} · {appointment.id}</span>}
          </div>
          <button aria-label="Đóng form" className="test-drive-dialog__close" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <p className="test-drive-dialog__notice"><Info size={15} />Demo only. Chưa có API kiểm tra VIN/lịch trùng hoặc tải ảnh GPLX; trạng thái theo schema: SCHEDULED, COMPLETED, CANCELLED.</p>
        <form className="test-drive-form" onSubmit={submit}>
          <label>
            <span>Lead</span>
            <select disabled={!canEditSchedule} onChange={(event) => {
              const nextLead = leads.find((lead) => lead.id === event.target.value);
              setLeadId(event.target.value);
              if (nextLead) setVehicle(nextLead.interestedVehicle === 'Chưa chọn xe' ? '' : nextLead.interestedVehicle);
            }} value={leadId}>
              <option value="">{leads.length ? 'Chọn Lead đã liên kết với Customer' : 'Chưa có Lead liên kết với Customer'}</option>
              {leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.customerName} · {lead.id}</option>)}
            </select>
          </label>
          {!selectedLead && <p className="test-drive-form__hint">Chỉ có thể đặt lịch cho Lead đã chuyển thành Customer. Không tìm thấy Lead phù hợp thì hãy liên kết hồ sơ trước.</p>}
          <label><span>Customer liên kết</span><input readOnly value={linkedCustomer ? `${linkedCustomer.fullName} · ${linkedCustomer.id}` : 'Lead chưa liên kết Customer'} /></label>
          <label><span>Mẫu xe quan tâm · demo</span><select disabled={!canEditSchedule} onChange={(event) => setVehicle(event.target.value)} value={vehicle}><option disabled value="">{vehicleOptions.length ? 'Chọn mẫu xe demo' : 'Chưa có mẫu xe demo'}</option>{vehicle && !vehicleOptions.includes(vehicle) && <option value={vehicle}>{vehicle}</option>}{vehicleOptions.map((model) => <option key={model} value={model}>{model}</option>)}</select></label>
          <div className="test-drive-form__row">
            <label><span>Ngày</span><input disabled={!canEditSchedule} onChange={(event) => setDate(event.target.value)} required type="date" value={date} /></label>
            <label><span>Giờ bắt đầu</span><input disabled={!canEditSchedule} onChange={(event) => setTime(event.target.value)} required type="time" value={time} /></label>
          </div>
          <div className="test-drive-form__row">
            <label><span>Thời lượng · demo</span><select disabled={!canEditSchedule} onChange={(event) => setDurationMinutes(Number(event.target.value))} value={durationMinutes}><option value={30}>30 phút</option><option value={60}>60 phút</option><option value={90}>90 phút</option></select></label>
            <label><span>Nhân viên phụ trách</span><input readOnly value={selectedLead?.assignedTo ?? appointment?.advisor ?? 'Chưa phân công'} /></label>
          </div>
          {(canComplete || canEditFeedback) && <label className="test-drive-form__feedback"><span>Phản hồi sau lái thử</span><textarea maxLength={1000} onChange={(event) => setFeedbackNotes(event.target.value)} placeholder="Ghi nhận phản hồi (tối đa 1000 ký tự)" value={feedbackNotes} /></label>}
          {error && <p className="test-drive-form__error" role="alert">{error}</p>}
          <footer className="test-drive-form__actions">
            <button className="test-drive-form__cancel" onClick={onClose} type="button">Hủy</button>
            {canEditSchedule && <button className="test-drive-form__save" disabled={!selectedLead || !linkedCustomer || !vehicleOptions.length || !vehicle} type="submit"><Check size={16} />{appointment ? 'Lưu đổi lịch demo' : 'Đặt lịch demo'}</button>}
            {canComplete && <>
              <button className="test-drive-form__cancel" onClick={() => changeStatus('CANCELLED')} type="button">Hủy lịch demo</button>
              <button className="test-drive-form__save" onClick={() => changeStatus('COMPLETED')} type="button"><Check size={16} />Ghi nhận hoàn thành</button>
            </>}
            {canEditFeedback && <button className="test-drive-form__save" onClick={saveFeedback} type="button"><Check size={16} />Lưu phản hồi demo</button>}
          </footer>
        </form>
      </section>
    </div>
  );
}
