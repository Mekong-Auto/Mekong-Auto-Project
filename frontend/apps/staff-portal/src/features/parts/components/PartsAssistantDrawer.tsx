import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Bot, RotateCcw, Send } from 'lucide-react';
import { Badge, Button, Drawer } from '@mekong/ui';
import { usePartsAssistant } from '../hooks/use-parts-assistant';
import { PARTS_ASSISTANT_MAX_MESSAGE_LENGTH } from '../services/parts-assistant-api';
import { PartsAssistantMessageList } from './PartsAssistantMessageList';

export function PartsAssistantDrawer() {
  const {
    isEnabled,
    canViewInventorySummary,
    messages,
    isSending,
    inputError,
    sendMessage,
    resetConversation,
    clearInputError,
  } = usePartsAssistant();

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const launcherRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isEnabled && open) {
      setOpen(false);
      wasOpenRef.current = false;
      return;
    }
    if (open) {
      wasOpenRef.current = true;
      textareaRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
  }, [isEnabled, open]);

  if (!isEnabled) {
    return null;
  }

  const submitDraft = async () => {
    if (isSending) return;
    const current = draft;
    if (!current.trim()) {
      await sendMessage(current);
      return;
    }
    setDraft('');
    const ok = await sendMessage(current);
    if (!ok && current.trim().length > PARTS_ASSISTANT_MAX_MESSAGE_LENGTH) {
      setDraft(current);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitDraft();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submitDraft();
    }
  };

  const handleSelectPrompt = (prompt: string) => {
    if (isSending) return;
    setDraft('');
    void sendMessage(prompt);
  };

  const handleReset = () => {
    resetConversation();
    setDraft('');
    textareaRef.current?.focus();
  };

  const remainingChars = PARTS_ASSISTANT_MAX_MESSAGE_LENGTH - draft.length;

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Mở trợ lý AI phụ tùng"
        className="fixed right-5 bottom-5 z-[60] inline-flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-bold text-white shadow-lg transition-colors hover:bg-ink-2 active:bg-ink-3"
      >
        <Bot size={18} aria-hidden="true" />
        <span>Trợ lý phụ tùng</span>
      </button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        width="md"
        title={
          <span className="inline-flex items-center gap-2">
            <span>Trợ lý AI Phụ tùng</span>
            <Badge tone="brand">Chỉ đọc</Badge>
          </span>
        }
        sub="Tra cứu danh mục, tồn kho, vị trí kho và mã thay thế"
        footer={
          <form onSubmit={handleSubmit} className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="parts-assistant-input" className="sr-only">
                  Nhập câu hỏi tra cứu phụ tùng
                </label>
                <textarea
                  ref={textareaRef}
                  id="parts-assistant-input"
                  rows={2}
                  value={draft}
                  maxLength={PARTS_ASSISTANT_MAX_MESSAGE_LENGTH}
                  disabled={isSending}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (inputError) clearInputError();
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Nhập mã, tên phụ tùng hoặc câu hỏi tồn kho... (Enter để gửi)"
                  className="w-full resize-none rounded-xl border border-line bg-mist/40 px-3 py-2 text-[13px] text-ink placeholder:text-muted/80 focus:border-brand-500 focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isSending || !draft.trim()}
                aria-label="Gửi câu hỏi"
                className="h-10 px-3.5"
              >
                <Send size={15} aria-hidden="true" />
                <span>Gửi</span>
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
              {inputError ? (
                <span role="alert" className="font-semibold text-red-600">
                  {inputError}
                </span>
              ) : (
                <span>Shift+Enter xuống dòng • Chỉ tra cứu, không chỉnh sửa kho</span>
              )}
              {remainingChars <= 300 ? (
                <span className={remainingChars < 50 ? 'font-bold text-amber-700' : undefined}>
                  {draft.length}/{PARTS_ASSISTANT_MAX_MESSAGE_LENGTH}
                </span>
              ) : null}
            </div>
          </form>
        }
      >
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2.5">
          <span className="text-[11.5px] font-medium text-muted">
            {messages.length > 0
              ? `${messages.filter((msg) => msg.role === 'user').length} lượt trao đổi trong phiên`
              : 'Phiên tra cứu mới'}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={messages.length === 0 && !isSending}
            className="h-7 px-2.5 text-[11.5px]"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Hội thoại mới</span>
          </Button>
        </div>

        <PartsAssistantMessageList
          messages={messages}
          isSending={isSending}
          canViewInventorySummary={canViewInventorySummary}
          onSelectPrompt={handleSelectPrompt}
          onRetryPrompt={handleSelectPrompt}
        />
      </Drawer>
    </>
  );
}
