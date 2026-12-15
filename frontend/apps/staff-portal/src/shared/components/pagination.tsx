import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@mekong/ui';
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
}: PaginationBarProps) {
  if (total === 0) return null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = startIndex + 1;
  const to = endIndex;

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
