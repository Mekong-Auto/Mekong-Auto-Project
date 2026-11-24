import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, MessageSquareQuote, Send, Star } from 'lucide-react';
import { ratingBreakdown, ratingDistribution } from '../data/account';
import { getReviews } from '../services/account';
import { getCsatSurvey, listJobCardSummaries, submitCsatSurvey } from '../services/workshop';
import { usePreferredVin } from '../lib/use-preferred-vin';
import { describeApiError } from '../lib/api-error';
import { cn } from '../lib/cn';
import { formatDate, formatDateTime } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field, Textarea } from '../components/ui/Field';
import { Stars } from '../components/ui/Stars';
import { Skeleton } from '../components/ui/Skeleton';
import { NoVehicleState } from '../components/customer/NoVehicleState';

export function ReviewPage() {
  const [params] = useSearchParams();
  const { vin, isPending: vinPending, isError: vinError } = usePreferredVin(params.get('vin'));
  const queryClient = useQueryClient();
  const { data: reviews, isPending } = useQuery({ queryKey: ['reviews'], queryFn: getReviews });

  const { data: jobCards } = useQuery({
    queryKey: ['job-card-summaries', vin ?? 'none'],
    queryFn: () => listJobCardSummaries(vin!),
    enabled: Boolean(vin),
    retry: false,
  });
  const completedCard = [...(jobCards ?? [])]
    .filter((card) => card.status === 'COMPLETED')
    .sort((a, b) => (b.endTime ?? '').localeCompare(a.endTime ?? ''))[0];

  const { data: csat, isPending: csatPending } = useQuery({
    queryKey: ['csat', completedCard?.id],
    queryFn: () => getCsatSurvey(completedCard!.id),
    enabled: Boolean(completedCard),
    retry: false,
  });

  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: (payload: { rating: number; content: string }) =>
      submitCsatSurvey(completedCard!.id, payload.rating, payload.content),
    onSuccess: () => {
      if (completedCard) queryClient.invalidateQueries({ queryKey: ['csat', completedCard.id] });
    },
  });

  useEffect(() => {
    if (mutation.isSuccess) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [mutation.isSuccess]);

  if (vinPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!vin) {
    return vinError ? (
      <div className="rounded-4xl border border-line bg-white p-8 text-center">
        <h1 className="text-xl font-extrabold text-ink">Chưa tải được danh sách xe</h1>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
          Vui lòng tải lại trang hoặc gọi hotline 1900 6868.
        </p>
      </div>
    ) : (
      <NoVehicleState
        title="Chưa có xe để đánh giá"
        description="Đánh giá dịch vụ mở ra khi xe của bạn hoàn tất sửa chữa tại xưởng và đã được gắn vào tài khoản."
      />
    );
  }

  const totalReviews = ratingDistribution.reduce((sum, item) => sum + item.count, 0);
  const average = 4.9;

  const submit = () => {
    if (!completedCard) return;
    if (content.trim().length < 10) {
      setError('Vui lòng chia sẻ ít nhất 10 ký tự để đại lý hiểu rõ trải nghiệm của bạn.');
      return;
    }
    setError('');
    mutation.mutate({ rating, content: content.trim() });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Đánh giá dịch vụ</h1>
        <p className="mt-1 text-[13px] text-muted">
          Ý kiến của bạn giúp đại lý cải thiện chất lượng kỹ thuật và thời gian phục vụ.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* Form */}
        <div className="rounded-4xl border border-line bg-white p-6">
          {!completedCard ? (
            <div className="py-10 text-center">
              <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-mist text-muted">
                <MessageSquareQuote size={24} />
              </span>
              <h2 className="mt-5 text-lg font-extrabold tracking-tight text-ink">
                Chưa có lần sửa chữa nào hoàn tất
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
                Đánh giá dịch vụ mở ra khi xe hoàn tất sửa chữa tại xưởng. Hồ sơ hiện tại chưa có lần
                sửa chữa ở trạng thái “Hoàn tất”.
              </p>
            </div>
          ) : mutation.isSuccess || csat ? (
            <div className="py-8 text-center">
              <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Check size={26} strokeWidth={2.5} />
              </span>
              <h2 className="mt-5 text-xl font-extrabold tracking-tight text-ink">
                Cảm ơn bạn đã đánh giá
              </h2>
              <div className="mt-3 flex justify-center">
                <Stars value={(mutation.data ?? csat)?.rating ?? rating} size={26} />
              </div>
              <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
                Đánh giá cho lệnh sửa chữa{' '}
                <span className="font-semibold text-ink">{completedCard.jobCardNumber}</span>
                {(mutation.data ?? csat)?.createdAt
                  ? ` được ghi nhận lúc ${formatDateTime((mutation.data ?? csat)!.createdAt!)}`
                  : ' đã được ghi nhận'}
                .
              </p>
              {(mutation.data ?? csat)?.comment ? (
                <p className="mx-auto mt-3 max-w-md rounded-2xl bg-mist px-4 py-3 text-left text-[12.5px] leading-relaxed text-ink-2">
                  {(mutation.data ?? csat)?.comment}
                </p>
              ) : null}
              <p className="mt-4 text-[11.5px] text-muted">
                Mỗi lệnh sửa chữa chỉ nhận một đánh giá.
              </p>
            </div>
          ) : csatPending ? (
            <Skeleton className="h-64" />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-ink">Chia sẻ trải nghiệm của bạn</h2>
                <Badge tone="neutral">
                  <MessageSquareQuote size={12} /> {completedCard.jobCardNumber}
                </Badge>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">
                Đánh giá lần sửa chữa gần nhất
                {completedCard.endTime ? ` · hoàn tất ${formatDate(completedCard.endTime)}` : ''}
              </p>

              <div className="mt-5 rounded-2xl bg-mist p-5 text-center">
                <p className="text-[12px] font-semibold text-muted">Bạn hài lòng ở mức nào?</p>
                <div className="mt-3 flex justify-center">
                  <Stars value={rating} size={32} onSelect={setRating} />
                </div>
                <p className="mt-2 text-[12.5px] font-semibold text-ink">
                  {['Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'][rating - 1]}
                </p>
              </div>

              <div className="mt-5 space-y-4">
                <Field label="Nội dung đánh giá" htmlFor="content" required error={error}>
                  <Textarea
                    id="content"
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    placeholder="Ví dụ: thời gian chờ, cách tư vấn, chất lượng sửa chữa, mức độ hài lòng về báo giá…"
                  />
                </Field>
              </div>

              {mutation.isError ? (
                <p className="mt-3 text-[11.5px] text-red-600">
                  {describeApiError(mutation.error, 'Không gửi được đánh giá, vui lòng thử lại.')}
                </p>
              ) : null}

              <Button className="mt-5" full onClick={submit} disabled={mutation.isPending}>
                {mutation.isPending ? 'Đang gửi…' : 'Gửi đánh giá'}
                {!mutation.isPending ? <Send size={15} /> : null}
              </Button>
            </>
          )}
        </div>

        {/* Summary */}
        <div className="space-y-4">
          <div className="rounded-4xl border border-line bg-white p-6">
            <div className="flex items-end gap-3">
              <p className="text-5xl leading-none font-extrabold tracking-tight text-ink">{average}</p>
              <div className="pb-1">
                <Stars value={5} size={15} />
                <p className="mt-1 text-[11.5px] text-muted">{totalReviews.toLocaleString('vi-VN')} đánh giá</p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              {ratingDistribution.map((row) => {
                const percent = Math.round((row.count / totalReviews) * 100);
                return (
                  <div key={row.stars} className="flex items-center gap-2.5">
                    <span className="flex w-8 items-center gap-0.5 text-[11.5px] font-semibold text-muted">
                      {row.stars}
                      <Star size={10} className="text-amber-500" fill="currentColor" />
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist-2">
                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${percent}%` }} />
                    </div>
                    <span className="w-8 text-right text-[11px] text-muted tabular-nums">{percent}%</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-[10.5px] font-semibold tracking-wide text-muted/80 uppercase">
              Thống kê demo — chưa có API tổng hợp đánh giá
            </p>
          </div>

          <div className="rounded-4xl border border-line bg-white p-6">
            <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Điểm theo tiêu chí</p>
            <ul className="mt-3 space-y-3">
              {ratingBreakdown.map((item) => (
                <li key={item.label}>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-ink-2">{item.label}</span>
                    <span className="font-bold text-ink tabular-nums">{item.score.toFixed(1)}</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-mist-2">
                    <div
                      className="h-full rounded-full bg-ink"
                      style={{ width: `${(item.score / 5) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Recent reviews */}
      <div className="rounded-4xl border border-line bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-ink">Đánh giá gần đây</h2>
          <span className="text-[11.5px] text-muted">Dữ liệu demo</span>
        </div>

        {isPending ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {reviews?.map((review) => (
              <article key={review.id} className="rounded-3xl border border-line p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-mist text-[13px] font-bold text-ink">
                      {review.author.slice(0, 1)}
                    </span>
                    <div>
                      <p className="text-[13px] font-bold text-ink">{review.author}</p>
                      <p className="text-[11px] text-muted">
                        {review.vehicle} · {formatDate(review.date)}
                      </p>
                    </div>
                  </div>
                  <Stars value={review.rating} size={12} className="shrink-0" />
                </div>
                <p className="mt-3 text-[12.5px] leading-relaxed text-ink-2">{review.content}</p>
                <span className={cn('mt-3 inline-block rounded-full bg-mist px-2.5 py-1 text-[10.5px] font-semibold text-muted')}>
                  {review.service}
                </span>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
