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

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: '0px 0px -4% 0px' },
    );
    observer.observe(element);

    // Lưới an toàn: nếu người dùng cuộn quá nhanh (hoặc mở trang bằng anchor) khiến
    // observer bỏ lỡ, vẫn hiển thị nội dung thay vì để trống.
    const fallback = window.setTimeout(() => {
      const rect = element.getBoundingClientRect();
      if (rect.top < window.innerHeight) {
        setVisible(true);
        observer.disconnect();
      }
    }, 900);

    return () => {
      observer.disconnect();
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
