import { Bell, ChevronDown, Search } from 'lucide-react';

export function SalesHeader() {
  return (
    <header className="sales-header">
      <label className="sales-header__search">
        <Search aria-hidden="true" size={18} />
        <input aria-label="Tìm kiếm" placeholder="Tìm kiếm khách hàng, xe, hợp đồng... (Ctrl + K)" />
      </label>
      <div className="sales-header__actions">
        <button aria-label="Thông báo mới" className="sales-header__notification" type="button">
          <Bell size={18} />
          <span>3</span>
        </button>
        <div className="sales-header__profile">
          <span aria-hidden="true" className="sales-header__avatar">VM</span>
          <span>
            <strong>Nguyễn Văn Minh</strong>
            <small>Sales Executive</small>
          </span>
          <ChevronDown aria-hidden="true" size={14} />
        </div>
      </div>
    </header>
  );
}
