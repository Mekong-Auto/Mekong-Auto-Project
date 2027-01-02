import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from './primitives';
import { DropdownSelect } from './dropdown-select';

export const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

type UseClientPaginationOptions = {
  resetKey?: string | number | boolean;
  initialPageSize?: PageSize;
};

export function useClientPagination<T>(items: T[], options: UseClientPaginationOptions = {}) {
  const { resetKey = '', initialPageSize = 20 } = options;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState<PageSize>(initialPageSize);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const startIndex = total === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, total);
  const pageItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex],
  );

  const setPageSize = (next: PageSize) => {
    setPageSizeState(next);
    setPage(1);
  };

  return {
    page: safePage,
    pageSize,
    setPage,
    setPageSize,
    total,
    totalPages,
    startIndex,
    endIndex,
    pageItems,
  };
}

type PaginationBarProps = {
  page: number;
  pageSize: PageSize;
  total: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: PageSize) => void;
  itemLabel?: string;
  /** Gọn cho cột hẹp: nút chuyển trang chỉ còn icon, không xuống dòng. */
  compact?: boolean;
};

export function PaginationBar({
  page,
  pageSize,
  total,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'mục',
  compact = false,
}: PaginationBarProps) {
  if (total === 0) return null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = startIndex + 1;
  const to = endIndex;

  if (compact) {
    const navClass =
      'flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink/25 hover:bg-mist/50 disabled:pointer-events-none disabled:opacity-40';
    return (
      <div className="flex flex-col gap-2 border-t border-line px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
            Số dòng
            <DropdownSelect
              aria-label="Số dòng mỗi trang"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value) as PageSize)}
              className="h-8 rounded-lg border border-line bg-white px-2 text-ink"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </DropdownSelect>
          </label>
          <span className="text-[11.5px] text-muted">
            Hiển thị {from}–{to} / {total} {itemLabel}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={navClass}
              aria-label="Trang đầu"
              title="Trang đầu"
              disabled={page <= 1}
              onClick={() => onPageChange(1)}
            >
              <ChevronsLeft size={14} />
            </button>
            <button
              type="button"
              className={navClass}
              aria-label="Trang trước"
              title="Trang trước"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ArrowDown size={14} className="rotate-90" />
            </button>
          </div>
          <span className="text-[11.5px] font-semibold text-muted tabular-nums">
            Trang {page}/{totalPages}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={navClass}
              aria-label="Trang sau"
              title="Trang sau"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              <ArrowUp size={14} className="rotate-90" />
            </button>
            <button
              type="button"
              className={navClass}
              aria-label="Trang cuối"
              title="Trang cuối"
              disabled={page >= totalPages}
              onClick={() => onPageChange(totalPages)}
            >
              <ChevronsRight size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
          Số dòng
          <DropdownSelect
            aria-label="Số dòng mỗi trang"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value) as PageSize)}
            className="h-8 rounded-lg border border-line bg-white px-2 text-ink"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </DropdownSelect>
        </label>
        <span className="text-[11.5px] text-muted">
          Hiển thị {from}–{to} / {total} {itemLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
        >
          <ChevronsLeft size={13} /> Đầu
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ArrowDown size={13} className="rotate-90" /> Trước
        </Button>
        <span className="text-[11.5px] font-semibold text-muted">
          Trang {page}/{totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Sau <ArrowUp size={13} className="rotate-90" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
        >
          Cuối <ChevronsRight size={13} />
        </Button>
      </div>
    </div>
  );
}
