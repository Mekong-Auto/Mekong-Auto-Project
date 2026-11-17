// src/hooks/useRefresh.ts
import { useCallback, useState } from 'react';

/**
 * Hook quản lý Pull-to-Refresh dùng chung cho cả 3 phân hệ (Advisor, Technician, Sales).
 * Đảm bảo độ trễ tối thiểu ~800ms để hiệu ứng spinner hiển thị mượt mà theo chuẩn Luxury Minimalist.
 */
export function useRefresh(fetchFn: () => Promise<void>, minDelayMs = 800) {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const startTime = Date.now();
    try {
      await fetchFn();
    } finally {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, minDelayMs - elapsed);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
      setRefreshing(false);
    }
  }, [fetchFn, minDelayMs]);

  return { refreshing, onRefresh };
}