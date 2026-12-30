import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Bot, Check, Copy, Database, RefreshCw, Search } from 'lucide-react';
import { cn } from '@mekong/ui';
import type { AssistantChatMessage } from '../hooks/use-parts-assistant';
import { PartsAssistantMarkdown } from './PartsAssistantMarkdown';

const WAREHOUSE_QUICK_PROMPTS = [
  'Tìm phụ tùng lọc gió và kiểm tra tồn kho, vị trí kho',
  'Liệt kê các phụ tùng đang sắp hết hàng',
  'Xem đề xuất đặt hàng bổ sung và lượng hàng OEM đang về',
  'Tra cứu phụ tùng má phanh và mã thay thế còn hàng',
] as const;

const TECHNICIAN_QUICK_PROMPTS = [
  'Tìm phụ tùng lọc gió và xem tồn khả dụng, vị trí kho',
  'Tra cứu phụ tùng má phanh và mã thay thế còn hàng',
  'Xem thông tin bảo hành và giá bán của mã phụ tùng lọc dầu',
] as const;

const WAREHOUSE_WELCOME_DESCRIPTION =
  'Hỏi nhanh mã phụ tùng, giá bán lẻ, tồn kho thực tế, vị trí kệ, cảnh báo tồn thấp, đề xuất đặt hàng OEM, mã thay thế hoặc tiến độ phụ tùng theo lệnh sửa chữa (Job Card). Trợ lý hoạt động ở chế độ chỉ đọc và không thay đổi dữ liệu kho.';

const TECHNICIAN_WELCOME_DESCRIPTION =
  'Hỏi nhanh mã phụ tùng, giá bán lẻ, thời hạn bảo hành, tồn khả dụng, vị trí kệ, mã thay thế còn hàng hoặc kiểm tra đủ hàng / backorder theo mã lệnh sửa chữa (Job Card). Trợ lý hoạt động ở chế độ chỉ đọc và không thay đổi dữ liệu kho.';

const TOOL_LABELS: Readonly<Record<string, string>> = {
  search_parts: 'Danh mục phụ tùng',
  get_part_by_code: 'Chi tiết phụ tùng',
  get_part_by_id: 'Chi tiết phụ tùng',
  check_inventory: 'Tồn kho',
  list_low_stock_parts: 'Cảnh báo tồn thấp',
  list_reorder_suggestions: 'Đề xuất đặt hàng',
  get_substitutes: 'Phụ tùng thay thế',
  list_substitutes_by_id: 'Phụ tùng thay thế',
  get_job_card_parts: 'Phụ tùng Job Card',
  preview_job_card_parts: 'Kiểm tra đủ hàng Job Card',
  get_job_card_backorders: 'Backorder Job Card',
};

function formatToolBadges(toolsUsed?: string[]): string[] {
  if (!toolsUsed || toolsUsed.length === 0) return [];
  const labels: string[] = [];
  for (const name of toolsUsed) {
    const label = TOOL_LABELS[name];
    if (label && !labels.includes(label)) {
      labels.push(label);
    }
  }
  return labels;
}

interface PartsAssistantMessageListProps {
  messages: AssistantChatMessage[];
  isSending: boolean;
  canViewInventorySummary?: boolean;
  onSelectPrompt: (prompt: string) => void;
  onRetryPrompt?: (prompt: string) => void;
}

export function PartsAssistantMessageList({
  messages,
  isSending,
  canViewInventorySummary = true,
  onSelectPrompt,
  onRetryPrompt,
}: PartsAssistantMessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const quickPrompts = canViewInventorySummary ? WAREHOUSE_QUICK_PROMPTS : TECHNICIAN_QUICK_PROMPTS;
  const welcomeDescription = canViewInventorySummary
    ? WAREHOUSE_WELCOME_DESCRIPTION
    : TECHNICIAN_WELCOME_DESCRIPTION;

  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isSending]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (id: string, content: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1500);
    } catch {
      // Clipboard API may be blocked in non-secure contexts; ignore silently.
    }
  };

  if (messages.length === 0 && !isSending) {
    return (
      <div className="flex flex-col gap-4 py-2">
        <div className="rounded-xl border border-line bg-mist/70 p-4">
          <div className="flex items-center gap-2 text-[13px] font-bold text-ink">
            <Bot size={16} className="shrink-0 text-brand-600" aria-hidden="true" />
            <span>Sẵn sàng tra cứu dữ liệu kho phụ tùng</span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            {welcomeDescription}
          </p>
        </div>

        <div>
          <p className="eyebrow mb-2">Gợi ý tra cứu nhanh</p>
          <div className="flex flex-col gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSelectPrompt(prompt)}
                className="flex items-start gap-2.5 rounded-xl border border-line bg-white px-3.5 py-2.5 text-left text-[12.5px] font-medium text-ink transition-colors hover:border-brand-300 hover:bg-brand-50/50"
              >
                <Search size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                <span>{prompt}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Nội dung hội thoại trợ lý phụ tùng"
      className="flex flex-col gap-3"
    >
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        const isWarn = msg.tone === 'warn';
        const isError = msg.tone === 'error';
        const toolBadges = !isUser ? formatToolBadges(msg.toolsUsed) : [];
        const canCopy = !isUser && !isWarn && !isError && msg.content.trim().length > 0;
        const canRetry = !isUser && Boolean(msg.retryPrompt) && Boolean(onRetryPrompt);
        const isCopied = copiedId === msg.id;

        return (
          <div
            key={msg.id}
            className={cn('flex flex-col gap-1', isUser ? 'items-end' : 'items-start')}
          >
            <span className="px-1 text-[11px] font-semibold text-muted">
              {isUser ? 'Bạn' : 'Trợ lý phụ tùng'}
            </span>
            <div
              role={isError ? 'alert' : undefined}
              className={cn(
                'max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed break-words',
                isUser && 'whitespace-pre-wrap rounded-br-sm bg-ink text-white',
                !isUser && !isWarn && !isError && 'rounded-bl-sm border border-line bg-mist/70 text-ink',
                isWarn && 'rounded-bl-sm border border-amber-200 bg-amber-50 text-amber-900',
                isError && 'rounded-bl-sm border border-red-200 bg-red-50 text-red-800',
              )}
            >
              {isWarn || isError ? (
                <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold">
                  {isError ? (
                    <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
                  )}
                  <span>{isError ? 'Không thể hoàn tất yêu cầu' : 'Lưu ý hệ thống'}</span>
                </div>
              ) : null}

              {isUser ? <p>{msg.content}</p> : <PartsAssistantMarkdown content={msg.content} />}

              {toolBadges.length > 0 ? (
                <div
                  aria-label="Nguồn dữ liệu đã tra cứu"
                  className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2"
                >
                  <Database size={11} className="shrink-0 text-muted" aria-hidden="true" />
                  {toolBadges.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center rounded-full border border-line bg-white px-2 py-0.5 text-[10.5px] font-semibold text-muted"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {canCopy || canRetry ? (
              <div className="flex items-center gap-2 px-1">
                {canCopy ? (
                  <button
                    type="button"
                    onClick={() => void handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted transition-colors hover:text-ink"
                  >
                    {isCopied ? (
                      <Check size={12} className="text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy size={12} aria-hidden="true" />
                    )}
                    <span>{isCopied ? 'Đã sao chép' : 'Sao chép'}</span>
                  </button>
                ) : null}
                {canRetry && msg.retryPrompt ? (
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => onRetryPrompt?.(msg.retryPrompt!)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 transition-colors hover:text-brand-800 disabled:opacity-50"
                  >
                    <RefreshCw size={12} aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}

      {isSending ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 self-start rounded-2xl rounded-bl-sm border border-line bg-mist/70 px-3.5 py-2.5 text-[12.5px] font-medium text-muted"
        >
          <span className="pulse-soft inline-block size-2 rounded-full bg-brand-600" aria-hidden="true" />
          <span>Đang tra cứu dữ liệu phụ tùng...</span>
        </div>
      ) : null}

      <div ref={bottomRef} />
    </div>
  );
}
