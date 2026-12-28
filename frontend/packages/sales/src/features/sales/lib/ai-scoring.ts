import type { LeadResponse, LeadTemperature } from '../types';

export const AI_SCORING_SNAPSHOT_NOTE =
  'Điểm AI hiển thị là kết quả hợp lệ gần nhất. Hệ thống tự chấm lại khi ghi nhận hoạt động chăm sóc, thay đổi ngân sách, mẫu xe quan tâm hoặc nguồn Lead, hoàn tất lái thử hay tạo báo giá.';

export interface LeadAiDisplay {
  isScored: boolean;
  statusCode: string;
  badgeLabel: string;
  scoreLabel: string;
  statusLabel: string;
  tone: 'danger' | 'warn' | 'neutral';
  scoreText: string | null;
  temperature: LeadTemperature | null;
  modelVersion: string | null;
  scoredAt: string | null;
}

const TEMPERATURE_TONES: Record<LeadTemperature, 'danger' | 'warn' | 'neutral'> = {
  HOT: 'danger',
  WARM: 'warn',
  COLD: 'neutral',
};

const TEMPERATURE_LABELS: Record<LeadTemperature, string> = {
  HOT: 'HOT',
  WARM: 'WARM',
  COLD: 'COLD',
};

export function resolveLeadAiDisplay(
  lead: Pick<LeadResponse, 'aiScoringStatus' | 'score' | 'temperature' | 'aiModelVersion' | 'aiScoredAt'>,
): LeadAiDisplay {
  const rawStatus = lead.aiScoringStatus?.trim().toUpperCase();
  const modelVersion = lead.aiModelVersion?.trim() ? lead.aiModelVersion.trim() : null;
  const scoredAt = lead.aiScoredAt ?? null;
  const numericScore =
    lead.score === null || lead.score === undefined || lead.score === ''
      ? null
      : Number(lead.score);
  const hasValidScore = numericScore !== null && Number.isFinite(numericScore);

  if (!rawStatus) {
    return {
      isScored: false,
      statusCode: 'UNVERIFIED',
      badgeLabel: 'Chưa xác minh AI',
      scoreLabel: 'Chưa xác minh / chưa chấm',
      statusLabel: 'Chưa xác minh AI',
      tone: 'neutral',
      scoreText: null,
      temperature: null,
      modelVersion: null,
      scoredAt: null,
    };
  }

  if (rawStatus === 'SCORED' && hasValidScore && lead.temperature) {
    const scoreText = String(lead.score);
    return {
      isScored: true,
      statusCode: rawStatus,
      badgeLabel: TEMPERATURE_LABELS[lead.temperature],
      scoreLabel: `Điểm ${scoreText}`,
      statusLabel: 'Đã chấm AI',
      tone: TEMPERATURE_TONES[lead.temperature],
      scoreText,
      temperature: lead.temperature,
      modelVersion,
      scoredAt,
    };
  }

  if (rawStatus === 'UNAVAILABLE' || rawStatus === 'INVALID_RESPONSE') {
    return {
      isScored: false,
      statusCode: rawStatus,
      badgeLabel: 'AI không khả dụng',
      scoreLabel: 'AI tạm không khả dụng',
      statusLabel: 'AI tạm không khả dụng',
      tone: 'warn',
      scoreText: null,
      temperature: null,
      modelVersion: null,
      scoredAt: null,
    };
  }

  if (rawStatus === 'UNSUPPORTED_INPUT') {
    return {
      isScored: false,
      statusCode: rawStatus,
      badgeLabel: 'Không hỗ trợ AI',
      scoreLabel: 'Không hỗ trợ chấm AI',
      statusLabel: 'Không hỗ trợ chấm AI',
      tone: 'warn',
      scoreText: null,
      temperature: null,
      modelVersion: null,
      scoredAt: null,
    };
  }

  if (rawStatus === 'INSUFFICIENT_DATA') {
    return {
      isScored: false,
      statusCode: rawStatus,
      badgeLabel: 'Chưa đủ dữ liệu',
      scoreLabel: 'Chưa đủ dữ liệu chấm AI',
      statusLabel: 'Chưa đủ dữ liệu chấm AI',
      tone: 'neutral',
      scoreText: null,
      temperature: null,
      modelVersion: null,
      scoredAt: null,
    };
  }

  return {
    isScored: false,
    statusCode: rawStatus,
    badgeLabel: 'Chưa chấm AI',
    scoreLabel: 'Chưa chấm AI',
    statusLabel: rawStatus === 'DISABLED' ? 'Chấm AI đang tắt' : 'Chưa chấm AI',
    tone: 'neutral',
    scoreText: null,
    temperature: null,
    modelVersion: null,
    scoredAt: null,
  };
}
