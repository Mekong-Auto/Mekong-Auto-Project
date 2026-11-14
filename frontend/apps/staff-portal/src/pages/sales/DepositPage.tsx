import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CarFront,
  Check,
  ChevronDown,
  CircleAlert,
  CircleDollarSign,
  Clock3,
  Download,
  FileText,
  History,
  Plus,
  Printer,
  Receipt,
  Search,
  WalletCards,
  X,
} from 'lucide-react';
import './deposit-page.css';

type PaymentStatus = 'paid' | 'paying' | 'waiting';
type TransactionStatus = 'confirmed' | 'pending';

interface Transaction {
  code: string;
  type: string;
  amount: number;
  date: string;
  method: string;
  status: TransactionStatus;
  note: string;
}

interface PaymentProfile {
  code: string;
  customer: string;
  phone: string;
  email: string;
  address: string;
  vehicle: string;
  quote: string;
  contract: string;
  total: number;
  confirmed: number;
  pending: number;
  status: PaymentStatus;
  nextDue: string;
  transactions: Transaction[];
}

interface PaymentFormValues {
  amount: number;
  date: string;
  method: string;
  reference: string;
  note: string;
}

const profiles: PaymentProfile[] = [
  {
    code: 'HD-2026-001',
    customer: 'Nguyễn Văn A',
    phone: '0903 123 456',
    email: 'nguyenvana@gmail.com',
    address: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    vehicle: 'Mazda CX-5 · 2.0 Premium · Đỏ Soul Red Crystal',
    quote: 'QT-2026-018',
    contract: 'HD-2026-001',
    total: 904000000,
    confirmed: 904000000,
    pending: 0,
    status: 'paid',
    nextDue: 'Đã hoàn tất',
    transactions: [
      { code: 'DC-2026-001', type: 'Đặt cọc', amount: 50000000, date: '13/11/2026 · 14:30', method: 'Chuyển khoản · TPBank', status: 'confirmed', note: 'Đã đối soát Finance' },
      { code: 'TT-2026-014', type: 'Thanh toán đợt 1', amount: 400000000, date: '18/11/2026 · 09:15', method: 'Chuyển khoản · BIDV', status: 'confirmed', note: 'Đã đối soát Finance' },
      { code: 'TT-2026-016', type: 'Thanh toán tất toán', amount: 454000000, date: '25/11/2026 · 10:00', method: 'Chuyển khoản · BIDV', status: 'confirmed', note: 'Đã đối soát Finance' },
    ],
  },
  {
    code: 'HD-2026-002',
    customer: 'Trần Thị B',
    phone: '0912 345 678',
    email: 'tranthib@gmail.com',
    address: '45 Lê Lợi, Ninh Kiều, Cần Thơ',
    vehicle: 'Mazda 3 · 1.5 Luxury · Trắng Snowflake',
    quote: 'QT-2026-019',
    contract: 'HD-2026-002',
    total: 735000000,
    confirmed: 200000000,
    pending: 50000000,
    status: 'paying',
    nextDue: '20/12/2026',
    transactions: [
      { code: 'DC-2026-002', type: 'Đặt cọc', amount: 100000000, date: '12/11/2026 · 11:00', method: 'Chuyển khoản · Vietcombank', status: 'confirmed', note: 'Đã đối soát Finance' },
      { code: 'TT-2026-015', type: 'Thanh toán đợt 1', amount: 100000000, date: '20/11/2026 · 15:20', method: 'Tiền mặt', status: 'confirmed', note: 'Đã đối soát Finance' },
      { code: 'TT-2026-017', type: 'Thanh toán đợt 2', amount: 50000000, date: '28/11/2026 · 09:30', method: 'Chuyển khoản · Vietcombank', status: 'pending', note: 'Chờ Finance xác nhận' },
    ],
  },
  {
    code: 'BG-2026-025',
    customer: 'Lê Văn C',
    phone: '0933 222 111',
    email: 'le văn c@gmail.com',
    address: '22 Đường 30/4, Ninh Kiều, Cần Thơ',
    vehicle: 'Mazda CX-30 · Premium · Đen Jet Black',
    quote: 'BG-2026-025',
    contract: 'Chưa tạo hợp đồng',
    total: 849000000,
    confirmed: 0,
    pending: 0,
    status: 'waiting',
    nextDue: 'Chưa có lịch',
    transactions: [],
  },
  {
    code: 'HD-2026-004',
    customer: 'Hoàng Văn E',
    phone: '0908 456 789',
    email: 'hoangvane@gmail.com',
    address: '18 Trần Hưng Đạo, Ninh Kiều, Cần Thơ',
    vehicle: 'Mazda BT-50 · 3.0 Premium · Trắng',
    quote: 'QT-2025-024',
    contract: 'HD-2026-004',
    total: 849000000,
    confirmed: 300000000,
    pending: 0,
    status: 'paying',
    nextDue: '18/12/2026',
    transactions: [
      { code: 'DC-2026-003', type: 'Đặt cọc', amount: 150000000, date: '06/11/2026 · 10:20', method: 'Chuyển khoản · BIDV', status: 'confirmed', note: 'Đã đối soát Finance' },
      { code: 'TT-2026-018', type: 'Thanh toán đợt 1', amount: 150000000, date: '11/11/2026 · 14:10', method: 'Chuyển khoản · BIDV', status: 'confirmed', note: 'Đã đối soát Finance' },
    ],
  },
  {
    code: 'HD-2026-005',
    customer: 'Đỗ Minh K',
    phone: '0918 456 222',
    email: 'dominhk@gmail.com',
    address: '56 Nguyễn Văn Linh, Cái Răng, Cần Thơ',
    vehicle: 'Mazda CX-30 · 2.0 Premium · Đỏ pha lê',
    quote: 'QT-2025-023',
    contract: 'HD-2026-005',
    total: 789000000,
    confirmed: 50000000,
    pending: 0,
    status: 'paying',
    nextDue: '22/12/2026',
    transactions: [
      { code: 'DC-2026-004', type: 'Đặt cọc', amount: 50000000, date: '05/11/2026 · 16:45', method: 'Quét QR · Vietcombank', status: 'confirmed', note: 'Đã đối soát Finance' },
    ],
  },
  {
    code: 'HD-2026-006',
    customer: 'Nguyễn Thu H',
    phone: '0945 789 123',
    email: 'nguyenthuh@gmail.com',
    address: '90 Võ Văn Kiệt, Bình Thủy, Cần Thơ',
    vehicle: 'Mazda CX-5 · 2.0 Luxury · Xanh Deep Crystal',
    quote: 'QT-2025-022',
    contract: 'HD-2026-006',
    total: 949000000,
    confirmed: 949000000,
    pending: 0,
    status: 'paid',
    nextDue: 'Đã hoàn tất',
    transactions: [
      { code: 'DC-2026-005', type: 'Đặt cọc', amount: 100000000, date: '04/11/2026 · 09:00', method: 'Chuyển khoản · ACB', status: 'confirmed', note: 'Đã đối soát Finance' },
      { code: 'TT-2026-019', type: 'Thanh toán tất toán', amount: 849000000, date: '10/11/2026 · 11:35', method: 'Chuyển khoản · ACB', status: 'confirmed', note: 'Đã đối soát Finance' },
    ],
  },
];

const money = (value: number) => `${value.toLocaleString('vi-VN')} đ`;

export function DepositPage() {
  const [searchParams] = useSearchParams();
  const [demoProfiles, setDemoProfiles] = useState(profiles);
  const fromQuote = useMemo(() => {
    const quote = searchParams.get('quote');
    const customer = searchParams.get('customer');
    const vehicle = searchParams.get('vehicle');
    const total = searchParams.get('total');
    if (!quote || !customer || !vehicle || !total) return null;
    const totalValue = Number(total.replace(/[^\d]/g, ''));
    return {
      ...demoProfiles[2],
      code: quote,
      customer,
      vehicle,
      quote,
      total: totalValue,
    };
  }, [demoProfiles, searchParams]);
  const profileList = useMemo(() => fromQuote ? [fromQuote, ...demoProfiles] : demoProfiles, [demoProfiles, fromQuote]);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'deposit' | 'payment' | 'expired'>('all');
  const [selectedCode, setSelectedCode] = useState<string | null>(fromQuote?.code ?? null);
  const [modal, setModal] = useState<'payment' | 'schedule' | 'receipt' | null>(null);
  const [actionNotice, setActionNotice] = useState('');
  const transactions = profileList.flatMap((profile) => profile.transactions.map((transaction) => ({ ...transaction, profile })));
  const filtered = transactions.filter((item) => {
    const matchesQuery = `${item.code} ${item.profile.customer} ${item.profile.contract} ${item.profile.vehicle}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'));
    const matchesTab = activeTab === 'all' || (activeTab === 'deposit' && item.type === 'Đặt cọc') || (activeTab === 'payment' && item.type !== 'Đặt cọc') || (activeTab === 'expired' && item.status === 'pending');
    return matchesQuery && matchesTab;
  });
  const selected = selectedCode ? profileList.find((item) => item.code === selectedCode) ?? null : null;
  const contractedProfiles = demoProfiles.filter((item) => item.contract !== 'Chưa tạo hợp đồng');
  const totalConfirmed = contractedProfiles.reduce((sum, item) => sum + item.confirmed, 0);
  const totalPending = contractedProfiles.reduce((sum, item) => sum + item.pending, 0);
  const totalRemaining = contractedProfiles.reduce((sum, item) => sum + item.total - item.confirmed - item.pending, 0);
  const activeContractCount = contractedProfiles.filter((item) => item.confirmed + item.pending < item.total).length;

  const openPaymentForAvailableContract = () => {
    const availableProfile = contractedProfiles.find((item) => item.total > item.confirmed + item.pending);
    if (!availableProfile) {
      setActionNotice('Không có hợp đồng demo còn số dư để ghi nhận khoản thu.');
      return;
    }
    setSelectedCode(availableProfile.code);
    setModal('payment');
  };

  const saveDemoPayment = (values: PaymentFormValues): string | null => {
    if (!selected || selected.contract === 'Chưa tạo hợp đồng') {
      return 'Chỉ có thể ghi nhận khoản thu demo cho hồ sơ đã có hợp đồng.';
    }

    const remaining = selected.total - selected.confirmed - selected.pending;
    if (!Number.isFinite(values.amount) || values.amount <= 0) {
      return 'Nhập số tiền lớn hơn 0.';
    }
    if (values.amount > remaining) {
      return 'Số tiền vượt quá số dư còn phải thu.';
    }

    const dateLabel = new Date(`${values.date}T00:00:00`).toLocaleDateString('vi-VN');
    const installmentNumber = selected.transactions.filter((item) => item.type !== 'Đặt cọc').length + 1;
    const transaction: Transaction = {
      code: `PAY-DEMO-${Date.now()}-${selected.transactions.length + 1}`,
      type: selected.confirmed + selected.pending === 0 ? 'Đặt cọc' : `Thanh toán đợt ${installmentNumber}`,
      amount: values.amount,
      date: `${dateLabel} · 00:00`,
      method: values.method,
      status: 'pending',
      note: [
        'Chờ Finance xác nhận',
        values.reference.trim() && `Mã tham chiếu: ${values.reference.trim()}`,
        values.note.trim(),
      ].filter(Boolean).join(' · '),
    };

    setDemoProfiles((current) => current.map((profile) => profile.code === selected.code
      ? {
        ...profile,
        pending: profile.pending + values.amount,
        status: 'paying',
        transactions: [...profile.transactions, transaction],
      }
      : profile));
    setActionNotice('Đã thêm phiếu thu DEMO ở trạng thái chờ Finance xác nhận; không gửi giao dịch thật.');
    setModal(null);
    return null;
  };

  return <main className="receipt-page">
    <header className="receipt-heading"><div><div className="receipt-breadcrumb">Sales <span>›</span> Đặt cọc & Thanh toán</div><h1><span><WalletCards size={21} /></span>Đặt cọc & Thanh toán</h1><small>Theo dõi hồ sơ thanh toán, phiếu thu và lịch sử giao dịch của khách hàng</small></div><div className="receipt-heading-actions"><label className="receipt-date"><CalendarDays size={14} />Tháng 11, 2026<ChevronDown size={13} /></label><button className="receipt-primary" onClick={openPaymentForAvailableContract} type="button"><Plus size={15} />Ghi nhận thanh toán demo</button></div></header>
    <div className="receipt-demo-notice" role="status">DEMO ONLY · Hồ sơ mẫu và thay đổi chỉ tồn tại trong phiên trình duyệt; không gửi Backend. Khoản thu tạo mới luôn ở trạng thái chờ Finance xác nhận.</div>
    {actionNotice && <p className="receipt-action-notice" role="status">{actionNotice}</p>}
    <section className="receipt-kpis"><Kpi icon={<CircleDollarSign />} label="Tổng tiền đã thu" value={money(totalConfirmed)} hint="Fixture Finance demo xác nhận" /><Kpi icon={<Clock3 />} label="Chờ xác nhận" value={money(totalPending)} hint="Demo đang chờ Finance" tone="orange" /><Kpi icon={<WalletCards />} label="Còn phải thu" value={money(totalRemaining)} hint="Chỉ hợp đồng đã tạo" tone="green" /><Kpi icon={<FileText />} label="Hợp đồng đang thu" value={String(activeContractCount)} hint="Hồ sơ demo còn số dư" tone="pink" /></section>
    <div className={`receipt-workspace receipt-profile-workspace${selected ? ' receipt-profile-workspace--detail-open' : ''}`}>
      <section className="receipt-list-card receipt-transactions-card"><nav className="receipt-tabs"><button className={activeTab === 'all' ? 'is-active' : ''} onClick={() => setActiveTab('all')} type="button"><Receipt size={13} />Tất cả ({transactions.length})</button><button className={activeTab === 'deposit' ? 'is-active' : ''} onClick={() => setActiveTab('deposit')} type="button">Đặt cọc ({transactions.filter((item) => item.type === 'Đặt cọc').length})</button><button className={activeTab === 'payment' ? 'is-active' : ''} onClick={() => setActiveTab('payment')} type="button">Thanh toán ({transactions.filter((item) => item.type !== 'Đặt cọc').length})</button><button className={activeTab === 'expired' ? 'is-active' : ''} onClick={() => setActiveTab('expired')} type="button">Chờ xác nhận ({transactions.filter((item) => item.status === 'pending').length})</button></nav><div className="receipt-filters"><label><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo mã phiếu, khách hàng, hợp đồng..." /></label><button>Trạng thái <ChevronDown size={13} /></button><button>Phương thức <ChevronDown size={13} /></button><button>Thời gian <ChevronDown size={13} /></button></div><div className="receipt-table-head"><span>Mã phiếu</span><span>Khách hàng</span><span>Hợp đồng</span>      <span>Loại giao dịch</span><span>Số tiền</span><span>Trạng thái</span><span /></div><div className="receipt-transaction-table">{filtered.map((item) => <button className={`receipt-transaction-row${item.profile.code === selectedCode ? ' is-selected' : ''}`} key={item.code} onClick={() => setSelectedCode((current) => current === item.profile.code ? null : item.profile.code)} type="button"><strong>{item.code}</strong><span className="receipt-table-customer"><i>{item.profile.customer.slice(0, 1)}</i><span><b>{item.profile.customer}</b><small>{item.profile.phone} · {item.profile.email}</small></span></span>      <span className="receipt-contract-cell"><b>{item.profile.contract}</b></span><em className={`receipt-type-pill is-${item.type === 'Đặt cọc' ? 'deposit' : 'payment'}`}>{item.type}</em><strong>{money(item.amount)}</strong><em className={`receipt-table-status is-${item.status}`}>{item.status === 'confirmed' ? 'Đã xác nhận' : 'Chờ xác nhận'}</em><span>•••</span></button>)}</div><footer className="receipt-list-footer"><span><button aria-label="Trang trước" type="button">←</button><button aria-label="Trang sau" type="button">→</button></span></footer></section>
      {selected && <PaymentProfilePanel profile={selected} onPayment={() => setModal('payment')} onSchedule={() => setModal('schedule')} onReceipt={() => setModal('receipt')} />}
    </div>
    {modal && selected && <PaymentModal type={modal} profile={selected} onClose={() => setModal(null)} onSavePayment={saveDemoPayment} />}
  </main>;
}

function Kpi({ icon, label, value, hint, tone = 'blue' }: { icon: React.ReactNode; label: string; value: string; hint: string; tone?: string }) {
  return <article className={`receipt-kpi is-${tone}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong><em>{hint}</em></div></article>;
}

function PaymentProfilePanel({ profile, onPayment, onSchedule, onReceipt }: { profile: PaymentProfile; onPayment: () => void; onSchedule: () => void; onReceipt: () => void }) {
  const remaining = profile.total - profile.confirmed - profile.pending;
  const canRecordPayment = profile.contract !== 'Chưa tạo hợp đồng' && remaining > 0;
  return <section className="receipt-detail-card receipt-profile-detail"><header className="receipt-profile-detail-heading"><div><small>HỒ SƠ THANH TOÁN</small><h2>{profile.code} · {profile.customer}</h2></div><em className={`receipt-profile-status is-${profile.status}`}>{profile.status === 'paid' ? 'Đã thanh toán đủ' : profile.status === 'paying' ? 'Đang thanh toán' : 'Chờ đặt cọc'}</em></header><div className="receipt-customer-detail"><div className="receipt-customer-avatar">{profile.customer.slice(0, 1)}</div><div><h3>Thông tin khách hàng</h3><span>{profile.phone} · {profile.email}</span><span>{profile.address}</span></div></div><div className="receipt-vehicle-detail"><CarFront size={25} /><div><strong>{profile.vehicle}</strong><small>Báo giá: {profile.quote} · Hợp đồng: {profile.contract}</small></div></div><div className="receipt-balance-grid"><Balance label="Tổng giá trị phải thu" value={money(profile.total)} /><Balance label="Đã xác nhận" value={money(profile.confirmed)} tone="green" /><Balance label="Chờ Finance xác nhận" value={money(profile.pending)} tone="orange" /><Balance label="Còn phải thu" value={money(remaining)} tone="blue" /></div><div className="receipt-collection-bar"><span style={{ width: `${Math.min(((profile.confirmed + profile.pending) / profile.total) * 100, 100)}%` }} /><b>{Math.round(((profile.confirmed + profile.pending) / profile.total) * 100)}% đã ghi nhận</b></div><div className="receipt-next-due"><CalendarDays size={14} /><span>Kỳ thanh toán tiếp theo<strong>{profile.nextDue}</strong></span></div><section className="receipt-history"><h3><History size={15} />Lịch sử phiếu thu ({profile.transactions.length})</h3>{profile.transactions.length ? profile.transactions.map((transaction) => <div className="receipt-history-row" key={transaction.code}><span className="receipt-history-icon"><Receipt size={14} /></span><div><strong>{transaction.code} · {transaction.type}</strong><small>{transaction.date} · {transaction.method}</small><em className={`receipt-transaction-status is-${transaction.status}`}>{transaction.status === 'confirmed' ? 'Đã xác nhận' : 'Chờ Finance xác nhận'}</em></div><b>{money(transaction.amount)}</b></div>) : <div className="receipt-empty-history"><CircleAlert size={18} /><span>Khách chưa phát sinh phiếu thu. Có thể tạo phiếu đặt cọc ngay.</span></div>}</section><div className="receipt-detail-actions"><button onClick={onReceipt} type="button">Xem biên lai</button><button onClick={onSchedule} type="button">Lập lịch thanh toán</button><button className="is-primary" disabled={!canRecordPayment} onClick={onPayment} type="button">Ghi nhận thanh toán demo</button></div></section>;
}

function Balance({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return <div className={`receipt-balance is-${tone}`}><span>{label}</span><strong>{value}</strong></div>;
}

function PaymentModal({ type, profile, onClose, onSavePayment }: { type: 'payment' | 'schedule' | 'receipt'; profile: PaymentProfile; onClose: () => void; onSavePayment: (values: PaymentFormValues) => string | null }) {
  const isSchedule = type === 'schedule';
  const remaining = Math.max(profile.total - profile.confirmed - profile.pending, 0);
  const [amount, setAmount] = useState(String(remaining));
  const [date, setDate] = useState('2026-12-20');
  const [method, setMethod] = useState('Chuyển khoản');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSchedule) return;
    const saveError = onSavePayment({ amount: Number(amount), date, method, reference, note });
    if (saveError) setError(saveError);
  };

  if (type === 'receipt') return <div className="receipt-modal-backdrop"><section className="receipt-modal receipt-receipt-modal"><header><div><p>BIÊN LAI / LỊCH SỬ PHIẾU THU</p><h2>{profile.customer}</h2><small>{profile.code} · {profile.vehicle}</small></div><button onClick={onClose} type="button"><X size={17} /></button></header><div className="receipt-modal-body"><div className="receipt-receipt-total"><span>Tổng đã xác nhận</span><strong>{money(profile.confirmed)}</strong></div>{profile.transactions.map((transaction) => <div className="receipt-history-row" key={transaction.code}><span className="receipt-history-icon"><Receipt size={14} /></span><div><strong>{transaction.code} · {transaction.type}</strong><small>{transaction.date} · {transaction.method}</small></div><b>{money(transaction.amount)}</b></div>)}</div><footer><button onClick={onClose} type="button">Đóng</button><button className="is-primary" type="button"><Download size={14} />Xuất PDF</button><button type="button"><Printer size={14} />In</button></footer></section></div>;

  return <div className="receipt-modal-backdrop"><section className="receipt-modal"><header><div><p>{isSchedule ? 'KẾ HOẠCH THANH TOÁN' : 'GHI NHẬN KHOẢN THU · DEMO'}</p><h2>{isSchedule ? 'Lập lịch thanh toán' : 'Tạo phiếu thu demo'}</h2><small>{profile.customer} · {profile.code}</small></div><button onClick={onClose} type="button"><X size={17} /></button></header>{isSchedule && <p className="receipt-modal-notice" role="status">Chưa có API lịch thanh toán; không thể lưu hoặc xác nhận lịch thật.</p>}<form className="receipt-form" onSubmit={submit}><label>Khách hàng<input readOnly value={profile.customer} /></label><label>Hợp đồng<input readOnly value={profile.contract} /></label><label>Xe<input readOnly value={profile.vehicle} /></label><label>Số tiền {isSchedule ? 'dự kiến' : 'thanh toán'}<input disabled={isSchedule} min="1" max={remaining} onChange={(event) => setAmount(event.target.value)} required={!isSchedule} type="number" value={amount} /></label><label>Ngày {isSchedule ? 'dự kiến' : 'thu tiền'}<input disabled={isSchedule} onChange={(event) => setDate(event.target.value)} required={!isSchedule} type="date" value={date} /></label><label>Phương thức<select disabled={isSchedule} onChange={(event) => setMethod(event.target.value)} value={method}><option>Chuyển khoản</option><option>Tiền mặt</option><option>Quét QR</option></select></label>{!isSchedule && <label>Số chứng từ / mã giao dịch<input onChange={(event) => setReference(event.target.value)} placeholder="Mã tham chiếu (tùy chọn)" value={reference} /></label>}<label>Ghi chú<textarea disabled={isSchedule} onChange={(event) => setNote(event.target.value)} placeholder="Ghi chú (tùy chọn)" value={note} /></label>{error && <p className="receipt-form-error" role="alert">{error}</p>}<footer><button onClick={onClose} type="button">Hủy</button>{isSchedule ? <button className="is-primary" disabled type="button">Chưa hỗ trợ lưu lịch</button> : <button className="is-primary" type="submit"><Check size={14} />Lưu phiếu thu demo · chờ Finance</button>}</footer></form></section></div>;
}
