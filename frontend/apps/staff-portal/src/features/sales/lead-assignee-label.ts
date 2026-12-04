import type { LeadAssignee } from './types';

export function leadAssigneeLabel(
  staffId: string | null,
  staff: readonly LeadAssignee[] = [],
): string {
  if (!staffId) return 'Chưa phân công';
  return staff.find((member) => member.id === staffId)?.name ?? `NV · ${staffId.slice(0, 8)}`;
}
