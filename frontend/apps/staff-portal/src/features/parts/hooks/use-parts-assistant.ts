import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  PARTS_ASSISTANT_MAX_MESSAGE_LENGTH,
  PartsAssistantApiError,
  checkPartsAssistantHealth,
  isAbortError,
  sendPartsAssistantMessage,
  type PartsAssistantChatStatus,
} from '../services/parts-assistant-api';

export const PARTS_ASSISTANT_ALLOWED_ROLES = [
  'WAREHOUSE_STAFF',
  'TECHNICIAN',
  'SERVICE_ADVISOR',
  'WARRANTY_SPECIALIST',
] as const;

const ALLOWED_ROLE_SET = new Set<string>(PARTS_ASSISTANT_ALLOWED_ROLES);
const INVENTORY_ROLE_SET = new Set<string>(['WAREHOUSE_STAFF', 'SERVICE_ADVISOR']);

export function normalizeAssistantRole(role: string): string {
  const upper = role.trim().toUpperCase();
  return upper.startsWith('ROLE_') ? upper.slice('ROLE_'.length) : upper;
}

export function canUsePartsAssistant(roles?: readonly string[] | null): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((role) => ALLOWED_ROLE_SET.has(normalizeAssistantRole(role)));
}

export function canUsePartsInventoryTools(roles?: readonly string[] | null): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((role) => INVENTORY_ROLE_SET.has(normalizeAssistantRole(role)));
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status?: PartsAssistantChatStatus;
  tone?: 'default' | 'warn' | 'error';
  toolsUsed?: string[];
  retryPrompt?: string;
  createdAt: string;
}

const DEGRADED_STATUSES = new Set<string>([
  'placeholder',
  'llm_not_configured',
  'llm_timeout',
  'llm_rate_limited',
  'llm_unavailable',
  'llm_error',
  'max_tool_calls_reached',
]);

function useSafeAssistantAuth(): {
  userId: string | null;
  roles: readonly string[] | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  hasAuthProvider: boolean;
} {
  try {
    const auth = useAuth();
    return {
      userId: auth.user?.id ?? null,
      roles: auth.user?.roles ?? null,
      accessToken: auth.session?.accessToken ?? null,
      isAuthenticated: auth.isAuthenticated,
      hasAuthProvider: true,
    };
  } catch {
    return {
      userId: null,
      roles: null,
      accessToken: null,
      isAuthenticated: true,
      hasAuthProvider: false,
    };
  }
}

function createMessageId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function resolveReplyTone(status: PartsAssistantChatStatus): 'default' | 'warn' | 'error' {
  if (status === 'ok') return 'default';
  if (status === 'llm_rate_limited' || status === 'max_tool_calls_reached' || status === 'placeholder') {
    return 'warn';
  }
  return DEGRADED_STATUSES.has(status) ? 'error' : 'default';
}

export function usePartsAssistant() {
  const queryClient = useQueryClient();
  const { userId, roles, accessToken, isAuthenticated, hasAuthProvider } = useSafeAssistantAuth();

  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  const inFlightControllerRef = useRef<AbortController | null>(null);
  const previousUserIdRef = useRef<string | null>(userId);
  const canQueryHealth = hasAuthProvider ? isAuthenticated && canUsePartsAssistant(roles) : true;
  const canViewInventorySummary = hasAuthProvider
    ? isAuthenticated && canUsePartsInventoryTools(roles)
    : true;
  const hasAccessToken = Boolean(accessToken);

  const healthQuery = useQuery({
    queryKey: ['parts-assistant-health', hasAccessToken],
    enabled: canQueryHealth,
    queryFn: ({ signal }) => checkPartsAssistantHealth({ accessToken, signal }),
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const resetConversation = useCallback(() => {
    inFlightControllerRef.current?.abort();
    inFlightControllerRef.current = null;
    setIsSending(false);
    setMessages([]);
    setConversationId(null);
    setInputError(null);
  }, []);

  useEffect(() => {
    if (previousUserIdRef.current !== userId) {
      previousUserIdRef.current = userId;
      resetConversation();
    }
  }, [resetConversation, userId]);

  useEffect(() => {
    return () => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
    };
  }, []);

  const isEnabled = Boolean(canQueryHealth && healthQuery.data?.enabled);

  const sendMessage = useCallback(
    async (rawText: string): Promise<boolean> => {
      if (isSending) return false;

      const text = rawText.trim();
      if (!text) {
        setInputError('Vui lòng nhập câu hỏi cần tra cứu.');
        return false;
      }
      if (text.length > PARTS_ASSISTANT_MAX_MESSAGE_LENGTH) {
        setInputError(`Câu hỏi không được vượt quá ${PARTS_ASSISTANT_MAX_MESSAGE_LENGTH} ký tự.`);
        return false;
      }

      setInputError(null);
      const userMessage: AssistantChatMessage = {
        id: createMessageId('user'),
        role: 'user',
        content: text,
        tone: 'default',
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage]);
      setIsSending(true);

      const controller = new AbortController();
      inFlightControllerRef.current = controller;

      try {
        const reply = await sendPartsAssistantMessage({
          message: text,
          conversationId,
          accessToken,
          signal: controller.signal,
        });

        const tone = resolveReplyTone(reply.status);
        setConversationId(reply.conversation_id);
        setMessages((prev) => [
          ...prev,
          {
            id: createMessageId('assistant'),
            role: 'assistant',
            content: reply.answer,
            status: reply.status,
            tone,
            toolsUsed: reply.tools_used ?? [],
            retryPrompt: tone !== 'default' && reply.status !== 'placeholder' ? text : undefined,
            createdAt: new Date().toISOString(),
          },
        ]);
        return true;
      } catch (err: unknown) {
        if (isAbortError(err)) {
          return false;
        }

        const isApiError = err instanceof PartsAssistantApiError;
        const message = isApiError
          ? err.message
          : 'Không thể gửi yêu cầu tới trợ lý AI. Vui lòng thử lại sau.';
        const tone = isApiError && err.code === 'RATE_LIMITED' ? 'warn' : 'error';

        if (isApiError && err.code === 'DISABLED') {
          queryClient.setQueryData(['parts-assistant-health', hasAccessToken], {
            status: 'UP',
            enabled: false,
          });
        }

        setMessages((prev) => [
          ...prev,
          {
            id: createMessageId('error'),
            role: 'assistant',
            content: message,
            tone,
            retryPrompt:
              isApiError && (err.code === 'DISABLED' || err.code === 'UNAUTHORIZED' || err.code === 'FORBIDDEN')
                ? undefined
                : text,
            createdAt: new Date().toISOString(),
          },
        ]);
        return false;
      } finally {
        if (inFlightControllerRef.current === controller) {
          inFlightControllerRef.current = null;
          setIsSending(false);
        }
      }
    },
    [accessToken, conversationId, hasAccessToken, isSending, queryClient],
  );

  const clearInputError = useCallback(() => {
    setInputError(null);
  }, []);

  return {
    isEnabled,
    isCheckingHealth: canQueryHealth && healthQuery.isLoading,
    canViewInventorySummary,
    messages,
    conversationId,
    isSending,
    inputError,
    sendMessage,
    resetConversation,
    clearInputError,
  };
}
