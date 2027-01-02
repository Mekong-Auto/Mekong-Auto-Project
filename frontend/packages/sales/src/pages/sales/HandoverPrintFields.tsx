import type { ReactNode } from 'react';
import {
  HANDOVER_DOCUMENT_GROUPS,
  handoverTextRows,
  type HandoverPrintDraft,
} from '../../features/sales/lib/handover-print-draft';
import { HandoverCheckTable, HandoverDocumentsTable } from './HandoverRecordTables';

export function HandoverPrintFields({ value, onChange, accessories }: {
  value: HandoverPrintDraft;
  onChange?: (value: HandoverPrintDraft) => void;
  accessories: ReactNode;
}) {
  const inputClass = 'mt-1 block w-full rounded-lg border border-line bg-white px-2.5 py-2 text-xs text-ink';
  const sectionTitle = 'text-xs font-extrabold text-ink';
  return (
    <div className="space-y-4">
      {onChange && (
        <fieldset className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
          <legend className="px-1 font-extrabold text-ink">Bổ sung thông tin bản in</legend>
          <p className="text-muted sm:col-span-2">Thông tin bổ sung được giữ trong phiên trình duyệt này.</p>
          {([
            ['deliveryLocation', 'Địa điểm giao xe'],
            ['fuelLevel', 'Mức nhiên liệu'],
            ['engineNumber', 'Số máy'],
            ['manufactureYear', 'Năm sản xuất'],
            ['plateNumber', 'Biển số'],
          ] as const).map(([field, label]) => (
            <label key={field} className="font-semibold text-ink">{label}
              <input className={inputClass} maxLength={160} value={value[field]}
                onChange={(event) => onChange({ ...value, [field]: event.target.value })} />
            </label>
          ))}
        </fieldset>
      )}
      {onChange ? (
        <label className="block font-semibold text-ink">Ghi chú tình trạng xe
          <textarea className={inputClass} rows={2} maxLength={600} value={value.notes}
            onChange={(event) => onChange({ ...value, notes: event.target.value })} />
        </label>
      ) : value.notes && <p className="whitespace-pre-wrap"><strong>Ghi chú tình trạng xe</strong> {value.notes}</p>}
      <section className="space-y-2">
        <h3 className={sectionTitle}>3. Trang bị theo xe và phụ kiện lắp thêm</h3>
        {onChange && <label className="block font-semibold text-ink">Trang bị tiêu chuẩn
          <textarea className={inputClass} rows={2} maxLength={600} placeholder="Mỗi trang bị một dòng"
            value={value.standardEquipment} onChange={(event) => onChange({ ...value, standardEquipment: event.target.value })} />
        </label>}
        <HandoverCheckTable label="Trang bị tiêu chuẩn" rows={handoverTextRows(value.standardEquipment)}
          empty="Không có trang bị tiêu chuẩn được ghi nhận." />
        <h4 className="font-semibold text-ink">Phụ kiện bàn giao</h4>
        {accessories}
      </section>
      <section className="space-y-2">
        <h3 className={sectionTitle}>4. Bộ hồ sơ xe</h3>
        {onChange ? (
          <label className="block max-w-xs font-semibold text-ink">Nhóm hồ sơ xe
            <select className={inputClass} value={value.registrationStatus}
              onChange={(event) => onChange({ ...value, registrationStatus: event.target.value as HandoverPrintDraft['registrationStatus'] })}>
              <option value="">Chọn tình trạng đăng ký</option>
              <option value="UNREGISTERED">Chưa đăng ký</option>
              <option value="REGISTERED">Đã đăng ký</option>
            </select>
          </label>
        ) : value.registrationStatus && <p>{value.registrationStatus === 'REGISTERED' ? 'Xe đã đăng ký' : 'Xe chưa đăng ký'}</p>}
        <HandoverDocumentsTable
          names={value.registrationStatus ? HANDOVER_DOCUMENT_GROUPS[value.registrationStatus] : []}
          documents={value.documents}
          onToggle={onChange ? (name, kind, checked) => onChange({ ...value, documents: {
            ...value.documents, [name]: { ...value.documents[name], [kind]: checked },
          } }) : undefined}
        />
      </section>
      <section className="space-y-2">
        <h3 className={sectionTitle}>5. Quà tặng khuyến mãi</h3>
        {onChange && <textarea aria-label="Quà tặng khuyến mãi" className={inputClass} rows={2} maxLength={600}
          placeholder="Mỗi quà tặng một dòng" value={value.promotionGifts}
          onChange={(event) => onChange({ ...value, promotionGifts: event.target.value })} />}
        <HandoverCheckTable label="Quà tặng khuyến mãi" rows={handoverTextRows(value.promotionGifts)} empty="Không có quà tặng khuyến mãi." />
      </section>
    </div>
  );
}
