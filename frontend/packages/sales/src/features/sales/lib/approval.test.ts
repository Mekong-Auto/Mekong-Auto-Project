import { describe, expect, it } from 'vitest';
import { approvalTier, discountRate, requiresApproval, requiresGmApproval } from './approval';

describe('approval rules', () => {
  it('tính đúng tỷ lệ chiết khấu', () => {
    expect(discountRate(1_000_000_000, 20_000_000)).toBeCloseTo(0.02, 6);
    expect(discountRate(0, 10_000_000)).toBe(0);
  });

  it('≤ 2% không cần duyệt', () => {
    expect(requiresApproval(1_000_000_000, 20_000_000)).toBe(false);
    expect(approvalTier(1_000_000_000, 20_000_000)).toBe('SALE');
  });

  it('2% – 5% cần trưởng phòng duyệt', () => {
    expect(requiresApproval(1_000_000_000, 45_000_000)).toBe(true);
    expect(requiresGmApproval(1_000_000_000, 45_000_000)).toBe(false);
    expect(approvalTier(1_000_000_000, 45_000_000)).toBe('MANAGER');
  });

  it('> 5% cần giám đốc duyệt', () => {
    expect(requiresGmApproval(1_000_000_000, 60_000_000)).toBe(true);
    expect(approvalTier(1_000_000_000, 60_000_000)).toBe('GM');
  });
});
