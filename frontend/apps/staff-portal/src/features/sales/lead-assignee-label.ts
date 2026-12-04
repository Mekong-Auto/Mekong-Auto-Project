import type { LeadAssignee } from './hooks/use-leads';

export function leadAssigneeLabel(
  assigneeId: string | null,
  assignees: LeadAssignee[] | undefined,
): string {
  if (!assigneeId) return 'Chưa phân công';
  const assignee = assignees?.find((item) => item.id === assigneeId);
  if (assignee) return assignee.name;
  return `NV · ${assigneeId.slice(0, 8)}`;
}
