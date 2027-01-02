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
  RefreshControl,
  Linking,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { Href, Redirect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import {
  Lead,
  LeadStatus,
  VehicleInventoryItem,
  AIClassification,
  SalesQuotation,
  TestDriveAppointment,
  VinReservation,
} from '../../types/database';
import {
  formatSalesError,
  formatTestDriveRequestError,
  formatVehicleDisplayName,
  salesService,
  type QuotationPatchDraft,
  type SalesCatalogModel,
  type SalesCatalogVariant,
  type SalesQuotationRecord,
  type SalesTestDriveRecord,
  type SalesTestDriveRequestRecord,
} from '../../services/salesService';
import { ApiRequestError, identitySession, USE_MOCK_API } from '../../services/axiosClient';
import { biometricAuth } from '../../services/biometricAuth';
import { staffInitials } from '../../utils/staffQuickActions';
import { SalesQuotationPromotions } from '../../components/SalesQuotationPromotions';
import { FONTS, MOTION, RADIUS, SHADOWS, SPACING, STAFF_CONTENT, type RoleThemePalette } from '../../theme/tokens';
import { RoleThemeProvider, useRoleTheme, useThemedColors, useThemedStyles, type ThemedColors } from '../../theme/RoleThemeContext';
import { useLuxuryModal, type LuxuryReceiptData } from '../../components/LuxuryModal';
import { useRefresh } from '../../hooks/useRefresh';
import { useAppForeground } from '../../hooks/useAppForeground';
import { ImageViewer } from '../../components/ImageViewer';
import { StaffHeader, StaffOverview, useCanopyScrollSlack } from '../../components/StaffShell';
import { StaffSecuritySettingsModal } from '../../components/StaffSecuritySettingsModal';
import {
  AutomotiveBackdrop,
  AnimatedDockTabs,
  FloatingDock,
  SlidingSegmentControl,
  useCollapsibleDockScroll,
  useDockBottomInset,
} from '../../components/AutomotiveSurface';
import { SalesCustomerDirectory } from '../../components/SalesCustomerDirectory';
import { VehicleThumbnail } from '../../components/VehicleThumbnail';
import { SalesHistoryPanel } from '../../components/SalesHistoryPanel';
import { SalesAppointmentPicker } from '../../components/SalesAppointmentPicker';
import { SalesLeadCreateModal, type SalesLeadInitialValues } from '../../components/SalesLeadCreateModal';
import { SalesLeadPickerBar } from '../../components/SalesLeadPickerBar';
import { SalesTestDriveActions } from '../../components/SalesTestDriveActions';
import { SalesTestDriveRequestsPanel } from '../../components/SalesTestDriveRequestsPanel';
import { AiScoreRing } from '../../components/AiScoreRing';
import { SalesPresentationModal } from '../../components/SalesPresentationModal';
import { useToast } from '../../components/LiquidToast';
import { SalesInventoryList, type VinHoldSelection } from '../../components/SalesInventoryList';
import { TodaySummaryBar } from '../../components/TodaySummaryBar';
import { DashboardSkeletonList, DirectionalTabStage, StaggeredEntrance } from '../../components/MotionPrimitives';
import { FilterChip, InlineNotice, StaffButton, StatusDotLabel } from '../../components/ui/StaffPrimitives';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { formatVndInput, parseVndInput } from '../../utils/currencyInput';
import { hapticSelection } from '../../utils/haptics';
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
  { id: 'LEADS', label: 'Lái thử', icon: 'people-outline' },
  { id: 'CUSTOMERS', label: 'Khách hàng', icon: 'person-outline' },
  { id: 'INVENTORY', label: 'Kho VIN', icon: 'car-outline' },
  { id: 'QUOTE', label: 'Báo giá', icon: 'document-text-outline' },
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

type SalesTab = (typeof SALES_TABS)[number]['id'];
type SalesHistoryTab = 'LEADS' | 'QUOTE';
type LeadFilterType = 'ALL' | AIClassification;
type QuoteVariantOption = {
  key: string;
  variant_id: number;
  model_id?: number;
  model_name: string;
  variant_name: string;
  listed_price: number;
  color?: string;
  image_url?: string | null;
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
  licenseLabel = 'Đã đính kèm khi đặt lịch mẫu',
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
  const needsRevision = quote.approval_status === 'DRAFT' && Boolean(quote.revision_note);
  return {
    code: quote.quotation_code ?? quote.quotation_id ?? 'Báo giá',
    badgeText: needsRevision ? 'CẦN CHỈNH SỬA' : QUOTE_STATUS[quote.approval_status],
    primaryLabel: 'Khách hàng nhận báo giá',
    primaryValue: customerName,
    rows: [
      { label: 'Phiên bản xe', value: vehicleName },
      { label: 'Giá niêm yết', value: formatMoney(quote.base_price) },
      { label: quote.promotion_code ? `Khuyến mãi ${quote.promotion_code}` : 'Chiết khấu áp dụng', value: `- ${formatMoney(quote.discount_amount)}` },
      { label: USE_MOCK_API ? 'Thuế + Biển + Bảo hiểm' : 'Phí đăng ký + Bảo hiểm', value: formatMoney(fees) },
      ...(quote.accessories_amount ? [{ label: 'Phụ kiện', value: formatMoney(quote.accessories_amount) }] : []),
      ...(quote.revision_note ? [{ label: 'Ghi chú chỉnh sửa từ Quản lý', value: quote.revision_note }] : []),
      ...(quote.rejection_reason ? [{ label: 'Lý do từ chối', value: quote.rejection_reason }] : []),
      { label: USE_MOCK_API ? 'Tổng giá lăn bánh' : 'Tổng tiền báo giá', value: formatMoney(quote.total_amount), highlight: true },
    ],
  };
}

export default function SalesDashboardScreen() {
  if (!USE_MOCK_API && !identitySession.userId('CAR_SALES_STAFF')) {
    return <Redirect href={{ pathname: '/', params: { step: 'login' } }} />;
  }
  return (
    <RoleThemeProvider role="CAR_SALES_STAFF">
      <SalesWorkScreen />
    </RoleThemeProvider>
  );
}

function SalesWorkScreen() {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const { showToast } = useToast();
  const [presentationOpen, setPresentationOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const dockBottomInset = useDockBottomInset();
  const scrollRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const scrollY = useSharedValue(0);
  const canopyHeight = useSharedValue(216);
  const { dockHidden, dockSlackBridge, onScroll, resetDock } = useCollapsibleDockScroll(scrollY);
  const quoteStickyAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) return { transform: [{ translateY: 0 }] };
    const p = Math.max(0, Math.min(1, dockHidden.get()));
    return {
      transform: [{ translateY: interpolate(p, [0, 1], [0, 72], Extrapolation.CLAMP) }],
    };
  }, [dockHidden, reducedMotion]);
  const {
    spacerHeight,
    onScrollViewLayout,
    onContentSizeChange,
    onCanopyHeightMeasured,
  } = useCanopyScrollSlack(canopyHeight, dockSlackBridge);
  const [activeTab, setActiveTab] = useState<SalesTab>('LEADS');
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [biometricActive, setBiometricActive] = useState(false);

  useEffect(() => {
    if (USE_MOCK_API) return;
    let active = true;
    void biometricAuth.isEnrolledForRole('CAR_SALES_STAFF').then((enrolled) => {
      if (active) setBiometricActive(enrolled);
    });
    return () => {
      active = false;
    };
  }, []);
  const [showHistory, setShowHistory] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof salesService.getDemoSalesHistory>>({
    testDrives: [], quotations: [],
  });
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [liveQuotations, setLiveQuotations] = useState<SalesQuotationRecord[]>([]);
  const [liveTestDrives, setLiveTestDrives] = useState<SalesTestDriveRecord[]>([]);
  const [liveTestDriveRequests, setLiveTestDriveRequests] = useState<SalesTestDriveRequestRecord[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const historyRequest = useRef(0);
  const [loading, setLoading] = useState(true);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [inventory, setInventory] = useState<VehicleInventoryItem[]>([]);
  const [inventoryError, setInventoryError] = useState(false);
  const [catalogModels, setCatalogModels] = useState<SalesCatalogModel[]>([]);
  const [catalogVariants, setCatalogVariants] = useState<SalesCatalogVariant[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [selectedQuoteModelId, setSelectedQuoteModelId] = useState<number | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const [leadFilter, setLeadFilter] = useState<LeadFilterType>('ALL');
  const [createLeadOpen, setCreateLeadOpen] = useState(false);
  const [createLeadInitialValues, setCreateLeadInitialValues] = useState<SalesLeadInitialValues | null>(null);

  const [vinSearchInput, setVinSearchInput] = useState('');
  const [debouncedVinQuery, setDebouncedVinQuery] = useState('');
  const [vinHoldSelection, setVinHoldSelection] = useState<VinHoldSelection | null>(null);
  const [workingVin, setWorkingVin] = useState(false);
  const [vinReservations, setVinReservations] = useState<VinReservation[]>([]);
  const [cancellingReservationId, setCancellingReservationId] = useState<string | null>(null);
  const [heldUntil, setHeldUntil] = useState<Record<string, string>>({});
  const [unavailableVins, setUnavailableVins] = useState(() => new Set<string>());
  const vinRequestBusy = useRef(false);
  const vinSelectionRequest = useRef(0);

  const [appointmentDate, setAppointmentDate] = useState(defaultSalesAppointment);
  const [appointmentPickerOpen, setAppointmentPickerOpen] = useState(false);
  const [testDriveModalOpen, setTestDriveModalOpen] = useState(false);
  const [testDriveModalError, setTestDriveModalError] = useState('');
  const [inlineLicenseZoom, setInlineLicenseZoom] = useState(false);
  const pendingTestDriveReceiptRef = useRef<{
    title: string;
    receipt: LuxuryReceiptData;
  } | null>(null);
  const pendingTestDriveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [licensePhoto, setLicensePhoto] = useState<{
    asset: ImagePicker.ImagePickerAsset; leadId: string; uploadedUrl?: string;
  } | null>(null);
  const [submittingTD, setSubmittingTD] = useState(false);
  const testDriveRequestInProgress = useRef(false);

  const [sessionLicensePhotos, setSessionLicensePhotos] = useState<Record<string, string>>({});
  const [licenseViewer, setLicenseViewer] = useState<{ uri: string; title: string } | null>(null);
  const [openingLicense, setOpeningLicense] = useState<string | null>(null);
  const licenseRead = useRef<AbortController | null>(null);
  useEffect(() => () => {
    licenseRead.current?.abort();
    licenseRead.current = null;
  }, []);

  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [discountInput, setDiscountInput] = useState(USE_MOCK_API ? '15.000.000' : '');
  const [insuranceInput, setInsuranceInput] = useState(USE_MOCK_API ? '12.000.000' : '');
  const [registrationInput, setRegistrationInput] = useState('');
  const [editingQuotation, setEditingQuotation] = useState<SalesQuotationRecord | null>(null);
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const quoteRequestInProgress = useRef(false);
  const [selectedTestDriveVin, setSelectedTestDriveVin] = useState<string | null>(null);
  const licenseDraft = licensePhoto?.leadId === selectedLead?.lead_id ? licensePhoto : null;
  const licenseUri = licenseDraft?.asset.uri;
  const testDriveCars = useMemo(
    () =>
      inventory
        .filter(
          (car) =>
            (car.status === 'TEST_DRIVE' || car.status === 'DISPLAY') &&
            car.pdi_status !== 'FAILED',
        )
        .sort((a, b) => {
          if (a.status === b.status) return 0;
          return a.status === 'TEST_DRIVE' ? -1 : 1;
        }),
    [inventory],
  );
  const preferredTestDriveModelId = selectedLead?.interested_model_id;
  const testDriveCar = useMemo(() => {
    if (!testDriveCars.length) return undefined;
    if (selectedTestDriveVin) {
      const explicit = testDriveCars.find((car) => car.vin === selectedTestDriveVin);
      if (explicit) return explicit;
    }
    if (preferredTestDriveModelId) {
      const matchedModel = testDriveCars.find((car) => car.model_id === preferredTestDriveModelId);
      if (matchedModel) return matchedModel;
    }
    return testDriveCars[0];
  }, [preferredTestDriveModelId, selectedTestDriveVin, testDriveCars]);

  const scrollToTop = () => {
    resetDock();
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  };

  useEffect(() => {
    resetDock();
  }, [activeTab, showHistory, showRequests, resetDock]);

  const cancelVinSelection = useCallback(() => {
    vinSelectionRequest.current++;
  }, []);

  const cancelLicenseRead = () => {
    licenseRead.current?.abort();
    licenseRead.current = null;
    setOpeningLicense(null);
  };

  const handleSwitchTab = (nextTab: SalesTab) => {
    hapticSelection();
    scrollY.set(0);
    cancelLicenseRead();
    cancelVinSelection();
    setVinHoldSelection(null);
    if (nextTab !== 'QUOTE') {
      setEditingQuotation(null);
    }
    setActiveTab(nextTab);
    setShowHistory(false);
    setShowRequests(false);
    scrollToTop();
  };

  const loadTestDriveRequests = useCallback(async () => {
    if (USE_MOCK_API) return;
    setLoadingRequests(true);
    setRequestsError(null);
    try {
      const [rows, drives] = await Promise.all([
        salesService.listTestDriveRequests(),
        salesService.getRecentTestDrives().catch(() => null),
      ]);
      setLiveTestDriveRequests(rows);
      if (drives) setLiveTestDrives(drives);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) return;
      setRequestsError(formatTestDriveRequestError(err, 'Không tải được yêu cầu lái thử từ khách hàng.'));
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  const openRequests = () => {
    hapticSelection();
    scrollY.set(0);
    setActiveTab('LEADS');
    setShowHistory(false);
    setShowRequests(true);
    void loadTestDriveRequests();
    scrollToTop();
  };

  const loadHistory = async (tab: SalesHistoryTab) => {
    if (tab === 'QUOTE' && quoteRequestInProgress.current) return;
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
        ? 'Chưa đọc được lịch sử mẫu trên thiết bị.'
        : `Không tải được ${tab === 'LEADS' ? 'lịch lái thử' : 'báo giá'} từ Sales. Kiểm tra kết nối và phiên đăng nhập.`);
    } finally {
      if (request === historyRequest.current) setLoadingHistory(false);
    }
  };

  const openHistory = (tab: SalesHistoryTab) => {
    hapticSelection();
    scrollY.set(0);
    void loadHistory(tab);
    setActiveTab(tab);
    setShowHistory(true);
    setShowRequests(false);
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
        salesService.getVehicleInventory(signal),
        USE_MOCK_API
          ? Promise.resolve<{ models: SalesCatalogModel[]; variants: SalesCatalogVariant[] }>({ models: [], variants: [] })
          : salesService.getVehicleCatalog(signal),
        salesService.listVinReservations(signal),
        USE_MOCK_API
          ? Promise.resolve<SalesTestDriveRequestRecord[]>([])
          : salesService.listTestDriveRequests(undefined, signal),
        USE_MOCK_API
          ? Promise.resolve<SalesTestDriveRecord[]>([])
          : salesService.getRecentTestDrives(),
        USE_MOCK_API
          ? Promise.resolve<SalesQuotationRecord[]>([])
          : salesService.getRecentQuotations(),
      ]).then(([leadsData, invData, catalogData, reservationsData, requestsData, drivesData, quotesData]) => {
        if (signal?.aborted) return;
        if (USE_MOCK_API) {
          setHistory(salesService.getDemoSalesHistory());
        } else {
          if (drivesData.status === 'fulfilled') {
            setLiveTestDrives(drivesData.value);
          }
          if (quotesData.status === 'fulfilled') {
            setLiveQuotations(quotesData.value);
          }
        }
        if (reservationsData.status === 'fulfilled') {
          setVinReservations(reservationsData.value);
        }
        if (requestsData.status === 'fulfilled') {
          setLiveTestDriveRequests(requestsData.value);
          setRequestsError(null);
        } else if (!USE_MOCK_API) {
          setRequestsError(
            formatTestDriveRequestError(
              requestsData.reason,
              'Không tải được yêu cầu lái thử từ khách hàng.',
            ),
          );
        }
        const catalogPriceByVariant = new Map<number, number>(
          catalogData.status === 'fulfilled'
            ? catalogData.value.variants.map((variant) => [variant.variant_id, variant.listed_price] as const)
            : [],
        );
        const availableCars = invData.status === 'fulfilled'
          ? invData.value.map((car) => {
            if (car.listed_price && car.listed_price > 0) return car;
            const catalogPrice = catalogPriceByVariant.get(car.variant_id);
            return catalogPrice ? { ...car, listed_price: catalogPrice } : car;
          })
          : [];
        const now = Date.now();
        setInventoryError(invData.status === 'rejected');
        setInventory(availableCars);
        if (invData.status === 'fulfilled' && !vinRequestBusy.current && vinRequestAtRefresh === vinSelectionRequest.current) {
          setUnavailableVins(new Set());
        }
        setHeldUntil((current) => Object.fromEntries(
          Object.entries(current).filter(([, expiry]) => Date.parse(expiry) > now)
        ));
        if (catalogData.status === 'fulfilled') {
          setCatalogModels(catalogData.value.models);
          setCatalogVariants(catalogData.value.variants);
          setCatalogError(false);
          if (catalogData.value.models.length > 0) {
            const preferredLeadModel =
              leadsData.status === 'fulfilled' ? leadsData.value[0]?.interested_model_id : undefined;
            setSelectedQuoteModelId((current) => {
              if (current && catalogData.value.models.some((m) => m.id === current)) return current;
              if (preferredLeadModel && catalogData.value.models.some((m) => m.id === preferredLeadModel)) {
                return preferredLeadModel;
              }
              return catalogData.value.models[0].id;
            });
          }
        } else {
          setCatalogModels([]);
          setCatalogVariants([]);
          setCatalogError(true);
        }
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

  // Quietly sync Lead AI scores after operations that trigger backend LeadRescoringService (PR #217)
  const refreshLeadsSilently = useCallback(async () => {
    if (USE_MOCK_API) return;
    try {
      const freshLeads = await salesService.getAssignedLeads();
      setLeads(freshLeads);
      setSelectedLead((prev) =>
        freshLeads.find((lead) => lead.lead_id === prev?.lead_id) ?? prev,
      );
    } catch {
      // Non-blocking: preserve current leads if silent background sync fails.
    }
  }, []);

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
    if (showRequests && activeTab === 'LEADS') await loadTestDriveRequests();
    else if (showHistory && (activeTab === 'LEADS' || activeTab === 'QUOTE')) await loadHistory(activeTab);
    else await loadSalesData();
  });

  useAppForeground(() => {
    if (loading || submittingTD || submittingQuote || workingVin) return;
    if (showRequests && activeTab === 'LEADS') {
      void loadTestDriveRequests();
    } else if (showHistory && (activeTab === 'LEADS' || activeTab === 'QUOTE')) {
      void loadHistory(activeTab);
    } else {
      void loadSalesData();
    }
  }, 20_000);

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

  const allQuoteVariants = useMemo<QuoteVariantOption[]>(() => {
    if (!USE_MOCK_API && catalogVariants.length > 0) {
      return catalogVariants.map((variant) => {
        const invMatch = inventory.find((car) => car.variant_id === variant.variant_id);
        return {
          key: `catalog-${variant.variant_id}`,
          variant_id: variant.variant_id,
          model_id: variant.model_id,
          model_name: variant.model_name,
          variant_name: variant.variant_name,
          listed_price: variant.listed_price,
          color: variant.color ?? invMatch?.color,
          image_url: invMatch?.image_url ?? invMatch?.imageUrl,
        };
      });
    }
    const seen = new Set<string>();
    return inventory
      .filter((car) => {
        if (car.status === 'TEST_DRIVE') return false;
        const key = `${car.variant_id}-${car.model_name}-${car.variant_name}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((car) => ({
        key: car.vin,
        variant_id: car.variant_id,
        model_name: car.model_name ?? 'Mekong Motors',
        variant_name: car.variant_name ?? `Phiên bản #${car.variant_id}`,
        listed_price: car.listed_price ?? 0,
        color: car.color,
        image_url: car.image_url ?? car.imageUrl,
      }));
  }, [catalogVariants, inventory]);

  const uniqueQuoteVariants = useMemo<QuoteVariantOption[]>(() => {
    if (!USE_MOCK_API && catalogModels.length > 0 && selectedQuoteModelId != null) {
      const byModel = allQuoteVariants.filter((item) => item.model_id === selectedQuoteModelId);
      if (byModel.length > 0) return byModel;
    }
    return allQuoteVariants;
  }, [allQuoteVariants, catalogModels.length, selectedQuoteModelId]);

  const selectedVariantCar = useMemo<QuoteVariantOption | null>(
    () =>
      uniqueQuoteVariants.find((item) => item.variant_id === selectedVariantId) ??
      uniqueQuoteVariants[0] ??
      null,
    [selectedVariantId, uniqueQuoteVariants],
  );

  const handleToggleLeadChip = (target: LeadFilterType) => {
    setLeadFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const pendingCreatedLeadRef = useRef<Lead | null>(null);
  const createdLeadDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showCreatedLeadReceipt = useCallback((created: Lead) => {
    const aiSummary = created.ai_classification && created.ai_score !== null
      ? `${created.ai_classification === 'HOT' ? 'Nóng' : created.ai_classification === 'WARM' ? 'Ấm' : 'Lạnh'} · ${created.ai_score} điểm`
      : created.ai_scoring_status === 'UNSUPPORTED_INPUT'
        ? 'Không hỗ trợ AI (dòng xe ngoài phạm vi mô hình)'
        : created.ai_scoring_status === 'INSUFFICIENT_DATA'
          ? 'Chưa đủ dữ liệu chấm AI'
          : created.ai_scoring_status === 'UNAVAILABLE' || created.ai_scoring_status === 'INVALID_RESPONSE'
            ? 'AI tạm không khả dụng'
            : 'Chưa chấm AI';
    showModal({
      type: 'success',
      title: USE_MOCK_API ? 'Đã tạo Lead mẫu' : 'Đã tạo khách hàng tiềm năng',
      receipt: {
        code: created.lead_code ?? created.lead_id,
        badgeText: created.ai_classification ?? 'LEAD MỚI',
        primaryLabel: 'Khách hàng tiềm năng',
        primaryValue: created.customer_name,
        rows: [
          { label: 'Số điện thoại', value: created.customer_phone || '—' },
          { label: 'Dòng xe quan tâm', value: created.interested_model_name ?? '—' },
          { label: 'Chấm điểm AI', value: aiSummary, highlight: true },
          ...(created.ai_model_version ? [{ label: 'Mô hình AI', value: created.ai_model_version }] : []),
        ],
      },
    });
  }, [showModal]);

  const flushPendingCreatedLead = useCallback(() => {
    if (createdLeadDismissTimerRef.current) {
      clearTimeout(createdLeadDismissTimerRef.current);
      createdLeadDismissTimerRef.current = null;
    }
    const created = pendingCreatedLeadRef.current;
    if (!created) return;
    pendingCreatedLeadRef.current = null;
    showCreatedLeadReceipt(created);
  }, [showCreatedLeadReceipt]);

  useEffect(() => () => {
    if (createdLeadDismissTimerRef.current) clearTimeout(createdLeadDismissTimerRef.current);
    if (pendingTestDriveTimerRef.current) clearTimeout(pendingTestDriveTimerRef.current);
  }, []);

  const flushPendingTestDriveReceipt = () => {
    if (pendingTestDriveTimerRef.current) {
      clearTimeout(pendingTestDriveTimerRef.current);
      pendingTestDriveTimerRef.current = null;
    }
    const pending = pendingTestDriveReceiptRef.current;
    if (!pending) return;
    pendingTestDriveReceiptRef.current = null;
    showModal({
      type: 'success',
      title: pending.title,
      receipt: pending.receipt,
      actions: [
        { label: 'Đóng', variant: 'secondary' },
        { label: 'Xem lịch đã đặt', onPress: () => openHistory('LEADS') },
      ],
    });
  };

  const selectLeadForAction = (lead: Lead) => {
    if (selectedLead?.lead_id !== lead.lead_id) {
      if (testDriveRequestInProgress.current) return false;
      cancelVinSelection();
      setVinHoldSelection(null);
      setLicensePhoto(null);
    }
    setSelectedLead(lead);
    if (lead.interested_model_id && catalogModels.some((m) => m.id === lead.interested_model_id)) {
      setSelectedQuoteModelId(lead.interested_model_id);
    }
    return true;
  };

  const openTestDriveModalForLead = (lead: Lead) => {
    if (lead.lead_status === 'WON' || lead.lead_status === 'LOST') {
      showToast('Lead đã ký hợp đồng hoặc tạm dừng nên không thể đặt lịch lái thử.', 'info');
      return;
    }
    if (!selectLeadForAction(lead)) return;
    hapticSelection();
    setTestDriveModalError('');
    setInlineLicenseZoom(false);
    setAppointmentPickerOpen(false);
    setTestDriveModalOpen(true);
  };

  const openQuoteForLead = (lead: Lead) => {
    if (lead.lead_status === 'WON' || lead.lead_status === 'LOST') {
      showToast('Lead đã ký hợp đồng hoặc tạm dừng nên không thể lập báo giá mới.', 'info');
      return;
    }
    if (!selectLeadForAction(lead)) return;
    setEditingQuotation(null);
    hapticSelection();
    handleSwitchTab('QUOTE');
  };

  const startEditingQuotation = (quote: SalesQuotationRecord) => {
    const matchedLead = leads.find((item) => item.lead_id === quote.lead_id);
    if (matchedLead) {
      setSelectedLead(matchedLead);
    }
    const matchedVariant = catalogVariants.find((v) => v.variant_id === quote.variant_id);
    if (matchedVariant?.model_id) {
      setSelectedQuoteModelId(matchedVariant.model_id);
    }
    setSelectedVariantId(quote.variant_id);
    setDiscountInput(quote.discount_amount > 0 ? formatVndInput(String(Math.round(quote.discount_amount))) : '');
    setRegistrationInput(
      quote.registration_fee_estimated > 0
        ? formatVndInput(String(Math.round(quote.registration_fee_estimated)))
        : '',
    );
    setInsuranceInput(
      quote.insurance_estimated > 0
        ? formatVndInput(String(Math.round(quote.insurance_estimated)))
        : '',
    );
    setEditingQuotation(quote);
    setActiveTab('QUOTE');
    setShowHistory(false);
    setShowRequests(false);
    hapticSelection();
    scrollToTop();
  };

  const cancelEditingQuotation = () => {
    setEditingQuotation(null);
    setDiscountInput(USE_MOCK_API ? '15.000.000' : '');
    setRegistrationInput('');
    setInsuranceInput(USE_MOCK_API ? '12.000.000' : '');
  };

  const handleLeadCreated = (created: Lead) => {
    setCreateLeadOpen(false);
    setLeads((current) => [created, ...current.filter((item) => item.lead_id !== created.lead_id)]);
    setSelectedLead(created);
    setLeadFilter('ALL');
    if (Platform.OS === 'ios') {
      pendingCreatedLeadRef.current = created;
      createdLeadDismissTimerRef.current = setTimeout(flushPendingCreatedLead, 700);
      return;
    }
    showCreatedLeadReceipt(created);
  };

  const handleUpdateTestDriveStatus = async (appointmentId: string, nextStatus: 'COMPLETED' | 'CANCELLED') => {
    const updated = await salesService.updateTestDriveStatus(appointmentId, nextStatus);
    if (USE_MOCK_API) {
      setHistory(salesService.getDemoSalesHistory());
    } else {
      setLiveTestDrives((current) =>
        current.map((item) => (item.appointment_id === appointmentId ? { ...item, ...updated } : item)),
      );
      if (nextStatus === 'COMPLETED') {
        void refreshLeadsSilently();
      }
    }
  };

  const handleSaveTestDriveFeedback = async (appointmentId: string, feedbackNotes: string) => {
    const updated = await salesService.updateTestDriveFeedback(appointmentId, feedbackNotes);
    if (USE_MOCK_API) {
      setHistory(salesService.getDemoSalesHistory());
    } else {
      setLiveTestDrives((current) =>
        current.map((item) => (item.appointment_id === appointmentId ? { ...item, ...updated } : item)),
      );
    }
  };

  const handlePickLicensePhoto = async () => {
    if (!selectedLead || testDriveRequestInProgress.current) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicensePhoto({ asset: result.assets[0], leadId: selectedLead.lead_id });
      setTestDriveModalError('');
    }
  };

  const handleTakeLicensePhoto = async () => {
    if (!selectedLead || testDriveRequestInProgress.current) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setTestDriveModalError('Vui lòng cấp quyền Camera để chụp ảnh bằng lái xe của khách hàng.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]?.uri) {
      setLicensePhoto({ asset: result.assets[0], leadId: selectedLead.lead_id });
      setTestDriveModalError('');
    }
  };

  const handleScheduleTestDrive = async () => {
    if (testDriveRequestInProgress.current) return;
    setTestDriveModalError('');
    if (!selectedLead) {
      setTestDriveModalError('Vui lòng chọn một khách hàng tiềm năng trước khi đặt lịch.');
      return;
    }
    if (!licenseDraft?.asset.uri) {
      setTestDriveModalError('Vui lòng chụp hoặc chọn ảnh Giấy phép lái xe hợp lệ trước khi xác nhận.');
      return;
    }
    if (!testDriveCar) {
      setTestDriveModalError('Hiện chưa có xe ở trạng thái lái thử trong kho để tạo lịch hẹn.');
      return;
    }

    testDriveRequestInProgress.current = true;
    setSubmittingTD(true);
    try {
      const created = await salesService.createTestDriveWithLicense({
        lead_id: selectedLead.lead_id,
        customer_id: selectedLead.customer_id ?? '',
        vehicle_inventory_id: testDriveCar.vin,
        sales_staff_id: selectedLead.assigned_sales_staff_id,
        appointment_date: appointmentDate,
        feedback_notes: `Khách ${selectedLead.customer_name} đăng ký lái thử ngoài showroom`,
      }, licenseDraft.asset, licenseDraft.uploadedUrl, (uploadedUrl) => {
        setLicensePhoto((current) => current?.asset === licenseDraft.asset
          ? { ...current, uploadedUrl } : current);
      });
      if (USE_MOCK_API) {
        setSessionLicensePhotos((photos) => ({ ...photos, [created.appointment_id]: licenseDraft.asset.uri }));
        setHistory(salesService.getDemoSalesHistory());
      } else {
        void salesService.getRecentTestDrives().then(setLiveTestDrives).catch(() => {});
      }
      setLicensePhoto((current) => current?.asset === licenseDraft.asset ? null : current);

      const receiptPayload = {
        title: USE_MOCK_API ? 'Đã đặt lịch lái thử mẫu' : 'Đã đặt lịch lái thử',
        receipt: driveReceipt(
          created,
          selectedLead.customer_name,
          formatVehicleDisplayName(testDriveCar.model_name, testDriveCar.variant_name),
          USE_MOCK_API ? undefined : 'Đã đính kèm',
        ),
      };

      setAppointmentPickerOpen(false);
      setInlineLicenseZoom(false);
      setTestDriveModalOpen(false);

      if (Platform.OS === 'ios') {
        pendingTestDriveReceiptRef.current = receiptPayload;
        pendingTestDriveTimerRef.current = setTimeout(flushPendingTestDriveReceipt, 700);
      } else {
        pendingTestDriveReceiptRef.current = receiptPayload;
        flushPendingTestDriveReceipt();
      }
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setTestDriveModalOpen(false);
        return;
      }
      setTestDriveModalError(
        formatSalesError(error, 'Không thể tạo lịch hẹn lái thử lúc này.'),
      );
    } finally {
      testDriveRequestInProgress.current = false;
      setSubmittingTD(false);
    }
  };

  const openStoredLicense = async (drive: SalesTestDriveRecord) => {
    if (!drive.has_license_image || licenseRead.current) return;
    const request = new AbortController();
    licenseRead.current = request;
    setOpeningLicense(drive.appointment_id);
    try {
      const uri = await salesService
        .getAppointmentLicenseImage(drive.appointment_id, request.signal)
        .catch((err) => {
          if (err instanceof ApiRequestError && err.status === 404 && drive.license_image_id) {
            return salesService.getTestDriveLicense(drive.lead_id, drive.license_image_id, request.signal);
          }
          throw err;
        });
      if (!request.signal.aborted) setLicenseViewer({ uri, title: 'Giấy phép lái xe' });
    } catch (error) {
      if (request.signal.aborted || (error instanceof ApiRequestError && error.status === 401)) return;
      showModal({
        type: 'error',
        title: 'Không mở được ảnh bằng lái',
        message: error instanceof ApiRequestError && error.status === 403
          ? 'Tài khoản của bạn không có quyền xem ảnh bằng lái này.'
          : error instanceof Error ? error.message : 'Vui lòng thử lại.',
      });
    } finally {
      if (licenseRead.current === request) {
        licenseRead.current = null;
        setOpeningLicense(null);
      }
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
        if (error instanceof ApiRequestError && error.status === 401) return;
        showModal({
          type: 'error',
          title: 'Không tải được báo giá đã duyệt',
          message: formatSalesError(error, 'Vui lòng thử lại.'),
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
      setVinReservations((current) => [
        reservation,
        ...current.filter((item) => item.reservation_id !== reservation.reservation_id),
      ]);
      setInventory((current) => current.map((item) =>
        item.vin === reservation.vin
          ? { ...item, has_active_reservation: true, can_reserve_stock_hold: false, can_reserve_pre_order: false }
          : item
      ));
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
        message: formatSalesError(error, 'Kiểm tra kết quả trên Sales trước khi thử lại.'),
      });
    } finally {
      vinRequestBusy.current = false;
      setWorkingVin(false);
    }
  };

  const handleCancelReservation = (reservation: VinReservation) => {
    if (cancellingReservationId || workingVin) return;
    showModal({
      type: 'confirm',
      title: 'Hủy phiếu giữ VIN?',
      message: `Xe ${reservation.vin} sẽ được mở khóa trở lại kho để nhân viên khác có thể giữ xe. Bạn chắc chắn muốn hủy phiếu giữ này?`,
      actions: [
        { label: 'Giữ lại', variant: 'secondary' },
        {
          label: 'Hủy giữ VIN',
          variant: 'danger',
          onPress: async () => {
            setCancellingReservationId(reservation.reservation_id);
            try {
              const cancelled = await salesService.cancelVinReservation(
                reservation.reservation_id,
                'Khách hàng thay đổi nhu cầu',
              );
              setVinReservations((current) =>
                current.map((item) => (item.reservation_id === cancelled.reservation_id ? cancelled : item)),
              );
              setHeldUntil((current) => {
                const next = { ...current };
                delete next[cancelled.vin];
                return next;
              });
              setUnavailableVins((current) => {
                if (!current.has(cancelled.vin)) return current;
                const next = new Set(current);
                next.delete(cancelled.vin);
                return next;
              });
              await loadSalesData();
              showModal({
                type: 'success',
                title: 'Đã hủy phiếu giữ VIN',
                message: `Số khung ${cancelled.vin} đã được nhả lại vào kho xe.`,
              });
            } catch (error) {
              if (error instanceof ApiRequestError && error.status === 401) return;
              showModal({
                type: 'error',
                title: 'Chưa hủy được phiếu giữ VIN',
                message: formatSalesError(error, 'Vui lòng thử lại sau.'),
              });
            } finally {
              setCancellingReservationId(null);
            }
          },
        },
      ],
    });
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

  const basePrice =
    editingQuotation?.promotion_id ? editingQuotation.base_price : (selectedVariantCar?.listed_price ?? 0);
  const discountAmount = editingQuotation?.promotion_id
    ? editingQuotation.discount_amount
    : parseVndInput(discountInput, 0);
  const registrationFee = USE_MOCK_API ? Math.round(basePrice * 0.1) : parseVndInput(registrationInput, 0);
  const insuranceFee = parseVndInput(insuranceInput, 0);
  const validMoneyAmount = (amount: number) =>
    Number.isSafeInteger(amount) && amount >= 0 && amount < 10 ** 13;
  const discountValid = validMoneyAmount(discountAmount);
  const registrationValid = USE_MOCK_API || validMoneyAmount(registrationFee);
  const insuranceValid = validMoneyAmount(insuranceFee);
  const discountExceedsBase = discountValid && basePrice > 0 && discountAmount > basePrice;
  const quoteValidationError = !discountValid
    ? 'Chiết khấu không hợp lệ. Vui lòng nhập số nguyên không âm.'
    : discountExceedsBase
    ? `Chiết khấu (${discountAmount.toLocaleString('vi-VN')} đ) không được vượt giá niêm yết (${basePrice.toLocaleString('vi-VN')} đ).`
    : !registrationValid
    ? 'Phí đăng ký dự tính không hợp lệ.'
    : !insuranceValid
    ? 'Phí bảo hiểm vật chất dự tính không hợp lệ.'
    : null;
  const validQuote = Number.isSafeInteger(basePrice) && basePrice > 0 && basePrice < 10 ** 13 &&
    discountValid && !discountExceedsBase && insuranceValid && registrationValid;
  const totalRollingPrice =
    basePrice - discountAmount + registrationFee + insuranceFee + (USE_MOCK_API ? PLATE_FEE : 0);
  const requiresManagerApproval =
    (USE_MOCK_API && validQuote && discountAmount > MAX_STAFF_DISCOUNT) ||
    Boolean(editingQuotation?.revision_note);
  const selectedLeadClosed =
    selectedLead?.lead_status === 'WON' || selectedLead?.lead_status === 'LOST';

  const changeQuotationPromotion = async (id: string, promotionId: string | null) => {
    if (quoteRequestInProgress.current) throw new Error('Báo giá đang được xử lý. Vui lòng đợi rồi thử lại.');
    quoteRequestInProgress.current = true;
    setSubmittingQuote(true);
    try {
      const quote = await salesService.changeQuotationPromotion(id, promotionId);
      setLiveQuotations((current) => current.map((record) => record.quotation_id === id ? quote : record));
    } finally {
      quoteRequestInProgress.current = false;
      setSubmittingQuote(false);
    }
  };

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
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) return;
      showModal({
        type: 'error',
        title: 'Không gửi duyệt được báo giá',
        message: formatSalesError(
          error,
          'Chưa xác nhận được kết quả gửi duyệt. Mở lại báo giá để kiểm tra trạng thái.',
        ),
        actions: [{ label: 'Kiểm tra báo giá', onPress: () => openHistory('QUOTE') }],
      });
    } finally {
      quoteRequestInProgress.current = false;
      setSubmittingQuote(false);
    }
  };

  const handleSaveEditedQuote = async () => {
    if (!editingQuotation || quoteRequestInProgress.current) return;
    if (!validQuote) {
      showModal({
        type: 'error',
        title: 'Số tiền báo giá chưa hợp lệ',
        message: 'Nhập số nguyên không âm. Chiết khấu không được vượt giá niêm yết.',
      });
      return;
    }
    const target = editingQuotation;
    const lockedByPromo = Boolean(target.promotion_id);
    const patch: QuotationPatchDraft = {};
    if (!lockedByPromo && selectedVariantCar) {
      if (selectedVariantCar.variant_id !== target.variant_id) {
        patch.variant_id = selectedVariantCar.variant_id;
      }
      if (basePrice !== target.base_price) {
        patch.base_price = basePrice;
      }
      if (discountAmount !== target.discount_amount) {
        patch.discount_amount = discountAmount;
      }
    }
    if (registrationFee !== target.registration_fee_estimated) {
      patch.registration_fee_estimated = registrationFee;
    }
    if (insuranceFee !== target.insurance_estimated) {
      patch.insurance_estimated = insuranceFee;
    }

    const customerName =
      leads.find((item) => item.lead_id === target.lead_id)?.customer_name ??
      selectedLead?.customer_name ??
      'Khách hàng';
    const vehicleName = selectedVariantCar
      ? formatVehicleDisplayName(selectedVariantCar.model_name, selectedVariantCar.variant_name)
      : `Phiên bản #${target.variant_id}`;

    if (Object.keys(patch).length === 0) {
      showModal({
        type: 'confirm',
        title: 'Chưa có thông tin thay đổi',
        message: 'Các thông số báo giá vẫn giữ nguyên như trước. Bạn có muốn gửi duyệt lại phiếu này ngay không?',
        actions: [
          { label: 'Tiếp tục sửa', variant: 'secondary' },
          {
            label: 'Gửi duyệt lại',
            onPress: () => {
              setEditingQuotation(null);
              void handleSubmitQuotation(target.quotation_id, customerName, vehicleName);
            },
          },
        ],
      });
      return;
    }

    quoteRequestInProgress.current = true;
    setSubmittingQuote(true);
    try {
      const updated = await salesService.updateQuotation(target.quotation_id, patch);
      setLiveQuotations((current) =>
        current.map((record) => (record.quotation_id === updated.quotation_id ? updated : record)),
      );
      setEditingQuotation(null);
      void refreshLeadsSilently();
      showModal({
        type: 'success',
        title: 'Đã cập nhật bản nháp báo giá',
        receipt: quoteReceipt(updated, customerName, vehicleName),
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          {
            label: updated.revision_note ? 'Gửi duyệt lại' : 'Gửi duyệt báo giá',
            onPress: () => void handleSubmitQuotation(updated.quotation_id, customerName, vehicleName),
          },
        ],
      });
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) return;
      showModal({
        type: 'error',
        title: 'Không cập nhật được báo giá',
        message: formatSalesError(error, 'Chưa lưu được chỉnh sửa cho phiếu báo giá này.'),
      });
    } finally {
      quoteRequestInProgress.current = false;
      setSubmittingQuote(false);
    }
  };

  const handleCreateQuote = async () => {
    if (!selectedLead || !selectedVariantCar || quoteRequestInProgress.current) return;
    if (selectedLeadClosed) {
      showModal({
        type: 'error',
        title: 'Không thể lập báo giá',
        message: 'Khách hàng đã ký hợp đồng hoặc tạm dừng nên không thể lập báo giá mới.',
      });
      return;
    }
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
      const vehicleName = formatVehicleDisplayName(selectedVariantCar.model_name, selectedVariantCar.variant_name);
      const quoteId = created.quotation_id;
      if (USE_MOCK_API) {
        setHistory(salesService.getDemoSalesHistory());
      } else {
        if (quoteId) {
          const createdRecord: SalesQuotationRecord = {
            ...created,
            quotation_id: quoteId,
            created_at:
              'created_at' in created && typeof created.created_at === 'string'
                ? created.created_at
                : new Date().toISOString(),
          };
          setLiveQuotations((current) => [
            createdRecord,
            ...current.filter((record) => record.quotation_id !== quoteId),
          ]);
        }
        void refreshLeadsSilently();
      }
      showModal({
        type: 'success',
        title: USE_MOCK_API ? 'Đã tạo báo giá mẫu' : 'Đã lưu bản nháp báo giá',
        receipt: quoteReceipt(created, customerName, vehicleName),
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          !USE_MOCK_API && quoteId && created.approval_status === 'DRAFT'
            ? { label: 'Gửi duyệt báo giá', onPress: () => void handleSubmitQuotation(quoteId, customerName, vehicleName) }
            : { label: 'Xem báo giá đã tạo', onPress: () => openHistory('QUOTE') },
        ],
      });
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) return;
      showModal({
        type: 'error',
        title: 'Lỗi tạo báo giá',
        message: formatSalesError(error, 'Không thể khởi tạo phiếu báo giá lúc này.'),
      });
    } finally {
      quoteRequestInProgress.current = false;
      setSubmittingQuote(false);
    }
  };

  const draftQuoteByLeadId = useMemo(() => {
    if (USE_MOCK_API) return {} as Record<string, SalesQuotationRecord>;
    const map: Record<string, SalesQuotationRecord> = {};
    for (const q of liveQuotations) {
      if (q.approval_status === 'DRAFT' && q.lead_id && !map[q.lead_id]) {
        map[q.lead_id] = q;
      }
    }
    return map;
  }, [liveQuotations]);

  const renderAIBadge = (lead: Lead) => {
    const { ai_classification: cls, ai_score: score, ai_scoring_status: status } = lead;
    if (!cls || score === null) {
      const normalizedStatus = status?.toUpperCase();
      if (normalizedStatus === 'UNSUPPORTED_INPUT') {
        return <StatusDotLabel label="Không hỗ trợ AI" tone="warning" showDot={false} />;
      }
      if (normalizedStatus === 'UNAVAILABLE' || normalizedStatus === 'INVALID_RESPONSE') {
        return <StatusDotLabel label="AI tạm không khả dụng" tone="warning" showDot={false} />;
      }
      if (normalizedStatus === 'INSUFFICIENT_DATA') {
        return <StatusDotLabel label="Chưa đủ dữ liệu AI" tone="muted" showDot={false} />;
      }
      return (
        <StatusDotLabel
          label={normalizedStatus === 'DISABLED' ? 'Chấm AI đang tắt' : 'Chưa chấm AI'}
          tone="muted"
          showDot={false}
        />
      );
    }
    if (cls === 'HOT') {
      return <StatusDotLabel label={`Nóng · ${score}đ`} tone="danger" />;
    }
    if (cls === 'WARM') {
      return <StatusDotLabel label={`Ấm · ${score}đ`} tone="warning" />;
    }
    return <StatusDotLabel label={`Lạnh · ${score}đ`} tone="brand" dotColor={theme.accent} />;
  };

  const leadChips: { key: LeadFilterType; label: string }[] = [
    { key: 'ALL', label: `Tất cả (${leads.length})` },
    { key: 'HOT', label: `Nóng (${countHot})` },
    { key: 'WARM', label: `Ấm (${countWarm})` },
    { key: 'COLD', label: `Lạnh (${countCold})` },
  ];

  const leadNameById = useMemo(
    () => Object.fromEntries(leads.map((item) => [item.lead_id, item.customer_name])),
    [leads],
  );

  const availableVinCount = useMemo(
    () =>
      inventory.filter(
        (car) =>
          !unavailableVins.has(car.vin) &&
          !heldUntil[car.vin] &&
          !car.has_active_reservation &&
          !car.has_contract &&
          ['IN_WAREHOUSE', 'DISPLAY'].includes(car.status),
      ).length,
    [heldUntil, inventory, unavailableVins],
  );
  const scheduledDriveCount = USE_MOCK_API
    ? history.testDrives.filter((item) => item.status === 'SCHEDULED').length
    : liveTestDrives.filter((item) => item.status === 'SCHEDULED').length;
  const pendingTestDriveRequestCount = useMemo(
    () => liveTestDriveRequests.filter((item) => item.status === 'PENDING').length,
    [liveTestDriveRequests],
  );

  const salesScreenTitle =
    activeTab === 'CUSTOMERS'
      ? 'Khách hàng'
      : activeTab === 'LEADS'
      ? 'Khách hàng & lái thử'
      : activeTab === 'INVENTORY'
      ? 'Kho xe theo VIN'
      : 'Báo giá';

  const salesCompactSubtitle = `${countHot} nóng · ${availableVinCount} sẵn kho · ${scheduledDriveCount} lái thử`;

  const salesTodayHeader = (
    <StaffOverview
      title={salesScreenTitle}
      context="Tư vấn bán hàng"
      status={USE_MOCK_API ? 'Dữ liệu mẫu' : undefined}
      scrollY={scrollY}
      canopyHeight={canopyHeight}
      onHeightMeasured={onCanopyHeightMeasured}
    >
      <TodaySummaryBar
        metrics={[
          {
            id: 'hot-leads',
            label: 'Lead nóng',
            value: countHot,
            icon: 'flame-outline',
            tone: 'danger',
            active: activeTab === 'LEADS' && !showHistory && leadFilter === 'HOT',
            onPress: () => {
              setActiveTab('LEADS');
              setShowHistory(false);
              setShowRequests(false);
              setLeadFilter((prev) => (prev === 'HOT' ? 'ALL' : 'HOT'));
              scrollToTop();
            },
          },
          {
            id: 'ready-vins',
            label: 'Xe sẵn kho',
            value: availableVinCount,
            icon: 'car-sport-outline',
            tone: 'brand',
            active: activeTab === 'INVENTORY',
            onPress: () => handleSwitchTab('INVENTORY'),
          },
          {
            id: 'test-drives',
            label: 'Lịch lái thử',
            value: scheduledDriveCount,
            icon: 'calendar-outline',
            tone: 'success',
            active: activeTab === 'LEADS' && showHistory,
            onPress: () => openHistory('LEADS'),
          },
        ]}
      />
    </StaffOverview>
  );

  const salesProfile = !USE_MOCK_API ? identitySession.profile('CAR_SALES_STAFF') : null;
  const salesAvatarInitials = staffInitials(
    salesProfile?.displayName ?? salesProfile?.username ?? '',
    'SB',
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.safeArea, { backgroundColor: theme.canvas }]}>
      <AutomotiveBackdrop scrollY={scrollY} refreshing={refreshing} />
      <StaffHeader
        onOpenSecurity={() => setSecurityModalOpen(true)}
        staffInitials={salesAvatarInitials}
        online={!USE_MOCK_API}
        biometricActive={biometricActive}
        disabled={submittingTD}
        scrollY={scrollY}
        canopyHeight={canopyHeight}
        compactTitle={salesScreenTitle}
        compactSubtitle={salesCompactSubtitle}
      />

      <DirectionalTabStage
        tabIndex={Math.max(0, SALES_TABS.findIndex((t) => t.id === activeTab))}
        style={{ flex: 1 }}
      >
      {activeTab === 'CUSTOMERS' ? (
        <SalesCustomerDirectory
          scrollY={scrollY}
          canopyHeight={canopyHeight}
          dockSlackBridge={dockSlackBridge}
          onScroll={onScroll}
          onCreateLeadForCustomer={(customer) => {
            setCreateLeadInitialValues(customer);
            setCreateLeadOpen(true);
          }}
        />
      ) : loading ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom:
                activeTab === 'QUOTE' && !showHistory ? dockBottomInset + 132 : dockBottomInset,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <StaffOverview
            title={salesScreenTitle}
            context="Tư vấn bán hàng"
          />
          <DashboardSkeletonList variant={activeTab === 'INVENTORY' ? 'inventory' : 'lead'} count={3} />
        </ScrollView>
      ) : activeTab === 'INVENTORY' ? (
        <SalesInventoryList
          header={salesTodayHeader}
          inventory={filteredInventory}
          inventoryError={inventoryError ? 'Không tải được kho xe. Kéo xuống để thử lại.' : null}
          leads={leads}
          selectedLead={selectedLead}
          onSelectLead={(lead) => {
            setSelectedLead(lead);
            setVinHoldSelection(null);
          }}
          onOpenCreateLead={() => {
            setCreateLeadInitialValues(null);
            setCreateLeadOpen(true);
          }}
          searchQuery={vinSearchInput}
          onSearchChange={setVinSearchInput}
          onClearSearch={() => {
            setVinSearchInput('');
            setDebouncedVinQuery('');
          }}
          workingVin={workingVin}
          heldUntil={heldUntil}
          unavailableVins={unavailableVins}
          vinHoldSelection={vinHoldSelection}
          onConfirmVinHold={(selection, quote) => void confirmVinHold(selection, quote)}
          onCancelVinHold={() => setVinHoldSelection(null)}
          onHoldVin={(car, simulateConflict) => void handleHoldVin(car, simulateConflict)}
          reservations={vinReservations}
          cancellingReservationId={cancellingReservationId}
          leadNameById={leadNameById}
          formatExpiry={formatSalesAppointment}
          onCancelReservation={handleCancelReservation}
          useMockApi={USE_MOCK_API}
          refreshing={refreshing}
          onRefresh={onRefresh}
          formatMoney={formatMoney}
          canopyHeight={canopyHeight}
          dockSlackBridge={dockSlackBridge}
          onScroll={onScroll}
        />
      ) : (
        <Animated.ScrollView
          style={{ flex: 1 }}
          ref={scrollRef}
          onLayout={onScrollViewLayout}
          onContentSizeChange={onContentSizeChange}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom:
                activeTab === 'QUOTE' && !showHistory ? dockBottomInset + 132 : dockBottomInset,
            },
          ]}
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[theme.interactiveAccent]}
              progressBackgroundColor={theme.surface}
              tintColor={theme.interactiveAccent}
              title={showHistory ? 'Đang tải danh sách phiếu…' : 'Đang đồng bộ danh sách Lead và Kho VIN…'}
              titleColor={theme.muted}
            />
          }
        >
          {salesTodayHeader}
          <DirectionalTabStage
            key={activeTab}
            tabIndex={showHistory ? 2 : showRequests ? 1 : 0}
            distance={14}
            duration={170}
          >
          {activeTab === 'LEADS' && !USE_MOCK_API ? (
            <SlidingSegmentControl
              options={[
                { key: 'MAIN', label: 'Khách hàng' },
                {
                  key: 'REQUESTS',
                  label: 'Yêu cầu',
                  count: pendingTestDriveRequestCount > 0 ? pendingTestDriveRequestCount : undefined,
                },
                { key: 'HISTORY', label: 'Lịch đã đặt' },
              ]}
              activeKey={showHistory ? 'HISTORY' : showRequests ? 'REQUESTS' : 'MAIN'}
              onSelect={(mode) => {
                if (mode === 'HISTORY') openHistory('LEADS');
                else if (mode === 'REQUESTS') openRequests();
                else handleSwitchTab('LEADS');
              }}
              style={styles.historySegment}
            />
          ) : (
            <SlidingSegmentControl
              options={[
                { key: 'MAIN', label: activeTab === 'LEADS' ? 'Đặt lịch lái thử' : 'Lập báo giá' },
                { key: 'HISTORY', label: activeTab === 'LEADS' ? 'Lịch đã đặt' : 'Báo giá đã tạo' },
              ]}
              activeKey={showHistory ? 'HISTORY' : 'MAIN'}
              onSelect={(mode) => {
                if (mode === 'HISTORY') openHistory(activeTab);
                else handleSwitchTab(activeTab);
              }}
              style={styles.historySegment}
            />
          )}
          {showRequests && activeTab === 'LEADS' && !USE_MOCK_API && (
            <SalesTestDriveRequestsPanel
              requests={liveTestDriveRequests}
              loading={loadingRequests}
              error={requestsError}
              leads={leads}
              testDriveCars={testDriveCars}
              appointments={liveTestDrives}
              onRetry={() => void loadTestDriveRequests()}
              onCallPhone={handleCallLead}
              onSmsPhone={handleSmsLead}
              onRequestUpdated={(updated, didConfirm) => {
                setLiveTestDriveRequests((curr) =>
                  curr.map((item) => (item.id === updated.id ? updated : item)),
                );
                if (didConfirm) {
                  void loadHistory('LEADS');
                  void refreshLeadsSilently();
                }
              }}
            />
          )}
          {showHistory && activeTab === 'LEADS' && (
            <SalesHistoryPanel
              detailTitle="Chi tiết lịch lái thử"
              emptyMessage="Chưa có lịch lái thử nào cho tài khoản này."
              timelineMode
              items={USE_MOCK_API
                ? history.testDrives.map((drive) => {
                  const uri = sessionLicensePhotos[drive.appointment_id];
                  return {
                    receipt: driveReceipt(drive, drive.customer_name, drive.vehicle_name, undefined, drive.feedback_notes),
                    summary: formatSalesAppointment(drive.appointment_date),
                    scheduledAt: drive.appointment_date,
                    onOpenLicense: uri ? () => setLicenseViewer({ uri, title: `Giấy phép lái xe • ${drive.customer_name}` }) : undefined,
                    licenseNotice: uri ? undefined : 'Ảnh chỉ xem được trong phiên đặt lịch.',
                    extraActions: (
                      <SalesTestDriveActions
                        key={`${drive.appointment_id}-${drive.status}`}
                        status={drive.status}
                        initialFeedback={drive.feedback_notes}
                        onUpdateStatus={(next) => handleUpdateTestDriveStatus(drive.appointment_id, next)}
                        onSaveFeedback={(notes) => handleSaveTestDriveFeedback(drive.appointment_id, notes)}
                      />
                    ),
                  };
                })
                : liveTestDrives.map((drive) => {
                  const car = inventory.find((vehicle) => vehicle.vin === drive.vehicle_inventory_id);
                  const vehicleName =
                    formatVehicleDisplayName(drive.model_name, drive.variant_name) ||
                    formatVehicleDisplayName(car?.model_name, car?.variant_name) ||
                    '—';
                  const customerName = drive.customer_name !== 'Khách hàng'
                    ? drive.customer_name
                    : leads.find((lead) => lead.lead_id === drive.lead_id)?.customer_name ?? 'Khách hàng';
                  const licenseLabel = drive.has_license_image ? 'Đã đính kèm' : 'Chưa đính kèm';
                  return {
                    receipt: driveReceipt(drive, customerName, vehicleName, licenseLabel, drive.feedback_notes),
                    summary: formatSalesAppointment(drive.appointment_date),
                    scheduledAt: drive.appointment_date,
                    onOpenLicense: drive.has_license_image ? () => void openStoredLicense(drive) : undefined,
                    openingLicense: openingLicense === drive.appointment_id,
                    extraActions: (
                      <SalesTestDriveActions
                        key={`${drive.appointment_id}-${drive.status}`}
                        status={drive.status}
                        initialFeedback={drive.feedback_notes}
                        disabled={loadingHistory}
                        onUpdateStatus={(next) => handleUpdateTestDriveStatus(drive.appointment_id, next)}
                        onSaveFeedback={(notes) => handleSaveTestDriveFeedback(drive.appointment_id, notes)}
                      />
                    ),
                  };
                })}
              error={historyError}
              loading={loadingHistory}
              onRetry={() => void loadHistory('LEADS')}
              onNavigate={() => { cancelLicenseRead(); scrollToTop(); }}
            />
          )}
          {showHistory && activeTab === 'QUOTE' && (
            <SalesHistoryPanel
              detailTitle="Chi tiết báo giá"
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
                  const catalogVar = catalogVariants.find((variant) => variant.variant_id === quote.variant_id);
                  const car = inventory.find((vehicle) => vehicle.variant_id === quote.variant_id);
                  const vehicleName =
                    (catalogVar ? formatVehicleDisplayName(catalogVar.model_name, catalogVar.variant_name) : '') ||
                    formatVehicleDisplayName(car?.model_name, car?.variant_name) ||
                    `Phiên bản #${quote.variant_id}`;
                  const needsRevision = quote.approval_status === 'DRAFT' && Boolean(quote.revision_note);
                  const badgeTone = needsRevision
                    ? ('warning' as const)
                    : quote.approval_status === 'REJECTED'
                      ? ('danger' as const)
                      : quote.approval_status === 'APPROVED'
                        ? ('success' as const)
                        : ('default' as const);
                  const callout = needsRevision && quote.revision_note
                    ? {
                        tone: 'warning' as const,
                        title: 'Quản lý yêu cầu chỉnh sửa',
                        message: quote.revision_note,
                      }
                    : quote.approval_status === 'REJECTED' && quote.rejection_reason
                      ? {
                          tone: 'error' as const,
                          title: 'Lý do từ chối',
                          message: quote.rejection_reason,
                        }
                      : undefined;
                  return {
                    receipt: {
                      ...quoteReceipt(quote, customerName, vehicleName),
                      timestamp: formatSalesAppointment(quote.created_at),
                    },
                    summary: formatMoney(quote.total_amount),
                    badgeTone,
                    callout,
                    promotionActions: quote.approval_status === 'DRAFT' ? (
                      <SalesQuotationPromotions key={quote.quotation_id} quote={quote}
                        disabled={submittingQuote || loadingHistory || Boolean(historyError)}
                        onChange={(promotionId) => changeQuotationPromotion(quote.quotation_id, promotionId)} />
                    ) : undefined,
                    onEdit: quote.approval_status === 'DRAFT'
                      ? () => startEditingQuotation(quote)
                      : undefined,
                    editLabel: needsRevision ? 'Chỉnh sửa theo yêu cầu' : 'Chỉnh sửa bản nháp',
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

          {activeTab === 'LEADS' && !showHistory && !showRequests && (
            <>
              <View style={[styles.card, SHADOWS.card, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionTitle, { marginBottom: 0, color: theme.ink }]}>Khách hàng tiềm năng</Text>
                  <StaffButton
                    size="sm"
                    haptic="light"
                    icon="person-add-outline"
                    label="Tạo Lead"
                    accessibilityLabel="Tạo khách hàng tiềm năng mới"
                    onPress={() => {
                      setCreateLeadInitialValues(null);
                      setCreateLeadOpen(true);
                    }}
                  />
                </View>

                <View style={styles.chipFilterRow}>
                  {leadChips.map((chip) => (
                    <FilterChip
                      key={chip.key}
                      label={chip.label}
                      selected={leadFilter === chip.key}
                      tone={
                        chip.key === 'HOT'
                          ? 'danger'
                          : chip.key === 'WARM'
                          ? 'warning'
                          : 'brand'
                      }
                      flex
                      onPress={() => handleToggleLeadChip(chip.key)}
                    />
                  ))}
                </View>

                {filteredLeads.length === 0 ? (
                  <EmptyStateCard
                    compact
                    illustration="leads"
                    title={leadFilter === 'ALL' ? 'Chưa có khách hàng tiềm năng' : 'Không có khách trong nhóm này'}
                    description={leadFilter === 'ALL' ? 'Bấm Tạo Lead để ghi nhận khách hàng mới tại showroom.' : 'Chọn xem tất cả để hiển thị đầy đủ danh sách Lead.'}
                    actionLabel={leadFilter !== 'ALL' ? 'Xem tất cả khách hàng' : 'Tạo Lead mới'}
                    actionIcon={leadFilter !== 'ALL' ? 'people-outline' : 'person-add-outline'}
                    onAction={() => (leadFilter !== 'ALL' ? setLeadFilter('ALL') : setCreateLeadOpen(true))}
                  />
                ) : (
                  filteredLeads.map((lead, idx) => {
                    const isSelected = selectedLead?.lead_id === lead.lead_id;
                    const draftQuote = draftQuoteByLeadId[lead.lead_id];
                    const draftVehicleName = draftQuote
                      ? (() => {
                          const catVar = catalogVariants.find((v) => v.variant_id === draftQuote.variant_id);
                          const car = inventory.find((v) => v.variant_id === draftQuote.variant_id);
                          return (
                            (catVar ? formatVehicleDisplayName(catVar.model_name, catVar.variant_name) : '') ||
                            formatVehicleDisplayName(car?.model_name, car?.variant_name) ||
                            `Phiên bản #${draftQuote.variant_id}`
                          );
                        })()
                      : '';
                    return (
                      <StaggeredEntrance key={lead.lead_id} delay={idx < 6 ? idx * 28 : 0}>
                      <View
                        style={[
                          styles.leadRowItem,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: theme.line },
                          isSelected && [styles.leadRowSelected, { backgroundColor: theme.soft }],
                        ]}
                      >
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Chọn ${lead.customer_name}${lead.lead_code ? `, mã Lead ${lead.lead_code}` : ''}, ${lead.interested_model_name ?? 'chưa chọn mẫu xe'}`}
                          accessibilityState={{ selected: isSelected }}
                          activeOpacity={0.8}
                          onPress={() => selectLeadForAction(lead)}
                        >
                          <View style={styles.leadRingLayout}>
                            <AiScoreRing
                              score={lead.ai_score}
                              classification={
                                lead.ai_classification === 'HOT' ||
                                lead.ai_classification === 'WARM' ||
                                lead.ai_classification === 'COLD'
                                  ? lead.ai_classification
                                  : null
                              }
                            />
                            <View style={styles.leadInfoCol}>
                              <View style={styles.leadTopRow}>
                                <View style={styles.leadNameRow}>
                                  {isSelected && (
                                    <Ionicons
                                      name="checkmark-circle"
                                      size={16}
                                      color={theme.interactiveAccent}
                                    />
                                  )}
                                  <Text style={[styles.leadName, { color: theme.ink }]} numberOfLines={1}>
                                    {lead.customer_name}
                                  </Text>
                                </View>
                                {renderAIBadge(lead)}
                              </View>

                              {lead.lead_code && (
                                <Text style={[styles.leadCode, { color: theme.muted }]}>{lead.lead_code}</Text>
                              )}
                              <Text style={[styles.leadCar, { color: theme.ink }]}>{lead.interested_model_name}</Text>
                              <Text style={[styles.leadStatusTag, { color: theme.muted }]}>
                                {formatLeadStatusVi(lead.lead_status)}
                                {lead.ai_classification === 'HOT'
                                  ? ' · Ưu tiên liên hệ hôm nay'
                                  : lead.is_converted_customer === false
                                  ? ' · Chưa gắn hồ sơ KH'
                                  : ''}
                              </Text>
                            </View>
                          </View>
                        </TouchableOpacity>

                        {draftQuote && (
                          draftQuote.revision_note ? (
                            <InlineNotice
                              tone="warning"
                              icon="create-outline"
                              message={`Quản lý yêu cầu sửa ${draftQuote.quotation_code ?? 'báo giá'}: ${draftQuote.revision_note}`}
                              numberOfLines={2}
                              actionLabel="Chỉnh sửa"
                              actionDisabled={submittingQuote}
                              actionAccessibilityLabel={`Chỉnh sửa báo giá theo yêu cầu cho ${lead.customer_name}`}
                              style={{ marginTop: SPACING.sm }}
                              onAction={() => startEditingQuotation(draftQuote)}
                            />
                          ) : (
                            <InlineNotice
                              tone="warning"
                              icon="document-text-outline"
                              message={`Báo giá nháp ${draftQuote.quotation_code ?? ''} chưa gửi duyệt`}
                              numberOfLines={1}
                              actionLabel="Gửi ngay"
                              actionDisabled={submittingQuote}
                              actionAccessibilityLabel={`Gửi duyệt báo giá nháp cho ${lead.customer_name}`}
                              style={{ marginTop: SPACING.sm }}
                              onAction={() => void handleSubmitQuotation(draftQuote.quotation_id, lead.customer_name, draftVehicleName)}
                            />
                          )
                        )}

                        <View style={styles.leadActionBar}>
                          {Boolean(lead.customer_phone) && (
                            <View style={styles.leadContactPair}>
                              <TouchableOpacity
                                style={[styles.leadIconBtn, { backgroundColor: isSelected ? theme.surface : theme.mist2 }]}
                                accessibilityRole="button"
                                accessibilityLabel={`Gọi ${lead.customer_name}, ${lead.customer_phone}`}
                                onPress={() => handleCallLead(lead.customer_phone)}
                              >
                                <Ionicons name="call-outline" size={16} color={theme.interactiveAccent} accessible={false} />
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.leadIconBtn, { backgroundColor: isSelected ? theme.surface : theme.mist2 }]}
                                accessibilityRole="button"
                                accessibilityLabel={`Nhắn tin cho ${lead.customer_name}`}
                                onPress={() => handleSmsLead(lead.customer_phone)}
                              >
                                <Ionicons name="chatbubble-ellipses-outline" size={16} color={theme.interactiveAccent} accessible={false} />
                              </TouchableOpacity>
                            </View>
                          )}
                          {(() => {
                            const leadClosed = lead.lead_status === 'WON' || lead.lead_status === 'LOST';
                            return (
                              <View style={styles.leadCtaPair}>
                                <StaffButton
                                  variant="secondary"
                                  size="sm"
                                  label="Báo giá"
                                  disabled={leadClosed}
                                  contentStyle={isSelected ? { backgroundColor: theme.surface } : undefined}
                                  accessibilityLabel={`Lập báo giá cho ${lead.customer_name}`}
                                  onPress={() => openQuoteForLead(lead)}
                                />
                                <StaffButton
                                  variant="primary"
                                  size="sm"
                                  icon="car-sport-outline"
                                  label="Lái thử"
                                  disabled={leadClosed}
                                  accessibilityLabel={`Đặt lịch lái thử cho ${lead.customer_name}`}
                                  onPress={() => openTestDriveModalForLead(lead)}
                                />
                              </View>
                            );
                          })()}
                        </View>
                      </View>
                      </StaggeredEntrance>
                    );
                  })
                )}
              </View>
            </>
          )}

          {activeTab === 'QUOTE' && !showHistory && (
            <View style={[styles.card, SHADOWS.card, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
              {editingQuotation ? (
                <View style={[styles.editQuoteBanner, { backgroundColor: theme.soft, borderColor: theme.border }]}>
                  <View style={styles.editQuoteHeader}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.editQuoteTitle, { color: theme.primaryDark }]}>
                        Đang chỉnh sửa {editingQuotation.quotation_code ?? 'báo giá nháp'}
                      </Text>
                      <Text style={[styles.editQuoteSub, { color: theme.muted }]} numberOfLines={1}>
                        {leads.find((item) => item.lead_id === editingQuotation.lead_id)?.customer_name ?? 'Khách hàng'}
                      </Text>
                    </View>
                    <StaffButton
                      variant="secondary"
                      size="sm"
                      label="Hủy sửa"
                      disabled={submittingQuote}
                      onPress={cancelEditingQuotation}
                    />
                  </View>
                  {editingQuotation.revision_note && (
                    <InlineNotice
                      tone="warning"
                      icon="create-outline"
                      message={`Yêu cầu chỉnh sửa từ Quản lý: ${editingQuotation.revision_note}`}
                    />
                  )}
                  {editingQuotation.promotion_id && (
                    <InlineNotice
                      tone="info"
                      icon="pricetag-outline"
                      message={`Đang gắn khuyến mãi ${editingQuotation.promotion_code ?? ''} — đổi phiên bản xe hoặc chiết khấu cần gỡ khuyến mãi trước ở chi tiết phiếu.`}
                    />
                  )}
                </View>
              ) : (
                <SalesLeadPickerBar
                  leads={leads}
                  selectedLead={selectedLead}
                  onSelectLead={(lead) => setSelectedLead(lead)}
                  onCreateLead={() => {
                    setCreateLeadInitialValues(null);
                    setCreateLeadOpen(true);
                  }}
                  contextHint="Chọn khách hàng tiềm năng để tạo bản nháp báo giá."
                />
              )}

              {!editingQuotation && selectedLeadClosed && (
                <InlineNotice
                  tone="warning"
                  icon="alert-circle-outline"
                  message="Lead đang chọn đã ký hợp đồng hoặc tạm dừng. Hãy chọn khách hàng tiềm năng khác để lập báo giá."
                  style={{ marginTop: SPACING.sm }}
                />
              )}

              {!USE_MOCK_API && catalogModels.length > 0 && !editingQuotation?.promotion_id && (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.ink }]}>Chọn dòng xe</Text>
                  <View style={styles.quoteModelChipWrap}>
                    {catalogModels.map((model) => (
                      <FilterChip
                        key={model.id}
                        label={model.modelName.replace(/^Toyota\s+/i, '')}
                        selected={selectedQuoteModelId === model.id}
                        onPress={() => setSelectedQuoteModelId(model.id)}
                      />
                    ))}
                  </View>
                </>
              )}

              <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                {editingQuotation?.promotion_id ? 'Phiên bản xe (khóa theo khuyến mãi)' : 'Chọn phiên bản xe báo giá'}
              </Text>
              {uniqueQuoteVariants.length === 0 && (
                <Text style={styles.subHint}>
                  {(USE_MOCK_API ? inventoryError : catalogError && inventoryError)
                    ? 'Không tải được danh mục phiên bản xe. Kéo xuống để thử lại.'
                    : 'Chưa có phiên bản xe để lập báo giá.'}
                </Text>
              )}
              {uniqueQuoteVariants.map((car) => {
                const isSelected =
                  selectedVariantCar?.variant_id === car.variant_id;
                const displayName = formatVehicleDisplayName(car.model_name, car.variant_name);
                const variantLocked = Boolean(editingQuotation?.promotion_id);

                return (
                  <TouchableOpacity
                    key={car.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected, disabled: variantLocked }}
                    disabled={variantLocked}
                    style={[
                      styles.variantSelectBtn,
                      { borderColor: theme.line, backgroundColor: theme.surfaceSubtle },
                      isSelected && { backgroundColor: theme.soft, borderColor: theme.accent },
                      variantLocked && !isSelected && { opacity: 0.45 },
                    ]}
                    onPress={() => {
                      hapticSelection();
                      setSelectedVariantId(car.variant_id);
                    }}
                  >
                    <VehicleThumbnail
                      imageUrl={car.image_url}
                      modelName={`${car.model_name} ${car.variant_name}`}
                      color={car.color}
                      style={[styles.quoteCarThumb, { borderColor: theme.line }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.variantSelectText,
                          { color: theme.ink },
                        ]}
                      >
                        {displayName}
                      </Text>
                      <Text
                        style={[
                          styles.variantSelectSub,
                          { color: theme.muted },
                        ]}
                      >
                        Giá niêm yết: {(car.listed_price ?? 0).toLocaleString('vi-VN')} đ
                      </Text>
                    </View>
                    <Ionicons
                      name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={isSelected ? theme.primary : theme.muted}
                    />
                  </TouchableOpacity>
                );
              })}

              <View style={styles.discountHeaderRow}>
                <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0, color: theme.ink }]}>
                  Chiết khấu (VNĐ)
                </Text>
                {editingQuotation?.promotion_id ? (
                  <Text style={[styles.discountLimitTag, { color: theme.muted }]}>Theo khuyến mãi</Text>
                ) : (
                  USE_MOCK_API && <Text style={[styles.discountLimitTag, { color: theme.ink }]}>Tự duyệt ≤ 20 triệu</Text>
                )}
              </View>
              <TextInput
                style={[
                  styles.inputBox,
                  styles.moneyInputBox,
                  { backgroundColor: theme.mist, borderColor: theme.line, color: theme.ink },
                  Boolean(editingQuotation?.promotion_id) && styles.inputBoxLocked,
                  (!discountValid || discountExceedsBase) && styles.inputBoxError,
                ]}
                keyboardType="numeric"
                editable={!editingQuotation?.promotion_id}
                placeholder="VD: 15.000.000"
                placeholderTextColor={theme.muted}
                value={
                  editingQuotation?.promotion_id
                    ? formatVndInput(String(Math.round(editingQuotation.discount_amount)))
                    : discountInput
                }
                onChangeText={(value) => setDiscountInput(formatVndInput(value))}
                accessibilityLabel="Chiết khấu VNĐ"
              />

              {requiresManagerApproval && (
                <InlineNotice
                  tone="warning"
                  message={
                    editingQuotation?.revision_note
                      ? 'Sau khi chỉnh sửa theo yêu cầu, báo giá sẽ cần gửi lại Trưởng phòng Kinh doanh phê duyệt.'
                      : 'Chiết khấu vượt hạn mức 20 triệu VNĐ — Báo giá sẽ tự động chuyển trình Trưởng phòng Kinh doanh phê duyệt.'
                  }
                  style={{ marginTop: 8 }}
                />
              )}

              {!USE_MOCK_API && (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.ink }]}>Phí đăng ký dự tính (VNĐ)</Text>
                  <TextInput
                    style={[
                      styles.inputBox,
                      styles.moneyInputBox,
                      { backgroundColor: theme.mist, borderColor: theme.line, color: theme.ink },
                      !registrationValid && styles.inputBoxError,
                    ]}
                    keyboardType="numeric"
                    value={registrationInput}
                    onChangeText={(value) => setRegistrationInput(formatVndInput(value))}
                    placeholder="VD: 12.000.000"
                    placeholderTextColor={theme.muted}
                    accessibilityLabel="Phí đăng ký dự tính"
                  />
                </>
              )}
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>Bảo hiểm vật chất dự tính (VNĐ)</Text>
              <TextInput
                style={[
                  styles.inputBox,
                  styles.moneyInputBox,
                  { backgroundColor: theme.mist, borderColor: theme.line, color: theme.ink },
                  !insuranceValid && styles.inputBoxError,
                ]}
                keyboardType="numeric"
                value={insuranceInput}
                onChangeText={(value) => setInsuranceInput(formatVndInput(value))}
                placeholder="VD: 10.000.000"
                placeholderTextColor={theme.muted}
                accessibilityLabel="Bảo hiểm vật chất dự tính"
              />

              {quoteValidationError && (
                <InlineNotice
                  tone="error"
                  role="alert"
                  message={quoteValidationError}
                  style={{ marginTop: SPACING.md }}
                />
              )}

              {validQuote && <View style={[styles.quoteSummary, { borderTopColor: theme.line }]}>
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>Giá niêm yết</Text>
                  <Text style={[styles.summaryVal, { color: theme.ink }]}>
                    {basePrice.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>Chiết khấu ưu đãi</Text>
                  <Text style={[styles.summaryVal, { color: COLORS.error }]}>
                    - {discountAmount.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>
                    {USE_MOCK_API ? 'Thuế trước bạ tạm tính (10%)' : 'Phí đăng ký dự tính'}
                  </Text>
                  <Text style={[styles.summaryVal, { color: theme.ink }]}>
                    {registrationFee.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.muted }]}>
                    {USE_MOCK_API ? 'Bảo hiểm + Phí đăng ký biển số' : 'Bảo hiểm vật chất dự tính'}
                  </Text>
                  <Text style={[styles.summaryVal, { color: theme.ink }]}>
                    {(insuranceFee + (USE_MOCK_API ? PLATE_FEE : 0)).toLocaleString('vi-VN')} đ
                  </Text>
                </View>
                <View style={[styles.summaryRow, styles.summaryTotalRow, { borderTopColor: theme.line }]}>
                  <Text style={[styles.totalLabel, { color: theme.ink }]}>
                    {USE_MOCK_API ? 'Tổng lăn bánh ước tính' : 'Tổng tiền báo giá dự kiến'}
                  </Text>
                  <Text style={[styles.totalVal, { color: theme.primaryDark }]}>
                    {totalRollingPrice.toLocaleString('vi-VN')} đ
                  </Text>
                </View>
              </View>}
            </View>
          )}
          </DirectionalTabStage>
          {spacerHeight > 0 && <View style={{ height: spacerHeight }} />}
        </Animated.ScrollView>
      )}
      </DirectionalTabStage>

      {activeTab === 'QUOTE' && !showHistory && !loading && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.quoteStickyFrame,
            { bottom: Math.max(insets.bottom, 12) + 80 },
            quoteStickyAnimStyle,
          ]}
        >
          <View
            style={[
              styles.quoteStickyCard,
              SHADOWS.floating,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={styles.quoteStickySummaryRow}>
              <View style={styles.quoteStickyInfo}>
                <Text style={[styles.quoteStickyEyebrow, { color: theme.muted }]} numberOfLines={1}>
                  {selectedVariantCar
                    ? formatVehicleDisplayName(selectedVariantCar.model_name, selectedVariantCar.variant_name)
                    : 'Chọn phiên bản xe'}
                </Text>
                <Text
                  style={[
                    styles.quoteStickyTotal,
                    { color: validQuote ? theme.primaryDark : theme.error },
                  ]}
                  numberOfLines={1}
                >
                  {validQuote ? `${totalRollingPrice.toLocaleString('vi-VN')} đ` : 'Kiểm tra lại số tiền'}
                </Text>
              </View>
              {requiresManagerApproval && (
                <View style={styles.quoteStickyAlert}>
                  <Ionicons name="warning-outline" size={13} color={COLORS.warning} accessible={false} />
                  <Text style={[styles.quoteStickyAlertText, { color: COLORS.warning }]}>Trình duyệt</Text>
                </View>
              )}
            </View>

            <View style={styles.quoteStickyBtnRow}>
              <StaffButton
                variant="secondary"
                size="md"
                icon="easel-outline"
                label="Trình khách"
                disabled={!validQuote || !selectedVariantCar}
                style={{ flex: 0.92 }}
                accessibilityLabel="Mở chế độ trình chiếu báo giá và ước tính trả góp cho khách xem"
                onPress={() => {
                  showToast('Đã mở chế độ Trình chiếu cho khách hàng', 'info', 1700);
                  setPresentationOpen(true);
                }}
              />

              <StaffButton
                variant="primary"
                size="md"
                trailingIcon="arrow-forward"
                label={
                  editingQuotation
                    ? 'Lưu chỉnh sửa'
                    : USE_MOCK_API
                      ? 'Lưu báo giá'
                      : 'Lưu bản nháp'
                }
                loading={submittingQuote}
                disabled={
                  editingQuotation
                    ? !validQuote
                    : !selectedLead || !selectedVariantCar || selectedLeadClosed
                }
                style={{ flex: 1.38 }}
                onPress={() => void (editingQuotation ? handleSaveEditedQuote() : handleCreateQuote())}
              />
            </View>
          </View>
        </Animated.View>
      )}

      <FloatingDock hiddenProgress={dockHidden}>
        <AnimatedDockTabs tabs={SALES_TABS} activeId={activeTab} onSelect={handleSwitchTab} />
      </FloatingDock>

      <SalesLeadCreateModal
        visible={createLeadOpen}
        initialValues={createLeadInitialValues}
        onClose={() => {
          setCreateLeadOpen(false);
          setCreateLeadInitialValues(null);
        }}
        onCreated={(lead) => {
          setCreateLeadInitialValues(null);
          handleLeadCreated(lead);
        }}
        onDismiss={flushPendingCreatedLead}
      />
      {/* 1-Tap Test Drive Booking Modal (prevents scrolling past long lead lists) */}
      <Modal
        visible={testDriveModalOpen && Boolean(selectedLead)}
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onDismiss={Platform.OS === 'ios' ? flushPendingTestDriveReceipt : undefined}
        onRequestClose={() => {
          if (submittingTD) return;
          if (inlineLicenseZoom) {
            setInlineLicenseZoom(false);
            return;
          }
          if (appointmentPickerOpen) {
            setAppointmentPickerOpen(false);
            return;
          }
          setTestDriveModalOpen(false);
        }}
      >
        <View style={[styles.tdModalScreen, { backgroundColor: theme.canvas }]} accessibilityViewIsModal>
          <View
            style={[
              styles.tdModalHeader,
              {
                paddingTop: insets.top + SPACING.sm,
                backgroundColor: theme.surface,
                borderBottomColor: theme.border,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng đặt lịch lái thử"
              disabled={submittingTD}
              onPress={() => setTestDriveModalOpen(false)}
              style={[styles.tdModalCloseBtn, { backgroundColor: theme.mist2 }]}
            >
              <Ionicons name="close" size={22} color={theme.ink} accessible={false} />
            </Pressable>
            <View style={styles.tdModalHeaderCopy}>
              <Text style={[styles.tdModalEyebrow, { color: theme.interactiveAccent }]}>
                ĐẶT LỊCH LÁI THỬ
              </Text>
              <Text accessibilityRole="header" style={[styles.tdModalTitle, { color: theme.ink }]} numberOfLines={1}>
                {selectedLead?.customer_name ?? 'Khách hàng'}
              </Text>
              {!!selectedLead?.lead_code && (
                <Text style={[styles.tdModalSub, { color: theme.muted }]} numberOfLines={1}>
                  {selectedLead.lead_code}
                  {selectedLead.customer_phone ? ` · ${selectedLead.customer_phone}` : ''}
                </Text>
              )}
            </View>
          </View>

          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.tdModalBody}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {testDriveCar ? (
                <View style={[styles.inlineTestDriveCar, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.inlineTestDriveTop}>
                    <VehicleThumbnail
                      imageUrl={testDriveCar.image_url ?? testDriveCar.imageUrl}
                      modelName={`${testDriveCar.model_name} ${testDriveCar.variant_name}`}
                      color={testDriveCar.color}
                      style={[styles.inlineTestDriveThumb, { borderColor: theme.line }]}
                    />
                    <View style={styles.inlineTestDriveCopy}>
                      <Text style={[styles.inlineTestDriveEyebrow, { color: theme.interactiveAccent }]}>XE LÁI THỬ</Text>
                      <Text style={[styles.inlineTestDriveModel, { color: theme.ink }]} numberOfLines={1}>
                        {testDriveCar.model_name}
                      </Text>
                      <Text style={[styles.inlineTestDriveSub, { color: theme.muted }]} numberOfLines={1}>
                        {testDriveCar.variant_name} · VIN …{testDriveCar.vin.slice(-4)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.inlineVinShortcut}
                      accessibilityRole="button"
                      accessibilityLabel="Mở kho VIN"
                      onPress={() => {
                        setTestDriveModalOpen(false);
                        handleSwitchTab('INVENTORY');
                      }}
                    >
                      <Text style={[styles.inlineVinShortcutText, { color: theme.primaryDark }]}>Kho VIN</Text>
                    </TouchableOpacity>
                  </View>
                  {testDriveCars.length > 1 && (
                    <View style={styles.testDriveSwitcherRow}>
                      {testDriveCars.map((car) => {
                        const shortName = (car.model_name ?? car.vin).replace(/^Toyota\s+/i, '');
                        return (
                          <FilterChip
                            key={car.vin}
                            label={`${shortName} · …${car.vin.slice(-4)}`}
                            selected={car.vin === testDriveCar.vin}
                            onPress={() => setSelectedTestDriveVin(car.vin)}
                          />
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : (
                <InlineNotice
                  tone="warning"
                  icon="car-outline"
                  message="Hiện chưa có xe ở trạng thái lái thử trong kho."
                />
              )}

              <View style={[styles.tdModalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.fieldLabel, { marginTop: 0, color: theme.ink }]}>Thời gian hẹn lái thử *</Text>
                <View style={[styles.iconInputWrap, { backgroundColor: theme.mist, borderColor: theme.line }]}>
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
                    <Ionicons name="calendar-outline" size={18} color={theme.ink} />
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.iconInput, { color: theme.ink }]}
                    value={appointmentDate}
                    onChangeText={(val) => {
                      setAppointmentDate(val);
                      setTestDriveModalError('');
                    }}
                    editable={!submittingTD}
                    placeholder="DD/MM/YYYY - HH:mm"
                    placeholderTextColor={theme.muted}
                    accessibilityLabel="Ngày giờ lái thử tại Việt Nam"
                  />
                </View>
                <Text style={styles.subHint}>Giờ Việt Nam · 08:00 đến trước 18:00</Text>

                <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                  Ảnh giấy phép lái xe *
                </Text>
                <View style={styles.photoRow}>
                  <TouchableOpacity
                    style={[styles.photoBtn, { backgroundColor: theme.soft }]}
                    onPress={handleTakeLicensePhoto}
                    disabled={submittingTD}
                  >
                    <Ionicons name="camera-outline" size={15} color={theme.primaryDark} />
                    <Text style={[styles.photoBtnText, { color: theme.primaryDark }]}>Chụp ảnh</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.photoBtnOutline, { backgroundColor: theme.mist, borderColor: theme.line }]}
                    onPress={handlePickLicensePhoto}
                    disabled={submittingTD}
                  >
                    <Ionicons name="images-outline" size={15} color={theme.ink3} accessible={false} />
                    <Text style={[styles.photoBtnOutlineText, { color: theme.ink3 }]}>Thư viện</Text>
                  </TouchableOpacity>
                </View>
                {!USE_MOCK_API && <Text style={styles.subHint}>Ảnh JPG/PNG · Tối đa 5 MB</Text>}

                {licenseUri && (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    style={styles.licensePreviewWrap}
                    onPress={() => setInlineLicenseZoom(true)}
                  >
                    <Image source={{ uri: licenseUri }} style={styles.licensePreview} />
                    <View style={styles.licenseOverlayBadge}>
                      <Ionicons name="expand-outline" size={14} color={COLORS.white} accessible={false} />
                      <Text style={styles.licenseOverlayText}>Phóng to kiểm tra GPLX</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>

              {testDriveModalError !== '' && (
                <InlineNotice tone="error" role="alert" message={testDriveModalError} />
              )}
            </ScrollView>

            <View
              style={[
                styles.tdModalFooter,
                {
                  paddingBottom: Math.max(insets.bottom, SPACING.md),
                  backgroundColor: theme.surface,
                  borderTopColor: theme.border,
                },
              ]}
            >
              <StaffButton
                label="Xác nhận lịch lái thử"
                trailingIcon="arrow-forward"
                loading={submittingTD}
                loadingLabel={!USE_MOCK_API && !licenseDraft?.uploadedUrl ? 'Đang gửi ảnh…' : 'Đang đặt lịch…'}
                onPress={() => void handleScheduleTestDrive()}
              />
            </View>
          </KeyboardAvoidingView>

          {appointmentPickerOpen && (
            <SalesAppointmentPicker
              inline
              value={appointmentDate}
              onApply={(value) => {
                setAppointmentDate(value);
                setTestDriveModalError('');
                setAppointmentPickerOpen(false);
              }}
              onClose={() => setAppointmentPickerOpen(false)}
            />
          )}

          {inlineLicenseZoom && licenseUri && (
            <View style={styles.inlineZoomOverlay}>
              <View style={[styles.inlineZoomTop, { paddingTop: insets.top + SPACING.sm }]}>
                <Text style={styles.inlineZoomTitle} numberOfLines={1}>
                  Giấy phép lái xe · {selectedLead?.customer_name}
                </Text>
                <TouchableOpacity
                  style={styles.inlineZoomClose}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng xem ảnh bằng lái"
                  onPress={() => setInlineLicenseZoom(false)}
                >
                  <Ionicons name="close" size={22} color={COLORS.white} />
                </TouchableOpacity>
              </View>
              <Image source={{ uri: licenseUri }} style={styles.inlineZoomImg} resizeMode="contain" />
            </View>
          )}
        </View>
      </Modal>
      <ImageViewer
        visible={licenseViewer !== null}
        images={licenseViewer ? [licenseViewer.uri] : []}
        title={licenseViewer?.title}
        cachePolicy="none"
        onClose={() => setLicenseViewer(null)}
      />
      {selectedVariantCar && (
        <SalesPresentationModal
          visible={presentationOpen}
          customerName={selectedLead?.customer_name}
          modelName={selectedVariantCar.model_name}
          variantName={selectedVariantCar.variant_name}
          colorName={selectedVariantCar.color}
          imageUrl={selectedVariantCar.image_url}
          basePrice={basePrice}
          discountAmount={discountAmount}
          registrationFee={registrationFee}
          insuranceFee={insuranceFee + (USE_MOCK_API ? PLATE_FEE : 0)}
          totalRollingPrice={totalRollingPrice}
          isDemoEstimate={USE_MOCK_API}
          onClose={() => setPresentationOpen(false)}
        />
      )}
      <StaffSecuritySettingsModal
        visible={securityModalOpen}
        role="CAR_SALES_STAFF"
        identityMode={!USE_MOCK_API}
        pendingWorkItems={[
          ...(USE_MOCK_API ? history.quotations : liveQuotations)
            .filter((item) => item.approval_status === 'DRAFT')
            .map((item) => ({
              id: `quote:${item.quotation_id}`,
              kind: 'draft' as const,
              title: item.quotation_code ?? 'Báo giá nháp',
              detail: item.revision_note
                ? `Cần chỉnh sửa: ${item.revision_note}`
                : 'Báo giá nháp chưa gửi duyệt',
            })),
          ...liveTestDriveRequests
            .filter((item) => item.status === 'PENDING')
            .map((item) => ({
              id: `td-req:${item.id}`,
              kind: 'task' as const,
              title: `Yêu cầu lái thử · ${item.requestCode}`,
              detail: `${item.contactFullName} · Chờ xử lý`,
            })),
          ...(USE_MOCK_API ? history.testDrives : liveTestDrives)
            .filter((item) => item.status === 'SCHEDULED')
            .map((item) => ({
              id: `td:${item.appointment_id}`,
              kind: 'task' as const,
              title: `Lịch lái thử · ${item.customer_name}`,
              detail: item.vehicle_inventory_id,
            })),
        ]}
        onClose={() => setSecurityModalOpen(false)}
        onStatusChange={setBiometricActive}
        onQuickLock={() => {
          cancelLicenseRead();
          setLicensePhoto(null);
          setLicenseViewer(null);
          setSessionLicensePhotos({});
          identitySession.lockSession();
          router.replace('/?step=login' as Href);
        }}
        onSignOut={async () => {
          cancelLicenseRead();
          setLicensePhoto(null);
          setLicenseViewer(null);
          setSessionLicensePhotos({});
          await identitySession.signOut();
          router.replace('/?step=login' as Href);
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.canvas },
  testDriveSwitcherRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  historySegment: {
    marginBottom: SPACING.md,
  },
  scrollContent: { ...STAFF_CONTENT, padding: SPACING.lg, paddingBottom: SPACING.xxl },
  card: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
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
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    marginBottom: SPACING.sm,
  },

  chipFilterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: SPACING.sm,
  },

  leadRowItem: {
    paddingVertical: SPACING.md,
  },
  leadRowSelected: {
    marginHorizontal: -SPACING.sm,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  leadRingLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leadInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  leadTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  leadNameRow: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  leadName: { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 16, lineHeight: 22, color: COLORS.ink },
  leadCode: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    color: COLORS.muted,
    marginTop: 2,
  },
  leadCar: { fontFamily: FONTS.semibold, fontSize: 14, lineHeight: 20, color: COLORS.text, marginTop: 4 },
  leadStatusTag: { fontFamily: FONTS.medium, fontSize: 12, lineHeight: 18, color: COLORS.muted, marginTop: 2 },
  leadActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: SPACING.sm,
  },
  leadContactPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  leadIconBtn: {
    width: MOTION.touchMinSize,
    height: MOTION.touchMinSize,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leadCtaPair: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  tdModalScreen: {
    flex: 1,
  },
  tdModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
  },
  tdModalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tdModalHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  tdModalEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    letterSpacing: 0.7,
  },
  tdModalTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    lineHeight: 23,
  },
  tdModalSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: 1,
  },
  tdModalBody: {
    ...STAFF_CONTENT,
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  tdModalCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  tdModalFooter: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  inlineZoomOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
    backgroundColor: 'rgba(6, 14, 18, 0.96)',
  },
  inlineZoomTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  inlineZoomTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
  inlineZoomClose: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineZoomImg: {
    flex: 1,
    width: '100%',
  },

  quoteStickyFrame: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 20,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  quoteStickyCard: {
    width: '100%',
    maxWidth: 720 - SPACING.lg * 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 8,
  },
  quoteStickySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  quoteStickyInfo: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  quoteStickyEyebrow: {
    fontFamily: FONTS.semibold,
    fontSize: 11.5,
  },
  quoteStickyTotal: {
    fontFamily: FONTS.extraBold,
    fontSize: 16.5,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  quoteStickyAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  quoteStickyAlertText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  quoteStickyBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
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
    borderRadius: RADIUS.md,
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
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 46,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.text,
  },
  photoRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    minHeight: MOTION.touchMinSize,
    backgroundColor: COLORS.seaGlassSoft,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.peacockDark,
    fontSize: 12.5,
  },
  photoBtnOutline: {
    flex: 1,
    minHeight: MOTION.touchMinSize,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnOutlineText: {
    fontFamily: FONTS.bold,
    color: COLORS.ink3,
    fontSize: 12.5,
  },

  licensePreviewWrap: {
    marginTop: 10,
    position: 'relative',
    borderRadius: RADIUS.md,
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
    borderRadius: RADIUS.xs,
  },
  licenseOverlayText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },

  quoteModelChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },

  variantSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  quoteCarThumb: {
    width: 72,
    height: 44,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  variantSelectText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    color: COLORS.text,
  },
  variantSelectSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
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
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },

  quoteSummary: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryLabel: { fontFamily: FONTS.medium, fontSize: 12.5, color: COLORS.muted },
  summaryVal: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    color: COLORS.text,
  },
  summaryTotalRow: {
    marginTop: 8,
    paddingTop: 10,
    marginBottom: 0,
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
    fontSize: 19,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: 12,
  },
  inlineTestDriveCar: {
    marginTop: SPACING.xs,
    padding: SPACING.md,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  inlineTestDriveTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  inlineTestDriveThumb: {
    width: 68,
    height: 48,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    backgroundColor: COLORS.surface,
  },
  inlineTestDriveCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  inlineTestDriveEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 0.4,
  },
  inlineTestDriveModel: {
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
  inlineTestDriveSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  inlineVinShortcut: {
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineVinShortcutText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  moneyInputBox: {
    fontVariant: ['tabular-nums'],
  },
  inputBoxLocked: {
    opacity: 0.6,
  },
  inputBoxError: {
    borderColor: COLORS.error,
    borderWidth: 1.5,
  },
  editQuoteBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  editQuoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  editQuoteTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
  },
  editQuoteSub: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    marginTop: 2,
  },
});
