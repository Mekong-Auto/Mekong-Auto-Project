import { describe, expect, it } from 'vitest';
import { resolveLeadAiDisplay } from './ai-scoring';

describe('resolveLeadAiDisplay', () => {
  it('renders SCORED leads with score, temperature, model version, and timestamp', () => {
    const result = resolveLeadAiDisplay({
      score: 81.23,
      temperature: 'HOT',
      aiScoringStatus: 'SCORED',
      aiModelVersion: 'rf-v1',
      aiScoredAt: '2026-12-06T10:00:00Z',
    });

    expect(result.isScored).toBe(true);
    expect(result.badgeLabel).toBe('HOT');
    expect(result.scoreLabel).toBe('Điểm 81.23');
    expect(result.temperature).toBe('HOT');
    expect(result.modelVersion).toBe('rf-v1');
    expect(result.scoredAt).toBe('2026-12-06T10:00:00Z');
  });

  it('never presents old non-zero HOT or placeholder 0/COLD as AI score when NOT_SCORED or unavailable', () => {
    for (const status of ['NOT_SCORED', 'DISABLED', 'INSUFFICIENT_DATA', 'UNSUPPORTED_INPUT', 'UNAVAILABLE', 'INVALID_RESPONSE']) {
      const result = resolveLeadAiDisplay({
        score: 88,
        temperature: 'HOT',
        aiScoringStatus: status,
        aiModelVersion: 'old-v0',
        aiScoredAt: '2026-12-01T00:00:00Z',
      });
      expect(result.isScored).toBe(false);
      expect(result.scoreText).toBeNull();
      expect(result.temperature).toBeNull();
      expect(result.badgeLabel).not.toBe('HOT');
      expect(result.scoreLabel).not.toContain('88');
    }
  });

  it('displays unverified/unscored when aiScoringStatus metadata is missing without inferring SCORED', () => {
    const legacyWithScore = resolveLeadAiDisplay({
      score: 92,
      temperature: 'HOT',
    });
    expect(legacyWithScore.isScored).toBe(false);
    expect(legacyWithScore.temperature).toBeNull();
    expect(legacyWithScore.badgeLabel).toBe('Chưa xác minh AI');
    expect(legacyWithScore.scoreLabel).toBe('Chưa xác minh / chưa chấm');
  });
});
