import type { ReactNode } from 'react';
import { cn } from '@mekong/ui';

/** Một thanh lọc gọn cho mọi trang danh sách: viền nhẹ, tự xuống dòng bên trong thay vì tách thanh thứ hai. */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex min-h-14 flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-2.5 py-2',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Nhóm điều khiển bên phải; tự đẩy sang phải trên màn rộng, xuống dòng gọn trên màn hẹp. */
export function FilterBarTrailing({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2 sm:ml-auto">{children}</div>;
}

export function FilterClearButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-9 rounded-full px-3 text-[11.5px] font-semibold text-muted transition-colors hover:bg-mist hover:text-ink"
    >
      Bỏ lọc
    </button>
  );
}
