import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, MessageSquareQuote, Send, Star } from 'lucide-react';
import { ratingBreakdown, ratingDistribution, demoCustomer } from '../data/account';
import { getReviews } from '../services/account';
import { submitReview } from '../services/bookings';
import { cn } from '../lib/cn';
import { formatDate } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Field, Input, Textarea } from '../components/ui/Field';
import { Stars } from '../components/ui/Stars';
import { Skeleton } from '../components/ui/Skeleton';

const criteria = ratingBreakdown.map((item) => item.label);

export function ReviewPage() {
  const { data: reviews, isPending } = useQuery({ queryKey: ['reviews'], queryFn: getReviews });

  const [rating, setRating] = useState(5);
  const [scores, setScores] = useState<Record<string, number>>(
    Object.fromEntries(criteria.map((item) => [item, 5])),
  );
  const [content, setContent] = useState('');
  const [name, setName] = useState(demoCustomer.fullName);
  const [error, setError] = useState('');

  const mutation = useMutation({ mutationFn: submitReview });

  useEffect(() => {
    if (mutation.isSuccess) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [mutation.isSuccess]);

  const totalReviews = ratingDistribution.reduce((sum, item) => sum + item.count, 0);
  const average = 4.9;

  const submit = () => {
    if (content.trim().length < 10) {
      setError('Vui lòng chia sẻ ít nhất 10 ký tự để đại lý hiểu rõ trải nghiệm của bạn.');
      return;
    }
    setError('');
    mutation.mutate({ rating, scores, content: content.trim(), name: name.trim() || 'Khách hàng' });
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
          {mutation.isSuccess ? (
            <div className="py-8 text-center">
              <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Check size={26} strokeWidth={2.5} />
              </span>
              <h2 className="mt-5 text-xl font-extrabold tracking-tight text-ink">
                Cảm ơn bạn đã đánh giá
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
                {mutation.data.message} Mã tham chiếu <span className="font-semibold">{mutation.data.code}</span>.
              </p>
              <Button
                variant="outline"
                className="mt-6"
                onClick={() => {
                  mutation.reset();
                  setContent('');
                }}
              >
                Gửi đánh giá khác
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-bold text-ink">Chia sẻ trải nghiệm của bạn</h2>
                <Badge tone="neutral">
                  <MessageSquareQuote size={12} /> Ẩn danh nếu muốn
                </Badge>
              </div>

              <div className="mt-5 rounded-2xl bg-mist p-5 text-center">
                <p className="text-[12px] font-semibold text-muted">Bạn hài lòng ở mức nào?</p>
                <div className="mt-3 flex justify-center">
                  <Stars value={rating} size={32} onSelect={setRating} />
                </div>
                <p className="mt-2 text-[12.5px] font-semibold text-ink">
                  {['Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'][rating - 1]}
                </p>
              </div>

              <div className="mt-5 space-y-3">
                {criteria.map((item) => (
                  <div key={item} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] text-ink-2">{item}</span>
                    <Stars
                      value={scores[item] ?? 5}
                      size={18}
                      onSelect={(value) => setScores((current) => ({ ...current, [item]: value }))}
                    />
                  </div>
                ))}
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

                <Field label="Tên hiển thị" htmlFor="review-name" hint="Có thể dùng tên viết tắt">
                  <Input
                    id="review-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </Field>
              </div>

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
          <span className="text-[11.5px] text-muted">Hiển thị 4 đánh giá mới nhất</span>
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
