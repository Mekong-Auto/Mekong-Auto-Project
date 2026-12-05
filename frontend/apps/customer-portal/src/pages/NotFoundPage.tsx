import { Link } from 'react-router-dom';
import { ArrowLeft, CarFront } from 'lucide-react';
import { buttonStyles } from '../components/ui/Button';
import { Container } from '../components/ui/Section';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[80vh] items-center pt-24">
      <Container>
        <div className="mx-auto max-w-lg text-center">
          <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-mist text-ink">
            <CarFront size={24} />
          </span>
          <p className="mt-5 text-[11px] font-bold tracking-[0.2em] text-muted uppercase">Lỗi 404</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Trang này không tồn tại
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-muted">
            Đường dẫn có thể đã thay đổi sau khi đại lý cập nhật website. Hãy quay về trang chủ hoặc xem danh
            mục xe.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/customer" className={buttonStyles({ variant: 'primary' })}>
              <ArrowLeft size={16} /> Về trang chủ
            </Link>
            <Link to="/customer/vehicles" className={buttonStyles({ variant: 'outline' })}>
              Xem dòng xe
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
