export interface HandoverCheckRow {
  id: string;
  name: string;
  code?: string;
  quantity?: number;
  checked?: boolean;
}

const tableClass = 'w-full border-collapse text-left text-ink';
const cellClass = 'border border-line px-2.5 py-1.5 align-top';
const headClass = `${cellClass} bg-slate-50 font-semibold`;

export function HandoverCheckTable({ label, rows, empty, quantities, onToggle }: {
  label: string;
  rows: HandoverCheckRow[];
  empty: string;
  quantities?: boolean;
  onToggle?: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table aria-label={label} className={tableClass}>
        <thead><tr>
          <th scope="col" className={headClass}>STT</th>
          <th scope="col" className={headClass}>Hạng mục</th>
          {quantities && <th scope="col" className={`${headClass} whitespace-nowrap`}>Số lượng</th>}
          <th scope="col" className={`${headClass} whitespace-nowrap`}>Xác nhận</th>
        </tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id}>
              <td className={cellClass}>{index + 1}</td>
              <th scope="row" className={`${cellClass} font-normal`}>
                {row.name}
                {row.code && <span className="block text-muted">{row.code}</span>}
              </th>
              {quantities && <td className={cellClass}>{row.quantity}</td>}
              <td className={`${cellClass} text-center`}>
                {onToggle ? (
                  <input type="checkbox" aria-label={row.code ? `${row.name} · ${row.code}` : row.name}
                    className="size-4 accent-brand-700" checked={Boolean(row.checked)}
                    onChange={(event) => onToggle(row.id, event.target.checked)} />
                ) : (
                  <span aria-label={row.checked ? 'Đã xác nhận' : 'Chưa xác nhận'}>{row.checked ? '✓' : '□'}</span>
                )}
              </td>
            </tr>
          ))}
          {!rows.length && <tr><td className={`${cellClass} text-muted`} colSpan={quantities ? 4 : 3}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function HandoverDocumentsTable({ names, documents, onToggle }: {
  names: string[];
  documents: Record<string, { original?: boolean; copy?: boolean }>;
  onToggle?: (name: string, kind: 'original' | 'copy', checked: boolean) => void;
}) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table aria-label="Bộ hồ sơ xe" className={tableClass}>
        <thead><tr>
          <th scope="col" className={headClass}>STT</th>
          <th scope="col" className={headClass}>Giấy tờ</th>
          <th scope="col" className={`${headClass} whitespace-nowrap`}>Bản chính</th>
          <th scope="col" className={`${headClass} whitespace-nowrap`}>Bản sao</th>
        </tr></thead>
        <tbody>
          {names.map((name, index) => (
            <tr key={name}>
              <td className={cellClass}>{index + 1}</td>
              <th scope="row" className={`${cellClass} font-normal`}>{name}</th>
              {([['original', 'Bản chính'], ['copy', 'Bản sao']] as const).map(([kind, label]) => (
                <td key={kind} className={`${cellClass} text-center`}>
                  {onToggle ? (
                    <input type="checkbox" aria-label={`${name} · ${label}`}
                      className="size-4 accent-brand-700" checked={Boolean(documents[name]?.[kind])}
                      onChange={(event) => onToggle(name, kind, event.target.checked)} />
                  ) : (documents[name]?.[kind] ? '✓' : '□')}
                </td>
              ))}
            </tr>
          ))}
          {!names.length && <tr><td colSpan={4} className={`${cellClass} text-muted`}>Chưa chọn nhóm hồ sơ xe.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function HandoverVehicleTable({ fields }: { fields: [string, string | undefined][] }) {
  return (
    <table aria-label="Thông tin xe bàn giao" className={tableClass}>
      <tbody>
        {fields.map(([label, value]) => (
          <tr key={label}>
            <th scope="row" className={`${headClass} w-[35%]`}>{label}</th>
            <td className={`${cellClass} break-words`}>{value || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function handoverTextRows(value: string): HandoverCheckRow[] {
  return value.split(/\r?\n/).map((name, index) => ({ id: String(index), name: name.trim() }))
    .filter((row) => row.name);
}

export function HandoverSignatures() {
  return (
    <>
      <p>Hai bên xác nhận đã kiểm tra xe và giao nhận các hạng mục trên biên bản. Biên bản lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản.</p>
      <footer className="handover-print-grid grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg border border-line p-3 print:border-0 print:p-0">
          <strong>ĐẠI DIỆN BÊN GIAO</strong><p>Ký và ghi rõ họ tên</p>
        </div>
        <div className="rounded-lg border border-line p-3 print:border-0 print:p-0">
          <strong>ĐẠI DIỆN BÊN NHẬN</strong><p>Ký và ghi rõ họ tên</p>
        </div>
      </footer>
    </>
  );
}
