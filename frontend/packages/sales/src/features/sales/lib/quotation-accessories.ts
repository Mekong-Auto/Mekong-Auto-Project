export type QuotationAccessoryLine = {
  partId: string;
  partNumber: string;
  itemName: string;
  unitPrice: number;
  unit: string;
  quantity: number;
};

function storageKey(quotationId: string) {
  return `sales:quotation-accessories:${quotationId}`;
}

function isAccessoryLine(value: unknown): value is QuotationAccessoryLine {
  if (!value || typeof value !== 'object') return false;
  const { partId, partNumber, itemName, unitPrice, unit, quantity } = value as Partial<QuotationAccessoryLine>;
  return typeof partId === 'string' && typeof partNumber === 'string' && partNumber.trim().length > 0
    && typeof itemName === 'string' && typeof unit === 'string'
    && typeof unitPrice === 'number' && Number.isFinite(unitPrice) && unitPrice >= 0
    && typeof quantity === 'number' && Number.isSafeInteger(quantity) && quantity > 0;
}

export function readQuotationAccessories(quotationId?: string | null, expectedAmount?: number | string): QuotationAccessoryLine[] {
  if (!quotationId) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(quotationId)) ?? 'null');
    if (!Array.isArray(saved?.lines) || !saved.lines.every(isAccessoryLine)
      || !Number.isFinite(saved.amount) || (expectedAmount !== undefined && saved.amount !== Number(expectedAmount))) return [];
    return saved.lines;
  } catch {
    return [];
  }
}

export function saveQuotationAccessories(quotationId: string, amount: number, lines: QuotationAccessoryLine[]) {
  try {
    if (lines.length) {
      localStorage.setItem(storageKey(quotationId), JSON.stringify({ amount, lines }));
    } else {
      localStorage.removeItem(storageKey(quotationId));
    }
  } catch {
    // The quotation is still saved when browser storage is unavailable.
  }
}
