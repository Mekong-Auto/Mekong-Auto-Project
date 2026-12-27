import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, FileText, Save } from 'lucide-react';
import {
  describeWorkshopError,
  updateStaffJobCardTask,
  type StaffJobTask,
} from '@mekong/api-client';
import { Button, Textarea } from '@mekong/ui';

export interface TechnicianTaskNotesProps {
  jobCardId: string;
  taskId: string;
  notes?: string | null;
  disabled?: boolean;
  onSaved?: (task: StaffJobTask) => void;
}

/**
 * Ô ghi chú kết quả dành cho kỹ thuật viên.
 * BE chỉ cho KTV PATCH đúng trường `notes` của task được giao (TECHNICIAN_NOTES_ONLY).
 */
export function TechnicianTaskNotes({
  jobCardId,
  taskId,
  notes,
  disabled = false,
  onSaved,
}: TechnicianTaskNotesProps) {
  const [draft, setDraft] = useState(notes ?? '');
  const [open, setOpen] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(notes ?? '');
    setSavedMessage(null);
    setError(null);
  }, [taskId, notes]);

  const saveMutation = useMutation({
    mutationFn: () =>
      updateStaffJobCardTask(jobCardId, taskId, { notes: draft.trim() }),
    onSuccess: (updatedTask) => {
      setError(null);
      setDraft(updatedTask?.notes ?? draft.trim());
      setSavedMessage('Đã lưu ghi chú');
      if (updatedTask) onSaved?.(updatedTask);
    },
    onError: (mutationError) => {
      setSavedMessage(null);
      setError(describeWorkshopError(mutationError, 'Không lưu được ghi chú. Thử lại sau.'));
    },
  });

  return (
    <div className="mt-2">
      <Button
        size="sm"
        variant="outline"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <FileText size={12} /> {open ? 'Ẩn ghi chú kết quả' : 'Ghi chú kết quả'}
      </Button>
      {open ? (
        <div className="mt-2 rounded-xl border border-line bg-mist/40 p-2.5">
          <label
            htmlFor={`task-notes-${taskId}`}
            className="mb-1 block text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase"
          >
            Ghi chú kết quả
          </label>
          <Textarea
            id={`task-notes-${taskId}`}
            aria-label="Ghi chú kết quả"
            value={draft}
            disabled={disabled || saveMutation.isPending}
            onChange={(event) => {
              setDraft(event.target.value);
              setSavedMessage(null);
              setError(null);
            }}
            placeholder="Tình trạng thực tế, số đo, phụ tùng đã thay, lưu ý cho cố vấn/quản đốc…"
            className="min-h-20 text-[11.5px]"
          />
          {error ? (
            <p className="mt-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-red-700">
              {error}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={disabled || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save size={12} /> {saveMutation.isPending ? 'Đang lưu…' : 'Lưu ghi chú'}
            </Button>
            {savedMessage ? (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700">
                <CheckCircle2 size={12} /> {savedMessage}
              </span>
            ) : null}
            {disabled ? (
              <span className="text-[10.5px] text-muted">
                Hạng mục đã hoàn thành/huỷ hoặc lệnh đã khoá — không sửa ghi chú.
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
