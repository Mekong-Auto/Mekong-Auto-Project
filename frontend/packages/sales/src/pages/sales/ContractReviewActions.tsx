import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Modal, Textarea } from '@mekong/ui';
import { Download } from 'lucide-react';
import { refreshContractWorkflow } from '../../features/sales/hooks/refresh-contract-workflow';
import {
  approveContractReview,
  CONTRACT_WORKFLOW_NOTE_MAX_LENGTH,
  contractErrorMessage,
  downloadSignedContractDocument,
  requestContractChanges,
  requestContractChangesReview,
  verifyContractSignature,
  type ContractReviewQueueItem,
  type ContractSignedDocument,
} from '../../features/sales/services/contracts';

type DownloadTarget = {
  contractId: string;
  contractNumber: string;
  accessToken: string;
};

export function ContractScanDownload({ contractId, contractNumber, accessToken, documentId, label, disabled }: DownloadTarget & {
  documentId: string;
  label: string;
  disabled?: boolean;
}) {
  const download = useMutation({
    mutationFn: () => downloadSignedContractDocument(contractId, documentId, accessToken),
    onSuccess: (file) => {
      const contentType = file.type.split(';')[0].trim();
      const extension = contentType === 'application/pdf' ? 'pdf' : contentType === 'image/jpeg' ? 'jpg' : 'png';
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${contractNumber.replace(/[^A-Za-z0-9._-]/g, '_')}-signed.${extension}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  return (
    <div className="space-y-1">
      <Button type="button" size="sm" variant="outline" disabled={disabled || download.isPending}
        onClick={() => download.mutate()}>
        <Download size={13} /> {download.isPending ? 'Đang tải bản scan…' : label}
      </Button>
      {download.isError && <p role="alert" className="text-xs text-red-800">{contractErrorMessage(download.error)}</p>}
    </div>
  );
}

const actions = {
  approve: { label: 'Duyệt hợp đồng', success: 'Đã duyệt hợp đồng', requiresNote: false },
  changes: { label: 'Yêu cầu chỉnh sửa', success: 'Đã gửi yêu cầu chỉnh sửa hợp đồng', requiresNote: true },
  verify: { label: 'Xác minh chữ ký', success: 'Đã xác minh chữ ký hợp đồng', requiresNote: false },
  resubmit: { label: 'Yêu cầu nộp lại bản scan', success: 'Đã gửi yêu cầu nộp lại bản scan hợp đồng', requiresNote: true },
} as const;

type Action = keyof typeof actions;

export function ContractReviewActions({ contractId, contractNumber, accessToken, status, scan, onSuccess }: DownloadTarget & {
  status: ContractReviewQueueItem['workflowStatus'];
  scan: ContractSignedDocument | null | undefined;
  onSuccess: (message: string) => void;
}) {
  const client = useQueryClient();
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState('');
  const review = status === 'PENDING_REVIEW';
  const pendingScan = scan?.status === 'PENDING' ? scan : null;
  const selected = action ? actions[action] : null;

  const decision = useMutation({
    mutationFn: (selectedAction: Action) => {
      switch (selectedAction) {
        case 'approve': return approveContractReview(contractId, accessToken);
        case 'changes': return requestContractChangesReview(contractId, note, accessToken);
        case 'verify': return verifyContractSignature(contractId, accessToken);
        case 'resubmit': return requestContractChanges(contractId, note, accessToken);
      }
    },
    onSuccess: async (workflow, selectedAction) => {
      setAction(null);
      onSuccess(`${actions[selectedAction].success} ${contractNumber}.`);
      await refreshContractWorkflow(client, workflow);
    },
  });

  const open = (next: Action) => {
    decision.reset();
    setNote('');
    setAction(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start gap-1.5">
        {pendingScan && !review && (
          <ContractScanDownload key={pendingScan.id} contractId={contractId} contractNumber={contractNumber}
            accessToken={accessToken} documentId={pendingScan.id} label="Tải bản scan đã nộp" disabled={decision.isPending} />
        )}
        <Button type="button" size="sm" variant="outline" disabled={decision.isPending || (!review && !pendingScan)}
          onClick={() => open(review ? 'changes' : 'resubmit')}>
          {actions[review ? 'changes' : 'resubmit'].label}
        </Button>
        <Button type="button" size="sm" disabled={decision.isPending || (!review && !pendingScan)}
          onClick={() => open(review ? 'approve' : 'verify')}>
          {actions[review ? 'approve' : 'verify'].label}
        </Button>
      </div>
      {!review && !pendingScan && <p className="text-xs text-muted">Chưa có bản scan hợp lệ đang chờ xác minh.</p>}
      {selected && action && (
        <Modal open onClose={() => { if (!decision.isPending) setAction(null); }} title={selected.label} footer={
          <>
            <Button type="button" variant="ghost" disabled={decision.isPending} onClick={() => setAction(null)}>Quay lại</Button>
            <Button type="button" disabled={decision.isPending || (selected.requiresNote && !note.trim())}
              onClick={() => decision.mutate(action)}>
              {decision.isPending ? 'Đang xử lý…' : 'Xác nhận'}
            </Button>
          </>
        }>
          <div className="space-y-3">
            <p>Hợp đồng <strong>{contractNumber}</strong></p>
            {selected.requiresNote && (
              <Field label="Ghi chú cho nhân viên" required>
                <Textarea required maxLength={CONTRACT_WORKFLOW_NOTE_MAX_LENGTH} rows={4}
                  disabled={decision.isPending} value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
            )}
            {action === 'verify' && <p>Xác nhận đã kiểm tra bản scan có chữ ký của hai bên.</p>}
            {decision.isError && <p role="alert" className="text-xs text-red-800">{contractErrorMessage(decision.error)}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}
