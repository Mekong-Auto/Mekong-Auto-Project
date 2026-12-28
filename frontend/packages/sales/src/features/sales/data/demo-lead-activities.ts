import type { LeadActivityResponse } from '../types';

const now = Date.now();

export const demoLeadActivities: LeadActivityResponse[] = [
  {
    id: 'demo-activity-1',
    leadId: 'demo-lead-1201',
    activityType: 'CALL',
    summary: 'Gọi tư vấn cấu hình xe và thời gian giao dự kiến',
    details: 'Khách đang so sánh phiên bản, cần gửi lại báo giá chi tiết.',
    outcome: 'Khách hẹn phản hồi sau khi xem báo giá',
    occurredAt: new Date(now - 45 * 60 * 1000).toISOString(),
    nextActionAt: null,
    createdBy: 'demo-sales-1',
    createdAt: new Date(now - 45 * 60 * 1000).toISOString(),
  },
  {
    id: 'demo-activity-2',
    leadId: 'demo-lead-1201',
    activityType: 'NOTE',
    summary: 'Đã gửi thông tin chương trình ưu đãi',
    details: null,
    outcome: null,
    occurredAt: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
    nextActionAt: null,
    createdBy: 'demo-sales-1',
    createdAt: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'demo-activity-3',
    leadId: 'demo-lead-1202',
    activityType: 'TEST_DRIVE',
    summary: 'Khách đã lái thử tại showroom',
    details: 'Quan tâm cảm giác lái và các tính năng an toàn.',
    outcome: 'Đang cân nhắc phiên bản phù hợp',
    occurredAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
    nextActionAt: null,
    createdBy: 'demo-sales-1',
    createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
  },
];
