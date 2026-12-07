import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Search } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { ALL_NAV_ITEMS, NAV } from '../app/nav';
import { cn } from '@mekong/ui';

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const permissions = user?.permissions ?? [];
    return ALL_NAV_ITEMS.filter(
      (item) =>
        (!item.permission || permissions.includes(item.permission)) &&
        (!item.roles || item.roles.some((role) => user?.roles.includes(role))),
    ).filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()));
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
              if (event.key === 'Enter' && items[0]) go(items[0].path);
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
            items.map((item) => {
              const group = NAV.find((entry) => entry.items.some((entryItem) => entryItem.id === item.id));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.path)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-mist',
                  )}
                >
                  <item.icon size={15} className="text-muted" />
                  <span className="text-[12.5px] font-bold text-ink">{item.label}</span>
                  <span className="ml-auto text-[10.5px] text-muted">{group?.label}</span>
                  <CornerDownLeft size={12} className="text-muted/60" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
