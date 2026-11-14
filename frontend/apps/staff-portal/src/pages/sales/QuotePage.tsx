import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  Check,
  FileText,
  Info,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  getDemoQuotationTotal,
  quotationDemoAccessories,
  quotationDemoRecords,
  quotationDemoVehicles,
  type DemoQuotationPriceBreakdown,
  type DemoQuotationRecord,
  type QuotationApprovalStatus,
} from '../../features/sales/mocks/quotation-demo';
import { useSalesDemoCrmStore } from '../../features/sales/mocks/sales-demo-store';
import './quotation-page.css';

const statusLabels: Record<QuotationApprovalStatus, string> = {
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

const statusFilters: Array<'ALL' | QuotationApprovalStatus> = [
  'ALL',
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
];

function formatMoney(amount: number) {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

function getStatusTone(status: QuotationApprovalStatus) {
  return {
    DRAFT: 'draft',
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
  }[status];
}

export function QuotePage() {
  const { leads, customers } = useSalesDemoCrmStore();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QuotationApprovalStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const linkedLeads = leads.filter((lead) => (
    lead.customerId && customers.some((customer) => customer.id === lead.customerId)
  ));
  const normalizedQuery = query.trim().toLocaleLowerCase('vi');
  const filteredQuotes = useMemo(() => quotationDemoRecords.filter((quote) => {
    const matchesText = !normalizedQuery
      || `${quote.id} ${quote.leadId} ${quote.model} ${quote.variant}`.toLocaleLowerCase('vi').includes(normalizedQuery);
    return matchesText && (statusFilter === 'ALL' || quote.status === statusFilter);
  }), [normalizedQuery, statusFilter]);
  const selectedQuote = quotationDemoRecords.find((quote) => quote.id === selectedId) ?? null;
  const totalDemoValue = quotationDemoRecords.reduce(
    (total, quote) => total + getDemoQuotationTotal(quote.price),
    0,
  );
  const draftCount = quotationDemoRecords.filter((quote) => quote.status === 'DRAFT').length;

  return (
    <main className="quotation-page">
      <header className="quotation-heading">
        <div>
          <p className="quotation-eyebrow">SALES / QUOTATION</p>
          <h1>Báo giá</h1>
          <p>Chi tiết cấu hình xe và các khoản chi phí dự kiến cho khách hàng.</p>
        </div>
        <div className="quotation-heading__actions">
          <span className="quotation-demo-badge">DỮ LIỆU DEMO</span>
          <button className="quotation-primary" onClick={() => setIsComposerOpen(true)} type="button">
            <Plus aria-hidden="true" size={16} />Xem trước báo giá demo
          </button>
        </div>
      </header>

      <section className="quotation-notice" role="status">
        <AlertTriangle aria-hidden="true" size={18} />
        <div>
          <strong>Chưa có Vehicle Catalog, cấu hình giá hoặc Quotation API</strong>
          <p>Mọi hồ sơ và mức giá trên trang này là dữ liệu DEMO, không phải giá bán, biểu phí hay báo giá thật. Bản xem trước không được lưu hoặc gửi đến khách hàng.</p>
        </div>
      </section>

      <section aria-label="Tổng quan báo giá demo" className="quotation-metrics">
        <Metric icon={FileText} label="Bản ghi demo" value={String(quotationDemoRecords.length)} detail="Không phải hồ sơ Backend" />
        <Metric icon={Calculator} label="Giá trị mẫu" value={formatMoney(totalDemoValue)} detail="Chỉ để trình diễn UI" />
        <Metric icon={ShieldCheck} label="Bản nháp demo" value={String(draftCount)} detail="Không có trạng thái duyệt giả" />
      </section>

      <div className={`quotation-workspace${selectedQuote ? ' has-detail' : ''}`}>
        <section className="quotation-list-panel" aria-label="Danh sách báo giá demo">
          <header className="quotation-panel-heading">
            <div><h2>Báo giá mẫu</h2><span>{filteredQuotes.length} / {quotationDemoRecords.length} bản ghi DEMO</span></div>
          </header>
          <div className="quotation-toolbar">
            <label className="quotation-search">
              <Search aria-hidden="true" size={16} />
              <input aria-label="Tìm báo giá demo" onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã, Lead hoặc mẫu xe..." value={query} />
            </label>
            <label className="quotation-filter">
              <span>Trạng thái</span>
              <select aria-label="Lọc trạng thái báo giá" onChange={(event) => setStatusFilter(event.target.value as 'ALL' | QuotationApprovalStatus)} value={statusFilter}>
                {statusFilters.map((status) => <option key={status} value={status}>{status === 'ALL' ? 'Tất cả' : `${statusLabels[status]} · ${status}`}</option>)}
              </select>
            </label>
          </div>
          <div className="quotation-table-wrap">
            <table className="quotation-table">
              <thead><tr><th>Mã demo</th><th>Lead liên quan</th><th>Mẫu xe</th><th>Tổng demo</th><th>Approval</th></tr></thead>
              <tbody>
                {filteredQuotes.map((quote) => (
                  <tr className={quote.id === selectedId ? 'is-selected' : ''} key={quote.id}>
                    <td><button className="quotation-id" onClick={() => setSelectedId((current) => current === quote.id ? null : quote.id)} type="button">{quote.id}</button></td>
                    <td>{quote.leadId}</td>
                    <td>{quote.model}<small>{quote.variant} · {quote.color}</small></td>
                    <td className="quotation-amount">{formatMoney(getDemoQuotationTotal(quote.price))}</td>
                    <td><span className={`quotation-status is-${getStatusTone(quote.status)}`}>{statusLabels[quote.status]} · DEMO</span></td>
                  </tr>
                ))}
                {!filteredQuotes.length && <tr><td className="quotation-empty" colSpan={5}>
                  <Search aria-hidden="true" size={22} />
                  <strong>Không tìm thấy báo giá demo</strong>
                  <span>Thử đổi từ khóa hoặc trạng thái lọc.</span>
                </td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="quotation-list-footer">
            <Info aria-hidden="true" size={14} />Chỉ có thể xem và lọc dữ liệu demo trên trang này.
          </footer>
        </section>

        {selectedQuote && (
          <QuotationDetail
            customers={customers}
            leads={leads}
            onClose={() => setSelectedId(null)}
            quote={selectedQuote}
          />
        )}
      </div>

      {!linkedLeads.length && (
        <p className="quotation-data-note" role="note">
          Không tìm thấy Lead demo đã liên kết Customer để tạo bản xem trước. <Link to="/staff/sales/leads">Kiểm tra Leads</Link>
        </p>
      )}

      {isComposerOpen && (
        <QuotationComposer
          customers={customers}
          leads={linkedLeads}
          onClose={() => setIsComposerOpen(false)}
        />
      )}
    </main>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof FileText;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="quotation-metric">
      <span><Icon aria-hidden="true" size={19} /></span>
      <div><small>{label}</small><strong>{value}</strong><em>{detail}</em></div>
    </article>
  );
}

function QuotationDetail({
  quote,
  leads,
  customers,
  onClose,
}: {
  quote: DemoQuotationRecord;
  leads: ReturnType<typeof useSalesDemoCrmStore>['leads'];
  customers: ReturnType<typeof useSalesDemoCrmStore>['customers'];
  onClose: () => void;
}) {
  const lead = leads.find((item) => item.id === quote.leadId);
  const customer = customers.find((item) => item.id === lead?.customerId);
  const total = getDemoQuotationTotal(quote.price);

  return (
    <aside aria-label="Chi tiết báo giá demo" className="quotation-detail">
      <header>
        <div><span className="quotation-demo-badge">DEMO</span><h2>{quote.id}</h2></div>
        <button aria-label="Đóng chi tiết" onClick={onClose} type="button"><X size={17} /></button>
      </header>
      <p className="quotation-detail__notice">Bản ghi minh họa, không phải báo giá có hiệu lực.</p>
      <dl className="quotation-detail__meta">
        <div><dt>Lead</dt><dd>{quote.leadId}</dd></div>
        <div><dt>Customer liên kết</dt><dd>{customer ? `Customer demo · ${customer.id}` : 'Chưa có liên kết'}</dd></div>
        <div><dt>Người phụ trách</dt><dd>{lead ? `Nhân viên demo · ${lead.id}` : '—'}</dd></div>
        <div><dt>Ngày tạo demo</dt><dd>{quote.createdAt}</dd></div>
        <div><dt>Approval SQL</dt><dd>{quote.status}</dd></div>
      </dl>
      <div className="quotation-detail__vehicle"><strong>{quote.model}</strong><span>{quote.variant} · {quote.color}</span></div>
      <section className="quotation-breakdown">
        <h3>Cấu phần giá · DEMO</h3>
        <PriceLine label="Giá xe mẫu" value={quote.price.basePrice} />
        <PriceLine label="Phụ kiện mẫu" value={quote.price.accessories} />
        <PriceLine label="Bảo hiểm ước tính demo" value={quote.price.insuranceEstimate} />
        <PriceLine label="Phí đăng ký ước tính demo" value={quote.price.registrationFeeEstimate} />
        <PriceLine label="Chiết khấu" value={quote.price.discountAmount} />
        <div className="quotation-breakdown__total"><span>Tổng tạm tính demo</span><strong>{formatMoney(total)}</strong></div>
      </section>
      <p className="quotation-detail__footnote">Phụ kiện và cách tính tổng là minh họa Frontend; API/contract hiện có chưa xác nhận cấu hình phụ kiện hoặc công thức phí.</p>
      <Link className="quotation-detail__link" to="/staff/sales/contracts">Mở danh sách hợp đồng <ArrowUpRight size={14} /></Link>
    </aside>
  );
}

function PriceLine({ label, value }: { label: string; value: number }) {
  return <div className="quotation-price-line"><span>{label}</span><strong>{formatMoney(value)}</strong></div>;
}

function QuotationComposer({
  leads,
  customers,
  onClose,
}: {
  leads: ReturnType<typeof useSalesDemoCrmStore>['leads'];
  customers: ReturnType<typeof useSalesDemoCrmStore>['customers'];
  onClose: () => void;
}) {
  const [leadId, setLeadId] = useState(leads[0]?.id ?? '');
  const [modelId, setModelId] = useState(quotationDemoVehicles[0]?.id ?? '');
  const [variantId, setVariantId] = useState(quotationDemoVehicles[0]?.variants[0]?.id ?? '');
  const [color, setColor] = useState(quotationDemoVehicles[0]?.variants[0]?.colors[0] ?? '');
  const [selectedAccessories, setSelectedAccessories] = useState<string[]>([]);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [error, setError] = useState('');
  const model = quotationDemoVehicles.find((item) => item.id === modelId);
  const variant = model?.variants.find((item) => item.id === variantId);
  const lead = leads.find((item) => item.id === leadId);
  const customer = customers.find((item) => item.id === lead?.customerId);
  const accessoryTotal = quotationDemoAccessories
    .filter((accessory) => selectedAccessories.includes(accessory.id))
    .reduce((sum, accessory) => sum + accessory.price, 0);
  const price: DemoQuotationPriceBreakdown = {
    basePrice: variant?.basePrice ?? 0,
    accessories: accessoryTotal,
    insuranceEstimate: variant?.insuranceEstimate ?? 0,
    registrationFeeEstimate: variant?.registrationFeeEstimate ?? 0,
    discountAmount: 0,
  };
  const total = getDemoQuotationTotal(price);

  const selectModel = (nextModelId: string) => {
    const nextModel = quotationDemoVehicles.find((item) => item.id === nextModelId);
    const nextVariant = nextModel?.variants[0];
    setModelId(nextModelId);
    setVariantId(nextVariant?.id ?? '');
    setColor(nextVariant?.colors[0] ?? '');
    setPreviewVisible(false);
  };

  const selectVariant = (nextVariantId: string) => {
    const nextVariant = model?.variants.find((item) => item.id === nextVariantId);
    setVariantId(nextVariantId);
    setColor(nextVariant?.colors[0] ?? '');
    setPreviewVisible(false);
  };

  const showPreview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!lead || !customer || !variant || !color) {
      setError('Chọn Lead đã liên kết Customer, phiên bản và màu xe demo.');
      return;
    }
    setError('');
    setPreviewVisible(true);
  };

  return (
    <div className="quotation-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="quotation-composer-title" aria-modal="true" className="quotation-composer" role="dialog">
        <header className="quotation-composer__heading">
          <div><span className="quotation-demo-badge">DỮ LIỆU DEMO</span><h2 id="quotation-composer-title">Cấu hình bản xem trước</h2></div>
          <button aria-label="Đóng bản xem trước" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <p className="quotation-composer__notice"><Info size={15} />Không tạo/lưu báo giá, không gửi khách hàng và không tạo hợp đồng.</p>
        <form className="quotation-composer__body" onSubmit={showPreview}>
          <div className="quotation-composer__fields">
            <label>Lead demo
              <select onChange={(event) => { setLeadId(event.target.value); setPreviewVisible(false); }} required value={leadId}>
                {!leads.length && <option value="">Không có Lead demo liên kết</option>}
                {leads.map((item) => <option key={item.id} value={item.id}>{item.customerName} · {item.id}</option>)}
              </select>
            </label>
            <label>Customer liên kết
              <input readOnly value={customer ? `Customer demo · ${customer.id}` : 'Lead chưa liên kết Customer'} />
            </label>
            <label>Mẫu xe demo
              <select onChange={(event) => selectModel(event.target.value)} value={modelId}>
                {quotationDemoVehicles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Phiên bản demo
              <select onChange={(event) => selectVariant(event.target.value)} value={variantId}>
                {model?.variants.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Màu ngoại thất demo
              <select onChange={(event) => { setColor(event.target.value); setPreviewVisible(false); }} value={color}>
                {variant?.colors.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>Chiết khấu
              <input disabled placeholder="Chờ cấu hình hạn mức và permission" value="" />
            </label>
            <p className="quotation-composer__help">Chưa có policy/hạn mức chiết khấu; không thể nhập hoặc tự phê duyệt.</p>
            <fieldset className="quotation-accessories">
              <legend>Phụ kiện · cấu hình demo</legend>
              {quotationDemoAccessories.map((accessory) => (
                <label key={accessory.id}>
                  <input
                    checked={selectedAccessories.includes(accessory.id)}
                    onChange={() => {
                      setSelectedAccessories((current) => current.includes(accessory.id)
                        ? current.filter((id) => id !== accessory.id)
                        : [...current, accessory.id]);
                      setPreviewVisible(false);
                    }}
                    type="checkbox"
                  />
                  <span>{accessory.name}<small>{formatMoney(accessory.price)}</small></span>
                </label>
              ))}
            </fieldset>
            {error && <p className="quotation-form-error" role="alert">{error}</p>}
            {previewVisible && <p className="quotation-preview-state" role="status"><Check size={15} />Bản xem trước DEMO đã cập nhật; chưa lưu hoặc gửi đi.</p>}
          </div>
          <aside className="quotation-composer__summary">
            <h3>Tạm tính · DEMO</h3>
            <PriceLine label="Giá xe mẫu" value={price.basePrice} />
            <PriceLine label="Phụ kiện" value={price.accessories} />
            <PriceLine label="Bảo hiểm ước tính" value={price.insuranceEstimate} />
            <PriceLine label="Đăng ký ước tính" value={price.registrationFeeEstimate} />
            <PriceLine label="Chiết khấu" value={price.discountAmount} />
            <div className="quotation-breakdown__total"><span>Tổng demo</span><strong>{formatMoney(total)}</strong></div>
            <p>Các giá trị và cấu hình trên không phải chính sách chính thức.</p>
          </aside>
          <footer className="quotation-composer__actions">
            <button className="quotation-secondary" onClick={onClose} type="button">Đóng</button>
            <button className="quotation-primary" disabled={!leads.length || !variant || !customer} type="submit">Cập nhật xem trước demo</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
