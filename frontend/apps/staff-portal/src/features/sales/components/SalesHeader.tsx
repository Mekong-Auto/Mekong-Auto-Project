import { Bell, ChevronDown, Search } from 'lucide-react';
import { DevActorControl, useSalesAuth } from '../auth';

export function SalesHeader() {
  const { displayName, activeRoleLabel } = useSalesAuth();
  const shownName = displayName ?? 'Chưa chọn phiên';
  const shownRole = activeRoleLabel ?? 'Anonymous';
  const initials = displayName
    ? displayName
        .split(' ')
        .filter(Boolean)
        .slice(-2)
        .map((part) => part[0])
        .join('')
        .toUpperCase()
    : '--';

  return (
    <header className="sales-header">
      <label className="sales-header__search">
        <Search aria-hidden="true" size={18} />
        <input aria-label="Tìm kiếm" placeholder="Tìm kiếm khách hàng, xe, hợp đồng... (Ctrl + K)" />
      </label>
      <div className="sales-header__actions">
        <DevActorControl />
        <button aria-label="Thông báo mới" className="sales-header__notification" type="button">
          <Bell size={18} />
          <span>3</span>
        </button>
        <div className="sales-header__profile">
          <span aria-hidden="true" className="sales-header__avatar">{initials}</span>
          <span>
            <strong>{shownName}</strong>
            <small>{shownRole}</small>
          </span>
          <ChevronDown aria-hidden="true" size={14} />
        </div>
      </div>
    </header>
  );
}
