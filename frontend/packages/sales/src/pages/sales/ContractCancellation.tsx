import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Modal, Textarea } from '@mekong/ui';
import { Link } from 'react-router-dom';
import { invalidateContractWorkflow } from '../../features/sales/hooks/refresh-contract-workflow';
import { cancelContract, CONTRACT_CANCELLATION_REASON_MAX_LENGTH, contractErrorMessage, type SalesContract } from '../../features/sales/services/contracts';
import { useSalesBasePath } from './sales-navigation';

export function ContractCancellation({ contract, accessToken, allowed }: {
  contract: SalesContract;
  accessToken: string;
  allowed: boolean;
}) {
  const client = useQueryClient();
  const salesBasePath = useSalesBasePath();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const cancel = useMutation({
    mutationFn: () => cancelContract(contract.id, reason, accessToken),
    onSuccess: async (result) => {
      setOpen(false);
      const detailKey = ['sales', 'contract', contract.id];
      await client.cancelQueries({ queryKey: detailKey, exact: true });
      client.setQueryData(detailKey, result.contract);
      await Promise.all([
        invalidateContractWorkflow(client, contract.id),
        ...['vin-reservations', 'vin-inventory', 'approval-vin-reservations', 'contract-candidates', 'contract-vin-inventory']
          .map((key) => client.invalidateQueries({ queryKey: ['sales', key] })),
      ]);
    },
  });

  return (
    <>
      {allowed && (
        <Button type="button" size="sm" variant="outline" disabled={cancel.isPending} onClick={() => {
          cancel.reset();
          setReason('');
          setOpen(true);
        }}>Hủy hợp đồng</Button>
      )}
      {cancel.data && (
        <div role="status" className="space-y-1 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
          <p>Đã hủy hợp đồng {contract.contractNumber}.</p>
          {cancel.data.reservationStatus === 'LOCKED' ? (
            <p>VIN vẫn đang khóa cọc. Quản lý có thể xử lý tại <Link className="font-bold underline"
              to={`${salesBasePath}/vin-holds${contract.quotationId ? `?${new URLSearchParams({ quotationId: contract.quotationId })}` : ''}`}>màn Giữ VIN</Link>.</p>
          ) : cancel.data.reservationStatus && <p>Lượt giữ VIN đã kết thúc.</p>}
        </div>
      )}
      {allowed && open && (
        <Modal open title="Hủy hợp đồng" onClose={() => { if (!cancel.isPending) setOpen(false); }} footer={
          <>
            <Button type="button" variant="ghost" disabled={cancel.isPending} onClick={() => setOpen(false)}>Quay lại</Button>
            <Button type="button" variant="danger" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate()}>
              {cancel.isPending ? 'Đang hủy…' : 'Xác nhận hủy hợp đồng'}
            </Button>
          </>
        }>
          <div className="space-y-3">
            <p>Hủy {contract.contractNumber} và ghi lý do vào lịch sử hợp đồng.</p>
            <Field label="Lý do hủy" required>
              <Textarea value={reason} required rows={4} maxLength={CONTRACT_CANCELLATION_REASON_MAX_LENGTH}
                onChange={(event) => setReason(event.target.value)} disabled={cancel.isPending} />
            </Field>
            {cancel.isError && <p role="alert" className="text-xs text-red-800">{contractErrorMessage(cancel.error)}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
