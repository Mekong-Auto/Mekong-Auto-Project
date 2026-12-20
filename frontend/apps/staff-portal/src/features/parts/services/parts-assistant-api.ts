import { env } from '@mekong/config';

export const PARTS_ASSISTANT_MAX_MESSAGE_LENGTH = 2000;
const HEALTH_TIMEOUT_MS = 5000;
const CHAT_TIMEOUT_MS = 40000;

export interface PartsAssistantHealthDTO {
  status: string;
  enabled: boolean;
}

export type PartsAssistantChatStatus =
  | 'ok'
  | 'placeholder'
  | 'llm_not_configured'
  | 'llm_timeout'
  | 'llm_rate_limited'
  | 'llm_unavailable'
  | 'llm_error'
  | 'max_tool_calls_reached'
  | (string & {});

export interface PartsAssistantChatResponseDTO {
  conversation_id: string;
  answer: string;
  status: PartsAssistantChatStatus;
}

export type PartsAssistantErrorCode =
  | 'DISABLED'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'INVALID_REQUEST'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'SERVER';

export class PartsAssistantApiError extends Error {
  readonly status: number;
  readonly code: PartsAssistantErrorCode;

  constructor(message: string, status: number, code: PartsAssistantErrorCode) {
    super(message);
    this.name = 'PartsAssistantApiError';
    this.status = status;
    this.code = code;
  }
}

export function resolvePartsAssistantBaseUrl(): string {
  const configured = (import.meta.env.VITE_AI_API_URL as string | undefined)?.trim();
  const root = (configured || env.authApiUrl || 'http://localhost:8080').trim().replace(/\/+$/, '');
  return `${root}/api/v1/ai/parts-assistant`;
}

function isAbortError(err: unknown): boolean {
  return (err instanceof DOMException || err instanceof Error) && err.name === 'AbortError';
}

function buildAuthHeaders(accessToken?: string | null): Record<string, string> {
  const trimmed = accessToken?.trim();
  if (!trimmed) return {};
  const value = trimmed.toLowerCase().startsWith('bearer ') ? trimmed : `Bearer ${trimmed}`;
  return { Authorization: value };
}

function mapHttpError(status: number): PartsAssistantApiError {
  if (status === 503) {
    return new PartsAssistantApiError(
      'Trợ lý AI phụ tùng hiện đang tắt hoặc tạm thời không khả dụng.',
      status,
      'DISABLED',
    );
  }
  if (status === 429) {
    return new PartsAssistantApiError(
      'Bạn gửi yêu cầu quá nhanh. Vui lòng chờ một lát rồi thử lại.',
      status,
      'RATE_LIMITED',
    );
  }
  if (status === 401) {
    return new PartsAssistantApiError(
      'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
      status,
      'UNAUTHORIZED',
    );
  }
  if (status === 403) {
    return new PartsAssistantApiError(
      'Tài khoản hiện tại không có quyền sử dụng trợ lý tra cứu phụ tùng.',
      status,
      'FORBIDDEN',
    );
  }
  if (status === 400 || status === 422) {
    return new PartsAssistantApiError(
      'Nội dung câu hỏi không hợp lệ hoặc vượt quá giới hạn ký tự cho phép.',
      status,
      'INVALID_REQUEST',
    );
  }
  return new PartsAssistantApiError(
    'Dịch vụ trợ lý AI đang gặp sự cố. Vui lòng thử lại sau.',
    status,
    'SERVER',
  );
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw mapHttpError(response.status);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new PartsAssistantApiError(
        'Phản hồi từ dịch vụ trợ lý AI không đúng định dạng JSON.',
        response.status,
        'SERVER',
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new PartsAssistantApiError(
        'Phản hồi từ dịch vụ trợ lý AI không đúng định dạng JSON.',
        response.status,
        'SERVER',
      );
    }
  } catch (err: unknown) {
    if (err instanceof PartsAssistantApiError) {
      throw err;
    }
    if (isAbortError(err)) {
      if (timedOut) {
        throw new PartsAssistantApiError(
          'Trợ lý AI phản hồi quá thời gian chờ. Vui lòng thử lại.',
          408,
          'TIMEOUT',
        );
      }
      throw err;
    }
    throw new PartsAssistantApiError(
      'Không thể kết nối tới dịch vụ trợ lý AI. Vui lòng kiểm tra kết nối mạng hoặc thử lại sau.',
      0,
      'NETWORK',
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function checkPartsAssistantHealth(options?: {
  accessToken?: string | null;
  signal?: AbortSignal;
}): Promise<PartsAssistantHealthDTO> {
  const url = `${resolvePartsAssistantBaseUrl()}/health`;
  const data = await fetchJsonWithTimeout<PartsAssistantHealthDTO>(
    url,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...buildAuthHeaders(options?.accessToken),
      },
    },
    HEALTH_TIMEOUT_MS,
    options?.signal,
  );
  return {
    status: typeof data?.status === 'string' ? data.status : 'UNKNOWN',
    enabled: Boolean(data?.enabled),
  };
}

export async function sendPartsAssistantMessage(params: {
  message: string;
  conversationId?: string | null;
  accessToken?: string | null;
  signal?: AbortSignal;
}): Promise<PartsAssistantChatResponseDTO> {
  const normalizedMessage = params.message.trim();
  if (!normalizedMessage) {
    throw new PartsAssistantApiError('Vui lòng nhập nội dung câu hỏi.', 400, 'INVALID_REQUEST');
  }
  if (normalizedMessage.length > PARTS_ASSISTANT_MAX_MESSAGE_LENGTH) {
    throw new PartsAssistantApiError(
      `Câu hỏi vượt quá giới hạn ${PARTS_ASSISTANT_MAX_MESSAGE_LENGTH} ký tự.`,
      400,
      'INVALID_REQUEST',
    );
  }

  const payload: { message: string; conversation_id?: string } = {
    message: normalizedMessage,
  };
  const normalizedConversationId = params.conversationId?.trim();
  if (normalizedConversationId) {
    payload.conversation_id = normalizedConversationId;
  }

  const url = `${resolvePartsAssistantBaseUrl()}/chat`;
  const data = await fetchJsonWithTimeout<PartsAssistantChatResponseDTO>(
    url,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...buildAuthHeaders(params.accessToken),
      },
      body: JSON.stringify(payload),
    },
    CHAT_TIMEOUT_MS,
    params.signal,
  );

  if (
    !data ||
    typeof data.conversation_id !== 'string' ||
    typeof data.answer !== 'string' ||
    typeof data.status !== 'string'
  ) {
    throw new PartsAssistantApiError(
      'Phản hồi từ dịch vụ trợ lý AI thiếu dữ liệu hợp lệ.',
      502,
      'SERVER',
    );
  }

  return data;
}
