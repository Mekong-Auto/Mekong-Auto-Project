import { describe, expect, it } from 'vitest';
import { formatTestDriveDateTime, parseTestDriveDateTime } from './test-drive-date-time';

describe('test drive date and time input', () => {
  it('formats the local appointment value as dd/MM/yyyy HH:mm', () => {
    expect(formatTestDriveDateTime(new Date(2026, 11, 8, 13, 53))).toBe('08/12/2026 13:53');
  });

  it('parses valid local values and rejects invalid dates or formats', () => {
    const parsed = parseTestDriveDateTime('08/12/2026 13:53');
    expect(parsed).toEqual(new Date(2026, 11, 8, 13, 53));
    expect(parseTestDriveDateTime('31/02/2026 13:53')).toBeNull();
    expect(parseTestDriveDateTime('12/08/2026 01:53 PM')).toBeNull();
  });
});
