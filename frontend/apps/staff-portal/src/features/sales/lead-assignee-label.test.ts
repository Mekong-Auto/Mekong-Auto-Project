import { describe, expect, it } from 'vitest';
import { leadAssigneeLabel } from './lead-assignee-label';

describe('leadAssigneeLabel', () => {
  it('uses the shared Sales staff directory name', () => {
    expect(leadAssigneeLabel('staff-1', [{ id: 'staff-1', name: 'Tư vấn viên 1' }])).toBe(
      'Tư vấn viên 1',
    );
  });

  it('keeps clear fallbacks for unassigned or unavailable staff', () => {
    expect(leadAssigneeLabel(null)).toBe('Chưa phân công');
    expect(leadAssigneeLabel('staff-12345678')).toBe('NV · staff-12');
  });
});
