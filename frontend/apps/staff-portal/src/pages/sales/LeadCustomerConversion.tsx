import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@mekong/ui';
import {
  useConvertLeadToCustomer,
  useLeadCustomerMatches,
} from '@mekong/sales/features/hooks/use-leads';
import type { LeadResponse } from '@mekong/sales/features/types';

export function LeadCustomerConversion({
  lead,
  canConvert,
}: {
  lead: LeadResponse;
  canConvert: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState('');
  const mutation = useConvertLeadToCustomer(lead.id);
  const converted = mutation.data ?? lead;
  const preview = useLeadCustomerMatches(lead.id, open && !converted.customerConvertedAt);
  if (converted.customerConvertedAt && converted.customerId) {
    return (
      <Link
        to={`/staff/sales/customers/${encodeURIComponent(converted.customerId)}`}
        className="block py-2 text-sm font-bold text-brand-700"
      >
        Xem hồ sơ Customer đã chuyển đổi
      </Link>
    );
  }
  if (!canConvert || lead.status === 'LOST') return null;
  const data = preview.data;
  const validSelection =
    data &&
    !data.matchesRequireManager &&
    (data.matches.length
      ? data.matches.some((match) => match.id === selection)
      : selection === 'new');
  return (
    <div className="space-y-2">
      <Button
        size="sm"
        onClick={() => {
          setSelection('');
          mutation.reset();
          setOpen(true);
        }}
      >
        Chuyển thành Customer
      </Button>
      {open ? (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="Chuyển Lead thành Customer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <h2 className="font-bold">Chuyển Lead thành Customer</h2>
            {preview.isPending ? <p role="status">Đang tìm hồ sơ phù hợp…</p> : null}
            {preview.isError ? (
              <div role="alert">
                <p>{preview.error.message}</p>
                <Button onClick={() => void preview.refetch()}>Thử lại</Button>
              </div>
            ) : null}
            {data?.matchesRequireManager ? (
              <p role="alert">Có hồ sơ cần quản lý xác minh. Vui lòng nhờ Sales Manager xử lý.</p>
            ) : null}
            {data && !data.matchesRequireManager ? (
              data.matches.length ? (
                <fieldset className="space-y-2">
                  <legend>Chọn hồ sơ Customer phù hợp</legend>
                  {data.matches.map((match) => (
                    <label key={match.id} className="block rounded border p-2">
                      <input
                        type="radio"
                        name={`customer-${lead.id}`}
                        checked={selection === match.id}
                        onChange={() => setSelection(match.id)}
                      />{' '}
                      {match.fullName} · {match.phone} {match.email ? `· ${match.email}` : ''}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <label className="block">
                  <input
                    type="radio"
                    name={`customer-${lead.id}`}
                    checked={selection === 'new'}
                    onChange={() => setSelection('new')}
                  />{' '}
                  Tạo Customer mới từ thông tin liên hệ của Lead
                </label>
              )
            ) : null}
            {mutation.isError ? (
              <p role="alert" className="text-red-700">
                {mutation.error.message}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => setOpen(false)}
              >
                Đóng
              </Button>
              <Button
                disabled={
                  !validSelection || preview.isError || preview.isFetching || mutation.isPending
                }
                onClick={() => {
                  if (!validSelection) return;
                  mutation.mutate(
                    selection === 'new' ? { createNew: true } : { customerId: selection },
                    {
                      onSuccess: () => setOpen(false),
                      onError: () => void preview.refetch(),
                    },
                  );
                }}
              >
                {mutation.isPending ? 'Đang chuyển đổi…' : 'Xác nhận chuyển đổi'}
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
