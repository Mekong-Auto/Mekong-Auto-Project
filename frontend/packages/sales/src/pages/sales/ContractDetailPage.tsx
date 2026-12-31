import { useSalesBasePath } from './sales-navigation';
import { ContractLegalPrintDialog } from './ContractLegalPrintDialog';
import type { ContractLegalPrintData } from './ContractLegalPrintSheet';
import { readLegacyPrintSupplement, saveSessionPrintFields, sessionPrintFields } from './contract-print-storage';
import { useContractLegalPrint } from './use-contract-legal-print';
import { ContractPreDeliveryAccessories } from './ContractPreDeliveryAccessories';
import { ContractRegistrationExpense } from './ContractRegistrationExpense';
import { ContractHandoverSummary } from './ContractHandoverSummary';
import { ContractReviewActions, ContractScanDownload } from './ContractReviewActions';
import { ContractCancellation } from './ContractCancellation';
import { ContractDepositNotice } from './ContractDepositNotice';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, buttonClass, formatVND } from '@mekong/ui';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  CarFront,
  CheckCircle2,
  Download,
  FileCheck2,
  Printer,
  Upload,
  UserRound,
  Wallet,
} from 'lucide-react';
import { getCustomer } from '../../features/sales/services/customers';
import { EMPTY_PRINT_DRAFT, contractPrintDraftKey, customerPrintFields, leadPrintFields, pickPrintSupplement, readContractPrintDraft, type ContractPrintDraftPatch } from '../../features/sales/lib/contract-print-draft';
import { formatVietnameseMoney } from '../../features/sales/lib/vietnamese-money-words';
import { refreshContractWorkflow } from '../../features/sales/hooks/refresh-contract-workflow';
import {
  contractBalance,
  contractErrorMessage,
  getContract,
  getContractLead,
  getContractWorkflow,
  getVinReservation,
  quotationDiscountBreakdown,
  submitContractForReview,
  uploadSignedContractDocument,
  updateContractPaymentMethod,
  updateContractPrintSupplement,
  type ContractWorkflowEvent,
  type ContractWorkflowStatus,
  type SalesContract,
  type SalesContractPaymentMethod,
} from '../../features/sales/services/contracts';
import { getQuotation } from '../../features/sales/services/quotations';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';

const paymentMethodLabels: Record<SalesContractPaymentMethod, string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  FINANCING: 'Vay ngân hàng',
  OTHER: 'Khác',
};

const SIGNED_DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const MAX_SIGNED_DOCUMENT_BYTES = 10 * 1024 * 1024;

function signedDocumentError(file: File): string | undefined {
  if (file.size === 0) return 'File bản scan đang trống.';
  if (file.size > MAX_SIGNED_DOCUMENT_BYTES) return 'Dung lượng file vượt quá 10 MB.';
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return 'Chỉ nhận file PDF, JPG hoặc PNG.';
  return undefined;
}

const signingDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});

function amount(value: number | string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateTime(value: string | null | undefined): string {
  if (!value) return 'Chưa ghi nhận';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('vi-VN');
}

function dateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN');
}

function maskedIdentity(value: string | null | undefined): string {
  if (!value) return 'Chưa có trong CRM';
  return value.length <= 4 ? '••••' : `${'•'.repeat(Math.min(value.length - 4, 12))}${value.slice(-4)}`;
}

function signatureState(
  contract: SalesContract,
  workflowStatus?: ContractWorkflowStatus,
): { label: string; tone: string } {
  if (contract.contractStatus === 'CANCELLED') {
    return { label: 'Đã hủy', tone: 'bg-slate-100 text-slate-700' };
  }
  return contract.signedAt
    ? { label: 'Đã ký', tone: 'bg-emerald-50 text-emerald-700' }
    : workflowStatus === 'DRAFT'
      ? { label: 'Nháp', tone: 'bg-amber-50 text-amber-800' }
      : { label: 'Chưa ký', tone: 'bg-amber-50 text-amber-800' };
}

function paymentState(contract: SalesContract): { label: string; tone: string } {
  if (contract.contractStatus === 'CANCELLED') {
    return { label: 'Đã dừng giao dịch', tone: 'bg-slate-100 text-slate-700' };
  }
  const paid = amount(contract.paidAmount);
  const total = amount(contract.totalPrice);
  if (paid <= 0) return { label: 'Chưa ghi nhận thanh toán (theo Sales)', tone: 'bg-slate-100 text-slate-700' };
  if (paid >= total) return { label: 'Đã thanh toán đủ', tone: 'bg-emerald-50 text-emerald-700' };
  return { label: 'Đã thanh toán một phần', tone: 'bg-blue-50 text-blue-700' };
}

function workflowActionLabel({ action, previousStatus }: ContractWorkflowEvent): string {
  if (action === 'APPROVED' && previousStatus === 'DRAFT') return 'Hệ thống chốt bản in tự động';
  const labels: Record<ContractWorkflowEvent['action'], string> = {
    CONTRACT_CREATED: 'Lưu hợp đồng nháp',
    SUBMITTED_FOR_REVIEW: 'Gửi quản lý kiểm tra',
    APPROVED: 'Quản lý duyệt hợp đồng',
    CHANGES_REQUESTED: 'Yêu cầu chỉnh sửa hợp đồng',
    SIGNED_DOCUMENT_UPLOADED: 'Tải lên bản scan đã ký',
    DOCUMENT_RESUBMISSION_REQUESTED: 'Yêu cầu nộp lại bản scan',
    SIGNATURE_VERIFIED: 'Quản lý xác minh chữ ký',
    CONTRACT_CANCELLED: 'Hủy hợp đồng',
  };
  return labels[action];
}

export function ContractDetailPage() {
  const salesBasePath = useSalesBasePath();
  const { contractId } = useParams();
  const { hash } = useLocation();
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;
  const canWrite = user?.roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role.replace(/^ROLE_/, ''))) ?? false;
  const canReview = user?.roles.some((role) => role.replace(/^ROLE_/, '') === 'SALES_MANAGER') ?? false;
  const cashier = user?.roles.some((role) => role.replace(/^ROLE_/, '') === 'FINANCE_CASHIER') ?? false;
  const [paymentMethod, setPaymentMethod] = useState<SalesContractPaymentMethod | ''>('');
  const [signedFileSelection, setSignedFileSelection] = useState<{ contractId: string; file: File }>();
  const [reviewFeedback, setReviewFeedback] = useState<{ contractId: string; message: string }>();
  const [editingLegalPrintFor, setEditingLegalPrintFor] = useState<string>();
  const legalPrint = useContractLegalPrint();

  const contractQuery = useQuery({
    queryKey: ['sales', 'contract', contractId],
    enabled: Boolean(accessToken && contractId),
    queryFn: () => {
      if (!accessToken || !contractId) throw new Error('Thiếu phiên đăng nhập hoặc mã hợp đồng.');
      return getContract(contractId, accessToken);
    },
  });
  const contract = contractQuery.data;
  const reservationId = contract?.reservationId;
  const canLoadReservation = Boolean(accessToken && !accessToken.startsWith('demo.') && reservationId
    && contract?.contractStatus !== 'CANCELLED');
  const reservationQuery = useQuery({
    queryKey: ['sales', 'vin-reservation', user?.id, reservationId],
    enabled: canLoadReservation,
    queryFn: () => {
      if (!accessToken || !reservationId) throw new Error('Thiếu thông tin giữ VIN của hợp đồng.');
      return getVinReservation(reservationId, accessToken);
    },
  });
  const watchReview = canWrite && !canReview && Boolean(accessToken && !accessToken.startsWith('demo.')
    && contract?.salesStaffId === user?.id && contract?.contractStatus !== 'CANCELLED');
  const signedFile = signedFileSelection?.contractId === contract?.id ? signedFileSelection?.file : undefined;
  const signedFileError = signedFile ? signedDocumentError(signedFile) : undefined;
  const loadedContractId = contract?.id;
  useEffect(() => {
    if (hash === '#vehicle-handover' && loadedContractId) {
      document.getElementById('vehicle-handover')?.scrollIntoView?.({ block: 'start' });
    }
  }, [hash, loadedContractId]);
  const workflowQuery = useQuery({
    queryKey: ['sales', 'contract-workflow', contract?.id],
    enabled: Boolean(accessToken && contract?.id),
    queryFn: () => {
      if (!accessToken || !contract) throw new Error('Không có thông tin hợp đồng.');
      return getContractWorkflow(contract.id, accessToken);
    },
    refetchInterval: ({ state }) => watchReview && (state.data?.status === 'PENDING_REVIEW'
      || state.data?.status === 'PENDING_SIGNATURE_VERIFICATION') ? 30_000 : false,
  });
  const workflowStatus = workflowQuery.data?.status;
  const refetchContract = contractQuery.refetch;
  const signedAtSnapshot = contract?.signedAt;
  useEffect(() => {
    if (loadedContractId && watchReview && workflowStatus === 'VERIFIED' && !signedAtSnapshot) {
      void refetchContract();
    }
  }, [loadedContractId, refetchContract, signedAtSnapshot, watchReview, workflowStatus]);
  const latestSignedDocument = workflowQuery.data?.latestSignedDocument;
  const canUploadSignedDocument = Boolean(canWrite && contract && !contract.signedAt
    && contract.contractStatus !== 'CANCELLED' && workflowStatus === 'APPROVED' && !workflowQuery.isError);
  const leadQuery = useQuery({
    queryKey: ['sales', 'contract-lead', contract?.leadId],
    enabled: Boolean(accessToken && contract?.leadId),
    queryFn: () => {
      if (!accessToken || !contract) throw new Error('Không có thông tin hợp đồng.');
      return getContractLead(contract.leadId, accessToken);
    },
  });
  const customerQuery = useQuery({
    queryKey: ['sales', 'contract-customer', contract?.customerId],
    enabled: Boolean(accessToken && contract?.customerId),
    queryFn: () => {
      if (!accessToken || !contract) throw new Error('Không có thông tin khách hàng của hợp đồng.');
      return getCustomer(contract.customerId, accessToken);
    },
  });
  const quotationQuery = useQuery({
    queryKey: ['sales', 'contract-quotation', contract?.quotationId],
    enabled: Boolean(accessToken && contract?.quotationId),
    queryFn: () => {
      if (!accessToken || !contract?.quotationId) throw new Error('Hợp đồng chưa liên kết báo giá.');
      return getQuotation(contract.quotationId, accessToken);
    },
  });
  const vehicleVariantQuery = useQuery({
    queryKey: ['sales', 'contract-vehicle-variant', quotationQuery.data?.variantId],
    enabled: Boolean(accessToken && quotationQuery.data),
    queryFn: async ({ signal }) => {
      if (!accessToken || !quotationQuery.data) throw new Error('Không có báo giá để tra cứu phiên bản xe.');
      const models = await getVehicleModels(accessToken, signal);
      const variantsByModel = await Promise.all(
        models.map(async (model) => ({
          model,
          variants: await getVehicleVariants(accessToken, model.id, signal),
        })),
      );
      for (const { model, variants } of variantsByModel) {
        const variant = variants.find((item) => item.id === quotationQuery.data?.variantId);
        if (variant) return { model, variant };
      }
      return null;
    },
    staleTime: 5 * 60 * 1000,
  });
  const paymentMutation = useMutation({
    mutationFn: () => {
      if (!accessToken || !contract || !paymentMethod) throw new Error('Chọn phương thức thanh toán hợp lệ.');
      return updateContractPaymentMethod(contract.id, paymentMethod, accessToken);
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(['sales', 'contract', updated.id], updated);
      setPaymentMethod('');
      await queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] });
    },
  });
  const submitMutation = useMutation({
    mutationFn: () => {
      if (!accessToken || !contract) throw new Error('Không có thông tin hợp đồng để chốt bản in.');
      return submitContractForReview(contract.id, accessToken);
    },
    onSuccess: (workflow) => refreshContractWorkflow(queryClient, workflow),
  });
  const printMutation = useMutation({
    mutationFn: (edits: ContractPrintDraftPatch) => {
      if (!accessToken || !contract) throw new Error('Thiếu thông tin hợp đồng.');
      return updateContractPrintSupplement(contract.id, pickPrintSupplement(edits), accessToken);
    },
    onSuccess: async (updated, edits) => {
      const key = ['sales', 'contract', updated.id];
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      queryClient.setQueryData(key, updated);
      saveSessionPrintFields(contractPrintDraftKey(user?.id, updated.id), edits);
      setEditingLegalPrintFor((current) => current === updated.id ? undefined : current);
    },
  });
  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!accessToken || !contract || !signedFile) throw new Error('Chọn bản scan hợp đồng đã ký trước.');
      if (!canUploadSignedDocument) throw new Error('Chỉ nộp bản scan khi bản in đã được chốt và hợp đồng đang chờ ký.');
      if (signedFileError) throw new Error(signedFileError);
      return uploadSignedContractDocument(contract.id, signedFile, accessToken);
    },
    onSuccess: (workflow) => {
      setSignedFileSelection((current) => current?.contractId === workflow.contractId ? undefined : current);
      return refreshContractWorkflow(queryClient, workflow);
    },
  });

  if (contractQuery.isPending) {
    return <p role="status" className="p-8 text-center text-[12px] text-muted">Đang tải hợp đồng…</p>;
  }

  if (contractQuery.isError || !contract) {
    return (
      <div className="space-y-4">
        <Link to={`${salesBasePath}/contracts`} className={buttonClass('outline', 'sm')}><ArrowLeft size={14} /> Danh sách hợp đồng</Link>
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {contractQuery.error ? contractErrorMessage(contractQuery.error) : 'Không tìm thấy hợp đồng.'}
        </div>
      </div>
    );
  }

  const signature = signatureState(contract, workflowStatus);
  const payment = paymentState(contract);
  const total = amount(contract.totalPrice);
  const paid = amount(contract.paidAmount);
  const remaining = contractBalance(contract);
  const progress = total > 0 ? Math.min(100, Math.max(0, (paid / total) * 100)) : 0;
  const canEditPayment = canWrite
    && contract.contractStatus === 'DRAFT'
    && (workflowStatus === 'DRAFT' || workflowStatus === 'CHANGES_REQUESTED')
    && !contract.signedAt;
  const lead = leadQuery.data;
  const canCancel = (canReview || (canWrite && contract.salesStaffId === user?.id))
    && contract.contractStatus === 'DRAFT' && paid === 0 && !contract.signedAt
    && Boolean(workflowStatus && workflowStatus !== 'VERIFIED' && !workflowQuery.isError);
  const customer = customerQuery.data;
  const customerName = customer?.fullName ?? contract.customer?.fullName ?? lead?.customer?.fullName ?? lead?.contactFullName;
  const displayedCustomerName = customerName ?? 'Chưa có thông tin';
  const displayedPhone =
    customer?.phone ?? contract.customer?.phone ?? lead?.customer?.phone ?? lead?.contactPhone ?? '—';
  const quotationDiscount = quotationQuery.data
    ? quotationDiscountBreakdown(quotationQuery.data)
    : null;
  const workflowLabels: Record<ContractWorkflowStatus, string> = {
    DRAFT: 'Nháp',
    PENDING_REVIEW: 'Chờ quản lý kiểm tra',
    CHANGES_REQUESTED: 'Cần chỉnh sửa',
    APPROVED: 'Đã chốt bản in · chờ ký với khách',
    PENDING_SIGNATURE_VERIFICATION: 'Chờ quản lý xác minh bản ký',
    VERIFIED: 'Đã xác minh bản ký',
  };
  const workflowSteps = [
    { label: 'Chốt bản in', detail: 'Bản nháp khớp báo giá đã duyệt được chốt tự động. Hồ sơ cần kiểm tra được chuyển cho quản lý.' },
    { label: 'In và ký với khách', detail: 'In hợp đồng 3 trang để hai bên ký tươi.' },
    { label: 'Nộp bản scan', detail: 'Tải bản đã ký lên và gửi cho quản lý bán hàng.' },
    { label: 'Quản lý xác minh chữ ký', detail: 'Thu ngân xác nhận cọc trước khi quản lý xác minh và hệ thống ghi nhận ngày ký.' },
  ];
  const workflowStepIndex: Record<ContractWorkflowStatus, number> = {
    DRAFT: 0,
    CHANGES_REQUESTED: 0,
    PENDING_REVIEW: 0,
    APPROVED: 1,
    PENDING_SIGNATURE_VERIFICATION: 3,
    VERIFIED: 4,
  };

  const signedAt = Date.parse(contract.signedAt ?? '');
  const draftKey = contractPrintDraftKey(user?.id, contract.id);
  const supplement = contract.printSupplement;
  const legacySupplement = supplement ? {} : readLegacyPrintSupplement(draftKey);
  const savedPrintDraft = { ...sessionPrintFields(readContractPrintDraft(draftKey)), ...(supplement ?? legacySupplement) };
  const canEditSupplement = canEditPayment && !workflowQuery.isError && (canReview || contract.salesStaffId === user?.id);
  const hasLegacySupplement = Object.values(legacySupplement).some((value) => value?.trim());
  const supplementRows: [string, (string | undefined)[]][] = [
    ['Bên bán', [supplement?.sellerName, supplement?.sellerRepresentative, supplement?.sellerAddress]],
    ['Pháp nhân bên mua', [supplement?.companyName, supplement?.companyTaxCode ? `MST ${supplement.companyTaxCode}` : undefined,
      supplement?.companyAddress, supplement?.companyRepresentative, supplement?.companyRepresentativeTitle]],
    ['Ký kết', [supplement?.signingDate ? dateOnly(supplement.signingDate) : undefined, supplement?.signingLocation,
      supplement?.numberOfCopies ? `${supplement.numberOfCopies} bản` : undefined]],
    ['Lịch thanh toán dự kiến', [supplement?.paymentSchedule]],
    ['Bàn giao xe', [supplement?.deliveryDate ? dateOnly(supplement.deliveryDate) : undefined, supplement?.deliveryLocation,
      supplement?.deliveryRecipient, supplement?.deliveryItems, supplement?.deliveryConditions]],
  ];
  const sharedPrintDetails = supplementRows.map(([label, values]) => ({ label, content: values.filter(Boolean).join('\n') }))
    .filter(({ content }) => content);
  const accessories = contract.items?.filter((item) => item.itemType === 'ACCESSORY').map((item) => (
    [item.itemName, formatVietnameseMoney(item.lineTotal)].filter(Boolean).join(': ')
  )) ?? [];
  const printData: ContractLegalPrintData = {
    ...EMPTY_PRINT_DRAFT,
    ...leadPrintFields(lead),
    ...customerPrintFields(customer),
    buyerName: customerName ?? '',
    make: vehicleVariantQuery.data?.model.manufacturer ?? '',
    vehicleModel: vehicleVariantQuery.data?.model.modelName ?? '',
    vehicleVariant: vehicleVariantQuery.data?.variant.name ?? '',
    accessoryDetails: accessories.join('\n'),
    ...savedPrintDraft,
    signingDate: savedPrintDraft.signingDate || (Number.isNaN(signedAt) ? '' : signingDateFormat.format(signedAt)),
    contractNumber: contract.contractNumber,
    vin: contract.vin,
    totalPrice: contract.totalPrice,
    paymentMethod: paymentMethodLabels[contract.paymentMethodExpected] ?? '',
  };
  const waitingForPrintData = (savedPrintDraft.buyerName === undefined && (
    (customerQuery.isFetching && !customer) || (leadQuery.isFetching && !lead)
  )) || (savedPrintDraft.vehicleModel === undefined && Boolean(contract.quotationId) && (
    (quotationQuery.isFetching && !quotationQuery.data) || vehicleVariantQuery.isFetching
  ));
  const canPrintOfficial = contract.contractStatus !== 'CANCELLED'
    && (Boolean(contract.signedAt) || (workflowStatus === 'APPROVED' && !workflowQuery.isError));
  const printBlockedReason = contract.contractStatus === 'CANCELLED' ? 'Hợp đồng đã hủy.'
    : canPrintOfficial ? (waitingForPrintData ? 'Đang chuẩn bị dữ liệu bản in.' : '')
    : workflowQuery.isPending ? 'Đang kiểm tra trạng thái duyệt.'
    : workflowQuery.isError ? 'Chưa xác nhận được trạng thái duyệt. Vui lòng tải lại tiến độ.'
    : workflowStatus === 'PENDING_SIGNATURE_VERIFICATION' ? 'Bản scan đang chờ quản lý xác minh.'
    : workflowStatus === 'DRAFT' ? 'Chốt bản in để mở chức năng in hợp đồng.'
    : 'Bản in chính thức mở sau khi quản lý duyệt hợp đồng.';

  return (
    <div className="flex flex-col gap-5">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #contract-print-sheet, #contract-print-sheet * { visibility: visible !important; }
          #contract-print-sheet { position: absolute; inset: 0; width: 100%; padding: 24px; background: white; }
        }
      `}</style>
      <PageHeader
        eyebrow="Kinh doanh · Hợp đồng"
        title={contract.contractNumber}
        sub="Thông tin hợp đồng, ký kết và thanh toán được theo dõi thành các trạng thái riêng."
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link to={`${salesBasePath}/contracts`} className={buttonClass('outline', 'sm')}><ArrowLeft size={14} /> Danh sách</Link>
            <Button variant="outline" size="sm" onClick={legalPrint.printSummary}><Printer size={14} /> In tóm tắt</Button>
            <Button
              variant={canPrintOfficial ? 'primary' : 'outline'}
              size="sm"
              onClick={() => legalPrint.print(printData)}
              disabled={!canPrintOfficial || waitingForPrintData}
              aria-describedby={printBlockedReason ? 'contract-print-availability' : undefined}
            >
              <Printer size={14} /> In hợp đồng (3 trang)
            </Button>
            {canWrite && <Button variant="ghost" size="sm" onClick={() => { printMutation.reset(); setEditingLegalPrintFor(contract.id); }}>Chỉnh bản in</Button>}
            <Button variant="outline" size="sm" onClick={legalPrint.printSummary}><Download size={14} /> Tải tóm tắt PDF</Button>
          </div>
        }
      />
      {printBlockedReason && <p id="contract-print-availability" className="text-xs text-muted print:hidden">{printBlockedReason}</p>}

      {legalPrint.printError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{legalPrint.printError}</p>}
      {editingLegalPrintFor === contract.id && (
        <ContractLegalPrintDialog
          key={`${user?.id ?? ''}:${contract.id}`}
          loadingCustomer={customerQuery.isFetching && !customer}
          canEditSupplement={canEditSupplement}
          saving={printMutation.isPending}
          saveError={printMutation.isError ? contractErrorMessage(printMutation.error) : undefined}
          usingCrmAddress={savedPrintDraft.permanentAddress === undefined && !customer?.permanentAddress?.trim() && Boolean(customer?.address?.trim())}
          defaults={printData}
          onClose={() => setEditingLegalPrintFor(undefined)}
          onSave={(edits) => {
            if (canEditSupplement && Object.keys(pickPrintSupplement(edits)).length) {
              printMutation.mutate(edits);
            } else {
              saveSessionPrintFields(draftKey, edits);
              setEditingLegalPrintFor(undefined);
            }
          }}
        />
      )}
      {legalPrint.printSheet}

      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold ${signature.tone}`}>
          <FileCheck2 size={12} /> Ký kết: {signature.label}
        </span>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold ${payment.tone}`}>
          <Wallet size={12} /> Thanh toán: {payment.label}
        </span>
        {workflowStatus ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-[10px] font-bold text-indigo-800">
            <BadgeCheck size={12} /> Quy trình: {workflowLabels[workflowStatus]}
          </span>
        ) : null}
        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-600">
          Tạo lúc {dateTime(contract.createdAt)}
        </span>
      </div>

      {paymentMutation.isError || submitMutation.isError || uploadMutation.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {contractErrorMessage(
            paymentMutation.error ?? submitMutation.error ?? uploadMutation.error,
          )}
        </div>
      ) : null}
      {workflowQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tải được trạng thái quy trình hợp đồng: {contractErrorMessage(workflowQuery.error)}
        </div>
      ) : null}
      {leadQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] text-amber-900">
          Không tải được phần mở rộng hồ sơ CRM: {contractErrorMessage(leadQuery.error)}
        </div>
      ) : null}
      {customerQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] text-amber-900">
          Không tải được hồ sơ khách hàng CRM: {contractErrorMessage(customerQuery.error)}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {(sharedPrintDetails.length > 0 || hasLegacySupplement) && (
            <Card className="space-y-3 p-4">
              <h2 className="text-[13px] font-extrabold text-ink">Thông tin bổ sung hợp đồng</h2>
              {sharedPrintDetails.length > 0 && <dl className="grid gap-3 sm:grid-cols-2">
                {sharedPrintDetails.map(({ label, content }) => (
                  <div key={label}>
                    <dt className="text-xs font-semibold text-muted">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-xs text-ink">{content}</dd>
                  </div>
                ))}
              </dl>}
              {hasLegacySupplement && <p className="text-xs text-muted">Dữ liệu bản in cũ trên máy này chưa được đồng bộ vào hợp đồng.</p>}
              {hasLegacySupplement && canEditSupplement && <Button type="button" size="sm" variant="outline"
                disabled={printMutation.isPending} onClick={() => printMutation.mutate(legacySupplement)}>Lưu thông tin cũ vào hợp đồng</Button>}
              {printMutation.isError && editingLegalPrintFor !== contract.id && (
                <p role="alert" className="text-xs text-red-800">{contractErrorMessage(printMutation.error)}</p>
              )}
            </Card>
          )}
          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <span className="grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-700"><UserRound size={17} /></span>
              <div>
                <h2 className="text-[13px] font-extrabold text-ink">Khách hàng</h2>
                <p className="text-[10px] text-muted">Hồ sơ liên kết từ CRM</p>
              </div>
            </div>
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Họ tên</p>
                <p className="mt-1 text-[13px] font-bold text-ink">{displayedCustomerName}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Điện thoại</p>
                <p className="mt-1 text-[13px] font-bold text-ink">{displayedPhone}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Địa chỉ</p>
                <p className="mt-1 text-[12px] text-ink">{customer?.address || lead?.contactAddress || 'Chưa có dữ liệu địa chỉ trong CRM.'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Email</p>
                <p className="mt-1 text-[12px] text-ink">{customer?.email || lead?.contactEmail || 'Chưa có trong CRM'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">CCCD / giấy tờ</p>
                <p className="mt-1 text-[12px] text-ink">{maskedIdentity(customer?.identityNumber)}</p>
                <p className="mt-1 text-[9px] text-muted">Đã che một phần</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mã khách CRM</p>
                <p className="mt-1 font-mono text-[10px] text-ink">{contract.customerId}</p>
                <p className="mt-1 text-[9px] text-muted">CRM chưa có loại khách cá nhân/doanh nghiệp, ngày sinh hoặc thông tin đại diện doanh nghiệp.</p>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <span className="grid size-9 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><CarFront size={17} /></span>
              <div>
                <h2 className="text-[13px] font-extrabold text-ink">Xe & báo giá</h2>
                <p className="text-[10px] text-muted">Thông tin được chụp tại thời điểm tạo hợp đồng</p>
              </div>
            </div>
            <div className="space-y-3 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Số VIN</p>
                  <p className="mt-1 font-mono text-[13px] font-extrabold text-ink">{contract.vin}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mã báo giá</p>
                  <p className="mt-1 font-mono text-[12px] font-bold text-ink">
                    {quotationQuery.data?.quotationCode ?? contract.quotationId ?? '—'}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    Duyệt {dateOnly(quotationQuery.data?.approvedAt)} · Hạn {dateOnly(quotationQuery.data?.validUntil)}
                  </p>
                </div>
              </div>
              {vehicleVariantQuery.isError ? (
                <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-900">
                  Không tải được tên dòng/phiên bản từ danh mục xe.
                </p>
              ) : vehicleVariantQuery.data ? (
                <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Hãng / dòng xe</p>
                    <p className="mt-1 text-[11px] font-bold text-ink">
                      {vehicleVariantQuery.data.model.manufacturer} {vehicleVariantQuery.data.model.modelName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Phiên bản</p>
                    <p className="mt-1 text-[11px] font-bold text-ink">{vehicleVariantQuery.data.variant.name}</p>
                  </div>
                </div>
              ) : null}
              {quotationQuery.data ? (
                <div className="grid gap-2 rounded-xl border border-line p-3 text-[10.5px] sm:grid-cols-2">
                  <p className="text-muted">Giá xe <strong className="float-right text-ink">{formatVND(amount(quotationQuery.data.basePrice))}</strong></p>
                  <p className="text-muted">Phụ kiện <strong className="float-right text-ink">{formatVND(amount(quotationQuery.data.accessoriesAmount))}</strong></p>
                  <p className="text-muted">Chiết khấu đã duyệt <strong className="float-right text-ink">−{formatVND(quotationDiscount?.approvedDiscount ?? 0)}</strong></p>
                  <p className="text-muted">Khuyến mãi đã duyệt <strong className="float-right text-ink">−{formatVND(quotationDiscount?.promotionDiscount ?? 0)}</strong></p>
                  <p className="text-muted">Bảo hiểm <strong className="float-right text-ink">{formatVND(amount(quotationQuery.data.insuranceEstimated))}</strong></p>
                  <p className="text-muted sm:col-span-2">Phí đăng ký dự kiến (ngoài hợp đồng) <strong className="float-right text-ink">{formatVND(amount(quotationQuery.data.registrationFeeEstimated))}</strong></p>
                </div>
              ) : null}
              {quotationQuery.isError ? (
                <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-900">
                  Không tải được chi tiết báo giá: {contractErrorMessage(quotationQuery.error)}
                </p>
              ) : null}
              {contract.items?.length ? (
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full min-w-[560px] text-left">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-2.5">Hạng mục</th>
                        <th className="px-3 py-2.5 text-right">SL</th>
                        <th className="px-3 py-2.5 text-right">Đơn giá</th>
                        <th className="px-3 py-2.5 text-right">Chiết khấu</th>
                        <th className="px-3 py-2.5 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/70 text-[11px]">
                      {contract.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2.5 font-semibold text-ink">{item.itemName}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{item.quantity}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatVND(amount(item.unitPrice))}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatVND(amount(item.discountAmount))}</td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatVND(amount(item.lineTotal))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-[11px] text-muted">API không trả về chi tiết hạng mục cho hợp đồng này.</p>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Wallet size={17} /></span>
              <div>
                <h2 className="text-[13px] font-extrabold text-ink">Giá trị & thanh toán</h2>
                <p className="text-[10px] text-muted">Tình trạng thanh toán không thay thế trạng thái ký hợp đồng</p>
              </div>
            </div>
            <div className="space-y-4 p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-bold text-muted">Tổng giá trị</p>
                  <p className="mt-1 text-[14px] font-black tabular-nums text-ink">{formatVND(total)}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3">
                  <p className="text-[10px] font-bold text-emerald-800">Số dư ghi nhận tại Sales (paidAmount)</p>
                  <p className="mt-1 text-[14px] font-black tabular-nums text-emerald-800">{formatVND(paid)}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-[10px] font-bold text-amber-900">Còn lại (theo Sales)</p>
                  <p className="mt-1 text-[14px] font-black tabular-nums text-amber-900">{formatVND(remaining)}</p>
                </div>
              </div>
              <div
                data-testid="finance-reconciliation-note"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700"
              >
                <span className="font-bold">Trạng thái đối soát Finance: </span>
                {paid > 0
                  ? `Sales đã ghi nhận ${formatVND(paid)}; trạng thái đối soát từng phiếu thu (PENDING/APPLIED) được quản lý tại màn Thu ngân Finance (màn chỉ đọc này không tự gọi sync-balance).`
                  : 'Chưa có số dư Finance đã đối soát trên màn hợp đồng. Số liệu trên đây là số dư ghi nhận tại Sales (paidAmount = 0 một mình chưa phản ánh trạng thái thu cọc tại quầy thu ngân).'}
              </div>
              <div>
                <div className="mb-1.5 flex justify-between text-[10px] font-semibold text-muted">
                  <span>Tiến độ thanh toán</span><span>{Math.round(progress)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Phương thức dự kiến</p>
                  <p className="mt-1 text-[12px] font-bold text-ink">{paymentMethodLabels[contract.paymentMethodExpected]}</p>
                </div>
                {canEditPayment ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Phương thức thanh toán mới"
                      value={paymentMethod || contract.paymentMethodExpected}
                      onChange={(event) => setPaymentMethod(event.target.value as SalesContractPaymentMethod)}
                      className="h-9 rounded-lg border border-line bg-white px-2.5 text-[11px] text-ink"
                    >
                      {Object.entries(paymentMethodLabels).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={!paymentMethod || paymentMethod === contract.paymentMethodExpected || paymentMutation.isPending}
                      onClick={() => paymentMutation.mutate()}
                    >
                      {paymentMutation.isPending ? 'Đang lưu…' : 'Cập nhật'}
                    </Button>
                  </div>
                ) : null}
              </div>
              {cashier && contract.reservationId && contract.contractStatus !== 'CANCELLED' && remaining > 0 && (
                <Link to={`/staff/finance/sales?kind=payment&source=${encodeURIComponent(contract.id)}`}
                  className={buttonClass('outline', 'sm')}>Ghi nhận khoản thu</Link>
              )}
            </div>
          </Card>
          {accessToken && <ContractRegistrationExpense key={contract.id} id={contract.id} token={accessToken}
            canEdit={canWrite && contract.contractStatus !== 'CANCELLED'} />}
          {accessToken && (
            <ContractPreDeliveryAccessories
              key={`acc-${contract.id}`}
              contractId={contract.id}
              contractNumber={contract.contractNumber}
              accessToken={accessToken}
              canWrite={canWrite}
              contractCancelled={contract.contractStatus === 'CANCELLED'}
            />
          )}
          {accessToken && !accessToken.startsWith('demo.') && (
            <div id="vehicle-handover" className="scroll-mt-20">
              <ContractHandoverSummary
                contract={contract}
                workflowStatus={workflowQuery.isError ? undefined : workflowStatus}
                canOpen={canReview || (canWrite && contract.salesStaffId === user?.id)}
              />
            </div>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start print:hidden">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
              <h2 className="text-[13px] font-extrabold text-ink">Quy trình duyệt & ký</h2>
              <Button variant="outline" size="sm" disabled={contractQuery.isFetching || workflowQuery.isFetching || reservationQuery.isFetching}
                onClick={() => {
                  void contractQuery.refetch();
                  void workflowQuery.refetch();
                  if (canLoadReservation) void reservationQuery.refetch();
                }}>Tải lại tiến độ</Button>
            </div>
            <div className="space-y-3 p-4">
              {canLoadReservation && reservationQuery.data?.status === 'PENDING_DEPOSIT' && (
                <ContractDepositNotice cashierReservationId={cashier ? reservationId ?? undefined : undefined} />
              )}
              <ol className="space-y-3 border-l border-line pl-3">
                {workflowSteps.map((step, index) => {
                  const activeIndex = workflowStatus ? workflowStepIndex[workflowStatus] : -1;
                  const complete = workflowStatus !== undefined
                    && contract.contractStatus !== 'CANCELLED'
                    && index < activeIndex;
                  const active = workflowStatus !== undefined
                    && contract.contractStatus !== 'CANCELLED'
                    && index === activeIndex;
                  return (
                    <li key={step.label} className="relative" aria-current={active ? 'step' : undefined}>
                      <span className={`absolute -left-[17px] top-1 size-2 rounded-full ${
                        complete || active ? 'bg-brand-600' : 'bg-slate-300'
                      }`} />
                      <p className={`text-[10.5px] font-bold ${active ? 'text-brand-700' : 'text-ink'}`}>
                        {index + 1}. {step.label}
                      </p>
                      <p className="text-[9.5px] text-muted">{step.detail}</p>
                    </li>
                  );
                })}
              </ol>
              {contract.contractStatus === 'CANCELLED' ? (
                <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[10px] leading-5 text-slate-700">
                  Hợp đồng đã hủy; quy trình duyệt và ký không tiếp tục.
                </p>
              ) : workflowStatus === 'CHANGES_REQUESTED' ? (
                <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10px] leading-5 text-amber-900">
                  Quản lý yêu cầu chỉnh sửa. Cập nhật hồ sơ theo ghi chú rồi gửi lại để duyệt.
                </p>
              ) : workflowStatus ? (
                <p role="status" className="rounded-xl bg-indigo-50 p-3 text-[10px] leading-5 text-indigo-900">
                  Trạng thái hiện tại: {workflowLabels[workflowStatus]}.
                </p>
              ) : workflowQuery.isPending ? (
                <p role="status" className="text-[10px] text-muted">Đang tải trạng thái quy trình…</p>
              ) : null}
              {reviewFeedback?.contractId === contract.id && (
                <p role="status" className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{reviewFeedback.message}</p>
              )}
              {accessToken && !accessToken.startsWith('demo.') && (
                <ContractCancellation key={contract.id} contract={contract} accessToken={accessToken} allowed={canCancel} />
              )}
              <div className="flex items-start gap-2.5">
                <CalendarClock size={15} className="mt-0.5 text-muted" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Ngày tạo</p>
                  <p className="mt-1 text-[11px] font-semibold text-ink">{dateTime(contract.createdAt)}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <BadgeCheck size={15} className="mt-0.5 text-muted" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Ngày ký</p>
                  <p className="mt-1 text-[11px] font-semibold text-ink">{dateTime(contract.signedAt)}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-[10.5px] leading-5 text-muted">
                <CheckCircle2 size={15} className={contract.pdiPassedSnapshot ? 'text-emerald-600' : 'text-slate-400'} />
                PDI tại thời điểm ghi nhận: {contract.pdiPassedSnapshot ? 'Đã đạt' : 'Chưa ghi nhận đạt'}
              </div>
              {workflowQuery.isPending ? (
                <p role="status" className="text-[10px] text-muted">Đang tải luồng duyệt hợp đồng…</p>
              ) : null}
              {canWrite && workflowStatus && !contract.signedAt && contract.contractStatus !== 'CANCELLED' ? (
                <>
                  {workflowStatus === 'DRAFT' || workflowStatus === 'CHANGES_REQUESTED' ? (
                    <Button
                      className="w-full"
                      disabled={submitMutation.isPending}
                      onClick={() => submitMutation.mutate()}
                    >
                      <FileCheck2 size={15} />
                      {submitMutation.isPending
                        ? 'Đang xử lý…'
                        : workflowStatus === 'DRAFT' ? 'Chốt bản in' : 'Gửi lại quản lý kiểm tra'}
                    </Button>
                  ) : null}
                  {workflowStatus === 'PENDING_REVIEW' && !canReview ? (
                    <p role="status" className="rounded-xl bg-amber-50 p-3 text-[10px] leading-5 text-amber-900">
                      Hợp đồng đã chuyển vào hàng chờ SALES_MANAGER. Chỉ in và ký với khách sau khi được duyệt.
                    </p>
                  ) : null}
                  {canUploadSignedDocument ? (
                    <section aria-labelledby="contract-signing-guide" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <h3 id="contract-signing-guide" className="text-xs font-bold text-emerald-950">Ký và nộp bản scan</h3>
                      {latestSignedDocument?.status === 'REJECTED' && (
                        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                          Quản lý yêu cầu nộp lại bản scan. {latestSignedDocument.verificationNote}
                        </p>
                      )}
                      <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-emerald-950">
                        <li>Bấm <strong>In hợp đồng (3 trang)</strong> để hai bên ký tươi.</li>
                        <li>Scan hoặc chụp bản đã ký dưới dạng PDF, JPG hoặc PNG, tối đa 10 MB.</li>
                        <li>Chọn file và bấm <strong>Tải lên &amp; gửi xác minh</strong>. Quản lý bán hàng sẽ kiểm tra và xác minh chữ ký để hợp đồng chuyển sang <strong>Đã xác minh bản ký</strong>.</li>
                      </ol>
                      <label className="block text-xs font-bold text-emerald-900">
                        Bản scan đã ký với khách
                        <input
                          key={contract.id}
                          type="file"
                          accept={SIGNED_DOCUMENT_ACCEPT}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            setSignedFileSelection(file ? { contractId: contract.id, file } : undefined);
                          }}
                          disabled={uploadMutation.isPending}
                          aria-invalid={Boolean(signedFileError)}
                          aria-describedby={signedFileError ? 'signed-document-file-error' : undefined}
                          className="mt-2 block w-full text-[10px] font-normal text-ink file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2.5 file:py-1.5 file:text-[10px] file:font-bold"
                        />
                      </label>
                      {signedFile ? <p className="break-all text-[9px] text-muted">{signedFile.name}</p> : null}
                      {signedFileError && <p id="signed-document-file-error" role="alert" className="text-xs text-red-800">{signedFileError}</p>}
                      <Button
                        className="w-full"
                        disabled={!signedFile || Boolean(signedFileError) || uploadMutation.isPending}
                        onClick={() => uploadMutation.mutate()}
                      >
                        <Upload size={14} />
                        {uploadMutation.isPending ? 'Đang tải lên…' : 'Tải lên & gửi xác minh'}
                      </Button>
                    </section>
                  ) : null}
                  {workflowStatus === 'PENDING_SIGNATURE_VERIFICATION' && !canReview ? (
                    <div className="space-y-2 rounded-xl bg-blue-50 p-3">
                      <p role="status" className="text-[10px] leading-5 text-blue-900">
                        Đã gửi bản scan vào hàng chờ xác minh của SALES_MANAGER. Hệ thống chỉ ghi nhận đã ký sau khi quản lý xác minh.
                      </p>
                      {accessToken && latestSignedDocument && (
                        <ContractScanDownload key={latestSignedDocument.id} contractId={contract.id}
                          contractNumber={contract.contractNumber} accessToken={accessToken}
                          documentId={latestSignedDocument.id} label="Tải bản scan đã nộp" />
                      )}
                    </div>
                  ) : null}
                </>
              ) : null}
              {canReview && accessToken && !accessToken.startsWith('demo.') && !workflowQuery.isError
                && !contract.signedAt && contract.contractStatus !== 'CANCELLED'
                && (workflowStatus === 'PENDING_REVIEW' || workflowStatus === 'PENDING_SIGNATURE_VERIFICATION') && (
                <ContractReviewActions key={`${contract.id}:${workflowStatus}:${latestSignedDocument?.id ?? ''}`} contractId={contract.id}
                  contractNumber={contract.contractNumber} accessToken={accessToken} status={workflowStatus}
                  scan={latestSignedDocument} onSuccess={(message) => setReviewFeedback({ contractId: contract.id, message })} />
              )}
              {workflowStatus === 'VERIFIED' && (
                <div className="space-y-2 rounded-xl bg-emerald-50 p-3 text-[10px] leading-5 text-emerald-900">
                  <p>Quản lý đã xác minh bản ký. Thời điểm ghi nhận: {dateTime(contract.signedAt)}.</p>
                  {accessToken && latestSignedDocument && (
                    <ContractScanDownload key={latestSignedDocument.id} contractId={contract.id}
                      contractNumber={contract.contractNumber} accessToken={accessToken}
                      documentId={latestSignedDocument.id} label="Tải bản ký đã xác minh" />
                  )}
                </div>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-4 py-3.5">
              <h2 className="text-[13px] font-extrabold text-ink">Lịch sử ghi nhận</h2>
            </div>
            <ol className="space-y-3 p-4">
              {(workflowQuery.data?.events ?? []).map((event) => (
                <li key={event.id} className="flex gap-2.5">
                  <span className={`mt-1 size-2 shrink-0 rounded-full ${
                    event.action === 'SIGNATURE_VERIFIED' ? 'bg-emerald-500' : 'bg-brand-600'
                  }`} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-ink">{workflowActionLabel(event)}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{dateTime(event.createdAt)} · Người xử lý {event.actorId}</p>
                    {event.note ? <p className="mt-1 break-words text-[10px] text-amber-800">{event.note}</p> : null}
                  </div>
                </li>
              ))}
              {workflowQuery.data?.events.length === 0 ? (
                <li className="text-[10px] text-muted">Chưa có sự kiện quy trình.</li>
              ) : null}
            </ol>
          </Card>
        </aside>
      </div>

      <section id="contract-print-sheet" className="hidden rounded-2xl border border-line bg-white p-8 print:block print:border-0 print:p-0">
        <div className="flex items-start justify-between border-b-2 border-ink pb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-700">MEKONG AUTO 3S</p>
            <h1 className="mt-2 text-2xl font-black text-ink">Tóm tắt hợp đồng mua bán</h1>
            <p className="mt-1 font-mono text-[13px] font-bold">{contract.contractNumber}</p>
          </div>
          <span className="rounded-full border border-amber-400 px-3 py-1 text-[10px] font-bold text-amber-800">BẢN TÓM TẮT</span>
        </div>
        <div className="grid grid-cols-2 gap-6 py-6 text-[12px]">
          <div><p className="font-bold">Khách hàng</p><p className="mt-1">{displayedCustomerName}</p><p>{displayedPhone}</p></div>
          <div><p className="font-bold">Xe</p><p className="mt-1">VIN: {contract.vin}</p><p>Mã báo giá: {contract.quotationId ?? '—'}</p></div>
          <div><p className="font-bold">Tình trạng ký</p><p className="mt-1">{signature.label} · {dateTime(contract.signedAt)}</p></div>
          <div><p className="font-bold">Số dư ghi nhận tại Sales (paidAmount)</p><p className="mt-1">{formatVND(paid)} / {formatVND(total)} · {paymentMethodLabels[contract.paymentMethodExpected]}</p><p className="text-[10px] text-muted">{paid > 0 ? 'Chi tiết đối soát phiếu thu xem tại Finance' : 'Chưa có số dư Finance đã đối soát'}</p></div>
        </div>
        {contract.items?.length ? (
          <table className="w-full border-collapse text-left text-[11px]">
            <thead><tr className="border-y border-slate-300"><th className="py-2">Hạng mục</th><th className="py-2 text-right">SL</th><th className="py-2 text-right">Đơn giá</th><th className="py-2 text-right">Thành tiền</th></tr></thead>
            <tbody>{contract.items.map((item) => <tr key={item.id} className="border-b border-slate-200"><td className="py-2">{item.itemName}</td><td className="py-2 text-right">{item.quantity}</td><td className="py-2 text-right">{formatVND(amount(item.unitPrice))}</td><td className="py-2 text-right">{formatVND(amount(item.lineTotal))}</td></tr>)}</tbody>
          </table>
        ) : null}
        <div className="ml-auto mt-5 w-80 space-y-2 border-t border-slate-300 pt-3 text-[12px]">
          <div className="flex justify-between"><span>Tổng giá trị</span><strong>{formatVND(total)}</strong></div>
          <div className="flex justify-between"><span>Số dư ghi nhận tại Sales (paidAmount)</span><strong>{formatVND(paid)}</strong></div>
          <div className="flex justify-between"><span>Còn lại (theo Sales)</span><strong>{formatVND(remaining)}</strong></div>
          <p className="pt-1 text-[10px] text-muted">{paid > 0 ? 'Trạng thái đối soát phiếu thu xem tại màn Thu ngân Finance.' : 'Chưa có số dư Finance đã đối soát.'}</p>
        </div>
        <p className="mt-8 border-t border-dashed border-slate-300 pt-3 text-[10px] text-muted">
          Tài liệu này là bản tóm tắt dữ liệu hệ thống để in/lưu PDF, không thay thế hợp đồng pháp lý đã được phê duyệt.
        </p>
      </section>
    </div>
  );
}
