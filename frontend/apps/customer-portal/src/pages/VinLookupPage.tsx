import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { AlertTriangle, ArrowRight, CheckCircle2, Search } from 'lucide-react';
import { lookupVehicle } from '../services/account';
import { isValidVin, normalizeVin, rememberWorkshopVin } from '../lib/workshop-vin';
import { describeRemedy, REMEDY_FALLBACK_LABEL, REMEDY_FREE_NOTE } from '../lib/remedy';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Container, Eyebrow, SectionHeading } from '../components/ui/Section';
import { Skeleton } from '../components/ui/Skeleton';

const INVALID_MESSAGE = 'Số VIN Quý khách vừa nhập không đúng hoặc không nằm trong diện triệu hồi.';

export function VinLookupPage() {
  const { isAuthenticated } = useAuth();
  const [params] = useSearchParams();
  const [input, setInput] = useState(params.get('vin') ?? '');
  const [query, setQuery] = useState(normalizeVin(params.get('vin')));
  const [error, setError] = useState('');

  useEffect(() => {
    const value = params.get('vin');
    if (value) {
      setInput(value);
      setQuery(normalizeVin(value));
    }
  }, [params]);

  const { data, isFetching, error: queryError } = useQuery({
    queryKey: ['vehicle-lookup-public', query],
    queryFn: () => lookupVehicle(query),
    enabled: query.length > 0,
    retry: false,
  });

  useEffect(() => {
    if (data?.found && isAuthenticated) rememberWorkshopVin(data.query);
  }, [data?.found, data?.query, isAuthenticated]);

  const notFound = Boolean(data && !data.found);
  const recalls = data?.recalls ?? [];
  const hasRecall = recalls.length > 0;

  const submit = () => {
    const clean = normalizeVin(input);
    if (!isValidVin(clean)) {
      setError(INVALID_MESSAGE);
      setQuery('');
      return;
    }
    setError('');
    setQuery(clean);
  };

  return (
    <div className="bg-white">
      <header className="border-b border-line bg-mist/60 pt-28 pb-14 lg:pt-36">
        <Container>
          <div className="max-w-2xl">
            <Eyebrow>Tra cứu số VIN</Eyebrow>
            <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">
              Kiểm tra triệu hồi.
              <br />
              Chỉ với số VIN.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
              Nhập 17 ký tự trên số khung để biết xe có thuộc chiến dịch triệu hồi nào không. Đăng nhập bằng
              tài khoản chủ xe để xem thêm lịch sử bảo dưỡng và tiến độ sửa chữa.
            </p>
          </div>

          <form
            className="mt-8 flex max-w-2xl flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div className="relative flex-1">
              <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
              <input
                value={input}
                onChange={(event) => {
                  setInput(event.target.value.toUpperCase());
                  setError('');
                }}
                placeholder="RL4BZ3CDX00000001"
                aria-label="Số VIN"
                maxLength={17}
                className="h-14 w-full rounded-full border border-line bg-white pr-5 pl-11 font-mono text-[14px] tracking-wide text-ink uppercase placeholder:font-sans placeholder:text-muted/60 focus:border-ink focus:outline-none"
              />
            </div>
            <Button type="submit" size="lg" className="h-14 shrink-0" disabled={isFetching}>
              {isFetching ? 'Đang tra cứu…' : 'Tra cứu'}
              {!isFetching ? <ArrowRight size={17} /> : null}
            </Button>
          </form>

          {error || notFound ? (
            <p className="mt-3 text-[13px] font-semibold text-red-600">{INVALID_MESSAGE}</p>
          ) : null}
          {queryError && !isFetching ? (
            <p className="mt-3 text-[13px] text-red-600">
              Không tra cứu được lúc này. Vui lòng thử lại hoặc gọi hotline 1900 6868.
            </p>
          ) : null}

          <p className="mt-3 text-[12px] text-muted">
            Chưa có VIN? Dùng thử{' '}
            <button
              type="button"
              onClick={() => {
                setInput('RL4BZ3CDX00000001');
                setQuery('RL4BZ3CDX00000001');
                setError('');
              }}
              className="font-semibold text-brand-600 underline underline-offset-2"
            >
              RL4BZ3CDX00000001
            </button>{' '}
            — đăng nhập để xem hồ sơ đầy đủ.
          </p>
        </Container>
      </header>

      <section className={cn('py-14', (error || notFound || queryError) && 'hidden')}>
        <Container>
          {isFetching ? (
            <div className="mx-auto max-w-3xl">
              <Skeleton className="h-64" />
            </div>
          ) : !query || notFound || queryError ? (
            error || notFound || queryError ? null : (
              <div className="rounded-4xl border border-dashed border-line py-16 text-center">
                <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-mist text-muted">
                  <Search size={20} />
                </span>
                <p className="mt-4 text-lg font-bold text-ink">Nhập số VIN để bắt đầu</p>
                <p className="mt-1.5 text-[13px] text-muted">
                  Kết quả tra cứu hiển thị ngay tại đây, không cần đăng nhập.
                </p>
              </div>
            )
          ) : (
            <div className="mx-auto max-w-3xl">
              <div className="rounded-4xl border border-line bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
                      Kết quả tra cứu VIN
                    </p>
                    <p className="mt-2 font-mono text-[15px] font-bold tracking-wide text-ink">
                      {data?.query}
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      Tra cứu công khai chỉ kiểm tra chiến dịch triệu hồi, không hiển thị hồ sơ chủ xe.
                    </p>
                  </div>
                  <Badge tone={hasRecall ? 'warning' : 'success'}>
                    {hasRecall ? 'Có triệu hồi' : 'Không ghi nhận triệu hồi'}
                  </Badge>
                </div>

                <div className={cn('mt-5 rounded-2xl p-4', hasRecall ? 'bg-amber-50' : 'bg-emerald-50')}>
                  <p
                    className={cn(
                      'flex items-center gap-2 text-[13.5px] font-bold',
                      hasRecall ? 'text-amber-900' : 'text-emerald-800',
                    )}
                  >
                    {hasRecall ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                    {hasRecall
                      ? 'Xe thuộc diện triệu hồi'
                      : 'Không tìm thấy chiến dịch triệu hồi áp dụng'}
                  </p>

                  {hasRecall ? (
                    <>
                      <ul className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed text-amber-900/90">
                        {recalls.map((recall) => {
                          const remedy = describeRemedy(recall.remedyType);
                          const partLine = [
                            recall.requiredPart ? `Phụ tùng: ${recall.requiredPart}` : null,
                            recall.laborHours ? `${recall.laborHours} giờ công` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return (
                            <li key={recall.id}>
                              <p className="font-bold">Chiến dịch: {recall.campaign}</p>
                              <p>{recall.description}</p>
                              {partLine ? <p className="text-[11.5px]">{partLine}</p> : null}
                              {remedy ? (
                                <>
                                  <p className="text-[11.5px] font-semibold">{remedy.label}</p>
                                  <p className="text-[11px]">{remedy.note}</p>
                                </>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                      {recalls.some((recall) => !describeRemedy(recall.remedyType)) ? (
                        <p className="mt-2.5 text-[11.5px] font-semibold">{REMEDY_FALLBACK_LABEL}</p>
                      ) : null}
                      <p className="mt-1 text-[11px]">{REMEDY_FREE_NOTE}</p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-emerald-800/80">
                      Theo dữ liệu hiện có tại thời điểm tra cứu, VIN này không nằm trong chiến dịch triệu
                      hồi nào.
                    </p>
                  )}
                </div>

                {hasRecall && data ? (
                  <Link
                    to={`/customer/service-bookings?vin=${data.query}`}
                    className={buttonStyles({ size: 'sm', className: 'mt-4' })}
                  >
                    Đặt lịch xử lý <ArrowRight size={14} />
                  </Link>
                ) : null}

                <div className="mt-5 rounded-2xl bg-mist px-4 py-3 text-[12px] leading-relaxed text-muted">
                  {isAuthenticated ? (
                    <>
                      Bạn đã đăng nhập. Xem chi tiết tại{' '}
                      <Link
                        to="/customer/repair-tracking"
                        className="font-semibold text-brand-600 underline underline-offset-2"
                      >
                        Theo dõi sửa chữa
                      </Link>
                      .
                    </>
                  ) : (
                    <>
                      Đăng nhập bằng tài khoản chủ xe để xem lịch sử bảo dưỡng, báo giá và tiến độ sửa
                      chữa.{' '}
                      <Link
                        to="/login"
                        className="font-semibold text-brand-600 underline underline-offset-2"
                      >
                        Đăng nhập
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </Container>
      </section>

      <section className="border-t border-line bg-mist/50 py-14">
        <Container>
          <SectionHeading
            eyebrow="Cần hỗ trợ thêm"
            title="Đội ngũ cố vấn luôn sẵn sàng"
            description="Gọi hotline hoặc đặt lịch để được kiểm tra trực tiếp tại xưởng."
            action={
              <Link to="/customer/service-bookings" className={buttonStyles({ variant: 'primary' })}>
                Đặt lịch dịch vụ
              </Link>
            }
          />
        </Container>
      </section>
    </div>
  );
}
