import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, formatVND } from '@mekong/ui';
import {
  formatRegistrationMoney,
  getRegistrationExpense,
  getRegistrationExpenseFinanceSummary,
  saveRegistrationEstimate,
  type RegistrationEstimate,
} from '../../features/sales/services/registration-expenses';

const FEES: { field: keyof RegistrationEstimate; label: string }[] = [
  { field: 'taxFeeEstimated', label: 'Lệ phí trước bạ' },
  { field: 'plateFeeEstimated', label: 'Phí biển số' },
  { field: 'inspectionFeeEstimated', label: 'Phí đăng kiểm' },
  { field: 'serviceFee', label: 'Phí dịch vụ đăng ký' },
];

export function ContractRegistrationExpense({
  id,
  token,
  canEdit,
}: {
  id: string;
  token: string;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['sales', 'registration-expense', id];
  const query = useQuery({ queryKey, queryFn: () => getRegistrationExpense(id, token) });
  const expense = query.data;
  const financeQuery = useQuery({
    queryKey: ['finance', 'registration-expense', expense?.id],
    enabled: Boolean(expense?.id),
    retry: false,
    queryFn: () => getRegistrationExpenseFinanceSummary(expense!.id, token),
  });
  const finance = financeQuery.data;
  const actualSpent = finance ? finance.totalActualSpent : expense?.totalActualSpent;
  const differenceAmount =
    actualSpent === null || actualSpent === undefined
      ? null
      : (finance?.differenceAmount ?? expense?.refundOrSupplementAmount ?? null);
  const [editing, setEditing] = useState(false);
  const [validation, setValidation] = useState('');
  const save = useMutation({
    mutationFn: (values: RegistrationEstimate) =>
      saveRegistrationEstimate(id, token, values, Boolean(expense)),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKey, updated);
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ['finance', 'registration-expense', updated.id] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      FEES.map(({ field }) => [
        field,
        String(data.get(field) ?? '')
          .trim()
          .replace(',', '.'),
      ]),
    ) as Record<keyof RegistrationEstimate, string>;
    if (!Object.values(values).every((value) => /^\d{1,13}(\.\d{1,2})?$/.test(value))) {
      setValidation('Nhập số tiền VND không âm, tối đa hai chữ số thập phân.');
      return;
    }
    setValidation('');
    save.mutate(values);
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h2 className="text-sm font-extrabold">Chi phí đăng ký ngoài hợp đồng</h2>
        <p className="text-xs text-muted">
          Theo dõi dự toán, số đã thu hộ và chi thực tế riêng với tiền mua xe.
        </p>
      </div>
      {query.isPending && (
        <p role="status" className="text-sm">
          Đang tải chi phí đăng ký…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-red-700">
          {query.error.message}{' '}
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            Tải lại
          </Button>
        </p>
      )}
      {expense && (
        <div className="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <p>
            Dự toán <strong>{formatVND(Number(finance?.estimatedTotal ?? expense.estimatedTotal))}</strong>
          </p>
          <p>
            Đã thu hộ <strong>{formatVND(Number(finance?.totalCollected ?? expense.totalCollected))}</strong>
          </p>
          <p>
            Chi thực tế <strong>{formatRegistrationMoney(actualSpent)}</strong>
          </p>
          <p>
            Chênh lệch <strong>{formatRegistrationMoney(differenceAmount)}</strong>
          </p>
        </div>
      )}
      {financeQuery.isError && expense && (
        <p role="alert" className="text-xs text-amber-800">
          Chưa lấy được số liệu thu chi hộ từ Finance ({financeQuery.error.message}).
        </p>
      )}
      {query.isSuccess && !expense && (
        <p className="text-sm text-muted">Chưa lập dự toán riêng cho hợp đồng này.</p>
      )}
      {editing && canEdit && (
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {FEES.map(({ field, label }) => (
              <label className="block space-y-1 text-xs" key={field}>
                {label} (VND)
                <input
                  className="w-full rounded-lg border border-line px-3 py-2 text-sm"
                  name={field}
                  inputMode="decimal"
                  defaultValue={expense?.[field] ?? '0'}
                  disabled={save.isPending}
                />
              </label>
            ))}
          </div>
          {(validation || save.error) && (
            <p role="alert" className="text-sm text-red-700">
              {validation || save.error?.message}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              Lưu dự toán
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => setEditing(false)}
            >
              Đóng
            </Button>
          </div>
        </form>
      )}
      {!editing && canEdit && query.isSuccess && (!expense || expense.status === 'PREPARING') && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setValidation('');
            save.reset();
            setEditing(true);
          }}
        >
          {expense ? 'Cập nhật dự toán' : 'Lập dự toán'}
        </Button>
      )}
    </Card>
  );
}
