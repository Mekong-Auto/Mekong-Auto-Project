import { useId, useState } from 'react';
import { Button, Modal } from '@mekong/ui';
import { formatVietnameseMoney } from '../../features/sales/lib/vietnamese-money-words';
import { SUPPLEMENTAL_PRINT_FIELDS, type ContractLegalPrintDraft, type ContractPrintDraftPatch } from '../../features/sales/lib/contract-print-draft';
import type { ContractLegalPrintData } from './ContractLegalPrintSheet';

interface PrintField {
  key: keyof ContractLegalPrintDraft;
  label: string;
  maxLength?: number;
  type?: 'date';
  numeric?: boolean;
  multiline?: boolean;
}

const FIELD_GROUPS: { title: string; fields: PrintField[] }[] = [
  {
    title: 'Bên bán và ngày lập',
    fields: [
      { key: 'signingDate', label: 'Ngày lập hợp đồng', type: 'date' },
      { key: 'signingLocation', label: 'Địa điểm ký kết', maxLength: 100 },
      { key: 'sellerName', label: 'Tên bên bán', maxLength: 100 },
      { key: 'sellerRepresentative', label: 'Đại diện bên bán', maxLength: 90 },
      { key: 'sellerAddress', label: 'Địa chỉ bên bán', maxLength: 180 },
    ],
  },
  {
    title: 'Bên mua',
    fields: [
      { key: 'buyerName', label: 'Họ tên bên mua', maxLength: 90 },
      { key: 'buyerPhone', label: 'Điện thoại bên mua', maxLength: 20 },
      { key: 'buyerEmail', label: 'Email bên mua', maxLength: 100 },
      { key: 'birthYear', label: 'Năm sinh', maxLength: 4, numeric: true },
      { key: 'identityNumber', label: 'Số CMND/CCCD', maxLength: 20 },
      { key: 'identityIssueDate', label: 'Ngày cấp', type: 'date' },
      { key: 'identityIssuePlace', label: 'Nơi cấp', maxLength: 100 },
      { key: 'permanentAddress', label: 'Hộ khẩu thường trú', maxLength: 180 },
      { key: 'companyName', label: 'Tên doanh nghiệp', maxLength: 160 },
      { key: 'companyTaxCode', label: 'Mã số thuế', maxLength: 32 },
      { key: 'companyAddress', label: 'Địa chỉ trụ sở', maxLength: 240 },
      { key: 'companyRepresentative', label: 'Đại diện doanh nghiệp', maxLength: 120 },
      { key: 'companyRepresentativeTitle', label: 'Chức vụ người đại diện', maxLength: 100 },
    ],
  },
  {
    title: 'Thông tin xe',
    fields: [
      { key: 'plateNumber', label: 'Biển số', maxLength: 20 },
      { key: 'make', label: 'Nhãn hiệu', maxLength: 42 },
      { key: 'vehicleModel', label: 'Dòng xe', maxLength: 60 },
      { key: 'vehicleVariant', label: 'Phiên bản', maxLength: 60 },
      { key: 'modelCode', label: 'Số loại', maxLength: 48 },
      { key: 'vehicleType', label: 'Loại xe', maxLength: 34 },
      { key: 'color', label: 'Màu sơn', maxLength: 30 },
      { key: 'engineNumber', label: 'Số máy', maxLength: 32 },
      { key: 'seats', label: 'Số chỗ ngồi', maxLength: 2, numeric: true },
      { key: 'manufactureYear', label: 'Năm sản xuất', maxLength: 4, numeric: true },
    ],
  },
  {
    title: 'Thanh toán và bàn giao',
    fields: [
      { key: 'paymentSchedule', label: 'Lịch thanh toán dự kiến', maxLength: 4000, multiline: true },
      { key: 'deliveryConditions', label: 'Điều kiện bàn giao', maxLength: 2000, multiline: true },
      { key: 'deliveryDate', label: 'Ngày bàn giao', type: 'date' },
      { key: 'deliveryLocation', label: 'Địa điểm bàn giao', maxLength: 160 },
      { key: 'deliveryRecipient', label: 'Người nhận xe', maxLength: 120 },
      { key: 'deliveryItems', label: 'Hồ sơ và vật dụng bàn giao', maxLength: 1000, multiline: true },
      { key: 'numberOfCopies', label: 'Số bản hợp đồng', maxLength: 4 },
    ],
  },
];

const INPUT_CLASS = 'mt-1 block w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:outline-brand-500';

export function ContractLegalPrintDialog({ defaults, loadingCustomer, usingCrmAddress, canEditSupplement, saving, saveError, onClose, onSave }: {
  defaults: ContractLegalPrintData;
  loadingCustomer: boolean;
  usingCrmAddress: boolean;
  canEditSupplement: boolean;
  saving: boolean;
  saveError?: string;
  onClose: () => void;
  onSave: (edits: ContractPrintDraftPatch) => void;
}) {
  const formId = useId();
  const [edits, setEdits] = useState<ContractPrintDraftPatch>({});
  const draft = { ...defaults, ...edits };

  return (
    <Modal
      open
      title="Chỉnh dữ liệu bản in"
      width="lg"
      onClose={() => { if (!saving) onClose(); }}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Quay lại</Button>
          <Button type="submit" form={formId} disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu dữ liệu in'}</Button>
        </>
      )}
    >
      <form id={formId} className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        if (!saving) onSave(edits);
      }}>
        <p>{canEditSupplement
          ? 'Thông tin bổ sung được lưu vào hợp đồng. Các chỉnh sửa riêng trên bản in được lưu trong phiên trình duyệt.'
          : 'Thông tin bổ sung chỉ chỉnh được khi hợp đồng còn là nháp hoặc cần chỉnh sửa.'}</p>
        {saveError && <p role="alert" className="text-red-800">{saveError}</p>}
        {loadingCustomer && <p role="status">Đang lấy thông tin bên mua từ hồ sơ khách hàng…</p>}

        {FIELD_GROUPS.map(({ title, fields }) => (
          <fieldset key={title} disabled={saving} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
            <legend className="px-1 font-bold text-ink">{title}</legend>
            {fields.map(({ key, label, maxLength, type, numeric, multiline }) => (
              <div key={key}>
                <label className="block font-medium">
                  {label}
                  {multiline ? <textarea className={INPUT_CLASS} rows={3} maxLength={maxLength} value={draft[key]}
                    readOnly={!canEditSupplement} onChange={(event) => setEdits((current) => ({ ...current, [key]: event.target.value }))} /> : <input
                    className={INPUT_CLASS}
                    type={type ?? 'text'}
                    maxLength={maxLength}
                    max={type === 'date' ? '9999-12-31' : undefined}
                    inputMode={numeric ? 'numeric' : undefined}
                    pattern={numeric ? `[0-9]{${key === 'seats' ? '1,2' : '4'}}` : undefined}
                    value={draft[key]}
                    readOnly={!canEditSupplement && SUPPLEMENTAL_PRINT_FIELDS.some((field) => field === key)}
                    onChange={(event) => {
                      const value = event.target.value;
                      setEdits((current) => ({ ...current, [key]: value }));
                    }}
                  />}
                </label>
                {key === 'permanentAddress' && usingCrmAddress && edits.permanentAddress === undefined && (
                  <p className="mt-1 text-xs">Địa chỉ lấy từ hồ sơ CRM. Vui lòng đối chiếu với thông tin thường trú.</p>
                )}
              </div>
            ))}
          </fieldset>
        ))}

        <label className="block font-medium">
          Chi tiết phụ kiện để in
          <textarea
            className={INPUT_CLASS}
            rows={3}
            value={draft.accessoryDetails}
            onChange={(event) => setEdits({ ...edits, accessoryDetails: event.target.value })}
          />
        </label>

        <dl className="grid gap-3 rounded-xl border border-line bg-mist p-3 sm:grid-cols-3">
          <div><dt>VIN</dt><dd className="break-all font-semibold text-ink">{draft.vin || '............'}</dd></div>
          <div><dt>Giá hợp đồng</dt><dd className="font-semibold text-ink">{formatVietnameseMoney(draft.totalPrice) ?? '............'}</dd></div>
          <div><dt>Phương thức thanh toán</dt><dd className="font-semibold text-ink">{draft.paymentMethod || '............'}</dd></div>
        </dl>
      </form>
    </Modal>
  );
}
