import { describe, expect, it } from 'vitest';
import { ApiError } from '@mekong/api-client';
import { describeApiError } from '../lib/api-error';

describe('customer-portal workshop booking API error codes', () => {
  const codes = [
    'REQUEST_MODE_REQUIRED',
    'REQUEST_MODE_NOT_APPLICABLE',
    'INSPECTION_SELECTION_REQUIRED',
    'INSPECTION_SERVICE_TYPE_REQUIRED',
    'INSPECTION_FEE_UNAVAILABLE',
    'INSPECTION_FEE_NOT_APPLICABLE',
    'INVALID_SERVICE_TYPE',
  ];

  it('maps every workshop booking validation error code to a specific Vietnamese message', () => {
    const fallback = 'FALLBACK_MSG';
    for (const code of codes) {
      const err = new ApiError(400, 'Bad Request', { code });
      const msg = describeApiError(err, fallback);
      expect(msg).not.toBe(fallback);
      expect(msg.length).toBeGreaterThan(15);
    }
  });
});
