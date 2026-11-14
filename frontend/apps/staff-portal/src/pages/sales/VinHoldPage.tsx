import { useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, BadgeCheck, CarFront, Info, RotateCcw, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import './vin-hold-page.css';

const holdTypes = [
  { value: 'STOCK_HOLD', label: 'Giữ xe có sẵn', detail: 'STOCK_HOLD' },
  { value: 'PRE_ORDER_INCOMING', label: 'Giữ xe đang về', detail: 'PRE_ORDER_INCOMING' },
] as const;

type HoldType = (typeof holdTypes)[number]['value'];

interface HoldDraft {
  vin: string;
  leadId: string;
  holdType: HoldType;
}

const vinPattern = '[A-HJ-NPR-Z0-9]{17}';
const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

function getHoldTypeLabel(type: HoldType) {
  return holdTypes.find((item) => item.value === type)?.label ?? type;
}

export function VinHoldPage() {
  const [vin, setVin] = useState('');
  const [leadId, setLeadId] = useState('');
  const [holdType, setHoldType] = useState<HoldType>('STOCK_HOLD');
  const [draft, setDraft] = useState<HoldDraft | null>(null);
  const [error, setError] = useState('');

  const previewDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedVin = vin.trim().toUpperCase();
    const normalizedLeadId = leadId.trim();
    if (!new RegExp(`^${vinPattern}$`).test(normalizedVin)) {
      setError('VIN phải có 17 ký tự hợp lệ theo định dạng hiện tại.');
      setDraft(null);
      return;
    }
    if (!new RegExp(`^${uuidPattern}$`).test(normalizedLeadId)) {
      setError('Nhập Lead ID theo định dạng UUID.');
      setDraft(null);
      return;
    }

    setError('');
    setDraft({ vin: normalizedVin, leadId: normalizedLeadId, holdType });
  };

  const clearDraft = () => {
    setVin('');
    setLeadId('');
    setHoldType('STOCK_HOLD');
    setDraft(null);
    setError('');
  };

  return (
    <main className="vin-hold-page">
      <header className="vin-hold-heading">
        <div className="vin-hold-heading__title">
          <span><CarFront aria-hidden="true" size={21} /></span>
          <div>
            <p>SALES / VIN HOLD</p>
            <h1>Giữ xe theo VIN</h1>
          </div>
        </div>
        <span className="vin-hold-blocked-badge"><ShieldAlert aria-hidden="true" size={14} />BLOCKED · CHƯA CÓ API</span>
      </header>

      <section className="vin-hold-blocker" role="status">
        <AlertTriangle aria-hidden="true" size={20} />
        <div>
          <strong>Chưa thể tra cứu tồn kho hoặc gửi yêu cầu giữ xe</strong>
          <p>Vehicle Catalog/VIN lookup và VIN Reservation API chưa được cung cấp cho Frontend. Không có dữ liệu VIN, trạng thái giữ hoặc xung đột nào được giả lập trên trang này.</p>
        </div>
      </section>

      <section className="vin-hold-grid">
        <article className="vin-hold-card vin-hold-preparation">
          <header className="vin-hold-card__heading">
            <div>
              <span className="vin-hold-card__icon"><BadgeCheck aria-hidden="true" size={18} /></span>
              <div><h2>Chuẩn bị yêu cầu</h2><p>Bản xem trước tạm thời trong trình duyệt</p></div>
            </div>
            <span className="vin-hold-demo-tag">KHÔNG LƯU</span>
          </header>

          <p className="vin-hold-inline-note"><Info aria-hidden="true" size={15} />Thông tin bên dưới không được lưu, gửi đến Backend hoặc xác nhận đã giữ xe.</p>

          <form className="vin-hold-form" noValidate onSubmit={previewDraft}>
            <label>
              VIN
              <input
                autoComplete="off"
                maxLength={17}
                onChange={(event) => { setVin(event.target.value); setDraft(null); setError(''); }}
                pattern={vinPattern}
                placeholder="17 ký tự VIN"
                required
                title="VIN gồm 17 ký tự chữ/số; không dùng I, O hoặc Q."
                value={vin}
              />
              <small>VIN chưa được kiểm tra với Vehicle Service.</small>
            </label>
            <label>
              Lead ID
              <input
                autoComplete="off"
                onChange={(event) => { setLeadId(event.target.value); setDraft(null); setError(''); }}
                pattern={uuidPattern}
                placeholder="UUID của Lead"
                required
                title="Nhập Lead ID có định dạng UUID."
                value={leadId}
              />
              <small>Lead ID theo kiểu định danh trong schema; chưa kiểm tra tồn tại.</small>
            </label>
            <label>
              Loại giữ xe
              <select onChange={(event) => { setHoldType(event.target.value as HoldType); setDraft(null); }} value={holdType}>
                {holdTypes.map((type) => <option key={type.value} value={type.value}>{type.label} · {type.detail}</option>)}
              </select>
              <small>Chọn theo enum hiện có; loại xe và trạng thái tồn kho chưa được xác minh.</small>
            </label>

            {error && <p className="vin-hold-error" role="alert">{error}</p>}

            <div className="vin-hold-form__actions">
              <button className="vin-hold-secondary" onClick={clearDraft} type="button"><RotateCcw aria-hidden="true" size={14} />Xóa nội dung</button>
              <button className="vin-hold-primary" type="submit">Xem trước yêu cầu<ArrowRight aria-hidden="true" size={15} /></button>
            </div>
          </form>

          {draft && (
            <section className="vin-hold-preview" aria-label="Bản xem trước yêu cầu VIN Hold">
              <div className="vin-hold-preview__heading"><strong>BẢN XEM TRƯỚC · CHƯA GỬI</strong><span>Không phải reservation</span></div>
              <dl>
                <div><dt>VIN nhập vào</dt><dd>{draft.vin}</dd></div>
                <div><dt>Lead ID nhập vào</dt><dd>{draft.leadId}</dd></div>
                <div><dt>Loại yêu cầu</dt><dd>{getHoldTypeLabel(draft.holdType)} · {draft.holdType}</dd></div>
                <div><dt>Trạng thái</dt><dd>Chưa gửi · chưa giữ xe</dd></div>
              </dl>
            </section>
          )}
        </article>

        <aside className="vin-hold-card vin-hold-status-card">
          <header className="vin-hold-card__heading">
            <div>
              <span className="vin-hold-card__icon is-muted"><ShieldAlert aria-hidden="true" size={18} /></span>
              <div><h2>Danh sách VIN Hold</h2><p>Trạng thái tích hợp hiện tại</p></div>
            </div>
          </header>
          <div className="vin-hold-empty">
            <span><CarFront aria-hidden="true" size={22} /></span>
            <strong>Chưa thể tải danh sách</strong>
            <p>VIN Reservation API chưa có. Không thể kết luận hiện có hay không có yêu cầu đang hoạt động.</p>
          </div>
          <div className="vin-hold-api-status">
            <div><span className="vin-hold-status-dot" /><strong>Vehicle Catalog / VIN lookup</strong><small>Chưa có API tích hợp</small></div>
            <div><span className="vin-hold-status-dot" /><strong>VIN Reservation</strong><small>Chưa có API tích hợp</small></div>
            <div><span className="vin-hold-status-dot" /><strong>Permission VIN Hold</strong><small>Chưa có permission riêng được xác nhận</small></div>
          </div>
        </aside>
      </section>

      <section className="vin-hold-conflict-note">
        <ShieldAlert aria-hidden="true" size={17} />
        <div>
          <strong>Kiểm tra xung đột phải do Backend xác nhận</strong>
          <p>Khi API được cung cấp, Frontend sẽ hiển thị kết quả tra cứu và phản hồi HTTP 409 theo contract. Hiện tại không thể xác định VIN còn khả dụng, đã bị giữ hay có xung đột; không tự khóa VIN và không tự gửi lại yêu cầu.</p>
        </div>
      </section>

      <p className="vin-hold-next-step">Quản lý khách hàng và Lead hiện có tại <Link to="/staff/sales/leads">Leads<ArrowRight aria-hidden="true" size={13} /></Link></p>
    </main>
  );
}
