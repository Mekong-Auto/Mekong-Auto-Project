import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Search } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { NAV } from '../app/nav';
import { normalizeStaffRole } from '../shared/lib/roles';
import { cn } from '@mekong/ui';

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const permissions = user?.permissions ?? [];
    const viewerRoles = new Set((user?.roles ?? []).map(normalizeStaffRole));
    const matchesRoles = (roles?: string[]) =>
      !roles || roles.some((role) => viewerRoles.has(normalizeStaffRole(role)));
    const excludesViewer = (excludeRoles?: string[]) =>
      Boolean(excludeRoles?.some((role) => viewerRoles.has(normalizeStaffRole(role))));
    const needle = query.trim().toLowerCase();
    return NAV.filter((group) => matchesRoles(group.roles)).flatMap((group) =>
      group.items
        .filter(
          (item) =>
            (!item.permission || permissions.includes(item.permission)) &&
            matchesRoles(item.roles) &&
            !excludesViewer(item.excludeRoles) &&
            item.label.toLowerCase().includes(needle),
        )
        .map((item) => ({ item, group })),
    );
  }, [query, user]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]">
      <div className="fade-in absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="fade-in relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search size={16} className="text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && items[0]) go(items[0].item.path);
            }}
            placeholder="Đi tới màn hình, tìm job card, VIN…"
            className="h-12 flex-1 bg-transparent text-[13px] text-ink placeholder:text-muted/70 focus:outline-none"
          />
          <span className="rounded-md border border-line px-1.5 py-0.5 text-[10px] font-bold text-muted">ESC</span>
        </div>

        <div className="thin-scrollbar max-h-[320px] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-[12px] text-muted">Không tìm thấy kết quả phù hợp.</p>
          ) : (
            items.map(({ item, group }) => (
                <button
                  key={`${group.id}:${item.id}`}
                  type="button"
                  onClick={() => go(item.path)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-mist',
                  )}
                >
                  <item.icon size={15} className="text-muted" />
                  <span className="text-[12.5px] font-bold text-ink">{item.label}</span>
                  <span className="ml-auto text-[10.5px] text-muted">{group.label}</span>
                  <CornerDownLeft size={12} className="text-muted/60" />
                </button>
              ))
          )}
        </div>
      </div>
    </div>
  );
}
