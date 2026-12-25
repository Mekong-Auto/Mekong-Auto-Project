import { useEffect, useState } from 'react';
import { Button } from '@mekong/ui';
import {
  useConvertLeadToCustomer,
  useLeadCustomerMatches,
} from '../../features/sales/hooks/use-leads';
import type { LeadCustomerConversionRequest, LeadResponse } from '../../features/sales/types';

const MATCH_LABELS: Record<string, string> = {
  PHONE: 'Trùng số điện thoại',
  EMAIL: 'Trùng email',
  LEAD_LINK: 'Đã được liên kết với Lead này',
};

export function LeadCustomerConversionDialog({
  lead,
  open,
  onClose,
}: {
  lead: LeadResponse;
  open: boolean;
  onClose: () => void;
}) {
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const matchesQuery = useLeadCustomerMatches(lead.id, open);
  const conversionMutation = useConvertLeadToCustomer(lead.id);
  const resetConversionMutation = conversionMutation.reset;
  useEffect(() => {
    setSelectedCustomerId('');
    resetConversionMutation();
  }, [lead.id, open, resetConversionMutation]);
  if (!open) return null;

  const matches = matchesQuery.data?.matches ?? [];
  const matchesRequireManager = matchesQuery.data?.matchesRequireManager ?? false;
  const selectedMatchExists = matches.some((match) => match.id === selectedCustomerId);
  const request: LeadCustomerConversionRequest | null =
    matches.length === 0 && !matchesRequireManager
      ? { createNew: true }
      : selectedMatchExists
        ? { customerId: selectedCustomerId, createNew: false }
        : null;

  const convert = () => {
    if (request) conversionMutation.mutate(request, { onSuccess: onClose });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-customer-conversion-title"
        className="max-h-[min(92vh,760px)] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="border-b border-line px-5 py-4">
          <h2 id="lead-customer-conversion-title" className="text-[17px] font-extrabold text-ink">
            Chuyển Lead thành Customer
          </h2>
          <p className="mt-1 text-xs text-muted">
            Kiểm tra số điện thoại và email trước khi liên kết hoặc tạo hồ sơ.
          </p>
        </header>

        <div className="space-y-3 px-5 py-4">
          {matchesQuery.isLoading ? (
            <p className="text-sm text-muted" role="status">
              Đang kiểm tra Customer trùng lặp…
            </p>
          ) : null}
          {matchesQuery.isError ? (
            <p
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {matchesQuery.error instanceof Error
                ? matchesQuery.error.message
                : 'Không thể kiểm tra Customer trùng lặp.'}
            </p>
          ) : null}
          {matchesRequireManager ? (
            <p
              className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              role="alert"
            >
              Có hồ sơ Customer trùng thông tin nhưng bạn không có quyền xem. Hãy nhờ quản lý kiểm
              tra; hệ thống sẽ không tạo Customer mới để tránh trùng lặp.
            </p>
          ) : null}
          {!matchesQuery.isLoading &&
          !matchesQuery.isError &&
          !matchesRequireManager &&
          matches.length > 0 ? (
            <>
              <p className="text-sm font-semibold text-ink">
                Tìm thấy hồ sơ phù hợp. Chọn hồ sơ cần liên kết:
              </p>
              <fieldset className="space-y-2">
                <legend className="sr-only">Customer trùng lặp</legend>
                {matches.map((match) => (
                  <label
                    key={match.id}
                    className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 transition hover:border-brand-300"
                  >
                    <input
                      type="radio"
                      name="lead-customer-match"
                      value={match.id}
                      checked={selectedCustomerId === match.id}
                      onChange={() => setSelectedCustomerId(match.id)}
                      className="mt-1 accent-brand-700"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-ink">{match.fullName}</span>
                      <span className="block text-xs text-muted">
                        {match.phone}
                        {match.email ? ` · ${match.email}` : ''}
                      </span>
                      <span className="mt-1 block text-[11px] text-brand-800">
                        {match.matchedBy
                          .map((reason) => MATCH_LABELS[reason] ?? reason)
                          .join(' · ')}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          ) : null}
          {!matchesQuery.isLoading &&
          !matchesQuery.isError &&
          !matchesRequireManager &&
          matches.length === 0 ? (
            <p className="rounded-xl border border-line bg-slate-50 p-3 text-sm text-ink">
              Chưa tìm thấy Customer trùng số điện thoại hoặc email. Xác nhận để tạo hồ sơ Customer
              mới từ thông tin của Lead.
            </p>
          ) : null}
          {conversionMutation.isError ? (
            <p className="text-sm text-red-700" role="alert">
              {conversionMutation.error instanceof Error
                ? conversionMutation.error.message
                : 'Không thể chuyển Lead thành Customer.'}
            </p>
          ) : null}
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              !request ||
              matchesQuery.isLoading ||
              matchesQuery.isError ||
              matchesRequireManager ||
              conversionMutation.isPending
            }
            onClick={convert}
          >
            {conversionMutation.isPending
              ? 'Đang chuyển đổi…'
              : matches.length > 0
                ? 'Liên kết Customer đã chọn'
                : 'Tạo Customer mới'}
          </Button>
        </footer>
      </section>
    </div>
  );
}
