import { describe, expect, it } from 'vitest';
import {
  financingDemoRecords,
  getRegistrationFeeDifference,
  registrationFeeDemoRecords,
} from './financial-demo';

describe('sales financial demo data', () => {
  it('links financing and registration examples to the displayed payment contracts', () => {
    const paymentContractCodes = new Set(['HD-2026-001', 'HD-2026-002', 'HD-2026-004']);

    expect(financingDemoRecords).toHaveLength(3);
    expect(registrationFeeDemoRecords).toHaveLength(3);
    expect(financingDemoRecords.every((record) => paymentContractCodes.has(record.contract))).toBe(true);
    expect(registrationFeeDemoRecords.every((record) => paymentContractCodes.has(record.contract))).toBe(true);
  });

  it('calculates registration reconciliation as confirmed collections less actual expenses', () => {
    const reconciled = registrationFeeDemoRecords.find((record) => record.status === 'reconciled');
    const refundDue = registrationFeeDemoRecords.find((record) => record.status === 'refund');
    const notStarted = registrationFeeDemoRecords.find((record) => record.status === 'waiting');

    expect(reconciled && getRegistrationFeeDifference(reconciled)).toBe(0);
    expect(refundDue && getRegistrationFeeDifference(refundDue)).toBe(2_600_000);
    expect(notStarted && getRegistrationFeeDifference(notStarted)).toBe(0);
  });
});
