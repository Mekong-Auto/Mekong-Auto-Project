import { Link } from 'react-router-dom';
import { CalendarPlus, CarFront, Search } from 'lucide-react';
import { buttonStyles } from '../ui/Button';

/**
 * Trạng thái tài khoản chưa được gắn VIN nào.
 * Xe chỉ xuất hiện sau khi đại lý bàn giao và liên kết VIN với tài khoản.
 */
export function NoVehicleState({
  title = 'Tài khoản chưa có xe nào',
  description = 'Xe sẽ tự xuất hiện tại đây sau khi đại lý bàn giao và gắn số VIN vào tài khoản của bạn. Nếu bạn vừa nhận xe, hãy gọi hotline 1900 6868 để được hỗ trợ.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="rounded-4xl border border-line bg-white p-8 text-center">
      <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-mist text-ink">
        <CarFront size={24} />
      </span>
      <h1 className="mt-5 text-xl font-extrabold tracking-tight text-ink">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link to="/customer/service-bookings" className={buttonStyles({ size: 'sm' })}>
          <CalendarPlus size={14} /> Đặt lịch dịch vụ
        </Link>
        <Link to="/customer/vin-lookup" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
          <Search size={14} /> Tra cứu VIN
        </Link>
      </div>
      <p className="mt-5 text-[11.5px] text-muted">
        Bạn có thể đặt lịch bằng số VIN trước, hồ sơ xe sẽ được cập nhật khi đại lý tiếp nhận.
      </p>
    </div>
  );
}
