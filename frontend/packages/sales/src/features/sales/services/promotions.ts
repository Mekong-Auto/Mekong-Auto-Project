import { getSalesApi, SalesApiError } from './sales-api';

export interface SalesPromotion {
  id: string;
  promotionCode: string;
  promotionName: string;
  discountType: 'AMOUNT' | 'PERCENT';
  discountValue: number | string;
  terms: { applicable_variants?: number[]; applicable_models?: number[]; max_discount?: number | string };
}

async function promotionPage(page: number, accessToken: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ activeOnly: 'true', page: String(page), pageSize: '100' });
  const result = await getSalesApi<SalesPromotion[]>('promotions', accessToken, params, signal);
  if (!Array.isArray(result.data) || !result.meta || result.data.some((item) => !item || typeof item.id !== 'string'
      || typeof item.promotionName !== 'string' || typeof item.promotionCode !== 'string' || !item.terms
      || !['AMOUNT', 'PERCENT'].includes(item.discountType) || !Number.isFinite(Number(item.discountValue)))) {
    throw new SalesApiError('Sales API trả về danh mục khuyến mãi không hợp lệ.');
  }
  return { promotions: result.data, totalPages: result.meta.totalPages };
}

export async function listActivePromotions(accessToken: string, signal?: AbortSignal): Promise<SalesPromotion[]> {
  const first = await promotionPage(1, accessToken, signal);
  const remaining = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) },
    (_, index) => promotionPage(index + 2, accessToken, signal)));
  return [...first.promotions, ...remaining.flatMap((page) => page.promotions)];
}

export function estimatedPromotionDiscount(promotion: SalesPromotion, basePrice: number): number {
  const value = Number(promotion.discountValue);
  const discount = promotion.discountType === 'AMOUNT' ? value : basePrice * value / 100;
  return Math.round(Math.min(basePrice, discount, Number(promotion.terms.max_discount ?? Infinity)) * 100) / 100;
}
