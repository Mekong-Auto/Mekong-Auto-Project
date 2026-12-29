import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';

/** Hiệu ứng xuất hiện khi cuộn tới. Tôn trọng prefers-reduced-motion qua CSS. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    let revealed = false;
    let observer: IntersectionObserver | null = null;
    let fallback = 0;

    const revealNow = () => {
      if (revealed) return;
      revealed = true;
      setVisible(true);
      observer?.disconnect();
      window.removeEventListener('scroll', onScrollCheck);
      window.clearTimeout(fallback);
    };

    const onScrollCheck = () => {
      const rect = element.getBoundingClientRect();
      if (rect.top < window.innerHeight + 220) {
        revealNow();
      }
    };

    // Nếu phần tử đã nằm trong vùng nhìn thấy hoặc ngay phía dưới màn hình lúc mount, hiện ngay
    if (element.getBoundingClientRect().top < window.innerHeight + 220) {
      revealNow();
      return;
    }

    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          revealNow();
        }
      },
      { threshold: 0, rootMargin: '240px 0px 240px 0px' },
    );
    observer.observe(element);

    // Lưới an toàn cho thao tác cuộn nhanh bằng bánh xe chuột (tránh nhấp nháy khung trắng)
    window.addEventListener('scroll', onScrollCheck, { passive: true });
    fallback = window.setTimeout(onScrollCheck, 350);

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScrollCheck);
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn('reveal', className)}
      data-visible={visible}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}
