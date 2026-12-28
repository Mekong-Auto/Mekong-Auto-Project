import { useId, useState } from 'react';
import { Button, Modal } from '@mekong/ui';
import { formatVietnameseMoney } from '../../features/sales/lib/vietnamese-money-words';
import type { ContractLegalPrintDraft, ContractPrintDraftPatch } from '../../features/sales/lib/contract-print-draft';
import type { ContractLegalPrintData } from './ContractLegalPrintSheet';

interface PrintField {
  key: keyof ContractLegalPrintDraft;
  label: string;
  maxLength?: number;
  type?: 'date';
  numeric?: boolean;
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
];

const INPUT_CLASS = 'mt-1 block w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:outline-brand-500';

export function ContractLegalPrintDialog({ defaults, loadingCustomer, usingCrmAddress, onClose, onSave }: {
  defaults: ContractLegalPrintData;
  loadingCustomer: boolean;
  usingCrmAddress: boolean;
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
      onClose={onClose}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Quay lại</Button>
          <Button type="submit" form={formId}>Lưu dữ liệu in</Button>
        </>
      )}
    >
      <form id={formId} className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        onSave(edits);
      }}>
        <p>Kiểm tra thông tin trước khi in. Nội dung chỉnh sửa được lưu tạm trong phiên trình duyệt.</p>
        {loadingCustomer && <p role="status">Đang lấy thông tin bên mua từ hồ sơ khách hàng…</p>}

        {FIELD_GROUPS.map(({ title, fields }) => (
          <fieldset key={title} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
            <legend className="px-1 font-bold text-ink">{title}</legend>
            {fields.map(({ key, label, maxLength, type, numeric }) => (
              <div key={key}>
                <label className="block font-medium">
                  {label}
                  <input
                    className={INPUT_CLASS}
                    type={type ?? 'text'}
                    maxLength={maxLength}
                    max={type === 'date' ? '9999-12-31' : undefined}
                    inputMode={numeric ? 'numeric' : undefined}
                    pattern={numeric ? `[0-9]{${key === 'seats' ? '1,2' : '4'}}` : undefined}
                    value={draft[key]}
                    onChange={(event) => {
                      const value = event.target.value;
                      setEdits((current) => ({ ...current, [key]: value }));
                    }}
                  />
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
