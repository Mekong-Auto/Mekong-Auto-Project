import { useMemo, useState, type FormEvent } from 'react';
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
import { customersDemo } from '../../features/sales/mocks/customers-demo';
import { createTestDriveDemoAppointments } from '../../features/sales/mocks/test-drives-demo';
import type { CustomerCrmDemoRecord, TestDriveDemoRecord, TestDriveStatus } from '../../features/sales/types';
import './test-drive.css';

const testDriveVehicleImage = new URL(
  '../../../../../public/images/Toyota_Camry/Camry_25HV_2024/exterior/camry-2.jpg',
  import.meta.url,
).href;

const statusLabels: Record<TestDriveStatus, string> = {
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Đã hoàn thành',
};

const statusStyles: Record<TestDriveStatus, string> = {
  PENDING_CONFIRMATION: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
};

const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const timeSlots = Array.from({ length: 16 }, (_, index) => index);
const viewLabels = { DAY: 'Ngày', WEEK: 'Tuần', MONTH: 'Tháng' } as const;
type CalendarView = keyof typeof viewLabels;
type StatusFilter = 'ALL' | TestDriveStatus;
type BookingForm = Pick<TestDriveDemoRecord, 'customerId' | 'vehicle' | 'date' | 'time' | 'durationMinutes' | 'status'>;

function getCustomer(customers: CustomerCrmDemoRecord[], customerId: string) {
  return customers.find((customer) => customer.id === customerId) ?? customers[0];
}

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
  const [appointments, setAppointments] = useState(createTestDriveDemoAppointments);
  const [selectedDate, setSelectedDate] = useState(startOfToday());
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(new Date()));
  const [calendarView, setCalendarView] = useState<CalendarView>('WEEK');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [dialogAppointment, setDialogAppointment] = useState<TestDriveDemoRecord | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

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

  const saveBooking = (values: BookingForm) => {
    const customer = getCustomer(customersDemo, values.customerId);
    if (!customer) return;

    if (dialogAppointment) {
      setAppointments((current) => current.map((appointment) => appointment.id === dialogAppointment.id
        ? { ...appointment, ...values, customerName: customer.fullName, customerPhone: customer.phone, advisor: customer.assignedSalesperson }
        : appointment));
    } else {
      setAppointments((current) => [{
        id: `TD-DEMO-${Date.now()}`,
        ...values,
        customerName: customer.fullName,
        customerPhone: customer.phone,
        advisor: customer.assignedSalesperson,
      }, ...current]);
    }

    selectDate(parseISO(values.date));
    setIsDialogOpen(false);
    setDialogAppointment(null);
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
        <span>Lịch hẹn minh họa. Thêm và chỉnh sửa chỉ lưu trong phiên hiện tại, chưa gửi lên Backend.</span>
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
              <button className="test-drive-upcoming__item" key={appointment.id} onClick={() => { setDialogAppointment(appointment); setIsDialogOpen(true); }} type="button">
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
            {(['ALL', 'CONFIRMED', 'PENDING_CONFIRMATION', 'COMPLETED'] as const).map((status) => {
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
              onSelectAppointment={(appointment) => { setDialogAppointment(appointment); setIsDialogOpen(true); }}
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
                                onClick={() => { setDialogAppointment(appointment); setIsDialogOpen(true); }}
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
          customers={customersDemo}
          defaultDate={format(selectedDate, 'yyyy-MM-dd')}
          onClose={() => { setIsDialogOpen(false); setDialogAppointment(null); }}
          onSave={saveBooking}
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
  customers,
  defaultDate,
  onClose,
  onSave,
}: {
  appointment: TestDriveDemoRecord | null;
  customers: CustomerCrmDemoRecord[];
  defaultDate: string;
  onClose: () => void;
  onSave: (values: BookingForm) => void;
}) {
  const [customerId, setCustomerId] = useState(appointment?.customerId ?? customers[0]?.id ?? '');
  const [vehicle, setVehicle] = useState(appointment?.vehicle ?? customers[0]?.interestedVehicle ?? 'Toyota Camry');
  const [date, setDate] = useState(appointment?.date ?? defaultDate);
  const [time, setTime] = useState(appointment?.time ?? '09:00');
  const [durationMinutes, setDurationMinutes] = useState(appointment?.durationMinutes ?? 60);
  const [status, setStatus] = useState<TestDriveStatus>(appointment?.status ?? 'PENDING_CONFIRMATION');
  const [error, setError] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!customerId || !vehicle || !date || !time) {
      setError('Vui lòng nhập đầy đủ khách hàng, xe, ngày và giờ.');
      return;
    }
    onSave({ customerId, vehicle, date, time, durationMinutes, status });
  };

  return (
    <div className="test-drive-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="test-drive-dialog-title" aria-modal="true" className="test-drive-dialog" role="dialog">
        <header className="test-drive-dialog__header">
          <div><p>LỊCH HẸN LÁI THỬ · DEMO</p><h2 id="test-drive-dialog-title">{appointment ? 'Chỉnh sửa lịch hẹn' : 'Đặt lịch lái thử'}</h2></div>
          <button aria-label="Đóng form" className="test-drive-dialog__close" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <p className="test-drive-dialog__notice"><Info size={15} />Thay đổi chỉ lưu trong phiên hiện tại, chưa xác nhận với Backend.</p>
        <form className="test-drive-form" onSubmit={submit}>
          <label><span>Khách hàng</span><select onChange={(event) => { setCustomerId(event.target.value); const customer = customers.find((item) => item.id === event.target.value); if (customer) setVehicle(customer.interestedVehicle); }} value={customerId}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName}</option>)}</select></label>
          <label><span>Mẫu xe</span><select onChange={(event) => setVehicle(event.target.value)} value={vehicle}>{[...new Set(customers.map((customer) => customer.interestedVehicle))].map((model) => <option key={model} value={model}>{model}</option>)}</select></label>
          <div className="test-drive-form__row">
            <label><span>Ngày</span><input onChange={(event) => setDate(event.target.value)} required type="date" value={date} /></label>
            <label><span>Giờ bắt đầu</span><input onChange={(event) => setTime(event.target.value)} required type="time" value={time} /></label>
          </div>
          <div className="test-drive-form__row">
            <label><span>Thời lượng</span><select onChange={(event) => setDurationMinutes(Number(event.target.value))} value={durationMinutes}><option value={30}>30 phút</option><option value={60}>60 phút</option><option value={90}>90 phút</option></select></label>
            <label><span>Trạng thái demo</span><select onChange={(event) => setStatus(event.target.value as TestDriveStatus)} value={status}>{(Object.keys(statusLabels) as TestDriveStatus[]).map((key) => <option key={key} value={key}>{statusLabels[key]}</option>)}</select></label>
          </div>
          {error && <p className="test-drive-form__error" role="alert">{error}</p>}
          <footer className="test-drive-form__actions">
            <button className="test-drive-form__cancel" onClick={onClose} type="button">Hủy</button>
            <button className="test-drive-form__save" type="submit"><Check size={16} />{appointment ? 'Lưu thay đổi demo' : 'Thêm lịch demo'}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
