// src/app/sales/dashboard.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import {
  Lead,
  LeadStatus,
  VehicleInventoryItem,
  VehicleInventoryStatus,
  AIClassification,
  SalesQuotation,
  TestDriveAppointment,
} from '../../types/database';
import { salesService, type SalesQuotationRecord, type SalesTestDriveRecord } from '../../services/salesService';
import { ApiRequestError, USE_MOCK_API } from '../../services/axiosClient';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, STAFF_CONTENT } from '../../theme/tokens';
import { useLuxuryModal, type LuxuryReceiptData } from '../../components/LuxuryModal';
import { useRefresh } from '../../hooks/useRefresh';
import { ImageViewer } from '../../components/ImageViewer';
import { StaffHeader, StaffOverview } from '../../components/StaffShell';
import { VehicleThumbnail } from '../../components/VehicleThumbnail';
import { SalesHistoryPanel } from '../../components/SalesHistoryPanel';
import { SalesAppointmentPicker } from '../../components/SalesAppointmentPicker';
import { defaultSalesAppointment, formatSalesAppointment } from '../../utils/salesAppointment';

const normalizeViText = (input?: string): string => {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
};

const SALES_TABS = [
  { id: 'LEADS', label: 'Lead & Lái thử', icon: 'people-outline' },
  { id: 'INVENTORY', label: 'Kho VIN', icon: 'car-outline' },
  { id: 'QUOTE', label: 'Báo giá nhanh', icon: 'document-text-outline' },
] as const;

const formatLeadStatusVi = (status: LeadStatus): string => {
  switch (status) {
    case 'NEGOTIATING':
      return 'Đang thương lượng';
    case 'TEST_DRIVEN':
      return 'Đã lái thử';
    case 'CONTACTED':
      return 'Đã liên hệ';
    case 'WON':
      return 'Đã ký HĐ';
    case 'LOST':
      return 'Tạm dừng';
    default:
      return 'Khách mới';
  }
};

const formatInventoryStatusVi = (status: VehicleInventoryStatus): string => {
  switch (status) {
    case 'IN_WAREHOUSE':
      return 'SẴN XE TẠI KHO';
    case 'INCOMING':
      return 'ĐANG VỀ KHO';
    case 'HOLD':
      return 'ĐÃ KHÓA GIỮ';
    case 'TEST_DRIVE':
      return 'XE LÁI THỬ';
    case 'DISPLAY':
      return 'TRƯNG BÀY';
    default:
      return status;
  }
};

const getColorSwatchHex = (colorName: string): string => {
  const norm = normalizeViText(colorName);
  if (norm.includes('do')) return '#dc2626';
  if (norm.includes('trang')) return '#f8fafc';
  if (norm.includes('den')) return '#0f172a';
  if (norm.includes('xanh')) return '#2563eb';
  return '#64748b';
};

type SalesTab = 'LEADS' | 'INVENTORY' | 'QUOTE';
type SalesHistoryTab = Exclude<SalesTab, 'INVENTORY'>;
type LeadFilterType = 'ALL' | AIClassification;
type VinHoldSelection = {
  car: VehicleInventoryItem;
  lead: Lead;
  quotations: SalesQuotationRecord[];
};

const MAX_STAFF_DISCOUNT = 20000000;
const PLATE_FEE = 20000000;

const DRIVE_STATUS = {
  SCHEDULED: 'ĐÃ ĐẶT LỊCH',
  COMPLETED: 'HOÀN THÀNH',
  CANCELLED: 'ĐÃ HỦY',
};
const QUOTE_STATUS = {
  DRAFT: 'BẢN NHÁP',
  PENDING: 'CHỜ DUYỆT',
  APPROVED: 'ĐÃ DUYỆT',
  REJECTED: 'TỪ CHỐI',
};
const formatMoney = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

function driveReceipt(
  drive: Pick<TestDriveAppointment, 'appointment_id' | 'appointment_date' | 'status' | 'vehicle_inventory_id'>,
  customerName: string,
  vehicleName: string,
  licenseLabel = 'Đã đính kèm khi đặt lịch demo',
  feedback?: string | null
): LuxuryReceiptData {
  return {
    code: drive.appointment_id,
    badgeText: DRIVE_STATUS[drive.status],
    primaryLabel: 'Khách hàng lái thử',
    primaryValue: customerName,
    rows: [
      { label: 'Xe lái thử (VIN)', value: drive.vehicle_inventory_id },
      { label: 'Dòng xe', value: vehicleName },
      { label: 'Thời gian hẹn (giờ Việt Nam)', value: formatSalesAppointment(drive.appointment_date), highlight: true },
      { label: 'Giấy phép lái xe', value: licenseLabel },
      ...(feedback ? [{ label: 'Phản hồi sau lái thử', value: feedback }] : []),
    ],
  };
}

function quoteReceipt(quote: SalesQuotation, customerName: string, vehicleName: string): LuxuryReceiptData {
  const fees = USE_MOCK_API
    ? quote.total_amount - quote.base_price + quote.discount_amount
    : quote.registration_fee_estimated + quote.insurance_estimated;
  return {
    code: quote.quotation_code ?? quote.quotation_id ?? 'Báo giá',
    badgeText: QUOTE_STATUS[quote.approval_status],
    primaryLabel: 'Khách hàng nhận báo giá',
    primaryValue: customerName,
    rows: [
      { label: 'Phiên bản xe', value: vehicleName },
      { label: 'Giá niêm yết', value: formatMoney(quote.base_price) },
      { label: 'Chiết khấu áp dụng', value: `- ${formatMoney(quote.discount_amount)}` },
      { label: USE_MOCK_API ? 'Thuế + Biển + Bảo hiểm' : 'Phí đăng ký + Bảo hiểm', value: formatMoney(fees) },
      ...(quote.accessories_amount ? [{ label: 'Phụ kiện', value: formatMoney(quote.accessories_amount) }] : []),
      { label: USE_MOCK_API ? 'Tổng giá lăn bánh' : 'Tổng tiền báo giá', value: formatMoney(quote.total_amount), highlight: true },
    ],
  };
}

export default function SalesDashboardScreen() {
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeTab, setActiveTab] = useState<SalesTab>('LEADS');
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof salesService.getDemoSalesHistory>>({
    testDrives: [], quotations: [],
  });
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [liveQuotations, setLiveQuotations] = useState<SalesQuotationRecord[]>([]);
  const [liveTestDrives, setLiveTestDrives] = useState<SalesTestDriveRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const historyRequest = useRef(0);
  const [loading, setLoading] = useState(true);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [inventory, setInventory] = useState<VehicleInventoryItem[]>([]);
  const [inventoryError, setInventoryError] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const [leadFilter, setLeadFilter] = useState<LeadFilterType>('ALL');

  const [vinSearchInput, setVinSearchInput] = useState('');
  const [debouncedVinQuery, setDebouncedVinQuery] = useState('');
  const [vinHoldSelection, setVinHoldSelection] = useState<VinHoldSelection | null>(null);
  const [workingVin, setWorkingVin] = useState(false);
  const [heldUntil, setHeldUntil] = useState<Record<string, string>>({});
  const [unavailableVins, setUnavailableVins] = useState(() => new Set<string>());
  const vinRequestBusy = useRef(false);
  const vinSelectionRequest = useRef(0);

  const [appointmentDate, setAppointmentDate] = useState(defaultSalesAppointment);
  const [appointmentPickerOpen, setAppointmentPickerOpen] = useState(false);
  const [licensePhoto, setLicensePhoto] = useState<{ uri: string; leadId: string } | null>(null);
  const [submittingTD, setSubmittingTD] = useState(false);

  const [sessionLicensePhotos, setSessionLicensePhotos] = useState<Record<string, string>>({});
  const [licenseViewer, setLicenseViewer] = useState<{ uri: string; title: string } | null>(null);

  const [selectedVariantCar, setSelectedVariantCar] =
    useState<VehicleInventoryItem | null>(null);
  const [discountInput, setDiscountInput] = useState(USE_MOCK_API ? '15000000' : '');
  const [insuranceInput, setInsuranceInput] = useState(USE_MOCK_API ? '12000000' : '');
  const [registrationInput, setRegistrationInput] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const quoteRequestInProgress = useRef(false);
  const licenseUri = licensePhoto?.leadId === selectedLead?.lead_id ? licensePhoto?.uri ?? null : null;
  const testDriveCar = inventory.find((car) => car.status === 'TEST_DRIVE');

  const scrollToTop = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  };

  const cancelVinSelection = useCallback(() => {
    vinSelectionRequest.current++;
  }, []);

  const handleSwitchTab = (nextTab: SalesTab) => {
    cancelVinSelection();
    setVinHoldSelection(null);
    setActiveTab(nextTab);
    setShowHistory(false);
    scrollToTop();
  };

  const loadHistory = async (tab: SalesHistoryTab) => {
    const request = ++historyRequest.current;
    setHistoryError(null);
    if (!USE_MOCK_API) setLoadingHistory(true);
    try {
      if (USE_MOCK_API) {
        setHistory(salesService.getDemoSalesHistory());
      } else if (tab === 'LEADS') {
        const drives = await salesService.getRecentTestDrives();
        if (request === historyRequest.current) setLiveTestDrives(drives);
      } else {
        const quotations = await salesService.getRecentQuotations();
        if (request === historyRequest.current) setLiveQuotations(quotations);
      }
    } catch {
      if (request !== historyRequest.current) return;
      if (tab === 'LEADS') setLiveTestDrives([]);
      else setLiveQuotations([]);
      setHistoryError(USE_MOCK_API
        ? 'Chưa đọc được lịch sử demo trên thiết bị.'
        : `Không tải được ${tab === 'LEADS' ? 'lịch lái thử' : 'báo giá'} từ Sales. Kiểm tra kết nối và phiên đăng nhập.`);
    } finally {
      if (request === historyRequest.current) setLoadingHistory(false);
    }
  };

  const openHistory = (tab: SalesHistoryTab) => {
    void loadHistory(tab);
    setActiveTab(tab);
    setShowHistory(true);
    scrollToTop();
  };

  const handleCallLead = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => {
      showModal({
        type: 'error',
        title: 'Không thể mở trình gọi điện',
        message: `Số điện thoại khách hàng: ${phone}`,
      });
    });
  };

  const handleSmsLead = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`sms:${phone}`).catch(() => {
      showModal({
        type: 'error',
        title: 'Không thể mở trình nhắn tin',
        message: `Số điện thoại khách hàng: ${phone}`,
      });
    });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedVinQuery(vinSearchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [vinSearchInput]);

  const loadSalesData = useCallback(
    (signal?: AbortSignal) => {
      const vinRequestAtRefresh = vinSelectionRequest.current;
      return Promise.allSettled([
        salesService.getAssignedLeads(),
        salesService.getVehicleInventory(),
      ]).then(([leadsData, invData]) => {
        if (signal?.aborted) return;
        const availableCars = invData.status === 'fulfilled' ? invData.value : [];
        const now = Date.now();
        setInventoryError(invData.status === 'rejected');
        setInventory(availableCars);
        if (invData.status === 'fulfilled' && !vinRequestBusy.current && vinRequestAtRefresh === vinSelectionRequest.current) {
          setUnavailableVins(new Set());
        }
        setHeldUntil((current) => Object.fromEntries(
          Object.entries(current).filter(([, expiry]) => Date.parse(expiry) > now)
        ));
        setSelectedVariantCar((prev) => availableCars.find((car) => car.vin === prev?.vin) ?? availableCars[0] ?? null);
        if (leadsData.status === 'fulfilled') {
          setLeads(leadsData.value);
          setSelectedLead((prev) => leadsData.value.find((lead) => lead.lead_id === prev?.lead_id) ?? leadsData.value[0] ?? null);
        } else {
          setLeads([]);
          setSelectedLead(null);
          showModal({
            type: 'error',
            title: 'Không tải được khách hàng tiềm năng',
            message: 'Kiểm tra kết nối và phiên đăng nhập Sales rồi thử lại.',
          });
        }
      });
    },
    [showModal]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSalesData(controller.signal).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
      cancelVinSelection();
    };
  }, [cancelVinSelection, loadSalesData]);

  const { refreshing, onRefresh } = useRefresh(async () => {
    if (showHistory && activeTab !== 'INVENTORY') await loadHistory(activeTab);
    else await loadSalesData();
  });

  const countHot = useMemo(
    () => leads.filter((l) => l.ai_classification === 'HOT').length,
    [leads]
  );
  const countWarm = useMemo(
    () => leads.filter((l) => l.ai_classification === 'WARM').length,
    [leads]
  );
  const countCold = useMemo(
    () => leads.filter((l) => l.ai_classification === 'COLD').length,
    [leads]
  );

  const filteredLeads = useMemo(() => {
    if (leadFilter === 'ALL') return leads;
    return leads.filter((l) => l.ai_classification === leadFilter);
  }, [leads, leadFilter]);

  const filteredInventory = useMemo(() => {
    const normQuery = normalizeViText(debouncedVinQuery);
    if (!normQuery) return inventory;
    return inventory.filter((car) => {
      const haystack = normalizeViText(
        `${car.vin} ${car.model_name ?? ''} ${car.variant_name ?? ''} ${car.color}`
      );
      return haystack.includes(normQuery);
    });
  }, [inventory, debouncedVinQuery]);

  const uniqueQuoteVariants = useMemo(() => {
    const seen = new Set<string>();
    return inventory.filter((car) => {
      if (car.status === 'TEST_DRIVE') return false;
      const key = `${car.variant_id}-${car.model_name}-${car.variant_name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [inventory]);

  const handleToggleLeadChip = (target: LeadFilterType) => {
    setLeadFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const handlePickLicensePhoto = async () => {
    if (!selectedLead) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicensePhoto({ uri: result.assets[0].uri, leadId: selectedLead.lead_id });
    }
  };

  const handleTakeLicensePhoto = async () => {
    if (!selectedLead) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showModal({
        type: 'error',
        title: 'Cần cấp quyền Camera',
        message: 'Vui lòng cấp quyền Camera để chụp ảnh bằng lái xe của khách hàng.',
      });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicensePhoto({ uri: result.assets[0].uri, leadId: selectedLead.lead_id });
    }
  };

  const handleScheduleTestDrive = async () => {
    if (submittingTD || !USE_MOCK_API) return;
    if (!selectedLead) {
      showModal({
        type: 'error',
        title: 'Chưa chọn khách hàng',
        message: 'Vui lòng chạm chọn một khách hàng tiềm năng (Lead) trong danh sách!',
      });
      return;
    }
    if (!licenseUri) {
      showModal({
        type: 'error',
        title: 'Thiếu ảnh Giấy phép lái xe',
        message:
          'Vui lòng chụp hoặc đính kèm ảnh Bằng lái xe hợp lệ của khách trước khi đặt lịch lái thử!',
      });
      return;
    }
    if (!testDriveCar) {
      showModal({
        type: 'error',
        title: 'Chưa có xe lái thử',
        message: 'Cần một xe ở trạng thái lái thử trong kho để tạo lịch hẹn.',
      });
      return;
    }

    setSubmittingTD(true);
    try {
      const created = await salesService.createTestDrive({
        lead_id: selectedLead.lead_id,
        customer_id: selectedLead.customer_id ?? '',
        vehicle_inventory_id: testDriveCar.vin,
        sales_staff_id: selectedLead.assigned_sales_staff_id,
        appointment_date: appointmentDate,
        license_image_url: licenseUri,
        feedback_notes: `Khách ${selectedLead.customer_name} đăng ký lái thử ngoài showroom`,
      });
      setSessionLicensePhotos((photos) => ({ ...photos, [created.appointment_id]: licenseUri }));
      setLicensePhoto(null);

      showModal({
        type: 'success',
        title: 'Đã đặt lịch lái thử demo',
        receipt: driveReceipt(created, selectedLead.customer_name, [testDriveCar.model_name, testDriveCar.variant_name].filter(Boolean).join(' ')),
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          { label: 'Xem lịch đã đặt', onPress: () => openHistory('LEADS') },
        ],
      });
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Lỗi đặt lịch lái thử',
        message: error instanceof Error ? error.message : 'Không thể tạo lịch hẹn lái thử lúc này.',
      });
    } finally {
      setSubmittingTD(false);
    }
  };

  const chooseQuotationForVin = async (car: VehicleInventoryItem, lead: Lead) => {
    if (vinRequestBusy.current) return;
    vinRequestBusy.current = true;
    const request = ++vinSelectionRequest.current;
    setVinHoldSelection(null);
    setWorkingVin(true);
    try {
      const quotations = await salesService.getApprovedQuotations(lead.lead_id, car.variant_id);
      if (request !== vinSelectionRequest.current) return;
      if (!quotations.length) {
        showModal({
          type: 'error',
          title: 'Chưa có báo giá đủ điều kiện',
          message: 'Khách hàng cần báo giá đã duyệt và còn hiệu lực cho đúng phiên bản xe này.',
        });
        return;
      }
      setVinHoldSelection({ car, lead, quotations });
      scrollToTop();
    } catch (error) {
      if (request === vinSelectionRequest.current) {
        showModal({
          type: 'error',
          title: 'Không tải được báo giá đã duyệt',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      }
    } finally {
      vinRequestBusy.current = false;
      setWorkingVin(false);
    }
  };

  const showUnavailableVin = async (selection: VinHoldSelection, request: number, rejectedVins: ReadonlySet<string>) => {
    const { car, lead } = selection;
    const title = 'VIN không còn khả dụng';
    const message = `Xe ${car.vin} hiện đã được giữ hoặc đã vào hợp đồng.`;
    const activeHolds = Object.keys(heldUntil).filter((vin) => Date.parse(heldUntil[vin]) > Date.now());
    try {
      const alternative = await salesService.findIncomingVinAlternative(car.vin, car.variant_id, [...rejectedVins, ...activeHolds]);
      if (request !== vinSelectionRequest.current) return;
      if (!alternative) {
        showModal({ type: 'error', title, message: `${message} Chưa tìm thấy xe cùng phiên bản đang về.` });
        return;
      }
      showModal({
        type: 'confirm',
        title,
        message: `${message} Kho đang ghi nhận xe ${alternative.vin} cùng phiên bản đang về. Bạn có thể chọn báo giá để giữ xe này.`,
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          {
            label: 'Chọn báo giá',
            onPress: () => {
              if (request === vinSelectionRequest.current) void chooseQuotationForVin(alternative, lead);
            },
          },
        ],
      });
    } catch (error) {
      if (request !== vinSelectionRequest.current || (error instanceof ApiRequestError && error.status === 401)) return;
      showModal({ type: 'error', title, message: `${message} Chưa tải được kho để tìm xe thay thế.` });
    }
  };

  const confirmVinHold = async (selection: VinHoldSelection, quote: SalesQuotationRecord) => {
    if (vinRequestBusy.current || selectedLead?.lead_id !== selection.lead.lead_id) return;
    vinRequestBusy.current = true;
    const request = ++vinSelectionRequest.current;
    setWorkingVin(true);
    const { car, lead } = selection;
    try {
      const reservation = await salesService.reserveVinWithQuotation(
        car.vin, quote, car.status === 'INCOMING' ? 'PRE_ORDER_INCOMING' : 'STOCK_HOLD',
      );
      setHeldUntil((current) => ({ ...current, [reservation.vin]: reservation.expires_at }));
      if (request !== vinSelectionRequest.current) return;
      setVinHoldSelection(null);
      showModal({
        type: 'success',
        title: 'Đã tạo phiếu giữ VIN',
        receipt: {
          code: reservation.reservation_id,
          badgeText: 'CHỜ XÁC NHẬN CỌC',
          primaryLabel: 'Khách hàng đứng tên giữ xe',
          primaryValue: lead.customer_name,
          rows: [
            { label: 'Số khung (VIN)', value: reservation.vin, highlight: true },
            { label: 'Báo giá đã duyệt', value: quote.quotation_code ?? quote.quotation_id },
            { label: 'Loại giữ xe', value: reservation.hold_type === 'PRE_ORDER_INCOMING' ? 'Xe đang về' : 'Xe có sẵn' },
            { label: 'Giữ đến (giờ Việt Nam)', value: formatSalesAppointment(reservation.expires_at) },
          ],
        },
      });
    } catch (error) {
      if (request !== vinSelectionRequest.current) return;
      if (error instanceof ApiRequestError) {
        if (error.status === 401) return;
        if (error.status === 409 && (error.code === 'VIN_ALREADY_RESERVED' || error.code === 'VIN_ALREADY_CONTRACTED')) {
          const rejectedVins = new Set(unavailableVins).add(car.vin);
          setUnavailableVins(rejectedVins);
          setVinHoldSelection(null);
          await showUnavailableVin(selection, request, rejectedVins);
          return;
        }
        if (error.status === 409 && error.code === 'QUOTATION_ALREADY_HAS_ACTIVE_RESERVATION') {
          setVinHoldSelection(null);
          showModal({
            type: 'error',
            title: 'Báo giá đã có phiếu giữ xe',
            message: 'Kiểm tra phiếu giữ đang hiệu lực của báo giá này trên Sales.',
          });
          return;
        }
      }
      showModal({
        type: 'error',
        title: 'Chưa xác nhận được phiếu giữ VIN',
        message: error instanceof Error ? error.message : 'Kiểm tra kết quả trên Sales trước khi thử lại.',
      });
    } finally {
      vinRequestBusy.current = false;
      setWorkingVin(false);
    }
  };

  const handleHoldVin = async (car: VehicleInventoryItem, simulateConflict = false) => {
    if (!selectedLead) {
      showModal({
        type: 'error',
        title: 'Chưa chọn khách hàng',
        message: 'Vui lòng chọn khách hàng trước khi thực hiện khóa giữ VIN.',
      });
      return;
    }
    if (!USE_MOCK_API) {
      await chooseQuotationForVin(car, selectedLead);
      return;
    }
    try {
      const result = await salesService.reserveDemoVin(
        car.vin,
        selectedLead.lead_id,
        simulateConflict
      );
      await loadSalesData();

      if (result.conflictSuggestion) {
        const alt = result.conflictSuggestion;
        const altPrice = alt.listed_price ?? 0;
        showModal({
          type: 'confirm',
          title: 'Cảnh báo trùng VIN (Tình huống 1)',
          message: `Chiếc xe ${car.vin} vừa được Tư vấn viên khác khóa giữ thành công cách đây vài giây!\n\nHệ thống tìm thấy 01 xe cùng phiên bản đang về kho. Bạn có muốn giữ chỗ trước cho khách ${selectedLead.customer_name} không?`,
          receipt: {
            code: alt.vin,
            badgeText: 'ĐANG VỀ • ĐỀ XUẤT',
            primaryLabel: 'Phiên bản thay thế tương đương',
            primaryValue: `${alt.model_name ?? 'Mekong'} • ${
              alt.variant_name ?? 'Tiêu chuẩn'
            }`,
            rows: [
              { label: 'Màu sắc', value: alt.color ?? 'Tiêu chuẩn' },
              { label: 'Vị trí hiện tại', value: alt.location ?? 'Đang vận chuyển' },
              {
                label: 'Giá niêm yết',
                value: `${altPrice.toLocaleString('vi-VN')} đ`,
                highlight: true,
              },
            ],
          },
          actions: [
            { label: 'Đóng', variant: 'secondary' },
            {
              label: 'Giữ xe đang về ngay',
              variant: 'primary',
              onPress: () => handleHoldVin(alt, false),
            },
          ],
        });
        return;
      }

      if (result.reservation) {
        showModal({
          type: 'success',
          title: 'Đã khóa giữ VIN thành công',
          message: 'Số khung đã được tạm khóa trên toàn hệ thống đại lý 3S.',
          receipt: {
            code: result.reservation.reservation_id.toUpperCase(),
            badgeText:
              result.reservation.hold_type === 'PRE_ORDER_INCOMING'
                ? 'GIỮ XE ĐANG VỀ'
                : 'GIỮ XE KHO',
            primaryLabel: 'Khách hàng đứng tên giữ xe',
            primaryValue: `${selectedLead.customer_name} (${
              selectedLead.customer_phone ?? ''
            })`,
            rows: [
              { label: 'Số khung (VIN)', value: result.reservation.vin, highlight: true },
              {
                label: 'Mẫu xe',
                value: `${car.model_name ?? 'Mekong'} • ${car.color}`,
              },
              { label: 'Trạng thái cọc', value: 'Chờ Kế toán xác nhận cọc' },
              { label: 'Thời hạn giữ chỗ', value: '24 giờ' },
            ],
          },
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể giữ VIN lúc này.';
      showModal({
        type: 'error',
        title: 'Lỗi khóa giữ VIN',
        message: msg,
      });
    }
  };

  const basePrice = selectedVariantCar?.listed_price ?? 0;
  const discountAmount = Number(discountInput.trim());
  const registrationFee = USE_MOCK_API ? Math.round(basePrice * 0.1) : Number(registrationInput.trim());
  const insuranceFee = Number(insuranceInput.trim());
  const validMoney = (value: string) => /^\d{0,13}$/.test(value.trim());
  const validQuote = Number.isSafeInteger(basePrice) && basePrice > 0 && basePrice < 10 ** 13 &&
    validMoney(discountInput) && discountAmount <= basePrice && validMoney(insuranceInput) &&
    (USE_MOCK_API || validMoney(registrationInput));
  const totalRollingPrice =
    basePrice - discountAmount + registrationFee + insuranceFee + (USE_MOCK_API ? PLATE_FEE : 0);
  const requiresManagerApproval = USE_MOCK_API && validQuote && discountAmount > MAX_STAFF_DISCOUNT;

  const handleSubmitQuotation = async (id: string, customerName: string, vehicleName: string) => {
    if (quoteRequestInProgress.current) return;
    quoteRequestInProgress.current = true;
    setSubmittingQuote(true);
    try {
      const quote = await salesService.submitQuotation(id);
      setLiveQuotations((current) => current.map((record) => record.quotation_id === id ? quote : record));
      showModal({
        type: 'success',
        title: quote.approval_status === 'APPROVED' ? 'Báo giá đã duyệt' : 'Báo giá đang chờ duyệt',
        receipt: quoteReceipt(quote, customerName, vehicleName),
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          { label: 'Xem báo giá đã tạo', onPress: () => openHistory('QUOTE') },
        ],
      });
    } catch {
      showModal({
        type: 'error',
        title: 'Chưa xác nhận được kết quả gửi duyệt',
        message: 'Mở lại báo giá để kiểm tra trạng thái. Nếu phiếu vẫn là bản nháp, bạn có thể gửi lại từ chi tiết phiếu.',
        actions: [{ label: 'Kiểm tra báo giá', onPress: () => openHistory('QUOTE') }],
      });
    } finally {
      quoteRequestInProgress.current = false;
      setSubmittingQuote(false);
    }
  };

  const handleCreateQuote = async () => {
    if (!selectedLead || !selectedVariantCar || quoteRequestInProgress.current) return;
    if (!validQuote) {
      showModal({
        type: 'error',
        title: 'Số tiền báo giá chưa hợp lệ',
        message: 'Nhập số nguyên không âm. Chiết khấu không được vượt giá niêm yết.',
      });
      return;
    }
    quoteRequestInProgress.current = true;
    setSubmittingQuote(true);
    try {
      const approvalStatus = !USE_MOCK_API ? 'DRAFT' : requiresManagerApproval ? 'PENDING' : 'APPROVED';
      const created = await salesService.submitQuickQuote({
        lead_id: selectedLead.lead_id,
        variant_id: selectedVariantCar.variant_id,
        sales_staff_id: selectedLead.assigned_sales_staff_id,
        base_price: basePrice,
        discount_amount: discountAmount,
        registration_fee_estimated: registrationFee,
        insurance_estimated: insuranceFee,
        total_amount: totalRollingPrice,
        requires_manager_approval: requiresManagerApproval,
        approval_status: approvalStatus,
      });

      const customerName = selectedLead.customer_name;
      const vehicleName = [selectedVariantCar.model_name, selectedVariantCar.variant_name].filter(Boolean).join(' ');
      const quoteId = created.quotation_id;
      showModal({
        type: 'success',
        title: USE_MOCK_API ? 'Đã tạo báo giá demo' : 'Đã lưu bản nháp báo giá',
        receipt: quoteReceipt(created, customerName, vehicleName),
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          !USE_MOCK_API && quoteId && created.approval_status === 'DRAFT'
            ? { label: 'Gửi duyệt báo giá', onPress: () => void handleSubmitQuotation(quoteId, customerName, vehicleName) }
            : { label: 'Xem báo giá đã tạo', onPress: () => openHistory('QUOTE') },
        ],
      });
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Lỗi tạo báo giá',
        message: error instanceof Error ? error.message : 'Không thể khởi tạo phiếu báo giá lúc này.',
      });
    } finally {
      quoteRequestInProgress.current = false;
      setSubmittingQuote(false);
    }
  };

  const handleConfirmLogout = () => {
    showModal({
      type: 'confirm',
      title: 'Đăng xuất phiên Tư vấn viên?',
      message: 'Bạn có chắc chắn muốn đăng xuất khỏi phân hệ Tư vấn bán hàng?',
      actions: [
        { label: 'Ở lại', variant: 'secondary' },
        {
          label: 'Đăng xuất',
          variant: 'danger',
          onPress: () => {
            setLicensePhoto(null);
            setLicenseViewer(null);
            setSessionLicensePhotos({});
            router.replace('/?step=login' as Href);
          },
        },
      ],
    });
  };

  const renderAIBadge = (cls: AIClassification | null, score: number | null) => {
    if (!cls || score === null) {
      return (
        <View style={styles.aiBadge}>
          <Text style={styles.aiBadgeText}>Chưa có điểm AI</Text>
        </View>
      );
    }
    if (cls === 'HOT') {
      return (
        <View style={[styles.aiBadge, { backgroundColor: COLORS.errorSoft }]}>
          <Text style={[styles.aiBadgeText, { color: COLORS.error }]}>
            🔥 HOT • {score}đ
          </Text>
        </View>
      );
    }
    if (cls === 'WARM') {
      return (
        <View style={[styles.aiBadge, { backgroundColor: COLORS.warningSoft }]}>
          <Text style={[styles.aiBadgeText, { color: COLORS.warningBright }]}>
            ⚡ WARM • {score}đ
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.aiBadge, { backgroundColor: COLORS.infoBg }]}>
        <Text style={[styles.aiBadgeText, { color: COLORS.info }]}>
          ❄️ COLD • {score}đ
        </Text>
      </View>
    );
  };

  const getScoreBarColor = (cls: AIClassification | null) => {
    if (cls === 'HOT') return COLORS.errorBright;
    if (cls === 'WARM') return COLORS.warningBright;
    return COLORS.info;
  };

  const leadChips: { key: LeadFilterType; label: string }[] = [
    { key: 'ALL', label: `Tất cả (${leads.length})` },
    { key: 'HOT', label: `🔥 HOT (${countHot})` },
    { key: 'WARM', label: `⚡ WARM (${countWarm})` },
    { key: 'COLD', label: `❄️ COLD (${countCold})` },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <StaffHeader onLogout={handleConfirmLogout} />

      <View style={styles.tabBar} accessibilityRole="tablist">
        {SALES_TABS.map(({ id, label, icon }) => {
          const selected = activeTab === id;
          return (
            <TouchableOpacity
              key={id}
              style={[styles.tabItem, selected && styles.tabItemActive]}
              onPress={() => handleSwitchTab(id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={label}
            >
              <Ionicons name={icon} size={17} color={selected ? COLORS.white : COLORS.brand700} />
              <Text style={[styles.tabText, selected && styles.tabTextActive]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={COLORS.brand600}
          style={{ marginTop: 40 }}
        />
      ) : (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[COLORS.brand600, COLORS.ink]}
              tintColor={COLORS.brand600}
              title={showHistory ? 'Đang tải danh sách phiếu…' : 'Đang đồng bộ danh sách Lead và Kho VIN…'}
              titleColor={COLORS.muted}
            />
          }
        >
          <StaffOverview
            title="Tư vấn bán hàng"
            context={activeTab === 'LEADS'
              ? 'Khách hàng tiềm năng và lịch lái thử'
              : activeTab === 'INVENTORY' ? 'Tra cứu và giữ xe' : 'Lập và xem báo giá'}
            status={USE_MOCK_API ? 'Chế độ demo' : undefined}
            icon="storefront-outline"
          />
          {activeTab !== 'INVENTORY' && (
            <View style={styles.historyNav}>
              <TouchableOpacity
                style={[styles.historyNavButton, !showHistory && styles.historyNavActive]}
                onPress={() => handleSwitchTab(activeTab)}
                accessibilityRole="tab"
                accessibilityState={{ selected: !showHistory }}
              >
                <Text style={[styles.historyNavText, !showHistory && styles.historyNavTextActive]}>
                  {activeTab === 'LEADS' ? 'Đặt lịch lái thử' : 'Lập báo giá'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.historyNavButton, showHistory && styles.historyNavActive]}
                onPress={() => openHistory(activeTab)}
                accessibilityRole="tab"
                accessibilityState={{ selected: showHistory }}
              >
                <Text style={[styles.historyNavText, showHistory && styles.historyNavTextActive]}>
                  {activeTab === 'LEADS' ? 'Lịch đã đặt' : 'Báo giá đã tạo'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
          {showHistory && activeTab === 'LEADS' && (
            <SalesHistoryPanel
              title={USE_MOCK_API ? 'Lịch lái thử đã đặt' : 'Lịch lái thử gần đây'}
              detailTitle={USE_MOCK_API ? 'Chi tiết lịch lái thử demo' : 'Chi tiết lịch lái thử'}
              emptyMessage={USE_MOCK_API ? 'Chưa có lịch lái thử demo.' : 'Sales chưa có lịch lái thử của tài khoản này.'}
              items={USE_MOCK_API
                ? history.testDrives.map((drive) => {
                  const uri = sessionLicensePhotos[drive.appointment_id];
                  return {
                    receipt: driveReceipt(drive, drive.customer_name, drive.vehicle_name),
                    summary: formatSalesAppointment(drive.appointment_date),
                    licensePhoto: uri ? { uri, title: `Giấy phép lái xe • ${drive.customer_name}` } : null,
                  };
                })
                : liveTestDrives.map((drive) => {
                  const car = inventory.find((vehicle) => vehicle.vin === drive.vehicle_inventory_id);
                  const vehicleName = [car?.model_name, car?.variant_name].filter(Boolean).join(' ') || '—';
                  const licenseLabel = drive.has_license_image ? 'Đã đính kèm trên Sales' : 'Chưa đính kèm';
                  return {
                    receipt: driveReceipt(drive, drive.customer_name, vehicleName, licenseLabel, drive.feedback_notes),
                    summary: formatSalesAppointment(drive.appointment_date),
                  };
                })}
              error={historyError}
              loading={loadingHistory}
              onRetry={() => void loadHistory('LEADS')}
              onNavigate={scrollToTop}
              onViewLicense={setLicenseViewer}
            />
          )}
          {showHistory && activeTab === 'QUOTE' && (
            <SalesHistoryPanel
              title={USE_MOCK_API ? 'Báo giá đã tạo' : 'Báo giá gần đây'}
              detailTitle={USE_MOCK_API ? 'Chi tiết báo giá demo' : 'Chi tiết báo giá'}
              emptyMessage="Chưa có báo giá. Chuyển sang Lập báo giá để tạo phiếu."
              items={USE_MOCK_API
                ? history.quotations.map((quote) => ({
                  receipt: {
                    ...quoteReceipt(quote, quote.customer_name, quote.vehicle_name),
                    timestamp: formatSalesAppointment(quote.created_at),
                  },
                  summary: formatMoney(quote.total_amount),
                }))
                : liveQuotations.map((quote) => {
                  const customerName = leads.find((lead) => lead.lead_id === quote.lead_id)?.customer_name ?? 'Khách hàng';
                  const car = inventory.find((vehicle) => vehicle.variant_id === quote.variant_id);
                  const vehicleName = [car?.model_name, car?.variant_name].filter(Boolean).join(' ') || `Phiên bản #${quote.variant_id}`;
                  return {
                    receipt: {
                      ...quoteReceipt(quote, customerName, vehicleName),
                      timestamp: formatSalesAppointment(quote.created_at),
                    },
                    summary: formatMoney(quote.total_amount),
                    onSubmit: quote.approval_status === 'DRAFT'
                      ? () => void handleSubmitQuotation(quote.quotation_id, customerName, vehicleName)
                      : undefined,
                  };
                })}
              error={historyError}
              loading={loadingHistory}
              submitting={submittingQuote}
              onRetry={() => void loadHistory('QUOTE')}
              onNavigate={scrollToTop}
            />
          )}

          {activeTab === 'LEADS' && !showHistory && (
            <>
              <View style={[styles.card, SHADOWS.card]}>
                <Text style={styles.eyebrow}>AI LEAD SCORING</Text>
                <Text style={styles.sectionTitle}>Khách hàng tiềm năng</Text>

                <View style={styles.chipFilterRow}>
                  {leadChips.map((chip) => {
                    const isActive = leadFilter === chip.key;
                    return (
                      <TouchableOpacity
                        key={chip.key}
                        style={[
                          styles.filterChip,
                          isActive && styles.filterChipActive,
                        ]}
                        onPress={() => handleToggleLeadChip(chip.key)}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            isActive && styles.filterChipTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {chip.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {filteredLeads.length === 0 ? (
                  <View style={styles.emptyStateBox}>
                    <Ionicons
                      name="people-outline"
                      size={34}
                      color={COLORS.placeholder}
                    />
                    <Text style={styles.emptyStateTitle}>
                      Không có khách hàng trong nhóm {leadFilter}
                    </Text>
                    <TouchableOpacity
                      style={styles.resetFilterBtn}
                      onPress={() => setLeadFilter('ALL')}
                    >
                      <Text style={styles.resetFilterBtnText}>Xem tất cả Lead</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  filteredLeads.map((lead) => {
                    const isSelected = selectedLead?.lead_id === lead.lead_id;
                    return (
                      <TouchableOpacity
                        key={lead.lead_id}
                        activeOpacity={0.85}
                        style={[
                          styles.leadItem,
                          isSelected && styles.leadItemSelected,
                        ]}
                        onPress={() => {
                          if (selectedLead?.lead_id !== lead.lead_id) {
                            cancelVinSelection();
                            setVinHoldSelection(null);
                            setLicensePhoto(null);
                          }
                          setSelectedLead(lead);
                        }}
                      >
                        <View style={styles.leadTopRow}>
                          <View style={styles.leadNameRow}>
                            {isSelected && (
                              <Ionicons
                                name="checkmark-circle"
                                size={16}
                                color={COLORS.brand600}
                              />
                            )}
                            <Text style={styles.leadName}>{lead.customer_name}</Text>
                          </View>
                          {renderAIBadge(lead.ai_classification, lead.ai_score)}
                        </View>

                        <View style={styles.aiScoreTrack}>
                          <View
                            style={[
                              styles.aiScoreFill,
                              {
                                width: `${Math.min(Math.max(lead.ai_score ?? 0, 0), 100)}%`,
                                backgroundColor: getScoreBarColor(lead.ai_classification),
                              },
                            ]}
                          />
                        </View>

                        <Text style={styles.leadCar}>{lead.interested_model_name}</Text>

                        <View style={styles.leadMetaRow}>
                          <View style={styles.leadQuickContactWrap}>
                            <TouchableOpacity
                              style={styles.callChipBtn}
                              onPress={() => handleCallLead(lead.customer_phone)}
                            >
                              <Ionicons name="call" size={12} color={COLORS.white} />
                              <Text style={styles.callChipBtnText}>
                                {lead.customer_phone}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.smsChipBtn}
                              onPress={() => handleSmsLead(lead.customer_phone)}
                            >
                              <Ionicons
                                name="chatbubble-ellipses-outline"
                                size={13}
                                color={COLORS.text}
                              />
                            </TouchableOpacity>
                          </View>

                          <View style={styles.leadStatusPill}>
                            <Text style={styles.leadStatusTag}>
                              {formatLeadStatusVi(lead.lead_status)}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>

              {selectedLead && (
                <View style={[styles.card, SHADOWS.card]}>
                  <Text style={styles.eyebrow}>ĐẶT LỊCH LÁI THỬ</Text>
                  <Text style={styles.sectionTitle}>
                    Đăng ký lái thử: {selectedLead.customer_name}
                  </Text>

                  <Text style={styles.fieldLabel}>Thời gian hẹn lái thử *</Text>
                  <View style={styles.iconInputWrap}>
                    <TouchableOpacity
                      style={styles.calendarButton}
                      onPress={() => {
                        Keyboard.dismiss();
                        setAppointmentPickerOpen(true);
                      }}
                      disabled={submittingTD}
                      accessibilityRole="button"
                      accessibilityLabel="Mở lịch chọn ngày giờ"
                    >
                      <Ionicons name="calendar-outline" size={18} color={COLORS.brand600} />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.iconInput}
                      value={appointmentDate}
                      onChangeText={setAppointmentDate}
                      editable={!submittingTD}
                      placeholder="DD/MM/YYYY - HH:mm"
                      accessibilityLabel="Ngày giờ lái thử tại Việt Nam"
                    />
                  </View>
                  <Text style={styles.subHint}>Giờ Việt Nam · 08:00 đến trước 18:00</Text>

                  <Text style={styles.fieldLabel}>
                    Ảnh chụp Giấy phép lái xe hợp lệ *
                  </Text>
                  {USE_MOCK_API ? <View style={styles.photoRow}>
                    <TouchableOpacity
                      style={styles.photoBtn}
                      onPress={handleTakeLicensePhoto}
                    >
                      <Ionicons name="camera-outline" size={15} color={COLORS.white} />
                      <Text style={styles.photoBtnText}>Chụp bằng lái</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.photoBtnOutline}
                      onPress={handlePickLicensePhoto}
                    >
                      <Ionicons name="images-outline" size={15} color={COLORS.text} />
                      <Text style={styles.photoBtnOutlineText}>Chọn ảnh mẫu</Text>
                    </TouchableOpacity>
                  </View> : (
                    <Text style={styles.subHint}>
                      Cần kết nối kho lưu trữ bảo mật của Sales để gửi ảnh bằng lái và đặt lịch thật.
                    </Text>
                  )}

                  {licenseUri && (
                    <TouchableOpacity
                      activeOpacity={0.88}
                      style={styles.licensePreviewWrap}
                      onPress={() => setLicenseViewer({
                        uri: licenseUri,
                        title: `Giấy phép lái xe • ${selectedLead.customer_name}`,
                      })}
                    >
                      <Image
                        source={{ uri: licenseUri }}
                        style={styles.licensePreview}
                      />
                      <View style={styles.licenseOverlayBadge}>
                        <Ionicons name="expand-outline" size={14} color={COLORS.white} />
                        <Text style={styles.licenseOverlayText}>
                          Phóng to kiểm tra GPLX
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={handleScheduleTestDrive}
                    disabled={submittingTD || !USE_MOCK_API}
                  >
                    {submittingTD ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <>
                        <Text style={styles.primaryBtnText}>Xác nhận Lịch Lái Thử</Text>
                        <Ionicons name="arrow-forward" size={16} color={COLORS.white} />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}

          {activeTab === 'INVENTORY' && (
            <View style={[styles.card, SHADOWS.card]}>
              <Text style={styles.eyebrow}>KHO XE • VIN INVENTORY</Text>
              <Text style={styles.sectionTitle}>Tồn kho theo số khung (VIN)</Text>
              <Text style={styles.subHint}>
                Khách hàng đang chọn:{' '}
                <Text
                  style={{
                    fontFamily: FONTS.extraBold,
                    color: COLORS.brand600,
                  }}
                >
                  {selectedLead?.customer_name}
                </Text>
              </Text>

              {workingVin && <ActivityIndicator color={COLORS.brand600} accessibilityLabel="Đang xử lý yêu cầu giữ VIN" />}
              {vinHoldSelection && vinHoldSelection.lead.lead_id === selectedLead?.lead_id && (
                <View style={styles.vinCard}>
                  <Text style={styles.fieldLabel}>Chọn báo giá để giữ VIN</Text>
                  <Text style={styles.subHint}>{vinHoldSelection.car.vin} · {vinHoldSelection.lead.customer_name}</Text>
                  {vinHoldSelection.quotations.map((quote) => (
                    <TouchableOpacity
                      key={quote.quotation_id}
                      style={styles.variantSelectBtn}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: workingVin }}
                      disabled={workingVin}
                      onPress={() => void confirmVinHold(vinHoldSelection, quote)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.variantSelectText}>Giữ VIN với {quote.quotation_code ?? quote.quotation_id}</Text>
                        <Text style={styles.variantSelectSub}>{formatMoney(quote.total_amount)}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={COLORS.brand600} />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={styles.resetFilterBtn}
                    accessibilityRole="button"
                    disabled={workingVin}
                    onPress={() => setVinHoldSelection(null)}
                  >
                    <Text style={styles.resetFilterBtnText}>Hủy chọn báo giá</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.searchBarWrap}>
                <Ionicons name="search-outline" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Tìm theo màu xe (đỏ, trắng), dòng xe hoặc đuôi VIN..."
                  placeholderTextColor={COLORS.placeholder}
                  value={vinSearchInput}
                  onChangeText={setVinSearchInput}
                  autoCapitalize="none"
                />
                {vinSearchInput.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setVinSearchInput('');
                      setDebouncedVinQuery('');
                    }}
                    hitSlop={10}
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={COLORS.muted}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {inventoryError ? (
                <Text style={styles.subHint}>Không tải được kho xe. Kéo xuống để thử lại.</Text>
              ) : filteredInventory.length === 0 ? (
                <View style={styles.emptyStateBox}>
                  <Ionicons
                    name="car-sport-outline"
                    size={36}
                    color={COLORS.placeholder}
                  />
                  <Text style={styles.emptyStateTitle}>
                    Không tìm thấy xe khớp với &ldquo;{vinSearchInput}&rdquo;
                  </Text>
                  <TouchableOpacity
                    style={styles.resetFilterBtn}
                    onPress={() => {
                      setVinSearchInput('');
                      setDebouncedVinQuery('');
                    }}
                  >
                    <Text style={styles.resetFilterBtnText}>Xoá bộ lọc tìm kiếm</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                filteredInventory.map((car) => {
                  const isHeld = car.status === 'HOLD' || Boolean(heldUntil[car.vin]);
                  const isUnavailable = unavailableVins.has(car.vin);
                  const isIncoming = car.status === 'INCOMING';
                  const canHold = !isHeld && !isUnavailable && (USE_MOCK_API ? car.status !== 'TEST_DRIVE' :
                    ['INCOMING', 'IN_WAREHOUSE', 'DISPLAY'].includes(car.status));
                  const swatchColor = getColorSwatchHex(car.color);

                  return (
                    <View key={car.vin} style={styles.vinCard}>
                      <View style={styles.leadTopRow}>
                        <Text style={styles.vinCode}>{car.vin}</Text>
                        <View
                          style={[
                            styles.statusPill,
                            isHeld || isUnavailable
                              ? { backgroundColor: COLORS.errorSoft }
                              : isIncoming
                              ? { backgroundColor: COLORS.warningSoft }
                              : { backgroundColor: COLORS.successSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              isHeld || isUnavailable
                                ? { color: COLORS.error }
                                : isIncoming
                                ? { color: COLORS.warning }
                                : { color: COLORS.success },
                            ]}
                          >
                            {isUnavailable ? 'KHÔNG CÒN KHẢ DỤNG' : formatInventoryStatusVi(isHeld ? 'HOLD' : car.status)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.vinCarShowcaseRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.carTitle}>
                            {car.model_name} • {car.variant_name}
                          </Text>
                          <View style={styles.carSpecRow}>
                            <View style={styles.carSpecChip}>
                              <View
                                style={[
                                  styles.colorSwatchDot,
                                  { backgroundColor: swatchColor },
                                ]}
                              />
                              <Text style={styles.carSpecText}>{car.color}</Text>
                            </View>
                            <View style={styles.carSpecChip}>
                              <Ionicons
                                name="location-outline"
                                size={13}
                                color={COLORS.muted}
                              />
                              <Text style={styles.carSpecText}>{car.location}</Text>
                            </View>
                          </View>
                        </View>
                        <VehicleThumbnail
                          imageUrl={car.image_url ?? car.imageUrl}
                          modelName={`${car.model_name} ${car.variant_name}`}
                          color={car.color}
                          style={styles.vinCarThumb}
                        />
                      </View>

                      <View style={styles.carPriceRow}>
                        <Text style={styles.carPriceLabel}>Giá niêm yết</Text>
                        <Text style={styles.carPrice}>
                          {(car.listed_price ?? 0).toLocaleString('vi-VN')} đ
                        </Text>
                      </View>

                      {canHold && (
                        <View style={styles.holdBtnRow}>
                          <TouchableOpacity
                            style={styles.holdBtn}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: workingVin }}
                            disabled={workingVin}
                            onPress={() => handleHoldVin(car, false)}
                          >
                            <Ionicons
                              name="lock-closed"
                              size={14}
                              color={COLORS.white}
                            />
                            <Text style={styles.holdBtnText}>
                              {isIncoming ? 'Giữ xe đang về' : 'Khóa giữ VIN'}
                            </Text>
                          </TouchableOpacity>

                          {USE_MOCK_API && car.vin === 'VN1PICKUP2026RED1' && (
                            <TouchableOpacity
                              style={styles.conflictBtn}
                              onPress={() => handleHoldVin(car, true)}
                            >
                              <Text style={styles.conflictBtnText}>
                                ⚡ Test Trùng VIN (TH1)
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {activeTab === 'QUOTE' && !showHistory && (
            <View style={[styles.card, SHADOWS.card]}>
              <Text style={styles.eyebrow}>SALES QUOTATION</Text>
              <Text style={styles.sectionTitle}>{USE_MOCK_API ? 'Tính Báo giá nhanh lăn bánh' : 'Lập báo giá nhanh'}</Text>
              <Text style={styles.subHint}>
                Khách hàng:{' '}
                <Text style={{ fontFamily: FONTS.extraBold, color: COLORS.text }}>
                  {selectedLead?.customer_name ?? 'Chưa chọn khách hàng từ danh sách Lead'}
                </Text>{' '}
                {selectedLead?.ai_classification ? `• Nhóm ${selectedLead.ai_classification}` : ''}
              </Text>

              <Text style={styles.fieldLabel}>Chọn phiên bản xe báo giá</Text>
              {uniqueQuoteVariants.length === 0 && (
                <Text style={styles.subHint}>
                  {inventoryError ? 'Không tải được phiên bản từ kho xe. Kéo xuống để thử lại.' : 'Chưa có phiên bản xe để lập báo giá.'}
                </Text>
              )}
              {uniqueQuoteVariants.map((car) => {
                const isSelected =
                  selectedVariantCar?.variant_id === car.variant_id;

                return (
                  <TouchableOpacity
                    key={car.vin}
                    style={[
                      styles.variantSelectBtn,
                      isSelected && styles.variantSelectBtnActive,
                    ]}
                    onPress={() => setSelectedVariantCar(car)}
                  >
                    <VehicleThumbnail
                      imageUrl={car.image_url ?? car.imageUrl}
                      modelName={`${car.model_name} ${car.variant_name}`}
                      color={car.color}
                      style={styles.quoteCarThumb}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.variantSelectText,
                          isSelected && { color: COLORS.white },
                        ]}
                      >
                        {car.model_name} • {car.variant_name}
                      </Text>
                      <Text
                        style={[
                          styles.variantSelectSub,
                          isSelected && { color: 'rgba(255,255,255,0.75)' },
                        ]}
                      >
                        Giá niêm yết: {(car.listed_price ?? 0).toLocaleString('vi-VN')} đ
                      </Text>
                    </View>
                    <Ionicons
                      name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={isSelected ? COLORS.white : COLORS.muted}
                    />
                  </TouchableOpacity>
                );
              })}

              <View style={styles.discountHeaderRow}>
                <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>
                  Mức giảm giá / Chiết khấu (VNĐ)
                </Text>
                {USE_MOCK_API && <Text style={styles.discountLimitTag}>Hạn mức demo: ≤ 20 triệu</Text>}
              </View>
              <TextInput
                style={styles.inputBox}
                keyboardType="numeric"
                value={discountInput}
                onChangeText={setDiscountInput}
              />

              {requiresManagerApproval && (
                <View style={styles.warningBox}>
                  <Ionicons name="warning" size={16} color={COLORS.warning} />
                  <Text style={styles.warningText}>
                    Chiết khấu vượt hạn mức 20 triệu VNĐ — Báo giá sẽ tự động chuyển
                    trình Trưởng phòng Kinh doanh phê duyệt.
                  </Text>
                </View>
              )}

              {!USE_MOCK_API && (
                <>
                  <Text style={styles.fieldLabel}>Phí đăng ký dự tính (VNĐ)</Text>
                  <TextInput
                    style={styles.inputBox}
                    keyboardType="numeric"
                    value={registrationInput}
                    onChangeText={setRegistrationInput}
                    placeholder="0"
                    accessibilityLabel="Phí đăng ký dự tính"
                  />
                </>
              )}
              <Text style={styles.fieldLabel}>Bảo hiểm vật chất dự tính (VNĐ)</Text>
              <TextInput
                style={styles.inputBox}
                keyboardType="numeric"
                value={insuranceInput}
                onChangeText={setInsuranceInput}
                placeholder="0"
                accessibilityLabel="Bảo hiểm vật chất dự tính"
              />

              {USE_MOCK_API && validQuote && <View style={styles.quoteSummary}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Giá niêm yết:</Text>
                  <Text style={styles.summaryVal}>
                    {basePrice.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Chiết khấu ưu đãi:</Text>
                  <Text style={[styles.summaryVal, { color: COLORS.error }]}>
                    - {discountAmount.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Thuế trước bạ tạm tính (10%):</Text>
                  <Text style={styles.summaryVal}>
                    {registrationFee.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>
                    Bảo hiểm + Phí đăng ký biển số:
                  </Text>
                  <Text style={styles.summaryVal}>
                    {(insuranceFee + PLATE_FEE).toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={[styles.summaryRow, styles.summaryTotalRow]}>
                  <Text style={styles.totalLabel}>TỔNG TẠM TÍNH DEMO:</Text>
                  <Text style={styles.totalVal}>
                    {totalRollingPrice.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
              </View>}

              <TouchableOpacity
                style={[styles.primaryBtn, (!selectedLead || !selectedVariantCar) && { opacity: 0.55 }]}
                onPress={handleCreateQuote}
                disabled={submittingQuote || !selectedLead || !selectedVariantCar}
                accessibilityRole="button"
                accessibilityState={{ disabled: submittingQuote || !selectedLead || !selectedVariantCar }}
              >
                {submittingQuote ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Text style={styles.primaryBtnText}>
                      {USE_MOCK_API ? 'Tạo báo giá demo' : 'Lưu bản nháp'}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.white} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {appointmentPickerOpen && (
        <SalesAppointmentPicker
          value={appointmentDate}
          onApply={(value) => {
            setAppointmentDate(value);
            setAppointmentPickerOpen(false);
          }}
          onClose={() => setAppointmentPickerOpen(false)}
        />
      )}
      <ImageViewer
        visible={licenseViewer !== null}
        images={licenseViewer ? [licenseViewer.uri] : []}
        title={licenseViewer?.title}
        onClose={() => setLicenseViewer(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  historyNav: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    padding: SPACING.xs,
    marginBottom: SPACING.md,
  },
  historyNavButton: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.sm,
  },
  historyNavActive: { backgroundColor: COLORS.brand50 },
  historyNavText: { color: COLORS.muted, fontFamily: FONTS.semibold, fontSize: 13, textAlign: 'center' },
  historyNavTextActive: { color: COLORS.brand700, fontFamily: FONTS.bold },
  tabBar: {
    ...STAFF_CONTENT,
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: SPACING.xs,
  },
  tabItem: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 6,
    paddingHorizontal: SPACING.xs,
    gap: 3,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  tabItemActive: { backgroundColor: COLORS.brand700, borderColor: COLORS.brand700 },
  tabText: {
    textAlign: 'center',
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.muted,
  },
  tabTextActive: { color: COLORS.white },

  scrollContent: { ...STAFF_CONTENT, paddingHorizontal: SPACING.lg, paddingTop: SPACING.xs, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  eyebrow: {
    fontFamily: FONTS.extraBold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: COLORS.muted,
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: -0.3,
    color: COLORS.text,
    marginBottom: 8,
  },
  subHint: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.muted,
    marginBottom: SPACING.sm,
  },

  chipFilterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: SPACING.md,
  },
  filterChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  filterChipText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.muted,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },

  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 14,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.text,
  },

  emptyStateBox: {
    alignItems: 'center',
    paddingVertical: 26,
    paddingHorizontal: 16,
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginTop: 4,
  },
  emptyStateTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    color: COLORS.text,
    marginTop: 10,
    textAlign: 'center',
  },
  resetFilterBtn: {
    marginTop: 12,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  resetFilterBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },

  leadItem: {
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginBottom: 10,
    backgroundColor: COLORS.mist,
  },
  leadItemSelected: {
    borderColor: COLORS.brand600,
    borderWidth: 1.5,
    backgroundColor: COLORS.brand50,
  },
  leadTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leadNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  leadName: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    color: COLORS.text,
  },
  aiBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  aiBadgeText: { fontFamily: FONTS.extraBold, fontSize: 11, },

  aiScoreTrack: {
    height: 5,
    backgroundColor: COLORS.line,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 6,
  },
  aiScoreFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },

  leadCar: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.brand600,
    marginTop: 2,
  },
  leadMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  leadQuickContactWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  callChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  callChipBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.white,
  },
  smsChipBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leadStatusPill: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  leadStatusTag: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.text,
  },

  fieldLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.text,
    marginTop: 14,
    marginBottom: 6,
  },
  iconInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    height: 46,
  },
  iconInput: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.text,
  },
  calendarButton: {
    width: 44,
    height: 44,
    marginLeft: -8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputBox: {
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    height: 46,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.text,
  },
  photoRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },
  photoBtnOutline: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnOutlineText: {
    fontFamily: FONTS.bold,
    color: COLORS.text,
    fontSize: 12,
  },

  licensePreviewWrap: {
    marginTop: 10,
    position: 'relative',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  licensePreview: {
    width: '100%',
    height: 150,
  },
  licenseOverlayBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10,12,16,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  licenseOverlayText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 11,
  },

  primaryBtn: {
    marginTop: 18,
    minHeight: 50,
    backgroundColor: COLORS.brand700,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  primaryBtnText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 14,
  },

  vinCard: {
    padding: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginBottom: 12,
    backgroundColor: COLORS.mist,
  },
  vinCode: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    color: COLORS.text,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  statusPillText: { fontFamily: FONTS.extraBold, fontSize: 10, },

  vinCarShowcaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  vinCarThumb: {
    width: 104,
    height: 62,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  carTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    color: COLORS.brand600,
  },
  carSpecRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  carSpecChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.white,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  colorSwatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  carSpecText: {
    fontFamily: FONTS.semibold,
    fontSize: 11,
    color: COLORS.text,
  },
  carPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  carPriceLabel: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.muted,
  },
  carPrice: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    color: COLORS.text,
  },
  holdBtnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  holdBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.brand700,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  holdBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },
  conflictBtn: {
    flex: 1,
    height: 42,
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.errorBright,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  conflictBtnText: {
    fontFamily: FONTS.extraBold,
    color: COLORS.error,
    fontSize: 12,
  },

  variantSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    marginBottom: 8,
    backgroundColor: COLORS.mist,
  },
  variantSelectBtnActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  quoteCarThumb: {
    width: 72,
    height: 44,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  variantSelectText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    color: COLORS.text,
  },
  variantSelectSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },

  discountHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  discountLimitTag: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.brand600,
  },

  warningBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warningText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 11,
    color: COLORS.warning,
    lineHeight: 16,
  },

  quoteSummary: {
    marginTop: 16,
    padding: 14,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryLabel: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.muted },
  summaryVal: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.text,
  },
  summaryTotalRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  totalLabel: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    color: COLORS.text,
  },
  totalVal: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    color: COLORS.brand600,
  },
});
