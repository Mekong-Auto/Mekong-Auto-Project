import { Badge } from '@mekong/ui';
import type { PdiStatus } from '../types';

export const pdiLabels = {
  PENDING: { label: 'Chờ PDI', tone: 'warn' },
  PASSED: { label: 'Đạt PDI', tone: 'success' },
  FAILED: { label: 'Không đạt PDI', tone: 'danger' },
} as const;

export function PdiBadge({ status }: { status: PdiStatus }) {
  const appearance = pdiLabels[status];
  return <Badge tone={appearance?.tone}>{appearance?.label ?? 'Chưa rõ PDI'}</Badge>;
}
