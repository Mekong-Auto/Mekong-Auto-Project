import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Search,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Ban,
  Boxes,
  Package,
  X,
  Check,
  Info,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import type {
  PartSummaryDTO,
  PartDetailDTO,
  PartSubstituteItemResponseDTO,
  PartSubstituteCreateRequestDTO,
  PartSubstituteUpdateRequestDTO,
  StockStatus,
} from '@mekong/types';
import {
  fetchParts,
  fetchPartById,
  fetchSubstitutesByPartId,
  createPartSubstitute,
  updateSubstituteNotes,
  deleteSubstitute,
  PartsApiError,
} from '../services/parts-api';
import { usePartsPermissions } from '../utils/parts-permissions';

function formatVND(num: number): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
}

interface PartSubstitutesTabProps {
  canManage?: boolean;
}

export function PartSubstitutesTab({ canManage }: PartSubstitutesTabProps = {}) {
  const queryClient = useQueryClient();
  const { canIssue } = usePartsPermissions();
  const canEditSubstitutes = canManage ?? canIssue;

  // 1. Target Part Search & Selection
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedPart, setSelectedPart] = useState<PartSummaryDTO | PartDetailDTO | null>(null);

  // 2. Substitutes Filter
  const [inStockOnly, setInStockOnly] = useState(false);

  // 3. Feedback Notification
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);

  // 4. Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [activeSubstitute, setActiveSubstitute] = useState<PartSubstituteItemResponseDTO | null>(null);

  // 5. Create Form State
  const [substituteSearchKeyword, setSubstituteSearchKeyword] = useState('');
  const [selectedSubstituteCandidate, setSelectedSubstituteCandidate] = useState<PartSummaryDTO | null>(null);
  const [createNotes, setCreateNotes] = useState('');
  const [isBidirectional, setIsBidirectional] = useState(true);
  const [createFormError, setCreateFormError] = useState<string | null>(null);

  // 6. Edit Notes Form State
  const [editNotes, setEditNotes] = useState('');
  const [editFormError, setEditFormError] = useState<string | null>(null);

  // 7. Delete Form State
  const [deleteBidirectional, setDeleteBidirectional] = useState(false);

  // --------------------------------------------------------------------------
  // QUERIES
  // --------------------------------------------------------------------------

  // Query parts for target part search
  const { data: searchResults, isFetching: isSearchingParts } = useQuery({
    queryKey: ['parts', 'search-target', searchKeyword],
    queryFn: () => fetchParts({ keyword: searchKeyword.trim(), size: 8 }),
    enabled: searchKeyword.trim().length >= 2,
  });

  // Query candidates for substitute selection in create modal
  const { data: candidateResults, isFetching: isSearchingCandidates } = useQuery({
    queryKey: ['parts', 'search-candidate', substituteSearchKeyword],
    queryFn: () => fetchParts({ keyword: substituteSearchKeyword.trim(), size: 8 }),
    enabled: substituteSearchKeyword.trim().length >= 2 && isCreateModalOpen,
  });

  // Query substitutes of the selected target part
  const {
    data: substitutesList = [],
    isLoading: isLoadingSubstitutes,
    isError: isSubstitutesError,
    error: substitutesError,
    refetch: refetchSubstitutes,
    isFetching: isFetchingSubstitutes,
  } = useQuery({
    queryKey: ['parts', 'substitutes', selectedPart?.partId, inStockOnly],
    queryFn: async () => {
      if (!selectedPart?.partId) return [];
      return fetchSubstitutesByPartId(selectedPart.partId, inStockOnly);
    },
    enabled: Boolean(selectedPart?.partId),
  });

  // --------------------------------------------------------------------------
  // MUTATIONS
  // --------------------------------------------------------------------------

  // 1. Mutation: Create Substitute
  const createMutation = useMutation({
    mutationFn: ({ partId, dto }: { partId: string; dto: PartSubstituteCreateRequestDTO }) =>
      createPartSubstitute(partId, dto),
    onSuccess: (res) => {
      setIsCreateModalOpen(false);
      setSelectedSubstituteCandidate(null);
      setSubstituteSearchKeyword('');
      setCreateNotes('');
      setCreateFormError(null);
      setFeedback({
        type: 'success',
        title: 'Thiết lập mã thay thế thành công',
        message: `Đã liên kết mã ${res.substitutePartNumber} cho phụ tùng ${res.partNumber} (${
          res.bidirectional ? 'Quan hệ 2 chiều' : 'Quan hệ 1 chiều'
        }).`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'substitutes', selectedPart?.partId] });
    },
    onError: (err: unknown) => {
      let msg = 'Không thể thiết lập mã thay thế';
      if (err instanceof PartsApiError) {
        if (err.status === 409) {
          msg = 'Quan hệ thay thế giữa hai phụ tùng này đã tồn tại trong hệ thống (Lỗi 409 Conflict).';
        } else if (err.status === 400) {
          msg = `Dữ liệu không hợp lệ: ${err.message}`;
        } else {
          msg = `Lỗi ${err.status}: ${err.message}`;
        }
      } else if (err instanceof Error) {
        msg = err.message;
      }
      setCreateFormError(msg);
    },
  });

  // 2. Mutation: Update Substitute Notes
  const updateMutation = useMutation({
    mutationFn: ({
      partId,
      substitutePartId,
      dto,
    }: {
      partId: string;
      substitutePartId: string;
      dto: PartSubstituteUpdateRequestDTO;
    }) => updateSubstituteNotes(partId, substitutePartId, dto),
    onSuccess: () => {
      setIsEditModalOpen(false);
      setActiveSubstitute(null);
      setEditNotes('');
      setEditFormError(null);
      setFeedback({
        type: 'success',
        title: 'Cập nhật ghi chú thành công',
        message: 'Đã lưu ghi chú mới cho quan hệ phụ tùng thay thế.',
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'substitutes', selectedPart?.partId] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Không thể cập nhật ghi chú.';
      setEditFormError(msg);
    },
  });

  // 3. Mutation: Delete Substitute
  const deleteMutation = useMutation({
    mutationFn: ({
      partId,
      substitutePartId,
      bidirectional,
    }: {
      partId: string;
      substitutePartId: string;
      bidirectional: boolean;
    }) => deleteSubstitute(partId, substitutePartId, bidirectional),
    onSuccess: () => {
      setIsDeleteModalOpen(false);
      setActiveSubstitute(null);
      setFeedback({
        type: 'success',
        title: 'Xóa quan hệ thay thế thành công',
        message: `Đã xóa liên kết phụ tùng thay thế${
          deleteBidirectional ? ' (bao gồm cả chiều ngược lại)' : ''
        }.`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'substitutes', selectedPart?.partId] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi xóa quan hệ thay thế',
        message: err instanceof Error ? err.message : 'Không thể xóa quan hệ thay thế.',
      });
    },
  });

  // --------------------------------------------------------------------------
  // HANDLERS
  // --------------------------------------------------------------------------

  // Select target part
  const handleSelectTargetPart = async (part: PartSummaryDTO) => {
    try {
      const detail = await fetchPartById(part.partId);
      setSelectedPart(detail);
    } catch {
      setSelectedPart(part);
    }
    setSearchKeyword('');
  };

  // Open Edit Notes modal
  const handleOpenEdit = (item: PartSubstituteItemResponseDTO) => {
    setActiveSubstitute(item);
    setEditNotes(item.notes || '');
    setEditFormError(null);
    setIsEditModalOpen(true);
  };

  // Open Delete modal
  const handleOpenDelete = (item: PartSubstituteItemResponseDTO) => {
    setActiveSubstitute(item);
    setDeleteBidirectional(false);
    setIsDeleteModalOpen(true);
  };

  // Confirm Create
  const handleConfirmCreate = () => {
    if (!selectedPart) {
      setCreateFormError('Chưa chọn phụ tùng gốc.');
      return;
    }
    if (!selectedSubstituteCandidate) {
      setCreateFormError('Vui lòng chọn phụ tùng thay thế từ danh mục.');
      return;
    }

    // Business Rule: Self-substitution prevention
    if (selectedSubstituteCandidate.partId === selectedPart.partId) {
      setCreateFormError('Phụ tùng không thể tự thay thế chính nó (Self-substitution không hợp lệ).');
      return;
    }

    if (createNotes.length > 128) {
      setCreateFormError('Ghi chú quan hệ không được vượt quá 128 ký tự.');
      return;
    }

    createMutation.mutate({
      partId: selectedPart.partId,
      dto: {
        substitutePartId: selectedSubstituteCandidate.partId,
        notes: createNotes.trim() || undefined,
        bidirectional: isBidirectional,
      },
    });
  };

  // Confirm Edit
  const handleConfirmEdit = () => {
    if (!selectedPart || !activeSubstitute) return;
    if (editNotes.length > 128) {
      setEditFormError('Ghi chú không được vượt quá 128 ký tự.');
      return;
    }

    updateMutation.mutate({
      partId: selectedPart.partId,
      substitutePartId: activeSubstitute.substitutePartId,
      dto: {
        notes: editNotes.trim(),
      },
    });
  };

  // Confirm Delete
  const handleConfirmDelete = () => {
    if (!selectedPart || !activeSubstitute) return;
    deleteMutation.mutate({
      partId: selectedPart.partId,
      substitutePartId: activeSubstitute.substitutePartId,
      bidirectional: deleteBidirectional,
    });
  };

  // Render stock badge helper
  const renderStockStatusBadge = (status: StockStatus) => {
    switch (status) {
      case 'IN_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={11} /> Còn hàng
          </span>
        );
      case 'LOW_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 border border-amber-200">
            <AlertTriangle size={11} /> Sắp hết
          </span>
        );
      case 'OUT_OF_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 border border-red-200">
            <Ban size={11} /> Hết hàng
          </span>
        );
      case 'NO_INVENTORY_RECORD':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
            <Info size={11} /> Chưa có bản ghi kho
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
      {/* 1. BANNER QUY TẮC NGHIỆP VỤ MÃ THAY THẾ */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
        <div className="flex items-start gap-3">
          <ArrowLeftRight className="h-5 w-5 text-blue-700 shrink-0 mt-0.5" />
          <div className="text-xs text-blue-900 leading-relaxed">
            <span className="font-bold">Quy tắc Phụ tùng Thay thế Tương đương:</span> Cho phép kỹ thuật viên và cố vấn dịch vụ tra cứu linh kiện có thể dùng thay thế khi mã chính thức hết hàng trong kho.
            <ul className="mt-1 list-disc list-inside space-y-0.5 text-[11px] text-blue-800">
              <li>
                <span className="font-semibold">Quan hệ 1 chiều:</span> Mã B thay thế được cho A, nhưng không có nghĩa A thay thế được cho B (ví dụ: linh kiện đời cao hơn thay được cho đời thấp).
              </li>
              <li>
                <span className="font-semibold">Quan hệ 2 chiều:</span> Mã A và B hoàn toàn tương đương và thay thế lẫn nhau (hệ thống lưu 2 bản ghi canonical).
              </li>
              <li>
                <span className="font-semibold">Bảo vệ nghiệp vụ:</span> Không cho phép tự thay thế chính mình; không tự động xuất kho hay giữ hàng; không áp dụng bắc cầu suy đoán.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* FEEDBACK ALERT */}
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
          {feedback.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />}
          {feedback.type === 'error' && <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />}
          {feedback.type === 'info' && <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />}
          <div className="flex-1">
            <h4 className="font-bold">{feedback.title}</h4>
            <p className="mt-0.5">{feedback.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* 2. CHỌN PHỤ TÙNG GỐC CẦN QUẢN LÝ / TRA CỨU */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Search size={17} className="text-red-600" />
            Chọn Phụ tùng Gốc cần tra cứu / thiết lập mã thay thế
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Tìm kiếm theo mã SKU hoặc tên linh kiện trong kho Mekong Auto.
          </p>
        </div>

        {/* Ô tìm kiếm phụ tùng gốc */}
        <div className="relative max-w-lg">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              placeholder="Nhập mã SKU (vd: PT-000001, OIL-5W30) hoặc tên..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
            />
            {searchKeyword && (
              <button
                type="button"
                onClick={() => setSearchKeyword('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Dropdown kết quả tìm kiếm */}
          {searchKeyword.trim().length >= 2 && searchResults && (
            <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg text-xs">
              {isSearchingParts ? (
                <div className="p-3 text-center text-slate-400">Đang tìm phụ tùng...</div>
              ) : searchResults.content.length === 0 ? (
                <div className="p-3 text-center text-slate-400">Không tìm thấy phụ tùng phù hợp</div>
              ) : (
                searchResults.content.map((p) => (
                  <button
                    key={p.partId}
                    type="button"
                    onClick={() => handleSelectTargetPart(p)}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{p.partNumber}</span>
                      <p className="text-[11px] text-slate-500">{p.partName}</p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-slate-800">{formatVND(p.retailPrice)}</span>
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        Tồn: {p.quantityAvailable} {p.unit}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* THẺ HIỂN THỊ PHỤ TÙNG GỐC ĐÃ CHỌN */}
        {selectedPart ? (
          <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-red-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                    {selectedPart.partNumber}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900">{selectedPart.partName}</h4>
                  {selectedPart.status === 'DISCONTINUED' && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 line-through">
                      <Ban size={10} /> Ngừng kinh doanh
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span>
                    Đơn vị: <strong className="text-slate-800">{selectedPart.unit}</strong>
                  </span>
                  <span>
                    Giá niêm yết: <strong className="text-red-700">{formatVND(selectedPart.retailPrice)}</strong>
                  </span>
                  <span>
                    Vị trí kho:{' '}
                    <strong className="font-mono text-slate-800">
                      {'warehouseLocation' in selectedPart && selectedPart.warehouseLocation
                        ? selectedPart.warehouseLocation
                        : 'KHO-A'}
                    </strong>
                  </span>
                  <span>
                    Tồn khả dụng:{' '}
                    <strong className="text-emerald-700 font-bold">{selectedPart.quantityAvailable} {selectedPart.unit}</strong>
                  </span>
                </div>
              </div>

              {canEditSubstitutes && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 transition-colors"
                  >
                    <Plus size={14} />
                    Thêm mã thay thế
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
            <Package className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 font-medium">Vui lòng tìm và chọn phụ tùng gốc ở ô trên để xem danh sách mã thay thế.</p>
          </div>
        )}
      </div>

      {/* 3. BẢNG DANH SÁCH MÃ THAY THẾ CỦA PHỤ TÙNG GỐC */}
      {selectedPart && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          {/* Header Bảng */}
          <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900">
                  Danh sách Mã Thay Thế của {selectedPart.partNumber} ({substitutesList.length} mã)
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Dữ liệu tồn kho khả dụng được tính toán realtime từ kho phụ tùng.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {/* Lọc inStockOnly */}
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <span>Chỉ hiện mã còn hàng (inStockOnly)</span>
                </label>

                <button
                  type="button"
                  onClick={() => refetchSubstitutes()}
                  disabled={isLoadingSubstitutes || isFetchingSubstitutes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw size={12} className={isFetchingSubstitutes ? 'animate-spin text-red-600' : ''} />
                  Đồng bộ
                </button>
              </div>
            </div>
          </div>

          {/* Body Bảng */}
          {isLoadingSubstitutes ? (
            <div className="p-10 text-center text-slate-500 text-xs">
              <RefreshCw className="mx-auto h-7 w-7 animate-spin text-red-600" />
              <p className="mt-2 font-semibold">Đang tải danh sách mã thay thế từ API...</p>
            </div>
          ) : isSubstitutesError ? (
            <div className="p-8 text-center text-xs">
              <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
              <h4 className="mt-2 text-sm font-bold text-slate-900">Không thể tải danh sách mã thay thế</h4>
              <p className="mt-1 text-slate-500">
                {substitutesError instanceof Error ? substitutesError.message : 'Lỗi kết nối Backend :8085'}
              </p>
              <button
                type="button"
                onClick={() => refetchSubstitutes()}
                className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700"
              >
                Thử lại
              </button>
            </div>
          ) : substitutesList.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              <Boxes className="mx-auto h-10 w-10 text-slate-300" />
              <h4 className="mt-2 text-sm font-bold text-slate-700">Chưa có mã phụ tùng thay thế nào</h4>
              <p className="mt-1 text-slate-400">
                {inStockOnly
                  ? 'Không có mã thay thế nào còn tồn hàng khả dụng.'
                  : `Phụ tùng ${selectedPart.partNumber} chưa được liên kết mã thay thế nào.`}
              </p>
              {canEditSubstitutes && (
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="mt-3 inline-flex items-center gap-1 rounded-lg bg-red-600 px-3.5 py-1.5 font-bold text-white hover:bg-red-700 shadow-2xs"
                >
                  <Plus size={13} />
                  Thêm mã thay thế ngay
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                    <th className="px-4 py-3">Mã SKU thay thế</th>
                    <th className="px-4 py-3">Tên phụ tùng</th>
                    <th className="px-4 py-3">ĐVT</th>
                    <th className="px-4 py-3 text-right">Giá niêm yết</th>
                    <th className="px-4 py-3 text-center">Tồn thực tế</th>
                    <th className="px-4 py-3 text-center">Đã giữ</th>
                    <th className="px-4 py-3 text-center">Khả dụng</th>
                    <th className="px-4 py-3">Trạng thái kho</th>
                    <th className="px-4 py-3">Kinh doanh</th>
                    <th className="px-4 py-3">Ghi chú</th>
                    {canEditSubstitutes && <th className="px-4 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {substitutesList.map((item) => {
                    const isDiscontinued = item.commercialStatus === 'DISCONTINUED';

                    return (
                      <tr key={item.substitutePartId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-slate-900">
                            {item.substitutePartNumber}
                          </span>
                          <div className="text-[10px] text-slate-400 font-mono truncate max-w-[120px]">
                            {item.substitutePartId}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-slate-800">{item.substitutePartName}</span>
                          {item.warehouseLocation && (
                            <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <MapPin size={10} />
                              {item.warehouseLocation}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{item.unit}</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {formatVND(item.retailPrice)}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-slate-700">{item.quantityOnHand}</td>
                        <td className="px-4 py-3 text-center text-amber-600 font-semibold">{item.quantityReserved}</td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`font-bold ${
                              item.quantityAvailable > 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {item.quantityAvailable}
                          </span>
                        </td>
                        <td className="px-4 py-3">{renderStockStatusBadge(item.stockStatus)}</td>
                        <td className="px-4 py-3">
                          {isDiscontinued ? (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 line-through">
                              <Ban size={10} className="text-slate-400" /> Ngừng KD
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 size={10} /> Đang KD
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 max-w-[180px]">
                          <span className="truncate block text-slate-600" title={item.notes || ''}>
                            {item.notes || <span className="text-slate-400 italic">Không có</span>}
                          </span>
                        </td>
                        {canEditSubstitutes && (
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(item)}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                                title="Chỉnh sửa ghi chú quan hệ"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenDelete(item)}
                                className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                title="Xóa quan hệ thay thế"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: THIẾT LẬP MÃ THAY THẾ MỚI (Checklist item 37)               */}
      {/* ==================================================================== */}
      {isCreateModalOpen && selectedPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-5 w-5 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Thiết lập Mã thay thế cho {selectedPart.partNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 overflow-y-auto">
              {createFormError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
                  <span>{createFormError}</span>
                </div>
              )}

              {/* Tìm kiếm phụ tùng thay thế */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Chọn Phụ tùng Thay thế từ Danh mục <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                  <input
                    type="text"
                    placeholder="Tìm theo SKU hoặc tên phụ tùng..."
                    value={substituteSearchKeyword}
                    onChange={(e) => setSubstituteSearchKeyword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                  />
                </div>

                {/* Candidate Dropdown */}
                {substituteSearchKeyword.trim().length >= 2 && candidateResults && (
                  <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-md text-xs">
                    {isSearchingCandidates ? (
                      <div className="p-2 text-center text-slate-400">Đang tìm...</div>
                    ) : candidateResults.content.length === 0 ? (
                      <div className="p-2 text-center text-slate-400">Không tìm thấy</div>
                    ) : (
                      candidateResults.content.map((p) => {
                        const isSelf = p.partId === selectedPart.partId;

                        return (
                          <button
                            key={p.partId}
                            type="button"
                            disabled={isSelf}
                            onClick={() => {
                              setSelectedSubstituteCandidate(p);
                              setSubstituteSearchKeyword('');
                              setCreateFormError(null);
                            }}
                            className={`w-full flex items-center justify-between rounded px-2.5 py-1.5 text-left ${
                              isSelf
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div>
                              <span className="font-mono font-bold">{p.partNumber}</span>
                              <span className="ml-1 text-[11px] text-slate-500">({p.partName})</span>
                            </div>
                            {isSelf && (
                              <span className="text-[10px] text-red-500 font-semibold">
                                (Phụ tùng gốc - không chọn)
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Phụ tùng thay thế đã chọn */}
                {selectedSubstituteCandidate && (
                  <div className="mt-2 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-emerald-950">
                        {selectedSubstituteCandidate.partNumber}
                      </span>
                      <span className="ml-1 text-emerald-800">
                        — {selectedSubstituteCandidate.partName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSubstituteCandidate(null)}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>

              {/* Tùy chọn 2 chiều (Bidirectional) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isBidirectional}
                    onChange={(e) => setIsBidirectional(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800">
                      Thiết lập quan hệ hai chiều (Bidirectional)
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isBidirectional
                        ? `Hai chiều: ${selectedPart.partNumber} ⇄ ${
                            selectedSubstituteCandidate?.partNumber || 'Mã thay thế'
                          } (Lưu 2 bản ghi tương đương lẫn nhau)`
                        : `Một chiều: ${selectedPart.partNumber} → ${
                            selectedSubstituteCandidate?.partNumber || 'Mã thay thế'
                          } (Chỉ mã thay thế thay được cho mã gốc)`}
                    </p>
                  </div>
                </label>
              </div>

              {/* Ghi chú quan hệ */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ghi chú quan hệ thay thế (Tối đa 128 ký tự)
                </label>
                <input
                  type="text"
                  maxLength={128}
                  placeholder="Ví dụ: Chuẩn Akebono OEM, cùng thông số kỹ thuật..."
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-red-500 focus:outline-hidden"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block text-right">
                  {createNotes.length}/128 ký tự
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmCreate}
                disabled={createMutation.isPending || !selectedSubstituteCandidate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
              >
                {createMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Check size={14} />
                )}
                Xác nhận thiết lập
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: CHỈNH SỬA GHI CHÚ QUAN HỆ (Checklist item 38)               */}
      {/* ==================================================================== */}
      {isEditModalOpen && activeSubstitute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Chỉnh sửa ghi chú: {activeSubstitute.substitutePartNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              {editFormError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
                  <span>{editFormError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nội dung ghi chú mới (Tối đa 128 ký tự)
                </label>
                <textarea
                  rows={3}
                  maxLength={128}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-800 focus:border-red-500 focus:outline-hidden"
                  placeholder="Nhập ghi chú quan hệ thay thế..."
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block text-right">
                  {editNotes.length}/128 ký tự
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmEdit}
                disabled={updateMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
              >
                {updateMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Check size={14} />
                )}
                Lưu ghi chú
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: XÁC NHẬN XÓA QUAN HỆ THAY THẾ (Checklist item 39)           */}
      {/* ==================================================================== */}
      {isDeleteModalOpen && activeSubstitute && selectedPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Xác nhận xóa quan hệ thay thế
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-900 flex items-start gap-2">
                <ShieldAlert size={16} className="shrink-0 mt-0.5 text-red-600" />
                <div>
                  Bạn có chắc chắn muốn hủy liên kết thay thế giữa{' '}
                  <strong className="font-mono">{selectedPart.partNumber}</strong> và{' '}
                  <strong className="font-mono">{activeSubstitute.substitutePartNumber}</strong>?
                  <p className="mt-1 text-[11px] text-red-700">
                    Thao tác này chỉ xóa liên kết thay thế, hoàn toàn không xóa bất kỳ phụ tùng nào trong danh mục kho.
                  </p>
                </div>
              </div>

              {/* Tùy chọn xóa hai chiều */}
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deleteBidirectional}
                  onChange={(e) => setDeleteBidirectional(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <div>
                  <span className="font-bold text-slate-800">
                    Xóa cả chiều ngược lại (nếu có)
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Đồng thời xóa quan hệ{' '}
                    <span className="font-mono">{activeSubstitute.substitutePartNumber} → {selectedPart.partNumber}</span>{' '}
                    khỏi hệ thống nếu đã từng thiết lập 2 chiều.
                  </p>
                </div>
              </label>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleteMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
              >
                {deleteMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
