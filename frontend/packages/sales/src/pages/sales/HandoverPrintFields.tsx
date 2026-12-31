import { HANDOVER_DOCUMENT_GROUPS, type HandoverPrintDraft } from './HandoverLegalPrintSheet';

export function HandoverPrintFields({ value, onChange }: {
  value: HandoverPrintDraft;
  onChange: (value: HandoverPrintDraft) => void;
}) {
  const inputClass = 'mt-1 block w-full rounded-lg border border-line bg-white px-2.5 py-2 text-xs text-ink';
  return (
    <fieldset className="space-y-3 rounded-xl border border-line p-3">
      <legend className="px-1 font-extrabold text-ink">Thông tin bổ sung cho bản in</legend>
      <p className="text-muted">Thông tin được giữ trong phiên trình duyệt này để in biên bản.</p>
      <div className="grid gap-3 sm:grid-cols-2">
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
        <label className="font-semibold text-ink">Nhóm hồ sơ xe
          <select className={inputClass} value={value.registrationStatus}
            onChange={(event) => onChange({ ...value, registrationStatus: event.target.value as HandoverPrintDraft['registrationStatus'] })}>
            <option value="">Chọn tình trạng đăng ký</option>
            <option value="UNREGISTERED">Chưa đăng ký</option>
            <option value="REGISTERED">Đã đăng ký</option>
          </select>
        </label>
      </div>
      {value.registrationStatus && (
        <ul className="space-y-1.5">
          {HANDOVER_DOCUMENT_GROUPS[value.registrationStatus].map((name) => (
            <li key={name} className="flex flex-wrap items-center justify-between gap-2">
              <span>{name}</span>
              <div className="flex gap-3">
                {([['original', 'Bản chính'], ['copy', 'Bản sao']] as const).map(([kind, label]) => (
                  <label key={kind} className="flex items-center gap-1.5">
                    <input type="checkbox" aria-label={`${name} · ${label}`} checked={Boolean(value.documents[name]?.[kind])}
                      onChange={(event) => onChange({ ...value, documents: {
                        ...value.documents, [name]: { ...value.documents[name], [kind]: event.target.checked },
                      } })} />
                    {label}
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {([
        ['standardEquipment', 'Trang bị tiêu chuẩn'],
        ['promotionGifts', 'Quà tặng khuyến mãi'],
        ['notes', 'Ghi chú tình trạng xe'],
      ] as const).map(([field, label]) => (
        <label key={field} className="block font-semibold text-ink">{label}
          <textarea className={inputClass} rows={2} maxLength={600} value={value[field]}
            onChange={(event) => onChange({ ...value, [field]: event.target.value })} />
        </label>
      ))}
    </fieldset>
  );
}
