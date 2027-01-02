import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, DataTable, PageHeader, formatVND } from '@mekong/ui';
import { salesCashierKind } from '../../app/nav';
import {
  contractBalance,
  listAllContracts,
  listAllVinReservations,
} from '@mekong/sales/features/services/contracts';
import {
  FinanceRegistrationExpenseError,
  formatRegistrationMoney,
  getRegistrationExpenseFinanceSummary,
  listRegistrationExpenses,
  recordRegistrationExpenseEntry,
  syncRegistrationExpenseFinance,
  type RegistrationEntryType,
  type RegistrationExpenseAttempt,
  type RegistrationExpenseEntryTransaction,
} from '@mekong/sales/features/services/registration-expenses';
import {
  FinanceReceiptError,
  formatReceiptDate,
  getSalesReceipt,
  RECEIPT_METHODS as METHODS,
  recordSalesReceipt,
  syncContractBalance,
  syncSalesReceipt,
  type ContractBalanceSync,
  type ReceiptAttempt,
  type ReceiptKind,
  type ReceiptMethod,
  type SalesReceipt,
} from '../../features/finance/sales-receipts';
import { SalesReceiptHistory } from './SalesReceiptHistory';
import { RegistrationReceiptPrintDialog, SalesReceiptPrintDialog } from './SalesReceiptPrintDialog';
import { ContractPaymentSchedule } from './ContractPaymentSchedule';

const inputClass =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink disabled:bg-mist-2';

interface PendingReceipt {
  attempt?: ReceiptAttempt;
  receipt?: SalesReceipt;
}

function readPending(key: string): PendingReceipt {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as PendingReceipt;
  } catch {
    return {};
  }
}

function normalizeCashierSearch(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('đ', 'd');
}

function cashierPhoneSearch(needle: string) {
  return /^[+\d().\s-]+$/.test(needle) ? needle.replace(/\D/g, '') : '';
}

function holdRemaining(expiresAt: string, now: number) {
  const minutes = Math.ceil((Date.parse(expiresAt) - now) / 60_000);
  if (!Number.isFinite(minutes)) return 'Chưa xác định hạn giữ';
  if (minutes <= 0) return 'Đã hết hạn';
  if (minutes < 60) return `Còn ${minutes} phút`;
  return `Còn ${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;
}

export function SalesCashierPage() {
  const { session, user } = useAuth();
  const token = session?.accessToken;
  const isCashier =
    user?.roles?.some((role) => role.replace(/^ROLE_/, '') === 'FINANCE_CASHIER') ?? false;
  if (!token || token.startsWith('demo.') || !user?.id || !isCashier) {
    return (
      <p role="status" className="p-5">
        Chỉ tài khoản FINANCE_CASHIER mới được phép ghi nhận tiền bán xe.
      </p>
    );
  }
  return <CashierForm key={user.id} userId={user.id} token={token} />;
}

type CashierTab = ReturnType<typeof salesCashierKind>;

const cashierSectionTitles: Record<CashierTab, string> = {
  deposit: 'Thu cọc giữ VIN',
  payment: 'Thu tiền hợp đồng',
  'registration-collect': 'Thu hộ đăng ký',
  'registration-spent': 'Chi thực tế đăng ký',
};

function CashierSectionSwitcher({ active, disabled, onSelect }: {
  active: CashierTab;
  disabled: boolean;
  onSelect: (tab: CashierTab) => void;
}) {
  return (
    <div role="group" aria-label="Chuyển mục thu ngân" className="flex flex-wrap gap-2">
      {(Object.keys(cashierSectionTitles) as CashierTab[]).map((section) => (
        <Button key={section} type="button" variant={active === section ? 'primary' : 'outline'}
          aria-pressed={active === section} disabled={disabled} onClick={() => onSelect(section)}>
          {cashierSectionTitles[section]}
        </Button>
      ))}
    </div>
  );
}

function CashierForm({ userId, token }: { userId: string; token: string }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const tab = salesCashierKind(params.toString());
  const sourceId = params.get('source') ?? '';
  // Internal navigation adds a kind to the URL even when the cashier opened the overview.
  const showTabSwitcher = params.get('kind') !== tab || state?.cashierOverview === true;
  const onSelectTab = (nextTab: CashierTab, nextSource = '') => setParams(
    nextSource ? { kind: nextTab, source: nextSource } : { kind: nextTab },
    { replace: true, state: showTabSwitcher ? { cashierOverview: true } : undefined },
  );

  if (tab === 'registration-collect' || tab === 'registration-spent') {
    return (
      <RegistrationExpenseCashierPanel
        userId={userId}
        token={token}
        tab={tab}
        sourceId={sourceId}
        showTabSwitcher={showTabSwitcher}
        onSelectTab={onSelectTab}
      />
    );
  }
  return (
    <VehicleCashierPanel
      userId={userId}
      token={token}
      kind={tab}
      sourceId={sourceId}
      showTabSwitcher={showTabSwitcher}
      onSelectTab={onSelectTab}
    />
  );
}

function VehicleCashierPanel({
  userId,
  token,
  kind,
  sourceId,
  showTabSwitcher,
  onSelectTab,
}: {
  userId: string;
  token: string;
  kind: ReceiptKind;
  sourceId: string;
  showTabSwitcher: boolean;
  onSelectTab: (nextTab: CashierTab, source?: string) => void;
}) {
  const storageKey = `sales-cashier:pending:${userId}`;
  const [pending, setPending] = useState<PendingReceipt>(() => readPending(storageKey));
  const [receipt, setReceipt] = useState<SalesReceipt | undefined>(() => pending.receipt);
  const [printReceipt, setPrintReceipt] = useState<SalesReceipt>();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('BANK_TRANSFER');
  const [lookupId, setLookupId] = useState('');
  const [formError, setFormError] = useState('');
  const [syncedBalance, setSyncedBalance] = useState<ContractBalanceSync | null>(null);
  const queryClient = useQueryClient();
  const collectionForm = useRef<HTMLFormElement>(null);
  const [filter, setFilter] = useState('');
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    setAmount('');
    setFormError('');
  }, [kind, sourceId]);

  useEffect(() => {
    if (kind !== 'deposit') return;
    const interval = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(interval);
  }, [kind]);

  function remember(value: PendingReceipt) {
    sessionStorage.setItem(storageKey, JSON.stringify(value));
    setPending(value);
  }

  const deposits = useQuery({
    queryKey: ['sales', 'vin-reservations', 'cashier', userId],
    queryFn: () => listAllVinReservations(token, { status: 'PENDING_DEPOSIT', expired: false }),
    enabled: kind === 'deposit',
  });
  const contracts = useQuery({
    queryKey: ['sales', 'contracts', 'cashier', userId],
    queryFn: () => listAllContracts(token),
    enabled: kind === 'payment',
  });
  const sourceQuery = kind === 'deposit' ? deposits : contracts;
  const selectedHold = kind === 'deposit' ? deposits.data?.find((row) => row.id === sourceId) : undefined;
  const options =
    kind === 'deposit'
      ? (deposits.data ?? [])
          .filter((row) => !row.depositId && Date.parse(row.expiresAt) > now)
          .map((row) => ({
            id: row.id,
            vin: row.vin,
            customerName: row.cashierContext?.customerName,
            label: [row.vin, row.cashierContext?.customerName, row.cashierContext?.customerPhone].filter(Boolean).join(' · '),
            phone: row.cashierContext?.customerPhone,
            leadCode: row.cashierContext?.leadCode || row.leadId,
            quotationCode: row.cashierContext?.quotationCode || row.quotationId,
            expiresAt: row.expiresAt,
            totalPrice: null as number | null,
            paidAmount: null as number | null,
            remaining: null as number | null,
          }))
      : (contracts.data ?? [])
          .filter(
            (row) =>
              row.reservationId &&
              row.contractStatus !== 'CANCELLED' &&
              Number(row.totalPrice) > Number(row.paidAmount),
          )
          .map((row) => ({
            id: row.id,
            vin: row.vin,
            customerName: row.customer?.fullName,
            contractNumber: row.contractNumber,
            label: [row.contractNumber, row.customer?.fullName, row.customer?.phone, row.vin].filter(Boolean).join(' · '),
            phone: row.customer?.phone,
            totalPrice: Number(row.totalPrice),
            paidAmount: Number(row.paidAmount),
            remaining: contractBalance(row),
          }));
  const selected = options.find((option) => option.id === sourceId);
  const activeBalance =
    kind === 'payment' && selected && syncedBalance?.contractId === selected.id
      ? syncedBalance
      : null;
  const effectiveRemaining =
    selected == null
      ? null
      : activeBalance?.syncStatus === 'APPLIED' && selected.totalPrice != null
        ? Math.max(0, selected.totalPrice - Number(activeBalance.financeConfirmedPaidAmount))
        : activeBalance?.syncStatus === 'PENDING' && selected.totalPrice != null
          ? Math.max(0, selected.totalPrice - Number(activeBalance.salesConfirmedPaidAmount))
          : selected.remaining;
  const needle = normalizeCashierSearch(filter);
  const phoneNeedle = cashierPhoneSearch(needle);
  const visible = options.filter((option) => option === selected || normalizeCashierSearch(option.label).includes(needle)
    || Boolean(phoneNeedle && option.phone?.replace(/\D/g, '').includes(phoneNeedle)));

  async function refreshReceiptQueries() {
    const historyRefresh = queryClient.invalidateQueries({ queryKey: ['finance', 'sales-receipts', userId] });
    const salesKeys = ['contracts', 'contract', 'contract-candidates', 'vin-reservations', 'vin-inventory', 'personal-report'];
    await Promise.all([historyRefresh, ...salesKeys.map((key) => queryClient.invalidateQueries({ queryKey: ['sales', key] }))]);
  }

  async function updateReceipt(value: SalesReceipt) {
    remember(value.syncStatus === 'PENDING' ? { receipt: value } : {});
    setReceipt(value);
    if (value.syncStatus === 'APPLIED') {
      setAmount('');
      setSyncedBalance(null);
    }
    await refreshReceiptQueries();
  }
  const record = useMutation({
    mutationFn: (attempt: ReceiptAttempt) => recordSalesReceipt(attempt, token),
    onSuccess: updateReceipt,
    onError: (failure) => {
      if (
        failure instanceof FinanceReceiptError &&
        ([400, 422].includes(failure.status) ||
          [
            'OVERPAYMENT_NOT_ALLOWED',
            'SALES_RECONCILIATION_REQUIRED',
            'SALES_DEPOSIT_ALREADY_RECORDED',
            'SALES_DEPOSIT_NOT_PENDING',
          ].includes(failure.code ?? ''))
      ) {
        remember({});
        setSyncedBalance(null);
        void queryClient.invalidateQueries({ queryKey: ['sales'] });
      }
    },
  });
  const sync = useMutation({
    mutationFn: ({ id }: { id: string; fromHistory: boolean }) => syncSalesReceipt(id, token),
    onSuccess: (value, { id, fromHistory }) => {
      if (!fromHistory || pending.receipt?.transactionId === id) return updateReceipt(value);
      if (receipt?.transactionId === id) setReceipt(value);
      if (value.syncStatus === 'APPLIED' && value.contractId === activeBalance?.contractId) setSyncedBalance(null);
      return refreshReceiptQueries();
    },
  });
  const lookup = useMutation({
    mutationFn: (id: string) => getSalesReceipt(id, token),
    onSuccess: (found) => {
      if (found.syncStatus === 'PENDING') remember({ receipt: found });
      setReceipt(found);
    },
  });
  const balanceSync = useMutation({
    mutationFn: (contractId: string) => syncContractBalance(contractId, token),
    onSuccess: async (balance) => {
      setSyncedBalance(balance);
      setFormError('');
      if (balance.syncStatus === 'APPLIED') {
        await queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] });
      }
    },
    onError: () => {
      setSyncedBalance(null);
    },
  });
  const busy = record.isPending || sync.isPending || lookup.isPending || balanceSync.isPending;
  const unresolved = Boolean(pending.attempt || pending.receipt);
  const balanceBlocked =
    kind === 'payment' && !pending.attempt && activeBalance?.syncStatus !== 'APPLIED';
  const failure = record.error ?? (sync.variables?.fromHistory ? null : sync.error) ?? lookup.error ?? balanceSync.error;
  const historyFeedback = sync.variables?.fromHistory && (sync.error || sync.data)
    ? { message: sync.error?.message ?? (sync.data?.syncStatus === 'APPLIED' ? 'Phiếu thu đã đồng bộ với Sales.' : 'Phiếu thu vẫn đang chờ đồng bộ với Sales.'), error: Boolean(sync.error) }
    : undefined;

  function selectSource(nextKind: ReceiptKind, id = '') {
    setNow(Date.now());
    setFilter('');
    setAmount('');
    setFormError('');
    setSyncedBalance(null);
    balanceSync.reset();
    record.reset();
    onSelectTab(nextKind, id);
  }

  function selectForPayment(id: string) {
    selectSource('payment', id);
    balanceSync.mutate(id);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || pending.receipt) return;
    setFormError('');
    const previousAttempt = pending.attempt ?? readPending(storageKey).attempt;
    if (previousAttempt) {
      record.mutate(previousAttempt);
      return;
    }
    if (balanceBlocked) {
      setFormError('Vui lòng đối soát số dư đạt trạng thái APPLIED trước khi ghi nhận khoản thu.');
      return;
    }
    if (selectedHold && Date.parse(selectedHold.expiresAt) <= Date.now()) {
      setFormError('Lượt giữ VIN đã hết hạn. Chọn hồ sơ khác trước khi ghi nhận cọc.');
      return;
    }
    const submittedAmount = amount.trim();
    if (
      !selected ||
      sourceQuery.isError ||
      !/^\d{1,13}(\.\d{1,2})?$/.test(submittedAmount) ||
      Number(submittedAmount) <= 0 ||
      (effectiveRemaining !== null && Number(submittedAmount) > effectiveRemaining)
    ) {
      setFormError('Chọn hồ sơ và nhập số tiền dương, không vượt số tiền còn lại trên hợp đồng.');
      return;
    }
    try {
      const attempt = {
        kind,
        sourceId,
        key: globalThis.crypto.randomUUID(),
        amount: submittedAmount,
        paymentMethod: method,
      };
      remember({ attempt });
      setReceipt(undefined);
      record.mutate(attempt);
    } catch {
      setFormError(
        'Không thể tạo và lưu mã giao dịch. Kiểm tra kết nối HTTPS và lưu trữ phiên của trình duyệt.',
      );
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={showTabSwitcher ? 'Thu tiền bán xe' : cashierSectionTitles[kind]}
        sub="Ghi nhận cọc giữ VIN và thanh toán hợp đồng qua Finance."
      />
      <Card className="space-y-4 p-5">
        {showTabSwitcher && (
          <CashierSectionSwitcher active={kind} disabled={busy || unresolved}
            onSelect={(section) => section === 'deposit' || section === 'payment' ? selectSource(section) : onSelectTab(section)}
          />
        )}
        {!unresolved && (
          <>
            <label className="block space-y-1 text-sm">
              Tìm theo {kind === 'deposit' ? 'VIN, tên khách hoặc SĐT' : 'mã hợp đồng, tên khách, SĐT hoặc VIN'}
              <input
                className={inputClass}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
            {sourceQuery.isPending && <p role="status">Đang tải hồ sơ Sales…</p>}
            {sourceQuery.isError && (
              <p role="alert">
                Không tải được hồ sơ.{' '}
                <Button variant="outline" size="sm" onClick={() => void sourceQuery.refetch()}>
                  Thử lại
                </Button>
              </p>
            )}
            {!sourceQuery.isPending && !sourceQuery.isError && visible.length > 0 && (
              <DataTable className="max-h-80 overflow-y-auto" rows={visible} rowKey={(row) => row.id} columns={[
                ...(kind === 'payment' ? [{ key: 'contract', header: 'Mã hợp đồng', render: (row: typeof visible[number]) =>
                  'contractNumber' in row && <Link className="underline" to={`/staff/sales/contracts/${row.id}`}>{row.contractNumber}</Link> }] : []),
                { key: 'customer', header: 'Tên khách', render: (row) => row.customerName ?? '—' },
                { key: 'phone', header: 'SĐT', render: (row) => row.phone ?? '—' },
                { key: 'vin', header: 'VIN', render: (row) => row.vin },
                ...(kind === 'deposit' ? [
                  { key: 'ref', header: 'Mã báo giá / Lead', render: (row: typeof visible[number]) => 'leadCode' in row && [row.quotationCode, row.leadCode].filter(Boolean).join(' · ') },
                  { key: 'expires', header: 'Hạn giữ', render: (row: typeof visible[number]) => 'expiresAt' in row && formatReceiptDate(row.expiresAt) },
                ] : [
                  { key: 'total', header: 'Tổng tiền', render: (row: typeof visible[number]) => formatVND(row.totalPrice ?? 0) },
                  { key: 'paid', header: 'Đã thu', render: (row: typeof visible[number]) => formatVND(row.paidAmount ?? 0) },
                  { key: 'remaining', header: 'Còn lại', render: (row: typeof visible[number]) => formatVND(row.remaining ?? 0) },
                ]),
                { key: 'action', header: 'Thao tác', render: (row) => <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
                  if (kind === 'deposit') selectSource('deposit', row.id);
                  else selectForPayment(row.id);
                  collectionForm.current?.scrollIntoView?.({ block: 'nearest' });
                }}>{kind === 'deposit' ? 'Thu cọc' : 'Đối soát & Thu tiền'}</Button> },
              ]} />
            )}
          </>
        )}
        <form ref={collectionForm} className="space-y-4" onSubmit={submit}>
          {!unresolved && (
            <>
              <label className="block space-y-1 text-sm">
                {kind === 'deposit' ? 'Lượt giữ VIN' : 'Hợp đồng còn phải thu'}
                <select
                  className={inputClass}
                  value={selected?.id ?? ''}
                  disabled={busy || sourceQuery.isError}
                  onChange={(event) => selectSource(kind, event.target.value)}
                >
                  <option value="">Chọn hồ sơ</option>
                  {visible.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              {!sourceQuery.isPending && !sourceQuery.isError && visible.length === 0 && (
                <p className="text-sm text-muted">Không tìm thấy hồ sơ phù hợp.</p>
              )}
              {selectedHold && (
                <div className="space-y-1 rounded-lg bg-mist-2 p-3 text-sm">
                  <h2 className="font-semibold">Lượt giữ VIN đang chọn</h2>
                  <p>VIN <strong>{selectedHold.vin}</strong> · {holdRemaining(selectedHold.expiresAt, now)}</p>
                  <p>Hạn giữ {formatReceiptDate(selectedHold.expiresAt)} (giờ Việt Nam)</p>
                  <p>Lead {selectedHold.cashierContext?.leadCode || selectedHold.leadId || 'Chưa có mã'}
                    {' · '}Báo giá {selectedHold.cashierContext?.quotationCode || selectedHold.quotationId || 'Chưa liên kết'}</p>
                </div>
              )}
              {selected && kind === 'payment' && (
                <div className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      {activeBalance?.syncStatus === 'APPLIED' ? (
                        <>
                          Số dư đã đối soát: {formatVND(Number(activeBalance.financeConfirmedPaidAmount))}{' '}
                          đã ghi nhận · Còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      ) : activeBalance?.syncStatus === 'PENDING' ? (
                        <>
                          Đang chờ đồng bộ · Theo ghi nhận của Sales: đã thu{' '}
                          <strong>{formatVND(Number(activeBalance.salesConfirmedPaidAmount))}</strong>, còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      ) : (
                        <>
                          Chưa có số dư Finance đã đối soát · Theo ghi nhận của Sales: đã thu{' '}
                          <strong>{formatVND(selected.paidAmount ?? 0)}</strong>, còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      )}{' '}
                      <Link className="underline" to={`/staff/sales/contracts/${selected.id}`}>
                        Xem hợp đồng
                      </Link>
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy || sourceQuery.isError}
                      onClick={() => balanceSync.mutate(selected.id)}
                    >
                      {balanceSync.isPending ? 'Đang đối soát…' : 'Đối soát số dư'}
                    </Button>
                  </div>
                  {activeBalance?.syncStatus === 'PENDING' && (
                    <p role="status" className="text-amber-800">
                      Đang chờ đồng bộ (PENDING) — Theo ghi nhận của Finance:{' '}
                      {formatVND(Number(activeBalance.financeConfirmedPaidAmount))}; Theo ghi nhận của Sales:{' '}
                      {formatVND(Number(activeBalance.salesConfirmedPaidAmount))}. Khóa ghi khoản thu mới;
                      vẫn có thể kiểm tra lại giao dịch cũ.
                    </p>
                  )}
                  <ContractPaymentSchedule id={selected.id} userId={userId} token={token} />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm">
                  Số tiền thực nhận (VND)
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={amount}
                    disabled={busy}
                    onChange={(event) => setAmount(event.target.value.replace(',', '.'))}
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  Phương thức
                  <select
                    className={inputClass}
                    value={method}
                    disabled={busy}
                    onChange={(event) => setMethod(event.target.value as ReceiptMethod)}
                  >
                    {Object.entries(METHODS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}
          {pending.attempt && (
            <p role="status">
              Đang chờ kết quả ghi nhận {formatVND(Number(pending.attempt.amount))}. Gửi lại sẽ sử
              dụng mã giao dịch đã lưu.
            </p>
          )}
          {!pending.receipt && (
            <Button
              type="submit"
              disabled={busy || balanceBlocked || (!pending.attempt && (!selected || sourceQuery.isError))}
            >
              {record.isPending
                ? 'Đang ghi nhận…'
                : pending.attempt
                  ? 'Kiểm tra lại giao dịch'
                  : 'Ghi nhận khoản thu'}
            </Button>
          )}
        </form>
        {(formError || failure) && (
          <p role="alert" className="text-sm text-red-700">
            {formError || failure?.message}
          </p>
        )}
        {receipt && (
          <div role="status" className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
            <p>
              <strong>{formatVND(Number(receipt.amount))}</strong> · Phiếu {receipt.transactionId}
            </p>
            <p>
              {receipt.syncStatus === 'APPLIED'
                ? 'Finance đã ghi nhận và Sales đã cập nhật.'
                : 'Finance đã ghi nhận. Sales đang chờ đồng bộ.'}
            </p>
            {receipt.lastErrorCode && receipt.syncStatus === 'PENDING' && (
              <p>Mã đối soát: {receipt.lastErrorCode}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setPrintReceipt(receipt)} disabled={sync.isPending}>In phiếu thu</Button>
              {receipt.syncStatus === 'PENDING' && (
                <Button variant="outline" disabled={busy} onClick={() => sync.mutate({ id: receipt.transactionId, fromHistory: false })}>
                  {sync.isPending ? 'Đang đồng bộ…' : 'Đồng bộ lại phiếu thu'}
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>
      <SalesReceiptHistory
        userId={userId}
        token={token}
        sourceId={sourceId}
        busy={busy}
        syncingId={sync.isPending ? sync.variables?.id : undefined}
        feedback={historyFeedback}
        onSync={(id) => sync.mutate({ id, fromHistory: true })}
        onPrint={setPrintReceipt}
      />
      {!unresolved && (
        <Card className="p-5">
          <form
            className="flex flex-col items-start gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy && lookupId.trim()) lookup.mutate(lookupId.trim());
            }}
          >
            <label className="block w-full space-y-1 text-sm sm:max-w-md">
              Mã phiếu thu Finance
              <input
                className={inputClass}
                value={lookupId}
                onChange={(event) => setLookupId(event.target.value)}
              />
            </label>
            <Button type="submit" variant="outline" disabled={busy || !lookupId.trim()}>
              Tra cứu phiếu
            </Button>
          </form>
        </Card>
      )}
      {printReceipt && (
        <SalesReceiptPrintDialog receipt={printReceipt} userId={userId} token={token} onClose={() => setPrintReceipt(undefined)} />
      )}
    </div>
  );
}

interface PendingRegEntry {
  attempt?: RegistrationExpenseAttempt;
  transaction?: RegistrationExpenseEntryTransaction;
}

function readPendingReg(key: string): PendingRegEntry {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as PendingRegEntry;
  } catch {
    return {};
  }
}

function RegistrationExpenseCashierPanel({
  userId,
  token,
  tab,
  sourceId,
  showTabSwitcher,
  onSelectTab,
}: {
  userId: string;
  token: string;
  tab: 'registration-collect' | 'registration-spent';
  sourceId: string;
  showTabSwitcher: boolean;
  onSelectTab: (nextTab: CashierTab, source?: string) => void;
}) {
  const entryType: RegistrationEntryType =
    tab === 'registration-collect' ? 'COLLECTION' : 'ACTUAL_SPENT';
  const storageKey = `sales-cashier:reg-pending:${userId}`;
  const [pending, setPending] = useState<PendingRegEntry>(() => readPendingReg(storageKey));
  const [lastTx, setLastTx] = useState<RegistrationExpenseEntryTransaction | undefined>(
    () => pending.transaction,
  );
  const [printTransaction, setPrintTransaction] = useState<RegistrationExpenseEntryTransaction>();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('BANK_TRANSFER');
  const [referenceDocNo, setReferenceDocNo] = useState('');
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('');
  const [formError, setFormError] = useState('');
  const queryClient = useQueryClient();
  const registrationForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setAmount('');
    setReferenceDocNo('');
    setNote('');
    setFormError('');
  }, [tab, sourceId]);

  function remember(value: PendingRegEntry) {
    sessionStorage.setItem(storageKey, JSON.stringify(value));
    setPending(value);
  }

  const casesQuery = useQuery({
    queryKey: ['sales', 'registration-expenses', 'cashier', userId],
    queryFn: () => listRegistrationExpenses(token),
  });
  const registrationContracts = useQuery({
    queryKey: ['sales', 'contracts', 'cashier', userId],
    queryFn: () => listAllContracts(token),
  });
  const contractsById = new Map(registrationContracts.data?.map((row) => [row.id, row]));
  const cases = (casesQuery.data ?? []).filter((row) => row.status !== 'CANCELLED');
  const selected = cases.find((row) => row.id === sourceId);
  const canRecord = Boolean(selected && selected.status !== 'SETTLED' && !casesQuery.isError);
  const needle = normalizeCashierSearch(filter);
  const phoneNeedle = cashierPhoneSearch(needle);
  const visible = cases.filter((row) => {
    const contract = contractsById.get(row.contractId);
    const phone = contract?.customer?.phone;
    const fields = [row.caseCode, row.contractId, contract?.contractNumber, contract?.customer?.fullName, phone, contract?.vin];
    return row === selected || normalizeCashierSearch(fields.join(' ')).includes(needle)
      || Boolean(phoneNeedle && phone?.replace(/\D/g, '').includes(phoneNeedle));
  });

  const activeId = pending.attempt?.registrationExpenseId ?? pending.transaction?.registrationExpenseId ?? selected?.id ?? '';
  const summaryQuery = useQuery({
    queryKey: ['finance', 'registration-expense', activeId],
    enabled: Boolean(activeId),
    retry: false,
    queryFn: () => getRegistrationExpenseFinanceSummary(activeId, token),
  });

  async function refreshAfterMutation(registrationExpenseId: string, contractId: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['finance', 'registration-expense', registrationExpenseId] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'registration-expense', contractId] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'registration-expenses'] }),
    ]);
  }

  const recordMutation = useMutation({
    mutationFn: (attempt: RegistrationExpenseAttempt) => recordRegistrationExpenseEntry(attempt, token),
    onSuccess: async (tx) => {
      remember(tx.syncStatus === 'PENDING' ? { transaction: tx } : {});
      setLastTx(tx);
      if (tx.syncStatus === 'APPLIED') {
        setAmount('');
        setReferenceDocNo('');
        setNote('');
      }
      await refreshAfterMutation(tx.registrationExpenseId, tx.contractId);
    },
    onError: (err) => {
      if (err instanceof FinanceRegistrationExpenseError && [400, 422].includes(err.status)) {
        remember({});
      }
    },
  });

  const syncMutation = useMutation({
    mutationFn: (id: string) => syncRegistrationExpenseFinance(id, token),
    onSuccess: async (summary) => {
      remember({});
      setLastTx((current) => summary.transactions?.find((tx) => tx.transactionId === current?.transactionId) ?? current);
      await refreshAfterMutation(summary.registrationExpenseId, summary.contractId);
    },
  });

  const busy = recordMutation.isPending || syncMutation.isPending;
  const unresolved = Boolean(pending.attempt || pending.transaction);
  const failure = recordMutation.error ?? syncMutation.error;
  const summary = summaryQuery.data;
  const printContract = printTransaction && contractsById.get(printTransaction.contractId);
  const printSummary = [summary, syncMutation.data].find((value) => value?.registrationExpenseId === printTransaction?.registrationExpenseId);
  const printCaseCode = printSummary?.caseCode ?? cases.find((row) => row.id === printTransaction?.registrationExpenseId)?.caseCode;
  const actualSpent = summary ? summary.totalActualSpent : selected?.totalActualSpent;
  const differenceAmount =
    actualSpent === null || actualSpent === undefined
      ? null
      : (summary?.differenceAmount ?? selected?.refundOrSupplementAmount ?? null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || pending.transaction) return;
    setFormError('');
    const previousAttempt = pending.attempt ?? readPendingReg(storageKey).attempt;
    if (previousAttempt) {
      recordMutation.mutate(previousAttempt);
      return;
    }
    const submittedAmount = amount.trim();
    if (!selected || !canRecord || !/^\d{1,13}(\.\d{1,2})?$/.test(submittedAmount) || Number(submittedAmount) <= 0) {
      setFormError('Chọn hồ sơ chi phí đăng ký và nhập số tiền dương hợp lệ.');
      return;
    }
    const attempt: RegistrationExpenseAttempt = {
      registrationExpenseId: selected.id,
      contractId: selected.contractId,
      entryType,
      key: globalThis.crypto.randomUUID(),
      amount: submittedAmount,
      paymentMethod: method,
      referenceDocNo: referenceDocNo.trim() || undefined,
      note: note.trim() || undefined,
    };
    remember({ attempt });
    setLastTx(undefined);
    recordMutation.mutate(attempt);
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={showTabSwitcher ? 'Thu tiền bán xe' : cashierSectionTitles[tab]}
        sub="Ghi nhận cọc giữ VIN, thanh toán hợp đồng và thu hộ / chi thực tế chi phí đăng ký."
      />
      <Card className="space-y-4 p-5">
        {showTabSwitcher && (
          <CashierSectionSwitcher active={tab} disabled={busy || unresolved}
            onSelect={(section) => onSelectTab(section, section === 'registration-collect' || section === 'registration-spent' ? sourceId : '')}
          />
        )}

        {!unresolved && (
          <>
            <label className="block space-y-1 text-sm">
              Tìm theo mã hồ sơ, hợp đồng, tên khách, SĐT hoặc VIN
              <input
                className={inputClass}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
            {casesQuery.isPending && <p role="status">Đang tải hồ sơ chi phí đăng ký…</p>}
            {casesQuery.isError && (
              <p role="alert">
                Không tải được hồ sơ chi phí đăng ký.{' '}
                <Button variant="outline" size="sm" onClick={() => void casesQuery.refetch()}>
                  Thử lại
                </Button>
              </p>
            )}
            {!casesQuery.isPending && !casesQuery.isError && (
              <DataTable className="max-h-80 overflow-y-auto" rows={visible} rowKey={(row) => row.id} columns={[
                { key: 'case', header: 'Mã hồ sơ', render: (row) => row.caseCode },
                { key: 'contract', header: 'Hợp đồng', render: (row) => <Link className="underline" to={`/staff/sales/contracts/${row.contractId}`}>{contractsById.get(row.contractId)?.contractNumber ?? row.contractId}</Link> },
                { key: 'customer', header: 'Tên khách hàng', render: (row) => contractsById.get(row.contractId)?.customer?.fullName ?? '—' },
                { key: 'phone', header: 'SĐT', render: (row) => contractsById.get(row.contractId)?.customer?.phone ?? '—' },
                { key: 'vin', header: 'VIN', render: (row) => contractsById.get(row.contractId)?.vin ?? '—' },
                { key: 'estimated', header: 'Dự toán', render: (row) => formatRegistrationMoney(row.estimatedTotal) },
                { key: 'collected', header: 'Đã thu hộ', render: (row) => formatRegistrationMoney(row.totalCollected) },
                { key: 'spent', header: 'Chi thực tế', render: (row) => formatRegistrationMoney(row.totalActualSpent) },
                { key: 'action', header: 'Thao tác', render: (row) => <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
                  onSelectTab(tab, row.id);
                  registrationForm.current?.scrollIntoView?.({ block: 'nearest' });
                }}>{entryType === 'COLLECTION' ? 'Thu hộ' : 'Ghi chi'}</Button> },
              ]} />
            )}
          </>
        )}

        <form ref={registrationForm} className="space-y-4" onSubmit={submit}>
          {selected?.status === 'SETTLED' && <p role="status">Hồ sơ đã quyết toán và chỉ có thể xem số liệu.</p>}
          {!unresolved && selected?.status !== 'SETTLED' && (
            <label className="block space-y-1 text-sm">
              Hồ sơ chi phí đăng ký
              <select
                className={inputClass}
                value={selected?.id ?? ''}
                disabled={busy || casesQuery.isError}
                onChange={(event) => onSelectTab(tab, event.target.value)}
              >
                <option value="">Chọn hồ sơ</option>
                {visible.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.caseCode} · Hợp đồng {contractsById.get(row.contractId)?.contractNumber ?? row.contractId}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(selected || summary) && (
            <div className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
              {summaryQuery.isPending && <p role="status" className="text-xs text-muted">Đang tải số liệu từ Finance…</p>}
              {summaryQuery.isError && (
                <p role="alert" className="text-xs text-amber-800">
                  Chưa lấy được tóm tắt từ Finance ({summaryQuery.error.message}).
                </p>
              )}
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <p>Dự toán <strong>{formatVND(Number(summary?.estimatedTotal ?? selected?.estimatedTotal ?? 0))}</strong></p>
                <p>Đã thu hộ <strong>{formatVND(Number(summary?.totalCollected ?? selected?.totalCollected ?? 0))}</strong></p>
                <p>Chi thực tế <strong>{formatRegistrationMoney(actualSpent)}</strong></p>
                <p>Chênh lệch <strong>{formatRegistrationMoney(differenceAmount)}</strong></p>
              </div>
            </div>
          )}

          {!unresolved && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                Số tiền {entryType === 'COLLECTION' ? 'thu hộ' : 'chi thực tế'} (VND)
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={amount}
                  disabled={busy}
                  onChange={(event) => setAmount(event.target.value.replace(',', '.'))}
                />
              </label>
              <label className="block space-y-1 text-sm">
                Phương thức
                <select
                  className={inputClass}
                  value={method}
                  disabled={busy}
                  onChange={(event) => setMethod(event.target.value as ReceiptMethod)}
                >
                  {Object.entries(METHODS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm">
                Số chứng từ tham chiếu
                <input
                  className={inputClass}
                  value={referenceDocNo}
                  disabled={busy}
                  onChange={(event) => setReferenceDocNo(event.target.value)}
                />
              </label>
              <label className="block space-y-1 text-sm">
                Ghi chú
                <input
                  className={inputClass}
                  value={note}
                  disabled={busy}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
            </div>
          )}

          {pending.attempt && (
            <p role="status">
              Đang chờ kết quả ghi nhận {formatVND(Number(pending.attempt.amount))}. Gửi lại sẽ sử
              dụng mã giao dịch đã lưu.
            </p>
          )}
          {!pending.transaction && (
            <Button
              type="submit"
              disabled={busy || (!pending.attempt && !canRecord)}
            >
              {recordMutation.isPending
                ? 'Đang ghi nhận…'
                : pending.attempt
                  ? 'Kiểm tra lại giao dịch'
                  : entryType === 'COLLECTION'
                    ? 'Ghi nhận thu hộ'
                    : 'Ghi nhận chi thực tế'}
            </Button>
          )}
        </form>

        {(formError || failure) && (
          <p role="alert" className="text-sm text-red-700">
            {formError || failure?.message}
          </p>
        )}

        {lastTx && (
          <div role="status" className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
            <p>
              <strong>{formatVND(Number(lastTx.amount))}</strong> · Giao dịch {lastTx.transactionId}
            </p>
            <p>
              {lastTx.syncStatus === 'APPLIED'
                ? 'Finance đã ghi nhận và Sales đã cập nhật hồ sơ chi phí đăng ký.'
                : 'Finance đã ghi nhận. Sales đang chờ đồng bộ.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setPrintTransaction(lastTx)} disabled={syncMutation.isPending}>
                {lastTx.entryType === 'COLLECTION' ? 'In phiếu thu hộ' : 'In phiếu chi'}
              </Button>
              {lastTx.syncStatus === 'PENDING' && (
                <Button variant="outline" disabled={busy} onClick={() => syncMutation.mutate(lastTx.registrationExpenseId)}>
                  {syncMutation.isPending ? 'Đang đồng bộ…' : 'Đồng bộ lại chi phí đăng ký'}
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>
      {printTransaction && (
        <RegistrationReceiptPrintDialog
          transaction={printTransaction}
          caseCode={printCaseCode}
          contractNumber={printContract?.contractNumber}
          customerName={printContract?.customer?.fullName}
          vin={printContract?.vin}
          onClose={() => setPrintTransaction(undefined)}
        />
      )}
    </div>
  );
}
