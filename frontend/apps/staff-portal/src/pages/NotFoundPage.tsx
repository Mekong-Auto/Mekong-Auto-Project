import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { buttonClass } from '@mekong/ui';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-line bg-white px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-mist text-muted">
        <Compass size={22} />
      </span>
      <p className="text-[18px] font-extrabold text-ink">Không tìm thấy trang</p>
      <p className="text-[12.5px] text-muted">Đường dẫn không tồn tại hoặc đã được di chuyển.</p>
      <Link to="/staff" className={buttonClass('primary', 'md', 'mt-2')}>
        Về bảng điều khiển
      </Link>
    </div>
  );
}
