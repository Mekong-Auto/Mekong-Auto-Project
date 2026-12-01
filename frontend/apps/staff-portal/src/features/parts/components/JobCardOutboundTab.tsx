import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Truck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Lock,
  Unlock,
  PackageCheck,
  RotateCcw,
  Boxes,
  HelpCircle,
  Layers,
  ShieldCheck,
  Check,
} from 'lucide-react';
import type {
  JobCardPartResponseDTO,
  JobCardOutboundPreviewDTO,
  JobCardPartStatus,
  PartReservationRequestDTO,
  PartReservationReleaseRequestDTO,
  PartOutboundIssueRequestDTO,
  PartBackorderHoldReleaseRequestDTO,
} from '@mekong/types';
import {
  fetchJobCardParts,
  previewJobCardOutbound,
  reserveJobCardParts,
  releaseJobCardReservation,
  issueJobCardParts,
  releaseBackorderHold,
  PartsApiError,
} from '../services/parts-api';
import {
  DEFAULT_QUOTATION_UUID,
  isValidUUID,
  sanitizeOptionalUUID,
} from '../utils/uuid';

// UUID v4 Generator cho Idempotency Request ID
function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function JobCardOutboundTab() {
  const queryClient = useQueryClient();

  // Search input state
  const [searchInput, setSearchInput] = useState('');
  const [activeJobCardId, setActiveJobCardId] = useState<string | null>(null);

  // Toast / Feedback message
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);

  // Dialog States
  const [isReserveModalOpen, setIsReserveModalOpen] = useState(false);
  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isBackorderHoldModalOpen, setIsBackorderHoldModalOpen] = useState(false);

  // Form States for Operations
  const [quotationId, setQuotationId] = useState(DEFAULT_QUOTATION_UUID);
  const [quotationVersion, setQuotationVersion] = useState<number>(1);
  const [releaseReason, setReleaseReason] = useState('Khách hàng từ chối báo giá');
  const [issuePerformedBy, setIssuePerformedBy] = useState('');
  const [issueNotes, setIssueNotes] = useState('Xuất kho phục vụ sửa chữa theo Lệnh');
  const [issueRequestId, setIssueRequestId] = useState(generateUUID());
  const [issueItemQuantities, setIssueItemQuantities] = useState<Record<string, number>>({});

  // Backorder Hold Release state
  const [backorderId, setBackorderId] = useState('');
  const [backorderReleaseQty, setBackorderReleaseQty] = useState(1);
  const [backorderReleaseReason, setBackorderReleaseReason] = useState('Khách hàng hủy đặt trước');

  // Operation Conflict / Result Details
  const [shortageErrors, setShortageErrors] = useState<
    Array<{ partId?: string; partNumber: string; partName?: string; shortageQuantity: number; reason?: string }>
  >([]);

  // 1. Query danh sách phụ tùng trong Job Card
  const {
    data: jobCardParts,
    isLoading: isLoadingParts,
    isError: isPartsError,
    error: partsError,
    refetch: refetchParts,
  } = useQuery<JobCardPartResponseDTO[]>({
    queryKey: ['parts', 'job-card-parts', activeJobCardId],
    queryFn: () => fetchJobCardParts(activeJobCardId!),
    enabled: !!activeJobCardId,
    retry: 1,
  });

  // 2. Query Preview cấp phát tồn kho
  const {
    data: outboundPreview,
    isLoading: isLoadingPreview,
    isError: isPreviewError,
    error: previewError,
    refetch: refetchPreview,
  } = useQuery<JobCardOutboundPreviewDTO>({
    queryKey: ['parts', 'job-card-preview', activeJobCardId],
    queryFn: () => previewJobCardOutbound(activeJobCardId!),
    enabled: !!activeJobCardId,
    retry: 1,
  });

  const isLoading = isLoadingParts || isLoadingPreview;

  // Xử lý tra cứu Job Card
  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setFeedback({
        type: 'error',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập mã Job Card (UUID) để tra cứu.',
      });
      return;
    }
    setActiveJobCardId(trimmed);
    setFeedback(null);
    setShortageErrors([]);
  };

  // 3. Mutation: Giữ hàng (All-or-Nothing Reserve)
  const reserveMutation = useMutation({
    mutationFn: (dto: PartReservationRequestDTO) => reserveJobCardParts(activeJobCardId!, dto),
    onSuccess: (res) => {
      setIsReserveModalOpen(false);
      setShortageErrors([]);
      setFeedback({
        type: 'success',
        title: 'Giữ hàng thành công',
        message: `Đã giữ chỗ thành công ${res.totalItems} phụ tùng (Tổng ${res.totalQuantity} đơn vị) cho Job Card.`,
      });
      // Invalidate liên quan
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-parts', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-preview', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
    },
    onError: (err: unknown) => {
      if (err instanceof PartsApiError) {
        if (err.status === 409) {
          // Backend trả về danh sách thiếu tồn kho
          const errorData = err.data as {
            shortages?: Array<{
              partId?: string;
              partNumber: string;
              partName?: string;
              shortageQuantity: number;
              reason?: string;
            }>;
          };
          if (errorData?.shortages && errorData.shortages.length > 0) {
            setShortageErrors(errorData.shortages);
          }
          setFeedback({
            type: 'error',
            title: 'Giữ hàng thất bại (409 Conflict)',
            message: 'Tồn kho không đủ để giữ hàng theo nguyên tắc All-or-Nothing. Xem chi tiết phụ tùng thiếu bên dưới.',
          });
          return;
        }
        setFeedback({
          type: 'error',
          title: `Lỗi API (${err.status})`,
          message: err.message,
        });
      } else {
        setFeedback({
          type: 'error',
          title: 'Lỗi thực thi',
          message: err instanceof Error ? err.message : 'Đã xảy ra lỗi không xác định.',
        });
      }
    },
  });

  // Mở modal giữ hàng
  const handleOpenReserveModal = () => {
    if (!activeJobCardId) return;
    setShortageErrors([]);
    setIsReserveModalOpen(true);
  };

  // Xác nhận giữ hàng
  const handleConfirmReserve = () => {
    if (!activeJobCardId) return;
    // Chuẩn bị items từ preview hoặc parts
    const items =
      outboundPreview?.items.map((it) => ({
        partNumber: it.partNumber,
        quantity: it.quantityRequested,
      })) ||
      jobCardParts?.map((p) => ({
        partNumber: p.partNumber || '',
        quantity: p.quantityRequested || 1,
      })) ||
      [];

    const trimmedQuotationId = quotationId.trim() || DEFAULT_QUOTATION_UUID;
    if (!isValidUUID(trimmedQuotationId)) {
      setFeedback({
        type: 'error',
        title: 'Mã Báo giá không hợp lệ',
        message: 'Mã Báo giá (Quotation UUID) phải đúng định dạng UUID 36 ký tự.',
      });
      return;
    }

    const dto: PartReservationRequestDTO = {
      quotationId: trimmedQuotationId,
      quotationVersion: Number(quotationVersion) || 1,
      items,
      notes: 'Yêu cầu giữ hàng phụ tùng theo Lệnh sửa chữa',
    };

    reserveMutation.mutate(dto);
  };

  // 4. Mutation: Giải phóng giữ hàng (Release Reservation)
  const releaseMutation = useMutation({
    mutationFn: (dto: PartReservationReleaseRequestDTO) =>
      releaseJobCardReservation(activeJobCardId!, dto),
    onSuccess: (res) => {
      setIsReleaseModalOpen(false);
      setFeedback({
        type: 'success',
        title: 'Giải phóng giữ chỗ thành công',
        message: `Đã hoàn trả ${res.totalItemsReleased} dòng phụ tùng (${res.totalQuantityReleased} đơn vị) về trạng thái khả dụng.`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-parts', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-preview', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Giải phóng giữ hàng thất bại.';
      setFeedback({
        type: 'error',
        title: 'Lỗi giải phóng giữ chỗ',
        message: msg,
      });
    },
  });

  const handleConfirmRelease = () => {
    if (!activeJobCardId) return;
    const trimmedQuotationId = quotationId.trim() || DEFAULT_QUOTATION_UUID;
    if (!isValidUUID(trimmedQuotationId)) {
      setFeedback({
        type: 'error',
        title: 'Mã Báo giá không hợp lệ',
        message: 'Mã Báo giá (Quotation UUID) phải đúng định dạng UUID 36 ký tự.',
      });
      return;
    }

    const dto: PartReservationReleaseRequestDTO = {
      quotationId: trimmedQuotationId,
      quotationVersion: Number(quotationVersion) || 1,
      reason: releaseReason.trim() || 'Hủy theo yêu cầu Lệnh sửa chữa',
    };
    releaseMutation.mutate(dto);
  };

  // 5. Mutation: Xuất kho vật lý (Issue Parts)
  const issueMutation = useMutation({
    mutationFn: (dto: PartOutboundIssueRequestDTO) => issueJobCardParts(activeJobCardId!, dto),
    onSuccess: (res) => {
      setIsIssueModalOpen(false);
      setFeedback({
        type: 'success',
        title: 'Xuất kho vật lý thành công',
        message: `Đã xuất kho ${res.totalItems} dòng phụ tùng (Tổng ${res.totalQuantityIssued} đơn vị). Mã giao dịch: ${res.issueId}.`,
      });
      // Tạo requestId mới cho lần xuất tiếp theo
      setIssueRequestId(generateUUID());
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-parts', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-preview', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Xuất kho vật lý thất bại.';
      setFeedback({
        type: 'error',
        title: 'Lỗi xuất kho',
        message: msg,
      });
    },
  });

  // Mở modal xuất kho
  const handleOpenIssueModal = () => {
    if (!activeJobCardId) return;
    // Khởi tạo số lượng xuất đề xuất
    const initialQtys: Record<string, number> = {};
    if (outboundPreview?.items) {
      outboundPreview.items.forEach((it) => {
        initialQtys[it.partNumber] = it.quantityRemaining > 0 ? it.quantityRemaining : it.quantityRequested;
      });
    } else if (jobCardParts) {
      jobCardParts.forEach((p) => {
        const sku = p.partNumber || '';
        const remaining = Math.max(0, p.quantityRequested - p.quantityIssued);
        initialQtys[sku] = remaining > 0 ? remaining : p.quantityRequested;
      });
    }
    setIssueItemQuantities(initialQtys);
    if (!issueRequestId) {
      setIssueRequestId(generateUUID());
    }
    setIsIssueModalOpen(true);
  };

  const handleConfirmIssue = () => {
    if (!activeJobCardId) return;
    let items = Object.entries(issueItemQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([partNumber, quantity]) => ({
        partNumber,
        quantity,
      }));

    if (items.length === 0 && outboundPreview?.items) {
      items = outboundPreview.items
        .filter((it) => (it.quantityRemaining || it.quantityRequested) > 0)
        .map((it) => ({
          partNumber: it.partNumber,
          quantity: it.quantityRemaining > 0 ? it.quantityRemaining : it.quantityRequested,
        }));
    }

    if (items.length === 0) {
      setFeedback({
        type: 'error',
        title: 'Thiếu số lượng',
        message: 'Vui lòng nhập số lượng xuất > 0 cho ít nhất một phụ tùng.',
      });
      return;
    }

    const trimmedQuotationId = quotationId.trim() || DEFAULT_QUOTATION_UUID;
    if (!isValidUUID(trimmedQuotationId)) {
      setFeedback({
        type: 'error',
        title: 'Mã Báo giá không hợp lệ',
        message: 'Mã Báo giá (Quotation UUID) phải đúng định dạng UUID 36 ký tự.',
      });
      return;
    }

    if (issuePerformedBy.trim() && !isValidUUID(issuePerformedBy)) {
      setFeedback({
        type: 'error',
        title: 'Mã người xuất kho không hợp lệ',
        message: 'Trường Người thực hiện xuất phải là UUID 36 ký tự hợp lệ hoặc để trống.',
      });
      return;
    }

    const dto: PartOutboundIssueRequestDTO = {
      quotationId: trimmedQuotationId,
      quotationVersion: Number(quotationVersion) || 1,
      requestId: issueRequestId,
      items,
      notes: issueNotes.trim(),
      performedBy: sanitizeOptionalUUID(issuePerformedBy),
    };

    issueMutation.mutate(dto);
  };

  // 6. Mutation: Giải phóng Backorder Hold
  const backorderHoldMutation = useMutation({
    mutationFn: (dto: PartBackorderHoldReleaseRequestDTO) =>
      releaseBackorderHold(activeJobCardId!, dto),
    onSuccess: (res) => {
      setIsBackorderHoldModalOpen(false);
      setFeedback({
        type: 'success',
        title: 'Giải phóng giữ hàng Backorder thành công',
        message: `Đã giải phóng ${res.totalQuantityReleased} đơn vị về kho tự do.`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-parts', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'job-card-preview', activeJobCardId] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi giải phóng giữ hàng Backorder',
        message: err instanceof Error ? err.message : 'Thao tác không thành công.',
      });
    },
  });

  const handleConfirmBackorderHoldRelease = () => {
    if (!activeJobCardId || !backorderId.trim()) {
      setFeedback({
        type: 'error',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập mã Backorder ID.',
      });
      return;
    }
    const dto: PartBackorderHoldReleaseRequestDTO = {
      requestId: generateUUID(),
      holdId: backorderId.trim(),
      quantity: Number(backorderReleaseQty) || 1,
      reason: backorderReleaseReason.trim(),
    };
    backorderHoldMutation.mutate(dto);
  };

  // Helper render badge trạng thái Lệnh SC
  const renderJobCardPartStatus = (status: JobCardPartStatus | string) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
            Dự thảo (Draft)
          </span>
        );
      case 'WAITING_APPROVAL':
        return (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
            Chờ duyệt
          </span>
        );
      case 'APPROVED':
        return (
          <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
            Đã duyệt
          </span>
        );
      case 'RESERVED':
        return (
          <span className="rounded bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
            Đang giữ hàng
          </span>
        );
      case 'ISSUED':
        return (
          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
            Đã xuất kho
          </span>
        );
      case 'OUT_OF_STOCK':
        return (
          <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
            Hết hàng
          </span>
        );
      case 'RETURNED':
        return (
          <span className="rounded bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
            Đã hoàn trả
          </span>
        );
      default:
        return (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {status}
          </span>
        );
    }
  };

  // Helper render badge fulfillment preview
  const renderFulfillmentBadge = (status: string) => {
    switch (status) {
      case 'SUFFICIENT_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={11} /> Đủ hàng
          </span>
        );
      case 'INSUFFICIENT_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 border border-red-200">
            <AlertTriangle size={11} /> Thiếu hàng
          </span>
        );
      case 'ALREADY_COMPLETED':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
            <Check size={11} /> Đã cấp phát
          </span>
        );
      default:
        return (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. THANH TÌM KIẾM / TRA CỨU JOB CARD */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Truck size={18} className="text-red-600" />
              Tra cứu Xuất kho theo Lệnh sửa chữa (Workshop Job Card)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Kiểm tra tồn kho khả dụng, phân bổ giữ chỗ All-or-Nothing, giải phóng giữ hàng và xuất kho vật lý theo hợp đồng API Backend.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex items-center gap-2 max-w-lg w-full">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Nhập Job Card ID (UUID)..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-xs focus:border-red-500 focus:outline-hidden"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-50 transition-colors"
            >
              {isLoading ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
              Tra cứu
            </button>
          </form>
        </div>

        {/* Phân định trách nhiệm nghiệp vụ Workshop vs Kho Parts */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-700">Phân định trách nhiệm:</span>
            <span>Xưởng dịch vụ (Workshop) phụ trách báo giá & khách duyệt. Kho phụ tùng (Parts) thực hiện giữ chỗ vật lý và xuất kho thực tế.</span>
          </div>
          <span className="font-mono text-[10px] text-slate-400">Pessimistic Locking & Idempotent Issue</span>
        </div>
      </div>

      {/* FEEDBACK TOAST / ALERT */}
      {feedback && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-xs transition-all ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
          ) : feedback.type === 'error' ? (
            <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
          ) : (
            <HelpCircle size={18} className="text-blue-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <p className="font-bold">{feedback.title}</p>
            <p className="mt-0.5 leading-relaxed">{feedback.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 text-sm"
          >
            ✕
          </button>
        </div>
      )}

      {/* SHORTAGES ALERT (409 Conflict Details) */}
      {shortageErrors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-center gap-2 text-red-800 font-bold text-xs">
            <XCircle size={16} />
            <span>Danh sách phụ tùng không đủ tồn kho để giữ hàng (Nguyên tắc All-or-Nothing):</span>
          </div>
          <div className="mt-3 overflow-hidden rounded-lg border border-red-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-red-50/50 text-[11px] font-semibold text-red-900 border-b border-red-100">
                <tr>
                  <th className="py-2 px-3">Mã SKU</th>
                  <th className="py-2 px-3">Tên phụ tùng</th>
                  <th className="py-2 px-3 text-center">Số lượng thiếu</th>
                  <th className="py-2 px-3">Nguyên nhân</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-red-100">
                {shortageErrors.map((sh, idx) => (
                  <tr key={sh.partId || idx} className="hover:bg-red-50/20">
                    <td className="py-2 px-3 font-mono font-bold text-slate-800">{sh.partNumber}</td>
                    <td className="py-2 px-3 text-slate-700">{sh.partName || 'Chưa có tên'}</td>
                    <td className="py-2 px-3 text-center font-extrabold text-red-600">
                      -{sh.shortageQuantity}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{sh.reason || 'Tồn khả dụng < Yêu cầu'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. NỘI DUNG KHI CHƯA CHỌN JOB CARD */}
      {!activeJobCardId && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Truck className="mx-auto size-12 text-slate-300" />
          <h4 className="mt-3 text-sm font-bold text-slate-800">Chưa chọn Lệnh sửa chữa để xuất kho</h4>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Vui lòng nhập mã Job Card UUID hoặc chọn một trong các mã kiểm thử nhanh ở phía trên để xem trước phân bổ tồn kho và thực hiện nghiệp vụ.
          </p>
        </div>
      )}

      {/* 3. NỘI DUNG KHI ĐÃ CÓ JOB CARD ĐƯỢC CHỌN */}
      {activeJobCardId && (
        <div className="space-y-6">
          {/* Header Action Bar */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-slate-900 text-sm">{activeJobCardId}</span>
                {outboundPreview && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      outboundPreview.canProceedToIssue
                        ? 'bg-emerald-100 text-emerald-800'
                        : outboundPreview.allSufficient
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {outboundPreview.canProceedToIssue
                      ? 'Sẵn sàng xuất kho'
                      : outboundPreview.allSufficient
                      ? 'Tồn kho đầy đủ'
                      : 'Thiếu tồn kho'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Lệnh sửa chữa tích hợp Workshop • Quản lý giữ chỗ & xuất kho vật lý
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  refetchParts();
                  refetchPreview();
                }}
                disabled={isLoading}
                title="Làm mới dữ liệu từ server"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw size={13} className={isLoading ? 'animate-spin text-red-600' : ''} />
                Làm mới
              </button>

              <button
                type="button"
                onClick={handleOpenReserveModal}
                disabled={reserveMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition-colors disabled:opacity-50"
              >
                <Lock size={13} />
                Giữ hàng (Reserve)
              </button>

              <button
                type="button"
                onClick={() => setIsReleaseModalOpen(true)}
                disabled={releaseMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-700 hover:bg-amber-100 transition-colors disabled:opacity-50"
              >
                <Unlock size={13} />
                Giải phóng (Release)
              </button>

              <button
                type="button"
                onClick={handleOpenIssueModal}
                disabled={issueMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                <PackageCheck size={14} />
                Xuất kho thực tế (Issue)
              </button>

              <button
                type="button"
                onClick={() => setIsBackorderHoldModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                title="Giải phóng hàng Auto-Hold từ đơn Backorder"
              >
                <RotateCcw size={13} />
                Hủy Auto-Hold
              </button>
            </div>
          </div>

          {/* 4 KPI CARDS TỔNG QUAN XUẤT KHO */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Tổng phụ tùng</span>
                <Boxes size={16} className="text-slate-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {outboundPreview?.totalItems ?? jobCardParts?.length ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">Dòng phụ tùng trong Job Card</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-600">Đủ tồn kho</span>
                <CheckCircle2 size={16} className="text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-700">
                {outboundPreview?.sufficientItemsCount ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">Sẵn sàng để cấp phát</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-red-600">Thiếu tồn kho</span>
                <AlertTriangle size={16} className="text-red-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-red-600">
                {outboundPreview?.insufficientItemsCount ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">Cần đặt hàng OEM hoặc đổi mã</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-blue-600">Đã hoàn tất</span>
                <ShieldCheck size={16} className="text-blue-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-blue-700">
                {outboundPreview?.completedItemsCount ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">Đã xuất vật lý hoàn tất</p>
            </div>
          </div>

          {/* BẢNG PHÂN BỔ PHỤ TÙNG XUẤT KHO */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers size={16} className="text-slate-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Bảng đối soát nhu cầu & Tồn kho thực tế
                  </h4>
                </div>
                <div className="text-[11px] text-slate-500">
                  {outboundPreview?.allSufficient ? (
                    <span className="font-semibold text-emerald-600">✓ Đạt chuẩn All-or-Nothing</span>
                  ) : (
                    <span className="font-semibold text-amber-600">⚠ Chưa đủ tồn kho toàn bộ dòng</span>
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Mã SKU</th>
                    <th className="py-3 px-4">Tên phụ tùng</th>
                    <th className="py-3 px-3 text-center">Đơn vị</th>
                    <th className="py-3 px-3 text-right">Đơn giá</th>
                    <th className="py-3 px-3 text-center">Yêu cầu</th>
                    <th className="py-3 px-3 text-center">Đã xuất</th>
                    <th className="py-3 px-3 text-center">Còn lại</th>
                    <th className="py-3 px-3 text-center bg-slate-100/50">Tồn thực</th>
                    <th className="py-3 px-3 text-center bg-slate-100/50">Đã giữ</th>
                    <th className="py-3 px-3 text-center bg-emerald-50/50">Khả dụng</th>
                    <th className="py-3 px-4 text-center">Khả năng cấp</th>
                    <th className="py-3 px-4 text-center">Trạng thái dòng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {isLoading ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-500">
                        <RefreshCw size={24} className="mx-auto animate-spin text-red-600" />
                        <p className="mt-2 text-xs">Đang tải dữ liệu từ Parts Service (Port 8085)...</p>
                      </td>
                    </tr>
                  ) : isPartsError || isPreviewError ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-red-600 bg-red-50/20">
                        <AlertTriangle className="mx-auto size-8 text-red-600" />
                        <p className="mt-2 text-sm font-bold">Lỗi truy vấn Job Card từ Backend</p>
                        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                          {partsError instanceof Error
                            ? partsError.message
                            : previewError instanceof Error
                            ? previewError.message
                            : 'Không thể kết nối đến endpoint GET /api/v1/parts/job-cards/' + activeJobCardId}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            refetchParts();
                            refetchPreview();
                          }}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          <RefreshCw size={13} /> Thử lại
                        </button>
                      </td>
                    </tr>
                  ) : outboundPreview?.items && outboundPreview.items.length > 0 ? (
                    outboundPreview.items.map((it) => {
                      // Tìm dòng part tương ứng từ jobCardParts nếu có
                      const matchedPart = jobCardParts?.find(
                        (p) => p.partNumber === it.partNumber || p.partId === it.partId,
                      );
                      const unitPrice = matchedPart?.unitPrice || 0;
                      const status = matchedPart?.status || 'APPROVED';

                      return (
                        <tr
                          key={it.itemId || it.partNumber}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            it.fulfillmentStatus === 'INSUFFICIENT_STOCK'
                              ? 'bg-red-50/30'
                              : it.fulfillmentStatus === 'ALREADY_COMPLETED'
                              ? 'bg-slate-50/50'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">{it.partNumber}</td>
                          <td className="py-3 px-4 font-medium text-slate-900">{it.partName}</td>
                          <td className="py-3 px-3 text-center text-slate-600">{it.unit || 'Cái'}</td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700">
                            {unitPrice > 0 ? unitPrice.toLocaleString('vi-VN') + ' đ' : '-'}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-900">
                            {it.quantityRequested}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-blue-600">
                            {it.quantityIssued}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-700">
                            {it.quantityRemaining}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-900 bg-slate-100/30">
                            {it.quantityOnHand}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-amber-600 bg-slate-100/30">
                            {it.quantityReserved}
                          </td>
                          <td
                            className={`py-3 px-3 text-center font-extrabold ${
                              it.quantityAvailable < it.quantityRemaining
                                ? 'text-red-600 bg-red-50/40'
                                : 'text-emerald-700 bg-emerald-50/30'
                            }`}
                          >
                            {it.quantityAvailable}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {renderFulfillmentBadge(it.fulfillmentStatus)}
                          </td>
                          <td className="py-3 px-4 text-center">{renderJobCardPartStatus(status)}</td>
                        </tr>
                      );
                    })
                  ) : jobCardParts && jobCardParts.length > 0 ? (
                    // Fallback hiển thị jobCardParts khi chưa có preview
                    jobCardParts.map((p) => (
                      <tr key={p.itemId || p.partId} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.partNumber}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">{p.partName}</td>
                        <td className="py-3 px-3 text-center text-slate-600">{p.unit || 'Cái'}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700">
                          {p.unitPrice?.toLocaleString('vi-VN')} đ
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-900">
                          {p.quantityRequested}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-blue-600">{p.quantityIssued}</td>
                        <td className="py-3 px-3 text-center font-bold text-slate-700">
                          {Math.max(0, p.quantityRequested - p.quantityIssued)}
                        </td>
                        <td colSpan={3} className="py-3 px-3 text-center text-slate-400 italic">
                          Chưa tải preview tồn kho
                        </td>
                        <td className="py-3 px-4 text-center">-</td>
                        <td className="py-3 px-4 text-center">{renderJobCardPartStatus(p.status)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-500">
                        Lệnh sửa chữa này hiện chưa có dòng phụ tùng nào được gán.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: GIỮ CHỖ PHỤ TÙNG (ALL-OR-NOTHING RESERVE)                    */}
      {/* ==================================================================== */}
      {isReserveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <Lock className="text-indigo-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">Xác nhận giữ hàng (All-or-Nothing)</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReserveModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs text-indigo-900">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-indigo-600" />
                  Quy tắc nghiệp vụ Backend:
                </p>
                <p className="mt-1 leading-relaxed">
                  Toàn bộ danh sách phụ tùng trong Job Card sẽ được giữ cùng lúc (Pessimistic Locking). Nếu có dù chỉ một phụ tùng không đủ số lượng khả dụng, hệ thống sẽ trả về <strong>409 Conflict</strong> và hoàn tác toàn bộ.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Mã Báo giá (Quotation UUID) *</label>
                <input
                  type="text"
                  value={quotationId}
                  onChange={(e) => setQuotationId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000010"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono focus:border-indigo-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Phiên bản Báo giá (Quotation Version) *</label>
                <input
                  type="number"
                  min={1}
                  value={quotationVersion}
                  onChange={(e) => setQuotationVersion(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-indigo-600 focus:outline-hidden"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <span>Số phụ tùng sẽ giữ: </span>
                <strong className="text-slate-900">
                  {outboundPreview?.totalItems ?? jobCardParts?.length ?? 0} dòng
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsReserveModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmReserve}
                disabled={reserveMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                {reserveMutation.isPending ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Lock size={14} />
                )}
                Xác nhận giữ hàng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: GIẢI PHÓNG GIỮ CHỖ (RELEASE RESERVATION)                     */}
      {/* ==================================================================== */}
      {isReleaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <Unlock className="text-amber-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">Giải phóng giữ chỗ phụ tùng</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReleaseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-xs text-amber-900">
                <p className="font-bold">Lưu ý khi giải phóng:</p>
                <p className="mt-1 leading-relaxed">
                  Toàn bộ phụ tùng đang giữ chỗ cho Lệnh SC này sẽ được hoàn trả về tồn kho khả dụng để các đơn hàng khác hoặc thợ khác có thể sử dụng.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Mã Báo giá (Quotation ID)</label>
                <input
                  type="text"
                  value={quotationId}
                  onChange={(e) => setQuotationId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-amber-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Lý do giải phóng *</label>
                <textarea
                  rows={3}
                  value={releaseReason}
                  onChange={(e) => setReleaseReason(e.target.value)}
                  placeholder="Ví dụ: Khách hàng không đồng ý sửa chữa, Job Card bị hủy..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-amber-600 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsReleaseModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleConfirmRelease}
                disabled={releaseMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 disabled:opacity-50"
              >
                {releaseMutation.isPending ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Unlock size={14} />
                )}
                Xác nhận giải phóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: XUẤT KHO VẬT LÝ CHO THỢ SỬA CHỮA (PHYSICAL ISSUE)           */}
      {/* ==================================================================== */}
      {isIssueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <PackageCheck className="text-emerald-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">
                  Xuất kho vật lý theo Lệnh sửa chữa (Issue Parts)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsIssueModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Idempotency UUID info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Mã Request ID (Idempotency):</span>
                  <button
                    type="button"
                    onClick={() => setIssueRequestId(generateUUID())}
                    className="text-[11px] text-red-600 hover:underline inline-flex items-center gap-1"
                  >
                    <RefreshCw size={10} /> Tạo mã mới
                  </button>
                </div>
                <code className="mt-1 block font-mono text-[11px] text-slate-800 bg-white p-1.5 rounded border border-slate-200 select-all">
                  {issueRequestId}
                </code>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Mã Báo giá (Quotation UUID)</label>
                  <input
                    type="text"
                    value={quotationId}
                    onChange={(e) => setQuotationId(e.target.value)}
                    placeholder="00000000-0000-0000-0000-000000000010"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs font-mono focus:border-emerald-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Người thực hiện xuất (UUID - tùy chọn)</label>
                  <input
                    type="text"
                    value={issuePerformedBy}
                    onChange={(e) => setIssuePerformedBy(e.target.value)}
                    placeholder="VD: 00000000-0000-0000-0000-000000000001 (để trống nếu không có)"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs font-mono focus:border-emerald-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Ghi chú xuất kho</label>
                <input
                  type="text"
                  value={issueNotes}
                  onChange={(e) => setIssueNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-emerald-600 focus:outline-hidden"
                />
              </div>

              {/* Danh sách phụ tùng xuất kho và số lượng */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Danh sách phụ tùng xuất lần này:
                </label>
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Mã SKU</th>
                        <th className="py-2.5 px-3">Tên phụ tùng</th>
                        <th className="py-2.5 px-2 text-center">Đang giữ</th>
                        <th className="py-2.5 px-2 text-center">Còn lại</th>
                        <th className="py-2.5 px-3 text-right">SL Xuất kho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {outboundPreview?.items.map((it) => (
                        <tr key={it.partNumber}>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900">{it.partNumber}</td>
                          <td className="py-2 px-3 text-slate-700">{it.partName}</td>
                          <td className="py-2 px-2 text-center font-bold text-amber-600">
                            {it.quantityReserved}
                          </td>
                          <td className="py-2 px-2 text-center text-slate-600">{it.quantityRemaining}</td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              max={it.quantityOnHand}
                              value={issueItemQuantities[it.partNumber] ?? 0}
                              onChange={(e) =>
                                setIssueItemQuantities((prev) => ({
                                  ...prev,
                                  [it.partNumber]: Math.max(0, Number(e.target.value)),
                                }))
                              }
                              className="w-20 rounded border border-slate-300 p-1 text-right text-xs font-bold focus:border-emerald-600 focus:outline-hidden"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsIssueModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmIssue}
                disabled={issueMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {issueMutation.isPending ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <PackageCheck size={14} />
                )}
                Xác nhận xuất kho vật lý
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: GIẢI PHÓNG HÀNG CHỜ AUTO-HOLD (BACKORDER)                    */}
      {/* ==================================================================== */}
      {isBackorderHoldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <RotateCcw className="text-slate-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">Giải phóng Backorder Auto-Hold</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBackorderHoldModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">Mã đơn Backorder ID *</label>
                <input
                  type="text"
                  value={backorderId}
                  onChange={(e) => setBackorderId(e.target.value)}
                  placeholder="Nhập UUID đơn hàng chờ..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-slate-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Số lượng giải phóng *</label>
                <input
                  type="number"
                  min={1}
                  value={backorderReleaseQty}
                  onChange={(e) => setBackorderReleaseQty(Math.max(1, Number(e.target.value)))}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-slate-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Lý do giải phóng</label>
                <input
                  type="text"
                  value={backorderReleaseReason}
                  onChange={(e) => setBackorderReleaseReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-slate-600 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsBackorderHoldModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleConfirmBackorderHoldRelease}
                disabled={backorderHoldMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50"
              >
                {backorderHoldMutation.isPending ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Check size={14} />
                )}
                Giải phóng Auto-Hold
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
