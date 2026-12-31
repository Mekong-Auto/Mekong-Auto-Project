import { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Cell, Sheet } from './report';
import { display } from './sheets';
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd');
function sortValue(v: Cell) {
  if (typeof v === 'string' && /^\d\d\/\d\d\/\d{4}/.test(v))
    return v.slice(0, 10).split('/').reverse().join('') + v.slice(10);
  return v;
}
const collator = new Intl.Collator('vi', { numeric: true });
export function Table({ sheet, initial = '' }: { sheet: Sheet; initial?: string }) {
  const { title, columns, rows, filter } = sheet;
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState(initial),
    [page, setPage] = useState(0);
  const [sort, setSort] = useState({ col: -1, dir: 1 });
  const list = useMemo(() => {
    const q = fold(query.trim());
    const result = rows.filter(
      (row) =>
        (!category || filter === undefined || row[filter] === category) &&
        (!q || fold(row.join(' ')).includes(q)),
    );
    if (sort.col >= 0)
      result.sort((a, b) => {
        const x = sortValue(a[sort.col]),
          y = sortValue(b[sort.col]);
        if (x == null || y == null) return Number(x == null) - Number(y == null);
        return (
          sort.dir *
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : collator.compare(String(x), String(y)))
        );
      });
    return result;
  }, [query, category, rows, filter, sort]);
  const max = Math.max(0, Math.ceil(list.length / 10) - 1),
    current = Math.min(max, page);
  return (
    <section className="pd-panel">
      <div className="pd-head">
        <h2>{title}</h2>
        <div className="pd-tools">
          <label className="pd-search">
            <Search size={15} />
            <input
              aria-label={'Tìm trong ' + title}
              placeholder="Tìm nhanh…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          {filter !== undefined && (
            <select
              aria-label={'Lọc ' + title}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Tất cả</option>
              {[...new Set(rows.map((r) => String(r[filter])))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="pd-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((name, i) => (
                <th
                  key={name}
                  aria-sort={
                    sort.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    onClick={() => {
                      setPage(0);
                      setSort({ col: i, dir: sort.col === i ? -sort.dir : 1 });
                    }}
                  >
                    {name} {sort.col === i ? sort.dir === 1 ? '↑' : '↓' : <ArrowUpDown size={12} />}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(current * 10, current * 10 + 10).map((row, k) => (
              <tr key={k}>
                {row.map((v, i) => (
                  <td key={i} className={typeof v === 'number' ? 'pd-num' : ''}>
                    <span
                      className={
                        ['Cao', 'Hết khả dụng', 'Lỗ', 'Quá hạn'].includes(String(v))
                          ? 'pd-red'
                          : ['Dưới ngưỡng', 'Lưu ý', 'Nháp'].includes(String(v))
                            ? 'pd-amber'
                            : ['Đủ hàng', 'Có lãi', 'Đã nhận đủ'].includes(String(v))
                              ? 'pd-green'
                              : ''
                      }
                    >
                      {display(v)}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p className="pd-empty">
          {rows.length ? 'Không tìm thấy dòng phù hợp.' : 'Không có dữ liệu trong phạm vi này.'}
        </p>
      )}
      <div className="pd-head pd-foot">
        <span>{list.length.toLocaleString('vi-VN')} dòng</span>
        <div className="pd-tools">
          <button aria-label="Trang trước" disabled={!current} onClick={() => setPage(current - 1)}>
            <ChevronLeft size={15} />
          </button>
          {current + 1} / {max + 1}
          <button
            aria-label="Trang sau"
            disabled={current === max}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
}
