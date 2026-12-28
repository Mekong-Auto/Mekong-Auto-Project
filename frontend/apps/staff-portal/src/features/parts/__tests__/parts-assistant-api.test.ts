import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  PARTS_ASSISTANT_MAX_MESSAGE_LENGTH,
  PartsAssistantApiError,
  checkPartsAssistantHealth,
  resolvePartsAssistantBaseUrl,
  sendPartsAssistantMessage,
} from '../services/parts-assistant-api';

function mockJsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
  };
}

describe('parts-assistant-api', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('checkPartsAssistantHealth calls GET /health with Bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockJsonResponse({ status: 'UP', enabled: true }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const health = await checkPartsAssistantHealth({ accessToken: 'jwt-abc-123' });

    expect(health).toEqual({ status: 'UP', enabled: true });
    expect(fetchMock).toHaveBeenCalledWith(
      `${resolvePartsAssistantBaseUrl()}/health`,
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Accept: 'application/json',
          Authorization: 'Bearer jwt-abc-123',
        }),
      }),
    );
  });

  it('sendPartsAssistantMessage omits conversation_id on first turn and includes it on follow-up', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          conversation_id: 'conv-001',
          answer: 'Tìm thấy 1 lọc gió.',
          status: 'ok',
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          conversation_id: 'conv-001',
          answer: 'Có 2 mã thay thế còn hàng.',
          status: 'ok',
        }),
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await sendPartsAssistantMessage({
      message: '  Tìm lọc gió  ',
      accessToken: 'Bearer jwt-token',
    });
    expect(first.conversation_id).toBe('conv-001');
    const firstInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(firstInit.body))).toEqual({ message: 'Tìm lọc gió' });
    expect((firstInit.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token');

    const second = await sendPartsAssistantMessage({
      message: 'Có mã thay thế không?',
      conversationId: first.conversation_id,
      accessToken: 'jwt-token',
    });
    expect(second.answer).toContain('mã thay thế');
    const secondInit = fetchMock.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(secondInit.body))).toEqual({
      message: 'Có mã thay thế không?',
      conversation_id: 'conv-001',
    });
  });

  it('rejects blank and over-limit messages before calling fetch', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(sendPartsAssistantMessage({ message: '   ' })).rejects.toMatchObject({
      name: 'PartsAssistantApiError',
      code: 'INVALID_REQUEST',
    });

    await expect(
      sendPartsAssistantMessage({ message: 'a'.repeat(PARTS_ASSISTANT_MAX_MESSAGE_LENGTH + 1) }),
    ).rejects.toMatchObject({
      name: 'PartsAssistantApiError',
      code: 'INVALID_REQUEST',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [503, 'DISABLED'],
    [429, 'RATE_LIMITED'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [422, 'INVALID_REQUEST'],
    [500, 'SERVER'],
  ] as const)('maps HTTP %i to error code %s', async (httpStatus, expectedCode) => {
    globalThis.fetch = vi.fn().mockResolvedValue(mockJsonResponse({ detail: 'err' }, httpStatus)) as unknown as typeof fetch;

    try {
      await sendPartsAssistantMessage({ message: 'Kiểm tra tồn kho' });
      expect.fail('Expected PartsAssistantApiError to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(PartsAssistantApiError);
      expect((err as PartsAssistantApiError).status).toBe(httpStatus);
      expect((err as PartsAssistantApiError).code).toBe(expectedCode);
    }
  });

  it('maps malformed JSON body on 200 OK to SERVER code', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    }) as unknown as typeof fetch;

    await expect(sendPartsAssistantMessage({ message: 'Tìm lọc dầu' })).rejects.toMatchObject({
      name: 'PartsAssistantApiError',
      code: 'SERVER',
      status: 200,
    });
  });

  it('maps network errors to NETWORK code', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch;

    await expect(sendPartsAssistantMessage({ message: 'Tìm lọc dầu' })).rejects.toMatchObject({
      name: 'PartsAssistantApiError',
      code: 'NETWORK',
      status: 0,
    });
  });

  it('normalizes optional tools_used metadata from chat responses', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      mockJsonResponse({
        conversation_id: 'conv-tools-1',
        answer: 'Đủ hàng.',
        status: 'ok',
        tools_used: ['preview_job_card_parts', ' ', 123, 'get_job_card_backorders'],
      }),
    ) as unknown as typeof fetch;

    const reply = await sendPartsAssistantMessage({ message: 'Kiểm tra Job Card' });
    expect(reply.tools_used).toEqual(['preview_job_card_parts', 'get_job_card_backorders']);
  });
});
