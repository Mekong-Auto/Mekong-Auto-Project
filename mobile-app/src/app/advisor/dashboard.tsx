// src/app/advisor/dashboard.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Modal,
  RefreshControl,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { Redirect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions, type BarcodeSettings } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

import type { CustomerVehicle } from '../../types/database';
import { identitySession, USE_IDENTITY_WORKSHOP } from '../../services/axiosClient';
import { biometricAuth } from '../../services/biometricAuth';
import {
  clearRecentAdvisorVins,
  formatShortVehicleModel,
  listRecentAdvisorVins,
  recordRecentAdvisorVin,
  type RecentAdvisorVin,
} from '../../services/advisorRecentVins';
import { WORKSHOP_SAMPLE_VINS, workshopService } from '../../services/workshopService';
import {
  clearAdvisorIntakeDraft,
  hasMeaningfulDraftContent,
  readAdvisorIntakeDraft,
  saveAdvisorIntakeDraft,
} from '../../services/advisorIntakeDraft';
import {
  ExistingAppointmentCard,
  isWorkshopId,
  isWorkshopVin,
  newIntakeCardNumber,
  type IntakeRecall,
  type IntakeUploadProgress,
  type WorkshopIntakeAppointment,
  type WorkshopJobCard,
  type WorkshopReceptionSummary,
  type WorkshopVehicleDraft,
  type WorkshopVehicleLifecycle,
  type WorkshopVehicleServiceHistoryItem,
  type WorkshopWarrantyPolicy,
  USE_WORKSHOP_APPOINTMENT_INTAKE,
  USE_WORKSHOP_INTAKE_API,
  WorkshopHttpError,
  workshopIntakeService,
} from '../../services/workshopIntakeService';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING, STAFF_CONTENT, type RoleThemePalette } from '../../theme/tokens';
import { RoleThemeProvider, useRoleTheme, useThemedColors, useThemedStyles, type ThemedColors } from '../../theme/RoleThemeContext';
import { useLuxuryModal } from '../../components/LuxuryModal';
import { useRefresh } from '../../hooks/useRefresh';
import { useAppForeground } from '../../hooks/useAppForeground';
import { ImageViewer } from '../../components/ImageViewer';
import { StaffHeader, StaffOverview, useCanopyScrollSlack } from '../../components/StaffShell';
import { StaffSecuritySettingsModal } from '../../components/StaffSecuritySettingsModal';
import {
  AutomotiveBackdrop,
  AnimatedDockTabs,
  FloatingDock,
  LicensePlateBadge,
  SlidingSegmentControl,
  useCollapsibleDockScroll,
  useDockBottomInset,
} from '../../components/AutomotiveSurface';
import { VehicleThumbnail } from '../../components/VehicleThumbnail';
import { WorkshopVehicleForm } from '../../components/WorkshopVehicleForm';
import { PaginationBar } from '../../components/PaginationBar';
import { WorkshopQuotationsScreen } from '../../components/WorkshopQuotationsScreen';
import { WorkshopRecallCarousel, WorkshopRecallModal } from '../../components/WorkshopRecallPanel';
import { WorkshopReceptionModal } from '../../components/WorkshopReceptionModal';
import { TodaySummaryBar } from '../../components/TodaySummaryBar';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { DirectionalTabStage, MotionPressable, StaggeredEntrance } from '../../components/MotionPrimitives';
import { WorkshopCustomerPicker } from '../../components/WorkshopCustomerPicker';
import { CarWalkaroundDiagram, type CarWalkaroundZone } from '../../components/CarWalkaroundDiagram';
import { useToast } from '../../components/LiquidToast';
import { RoleSkeletonCard } from '../../components/RoleSkeletonCard';
import { copyOrShareStaffText, staffInitials } from '../../utils/staffQuickActions';
import { WorkshopVehicleLifecycleCard } from '../../components/WorkshopVehicleLifecycleCard';
import { hapticSelection } from '../../utils/haptics';
import { detectVehicleBodyType, getBodyTypeLabelVi } from '../../utils/vehicleImage';

import {
  appointmentStatusLabel,
  cardStatusLabel,
  describeAssignment,
  FUEL_LEVELS,
  fuelLabel,
  isOpenJobCardStatus,
  punctualityLabel,
  receptionStatusLabel,
  serviceTypeLabel,
  taskApprovalLabel,
  taskStatusLabel,
} from '../../utils/workshopDisplay';

type ExtendedVehicle = CustomerVehicle & {
  color?: string;
  image_url?: string | null;
  imageUrl?: string | null;
};

const ADVISOR_TAB_ORDER = ['LOOKUP', 'INTAKE', 'SAVED'] as const;
const MILESTONES = [5000, 10000, 20000, 40000];
const webVinScanner: BarcodeSettings = { barcodeTypes: ['qr'] };

const BODY_ZONES: readonly CarWalkaroundZone[] = [
  { id: 'FRONT', label: 'Cản trước', icon: 'car-outline' },
  { id: 'REAR', label: 'Cản sau', icon: 'car-sport-outline' },
  { id: 'LEFT', label: 'Sườn trái', icon: 'swap-horizontal-outline' },
  { id: 'RIGHT', label: 'Sườn phải', icon: 'swap-horizontal-outline' },
  { id: 'WHEEL', label: 'Mâm & Lốp', icon: 'disc-outline' },
];

const QUICK_SYMPTOM_CHIPS = [
  'Bảo dưỡng định kỳ',
  'Kiểm tra phanh/lốp',
  'Điều hòa yếu',
  'Tiếng kêu gầm',
  'Đèn báo lỗi',
  'Rửa xe & hút bụi',
] as const;

const appointmentTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
});

const SAVED_CARDS_PER_PAGE = 8;
const savedCardDateFmt = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function formatSavedCardTime(value?: string | null): string | null {
  if (!value) return null;
  const ts = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}+07:00`);
  return Number.isFinite(ts) ? savedCardDateFmt.format(ts) : null;
}

function formatIsoDateVi(value?: string | null): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return value;
}

function savedCardStatusColor(status: string, c: ThemedColors = COLORS): string {
  const upper = status.toUpperCase();
  if (
    upper === 'COMPLETED' ||
    upper === 'CLOSED' ||
    upper === 'QC_PASSED' ||
    upper === 'INSPECTION_COMPLETED'
  ) {
    return c.successStrong;
  }
  if (upper === 'CANCELLED' || upper === 'REJECTED') {
    return c.error;
  }
  if (
    upper === 'QUOTED' ||
    upper === 'WAITING_PARTS' ||
    upper === 'QC_PENDING' ||
    upper === 'PAYMENT_PENDING'
  ) {
    return c.warning;
  }
  return c.peacockDark;
}

function receptionStatusColor(status: string, c: ThemedColors = COLORS): string {
  const upper = status.toUpperCase();
  if (upper === 'RECEIVED' || upper === 'CONVERTED') return c.successStrong;
  if (upper === 'CANCELLED') return c.error;
  if (upper === 'WAITING' || upper === 'CHECKING') return c.warning;
  return c.peacockDark;
}

export default function ServiceAdvisorIntakeScreen() {
  return (
    <RoleThemeProvider role="SERVICE_ADVISOR">
      <ServiceAdvisorWorkScreen />
    </RoleThemeProvider>
  );
}

function ServiceAdvisorWorkScreen() {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const { showToast } = useToast();
  const [permission, requestPermission] = useCameraPermissions();

  const [vinInput, setVinInput] = useState(USE_WORKSHOP_INTAKE_API ? '' : WORKSHOP_SAMPLE_VINS.recall);
  const [isScanning, setIsScanning] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [advisorTab, setAdvisorTab] = useState<'LOOKUP' | 'INTAKE' | 'SAVED'>('LOOKUP');
  const [recentVins, setRecentVins] = useState<RecentAdvisorVin[]>(() => listRecentAdvisorVins());
  const [vinSearchExpanded, setVinSearchExpanded] = useState(true);
  const [lookupSubTab, setLookupSubTab] = useState<'PROFILE' | 'HISTORY'>('PROFILE');
  const [intakeMode, setIntakeMode] = useState<'RECEPTION' | 'DIRECT_JOB_CARD'>('RECEPTION');
  const [savedCardsPage, setSavedCardsPage] = useState(1);
  const dockBottomInset = useDockBottomInset();
  const scrollRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const scrollY = useSharedValue(0);
  const canopyHeight = useSharedValue(216);
  const { dockHidden, dockSlackBridge, onScroll, resetDock } = useCollapsibleDockScroll(scrollY);
  const {
    spacerHeight,
    onScrollViewLayout,
    onContentSizeChange,
    onCanopyHeightMeasured,
  } = useCanopyScrollSlack(canopyHeight, dockSlackBridge);
  const [vehicle, setVehicle] = useState<ExtendedVehicle | null>(null);
  const [missingVin, setMissingVin] = useState<string | null>(null);
  const [creatingVehicle, setCreatingVehicle] = useState(false);
  const [recallAlerts, setRecallAlerts] = useState<IntakeRecall[]>([]);
  const [recallError, setRecallError] = useState(false);

  const [intakeOdometer, setIntakeOdometer] = useState('');
  const [selectedMilestone, setSelectedMilestone] = useState<number>(10000);
  const [fuelLevel, setFuelLevel] = useState('1/2');
  const [selectedZones, setSelectedZones] = useState<string[]>(['Cản trước']);
  const [initialSymptoms, setInitialSymptoms] = useState('');
  const [photos, setPhotos] = useState<{ asset: ImagePicker.ImagePickerAsset; zone: string }[]>([]);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [selectedCustomerMeta, setSelectedCustomerMeta] = useState<{
    fullName?: string | null;
    phone?: string | null;
  }>({});
  const [appointments, setAppointments] = useState<WorkshopIntakeAppointment[]>([]);
  const [appointmentId, setAppointmentId] = useState<string>();
  const [appointmentsError, setAppointmentsError] = useState(false);
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState<string | null>(null);
  const [receptions, setReceptions] = useState<WorkshopReceptionSummary[]>([]);
  const [creatingFromReceptionId, setCreatingFromReceptionId] = useState<string | null>(null);
  const [openingReceptionId, setOpeningReceptionId] = useState<string | null>(null);
  const [creatingWalkIn, setCreatingWalkIn] = useState(false);
  const [checkingInAppointmentId, setCheckingInAppointmentId] = useState<string | null>(null);
  const [savedCards, setSavedCards] = useState<WorkshopJobCard[]>([]);
  const [savedCardsError, setSavedCardsError] = useState(false);
  const [warrantyPolicy, setWarrantyPolicy] = useState<WorkshopWarrantyPolicy | null>(null);
  const [vehicleServiceHistory, setVehicleServiceHistory] = useState<WorkshopVehicleServiceHistoryItem[]>([]);
  const [showAllServiceHistory, setShowAllServiceHistory] = useState(false);
  const [vehicleLifecycle, setVehicleLifecycle] = useState<WorkshopVehicleLifecycle | null>(null);
  const [vehicleLifecycleError, setVehicleLifecycleError] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [biometricActive, setBiometricActive] = useState(false);

  useEffect(() => {
    if (!USE_IDENTITY_WORKSHOP) return;
    let active = true;
    void biometricAuth.isEnrolledForRole('SERVICE_ADVISOR').then((enrolled) => {
      if (active) setBiometricActive(enrolled);
    });
    return () => {
      active = false;
    };
  }, []);
  const [uploadProgress, setUploadProgress] = useState<IntakeUploadProgress | null>(null);
  const [intakeComplete, setIntakeComplete] = useState(false);
  const [restoredDraftLabel, setRestoredDraftLabel] = useState<string | null>(null);
  const [openingCardId, setOpeningCardId] = useState<string | null>(null);
  const [quotationCard, setQuotationCard] = useState<WorkshopJobCard | null>(null);
  const [recallModalIndex, setRecallModalIndex] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{ images: string[]; index: number; title: string } | null>(null);
  const lookupLock = useRef(false);
  const scannerActive = useRef(false);
  const pendingScannedVinRef = useRef<string | null>(null);
  const scannerDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitLock = useRef(false);
  const pickerLock = useRef(false);
  const draftCardNumber = useRef<string | null>(null);
  const formLocked = submitting || uploadProgress !== null;
  const selectedAppointment = appointments.find((item) => item.id === appointmentId);
  const intakeCustomerId = selectedAppointment?.customerId ?? customerId;

  const currentFuelPercent =
    FUEL_LEVELS.find((f) => f.label === fuelLevel)?.percent ?? 50;

  const activeZoneLabel =
    selectedZones.length > 0 ? selectedZones[selectedZones.length - 1] : 'Thân vỏ';

  const handleToggleZone = (zoneLabel: string) => {
    hapticSelection();
    setSelectedZones((prev) =>
      prev.includes(zoneLabel)
        ? prev.filter((z) => z !== zoneLabel)
        : [...prev, zoneLabel]
    );
  };

  useEffect(() => {
    resetDock();
  }, [advisorTab, savedCardsPage, resetDock]);

  const switchAdvisorTab = (next: 'LOOKUP' | 'INTAKE' | 'SAVED') => {
    hapticSelection();
    scrollY.set(0);
    resetDock();
    setAdvisorTab(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const handleCallCustomer = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => {
      showModal({
        type: 'error',
        title: 'Không thể mở trình gọi điện',
        message: `Số điện thoại khách hàng: ${phone}`,
      });
    });
  };

  const handleSmsCustomer = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`sms:${phone}`).catch(() => {
      showModal({
        type: 'error',
        title: 'Không thể mở trình nhắn tin',
        message: `Số điện thoại khách hàng: ${phone}`,
      });
    });
  };

  const handleLookupVin = useCallback(
    async (vinToSearch?: string, createdVehicle?: CustomerVehicle) => {
      if (lookupLock.current || submitLock.current || pickerLock.current || uploadProgress) return;
      const targetVin = (vinToSearch ?? vinInput).trim().toUpperCase();
      if (USE_WORKSHOP_INTAKE_API ? !isWorkshopVin(targetVin) : targetVin.length !== 17) {
        showModal({
          type: 'error',
          title: 'Mã VIN chưa hợp lệ',
          message: USE_WORKSHOP_INTAKE_API
            ? 'Nhập hoặc quét VIN 17 ký tự. VIN Workshop không chứa I, O hoặc Q.'
            : 'Nhập đủ 17 ký tự hoặc chọn VIN mẫu trên màn hình.',
        });
        return;
      }

      lookupLock.current = true;
      setLoading(true);
      setMissingVin((current) => current === targetVin ? current : null);
      setRecallError(false);
      setSavedCardsError(false);
      try {
        const intakeApi = USE_WORKSHOP_INTAKE_API ? workshopIntakeService : workshopService;
        const vehicleData = createdVehicle ?? await intakeApi.getVehicleByVin(targetVin, true);
        const changedVehicle = vehicle?.vin !== vehicleData.vin;
        setMissingVin(null);
        setVehicle(vehicleData);
        setVinSearchExpanded(false);
        setRecentVins(
          recordRecentAdvisorVin({
            vin: vehicleData.vin,
            licensePlate: vehicleData.license_plate,
            model: vehicleData.model,
          }),
        );
        if (changedVehicle) {
          setLookupSubTab('PROFILE');
          draftCardNumber.current = null;
          setRecallAlerts([]);
          const initialOdometer = USE_WORKSHOP_INTAKE_API
            ? String(vehicleData.current_mileage)
            : String(vehicleData.current_mileage + 150);
          setIntakeOdometer(initialOdometer);
          setInitialSymptoms('Bảo dưỡng định kỳ theo mốc km, kiểm tra tổng quát.');
          setPhotos([]);
          setFuelLevel('1/2');
          const suggestedMilestone =
            MILESTONES.find((km) => km >= vehicleData.current_mileage) ?? MILESTONES[MILESTONES.length - 1];
          const savedDraft = readAdvisorIntakeDraft(vehicleData.vin);
          if (savedDraft && hasMeaningfulDraftContent(savedDraft, vehicleData.current_mileage)) {
            setIntakeOdometer(savedDraft.intakeOdometer || String(vehicleData.current_mileage));
            setSelectedMilestone(savedDraft.selectedMilestone || suggestedMilestone);
            setFuelLevel(savedDraft.fuelLevel || '1/2');
            setSelectedZones(savedDraft.selectedZones.length ? savedDraft.selectedZones : ['Cản trước']);
            setInitialSymptoms(savedDraft.initialSymptoms);
            setPhotos(
              savedDraft.photos.map((photo) => ({
                zone: photo.zone,
                asset: {
                  uri: photo.uri,
                  fileName: photo.fileName ?? undefined,
                  mimeType: photo.mimeType,
                  width: 0,
                  height: 0,
                } as ImagePicker.ImagePickerAsset,
              })),
            );
            setCustomerId(savedDraft.customerId || vehicleData.customer_id || '');
            setSelectedCustomerMeta({
              fullName: savedDraft.customerName ?? vehicleData.customer_name ?? null,
              phone: savedDraft.customerPhone ?? vehicleData.customer_phone ?? null,
            });
            setIntakeMode('DIRECT_JOB_CARD');
            setRestoredDraftLabel(formatSavedCardTime(savedDraft.savedAt) ?? 'gần đây');
          } else {
            setSelectedMilestone(suggestedMilestone);
            setSelectedZones(['Cản trước']);
            setCustomerId(vehicleData.customer_id ?? '');
            setSelectedCustomerMeta({
              fullName: vehicleData.customer_name ?? null,
              phone: vehicleData.customer_phone ?? null,
            });
            setRestoredDraftLabel(null);
          }
          setAppointmentId(undefined);
          setAppointments([]);
          setReceptions([]);
          setSavedCards([]);
          setWarrantyPolicy(null);
          setVehicleServiceHistory([]);
          setShowAllServiceHistory(false);
          setVehicleLifecycle(null);
          setVehicleLifecycleError(false);
        }

        const [recalls, history, appointment, scheduled, receptionRows, warrantyRes, serviceHistoryRes, lifecycleRes] =
          await Promise.allSettled([
            intakeApi.checkRecallByVin(targetVin, true),
            USE_WORKSHOP_INTAKE_API ? workshopIntakeService.listJobCards(targetVin) : [],
            USE_WORKSHOP_INTAKE_API && !USE_WORKSHOP_APPOINTMENT_INTAKE
              ? workshopIntakeService.getAppointmentCustomerId(targetVin) : undefined,
            USE_WORKSHOP_APPOINTMENT_INTAKE ? workshopIntakeService.listIntakeAppointments(targetVin) : [],
            USE_WORKSHOP_INTAKE_API ? workshopIntakeService.listReceptionsByVin(targetVin) : [],
            USE_WORKSHOP_INTAKE_API
              ? workshopIntakeService.getWarrantyPolicy(targetVin)
              : workshopService.getWarrantyPolicy(targetVin, true),
            USE_WORKSHOP_INTAKE_API
              ? workshopIntakeService.getVehicleServiceHistory(targetVin)
              : workshopService.getVehicleServiceHistory(targetVin, true),
            USE_WORKSHOP_INTAKE_API
              ? workshopIntakeService.getVehicleLifecycle(targetVin)
              : workshopService.getVehicleLifecycle(targetVin, true),
          ]);
        if (recalls.status === 'fulfilled') {
          const data = recalls.value;
          const alerts = Array.isArray(data) ? data : data ? [data] : [];
          setRecallAlerts(alerts.filter((alert) => !alert.is_serviced));
          if (!USE_WORKSHOP_INTAKE_API && changedVehicle && alerts[0] && !alerts[0].is_serviced) {
            setInitialSymptoms(
              `[TRIỆU HỒI ${alerts[0].campaign_code}] ${alerts[0].title}. Kiểm tra bảo dưỡng định kỳ.`
            );
          }
        } else {
          setRecallAlerts([]);
          setRecallError(true);
        }
        const cards = history.status === 'fulfilled' ? history.value : [];
        setSavedCards(cards);
        setSavedCardsPage(1);
        setSavedCardsError(history.status === 'rejected');
        const eligibleAppointments = scheduled.status === 'fulfilled' ? scheduled.value : [];
        setAppointmentsError(scheduled.status === 'rejected');
        setAppointments(eligibleAppointments);
        setAppointmentId((current) => eligibleAppointments.some((item) => item.id === current) ? current : undefined);
        setReceptions(receptionRows.status === 'fulfilled' ? receptionRows.value : []);
        setWarrantyPolicy(warrantyRes.status === 'fulfilled' ? warrantyRes.value : null);
        setVehicleServiceHistory(serviceHistoryRes.status === 'fulfilled' ? serviceHistoryRes.value : []);
        setVehicleLifecycle(lifecycleRes.status === 'fulfilled' ? lifecycleRes.value : null);
        setVehicleLifecycleError(lifecycleRes.status === 'rejected');
        if (USE_WORKSHOP_INTAKE_API) {
          const candidates = new Set(cards.map((card) => card.customerId).filter(Boolean));
          if (appointment.status === 'fulfilled' && appointment.value) candidates.add(appointment.value);
          eligibleAppointments.forEach((item) => candidates.add(item.customerId));
          if (candidates.size === 1) {
            const candidate = [...candidates][0] ?? '';
            setCustomerId((current) => current || candidate);
          }
        }
      } catch (err: unknown) {
        setVehicle(null);
        setVinSearchExpanded(true);
        setRecallAlerts([]);
        setSavedCards([]);
        setWarrantyPolicy(null);
        setVehicleServiceHistory([]);
        setVehicleLifecycle(null);
        setVehicleLifecycleError(false);
        if (USE_WORKSHOP_INTAKE_API && err instanceof WorkshopHttpError && err.status === 404) {
          setMissingVin(targetVin);
          return;
        }
        setMissingVin(null);
        const errorMessage =
          err instanceof Error
            ? err.message
            : 'Lỗi khi tra cứu hồ sơ VIN trong hệ thống.';
        showModal({
          type: 'error',
          title: 'Tra cứu VIN thất bại',
          message: errorMessage,
        });
      } finally {
        lookupLock.current = false;
        setLoading(false);
      }
    },
    [vinInput, vehicle, uploadProgress, showModal]
  );

  const handleCreateVehicle = async (draft: WorkshopVehicleDraft) => {
    if (lookupLock.current || submitLock.current || pickerLock.current) return;
    lookupLock.current = true;
    setCreatingVehicle(true);
    let created: CustomerVehicle;
    try {
      created = await workshopIntakeService.createVehicle(draft);
    } finally {
      lookupLock.current = false;
      setCreatingVehicle(false);
    }
    setVinInput(created.vin);
    await handleLookupVin(created.vin, created);
  };

  const { refreshing, onRefresh } = useRefresh(async () => {
    if (vinInput.trim().length === 17) {
      await handleLookupVin(vinInput);
    }
  });

  useAppForeground(() => {
    if (!vehicle || loading || submitting || isScanning || pickingPhoto || creatingVehicle) return;
    void handleLookupVin(vehicle.vin);
  }, 25_000);

  const handleOpenScanner = async () => {
    if (scannerActive.current) return;
    scannerActive.current = true;
    try {
      if (!permission?.granted && !(await requestPermission()).granted) {
        scannerActive.current = false;
        showModal({
          type: 'error',
          title: 'Cần cấp quyền Camera',
          message: 'Vui lòng cấp quyền Camera để quét mã vạch số VIN trên khung xe.',
        });
        return;
      }
      setIsScanning(true);
    } catch {
      scannerActive.current = false;
      showModal({
        type: 'error',
        title: 'Không mở được Camera',
        message: 'Kiểm tra quyền Camera hoặc nhập số VIN để tiếp tục.',
      });
    }
  };

  const closeScanner = () => {
    scannerActive.current = false;
    setTorchEnabled(false);
    setIsScanning(false);
  };

  const flushPendingScannedVin = () => {
    if (scannerDismissTimerRef.current) {
      clearTimeout(scannerDismissTimerRef.current);
      scannerDismissTimerRef.current = null;
    }
    const vin = pendingScannedVinRef.current;
    if (!vin) return;
    pendingScannedVinRef.current = null;
    void handleLookupVin(vin);
  };

  useEffect(() => () => {
    if (scannerDismissTimerRef.current) clearTimeout(scannerDismissTimerRef.current);
  }, []);

  const handlePickPhoto = async (camera: boolean) => {
    if (submitLock.current || lookupLock.current || pickerLock.current || intakeComplete) return;
    pickerLock.current = true;
    setPickingPhoto(true);
    const quality = USE_WORKSHOP_INTAKE_API ? 0.5 : 0.7;
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        showModal({
          type: 'error',
          title: 'Cần cấp quyền Camera',
          message: 'Vui lòng cấp quyền Camera để chụp ảnh hiện trạng thân vỏ xe.',
        });
        return;
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ quality, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality,
            allowsMultipleSelection: true,
          });
      if (!result.canceled) {
        const selected = result.assets.map((asset) => ({ asset, zone: activeZoneLabel }));
        setPhotos((current) => [...current, ...selected]);
      }
    } catch {
      showModal({
        type: 'error',
        title: 'Không lấy được ảnh hiện trạng',
        message: 'Kiểm tra quyền truy cập ảnh hoặc thử chọn ảnh khác.',
      });
    } finally {
      pickerLock.current = false;
      setPickingPhoto(false);
    }
  };

  const handleRemoveImage = (index: number) => {
    if (submitLock.current || intakeComplete || index < (uploadProgress?.nextPhoto ?? 0)) return;
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleOpenImageViewer = (index: number) => {
    setViewer({
      images: photos.map(({ asset }) => asset.uri),
      index,
      title: `Ảnh hiện trạng xe ${vehicle?.license_plate ?? ''}`,
    });
  };

  useEffect(() => {
    if (!vehicle || intakeComplete || uploadProgress) return;
    const timer = setTimeout(() => {
      const serializablePhotos = photos
        .filter((item) => typeof item.asset.uri === 'string' && item.asset.uri.length > 0 && !item.asset.file)
        .map((item) => ({
          uri: item.asset.uri,
          fileName: item.asset.fileName ?? null,
          mimeType: item.asset.mimeType,
          zone: item.zone,
        }));
      const draftPayload = {
        vin: vehicle.vin,
        intakeOdometer,
        selectedMilestone,
        fuelLevel,
        selectedZones,
        initialSymptoms,
        customerId,
        customerName: selectedCustomerMeta.fullName ?? vehicle.customer_name ?? null,
        customerPhone: selectedCustomerMeta.phone ?? vehicle.customer_phone ?? null,
        photos: serializablePhotos,
        savedAt: new Date().toISOString(),
      };
      if (hasMeaningfulDraftContent(draftPayload, vehicle.current_mileage)) {
        saveAdvisorIntakeDraft(draftPayload);
      } else {
        clearAdvisorIntakeDraft(vehicle.vin);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [
    vehicle,
    intakeComplete,
    uploadProgress,
    intakeOdometer,
    selectedMilestone,
    fuelLevel,
    selectedZones,
    initialSymptoms,
    photos,
    customerId,
    selectedCustomerMeta,
  ]);

  const resetIntake = () => {
    if (vehicle) clearAdvisorIntakeDraft(vehicle.vin);
    draftCardNumber.current = null;
    setVehicle(null);
    setVinSearchExpanded(true);
    setLookupSubTab('PROFILE');
    setSelectedCustomerMeta({});
    setIntakeMode('RECEPTION');
    setRestoredDraftLabel(null);
    setRecallAlerts([]);
    setRecallError(false);
    setPhotos([]);
    setInitialSymptoms('');
    setSavedCards([]);
    setAppointments([]);
    setAppointmentId(undefined);
    setAppointmentsError(false);
    setReceptions([]);
    setUploadProgress(null);
    setIntakeComplete(false);
    if (USE_WORKSHOP_INTAKE_API) setVinInput('');
  };

  const handleAdvanceAppointment = async (item: WorkshopIntakeAppointment) => {
    if (updatingAppointmentId || formLocked || loading) return;
    setUpdatingAppointmentId(item.id);
    try {
      const updated = item.status === 'PENDING_CONFIRMATION'
        ? await workshopIntakeService.confirmAppointment(item.id)
        : await workshopIntakeService.markAppointmentArrived(item.id);
      setAppointments((current) =>
        current.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)),
      );
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Chưa cập nhật được lịch hẹn',
        message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
      });
    } finally {
      setUpdatingAppointmentId(null);
    }
  };

  const handleCreateCardFromReception = async (reception: WorkshopReceptionSummary) => {
    if (creatingFromReceptionId || submitting || loading) return;
    setCreatingFromReceptionId(reception.id);
    try {
      const created = await workshopIntakeService.createJobCardFromReception(reception.id);
      setSavedCards((cards) => [created, ...cards.filter((item) => item.id !== created.id)]);
      await openSavedCard(created.id, `Đã chuyển giao từ phiếu tiếp nhận ${reception.receptionNumber}.`);
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Chưa lập được Lệnh sửa chữa',
        message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
      });
    } finally {
      setCreatingFromReceptionId(null);
    }
  };

  const upsertReceptionSummary = useCallback((detail: {
    id: string;
    receptionCode: string;
    receptionType: string;
    status: string;
    vin: string;
    appointmentId?: string | null;
    items?: unknown[] | null;
    receivedAt?: string | null;
  }) => {
    const summary: WorkshopReceptionSummary = {
      id: detail.id,
      receptionNumber: detail.receptionCode,
      type: detail.receptionType,
      status: detail.status,
      vin: detail.vin,
      appointmentId: detail.appointmentId,
      itemCount: detail.items?.length ?? 0,
      receivedAt: detail.receivedAt,
    };
    setReceptions((current) => [summary, ...current.filter((item) => item.id !== summary.id)]);
  }, []);

  const handleCheckInAppointmentToReception = async (item: WorkshopIntakeAppointment) => {
    if (checkingInAppointmentId || formLocked || loading) return;
    setCheckingInAppointmentId(item.id);
    try {
      const note = item.status === 'PENDING_CONFIRMATION'
        ? 'Check-in trực tiếp tại quầy tiếp nhận dịch vụ'
        : undefined;
      const created = await workshopIntakeService.checkInAppointmentToReception(item.id, note);
      upsertReceptionSummary(created);
      setAppointments((current) =>
        current.map((row) => (row.id === item.id ? { ...row, status: 'ARRIVED' } : row)),
      );
      setOpeningReceptionId(created.id);
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Chưa check-in được lịch hẹn',
        message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
      });
    } finally {
      setCheckingInAppointmentId(null);
    }
  };

  const handleCreateWalkInReception = async () => {
    if (!vehicle || creatingWalkIn || formLocked || loading) return;
    if (!isWorkshopId(intakeCustomerId)) {
      showModal({
        type: 'error',
        title: 'Chưa chọn khách hàng',
        message: 'Vui lòng chọn hoặc nhập đúng mã hồ sơ khách hàng trước khi lập phiếu tiếp nhận vãng lai.',
      });
      return;
    }
    setCreatingWalkIn(true);
    try {
      const created = await workshopIntakeService.createWalkInReception({
        customerId: intakeCustomerId,
        vin: vehicle.vin,
        licensePlate: vehicle.license_plate,
        customerName: vehicle.customer_name,
        customerPhone: vehicle.customer_phone,
        brand: vehicle.brand,
        model: vehicle.model,
        productionYear: vehicle.production_year,
        currentMileage: vehicle.current_mileage,
        initialItemName: initialSymptoms.trim() || `Bảo dưỡng định kỳ mốc ${selectedMilestone.toLocaleString('vi-VN')} km`,
      });
      upsertReceptionSummary(created);
      setOpeningReceptionId(created.id);
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Chưa tạo được phiếu tiếp nhận',
        message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
      });
    } finally {
      setCreatingWalkIn(false);
    }
  };

  const openSavedCard = async (id: string, notice?: string) => {
    if (openingCardId) return;
    setOpeningCardId(id);
    try {
      const [card, tasks] = await Promise.all([
        workshopIntakeService.getJobCard(id),
        workshopIntakeService.getJobCardTasks(id).catch(() => null),
      ]);
      const images = card.intakePhotos ?? [];
      const taskRows = tasks?.map((task) => {
        const technician = task.technicianName?.trim() || (task.technicianId ? 'Đã giao KTV' : 'Chưa giao KTV');
        const bay = task.bayNumber?.trim() || (task.bayId != null ? `Khoang #${task.bayId}` : 'Chưa có khoang');
        const approval = task.approvalStatus && task.approvalStatus !== 'NOT_REQUIRED'
          ? ` · ${taskApprovalLabel(task.approvalStatus)}` : '';
        return { label: task.taskName, value: `${taskStatusLabel(task.status)}${approval} · ${technician} · ${bay}` };
      }) ?? [];
      showModal({
        type: 'success',
        title: 'Phiếu tiếp nhận đã lưu',
        message: [notice, describeAssignment(tasks)].filter(Boolean).join('\n'),
        receipt: {
          code: card.jobCardNumber,
          badgeText: cardStatusLabel(card.status),
          timestamp: card.createdAt && Number.isFinite(Date.parse(card.createdAt))
            ? new Date(card.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
            : undefined,
          primaryLabel: 'Số khung (VIN)',
          primaryValue: card.vin,
          rows: [
            { label: 'ODO lúc tiếp nhận', value: card.intakeOdometer == null ? '—' : `${card.intakeOdometer.toLocaleString('vi-VN')} km` },
            { label: 'Nhiên liệu', value: fuelLabel(card.fuelLevel) },
            { label: 'Ghi chú tiếp nhận', value: card.initialSymptoms || '—' },
            { label: 'Ảnh trên Workshop', value: String(images.length) },
            ...taskRows,
          ],
        },
        actions: [
          { label: 'Đóng', variant: 'secondary' },
          ...(images.length ? [{
            label: 'Xem ảnh đã lưu',
            onPress: () => setViewer({ images, index: 0, title: card.jobCardNumber }),
          }] : []),
          { label: 'Xem báo giá dịch vụ', onPress: () => setQuotationCard(card) },
        ],
      });
    } catch (error) {
      showModal({
        type: 'error',
        title: 'Không mở được phiếu',
        message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
      });
    } finally {
      setOpeningCardId(null);
    }
  };

  const handleSubmitIntake = async () => {
    if (submitLock.current || lookupLock.current || pickerLock.current || intakeComplete) return;
    if (!vehicle || vinInput.trim().toUpperCase() !== vehicle.vin) {
      showModal({
        type: 'error',
        title: 'Thiếu thông tin phương tiện',
        message: 'Vui lòng tra cứu hoặc quét mã VIN trước khi lập Lệnh sửa chữa!',
      });
      return;
    }
    const odoNumber = Number(intakeOdometer);
    if (!/^\d+$/.test(intakeOdometer.trim()) || odoNumber > 2147483647 || odoNumber < vehicle.current_mileage) {
      showModal({
        type: 'error',
        title: 'Số ODO không hợp lệ',
        message: `Số km vào xưởng không thể nhỏ hơn ODO lịch sử của xe (${vehicle.current_mileage.toLocaleString('vi-VN')} km). Nhập số km nguyên từ ${vehicle.current_mileage.toLocaleString('vi-VN')} km trở lên.`,
      });
      return;
    }
    if (!initialSymptoms.trim()) {
      showModal({
        type: 'error',
        title: 'Thiếu yêu cầu khách hàng',
        message: 'Vui lòng nhập yêu cầu bảo dưỡng hoặc triệu chứng khách hàng mô tả!',
      });
      return;
    }

    if (USE_WORKSHOP_INTAKE_API && (!isWorkshopId(intakeCustomerId) || !photos.length)) {
      showModal({
        type: 'error',
        title: 'Thiếu dữ liệu tiếp nhận',
        message: 'Vui lòng chọn đúng khách hàng và đính kèm ít nhất một ảnh JPG, PNG hoặc WebP.',
      });
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    let savedProgress = uploadProgress;
    try {
      if (USE_WORKSHOP_INTAKE_API) {
        const card = await workshopIntakeService.saveReception({
          jobCardNumber: draftCardNumber.current ??= newIntakeCardNumber(),
          appointmentId: selectedAppointment?.id,
          appointmentStatus: selectedAppointment?.status,
          vin: vehicle.vin,
          customerId: intakeCustomerId,
          odometer: odoNumber,
          fuelLevel: FUEL_LEVELS.find((level) => level.label === fuelLevel)?.value ?? 'HALF',
          milestone: selectedMilestone,
          zones: [...new Set([...selectedZones, ...photos.map((photo) => photo.zone)])],
          symptoms: initialSymptoms.trim(),
        }, photos.map((photo) => photo.asset), uploadProgress, (progress) => {
          savedProgress = progress;
          setUploadProgress(progress);
          setSavedCards((cards) => [progress.card, ...cards.filter((item) => item.id !== progress.card.id)]);
        });
        clearAdvisorIntakeDraft(vehicle.vin);
        setRestoredDraftLabel(null);
        setIntakeComplete(true);
        await openSavedCard(card.id);
        return;
      }

      const zonePrefix = selectedZones.length ? `[Vị trí kiểm tra: ${selectedZones.join(', ')}] ` : '';
      const response = await workshopService.createReception({
        vin: vehicle.vin,
        customer_id: vehicle.customer_id,
        intake_odometer: odoNumber,
        mileage_at_intake: odoNumber,
        fuel_level: fuelLevel,
        intake_images: photos.map((photo) => photo.asset.uri),
        initial_symptoms: `${zonePrefix}${initialSymptoms}`,
        status: 'INTAKE',
      }, true);
      clearAdvisorIntakeDraft(vehicle.vin);
      setRestoredDraftLabel(null);

      showModal({
        type: 'success',
        title: 'Tiếp nhận thành công',
        message: 'Phiếu được tạo trong chế độ dữ liệu mẫu.',
        receipt: {
          code: response.job_card_number,
          badgeText: 'Phiếu mẫu',
          primaryLabel: 'Biển số & Chủ sở hữu',
          primaryValue: `${vehicle.license_plate} • ${vehicle.customer_name}`,
          rows: [
            { label: 'Số khung (VIN)', value: vehicle.vin },
            { label: 'Mẫu xe', value: vehicle.model },
            {
              label: 'Số ODO vào xưởng',
              value: `${odoNumber.toLocaleString('vi-VN')} km`,
            },
            {
              label: 'Bảo dưỡng / Nhiên liệu',
              value: `${selectedMilestone / 1000}k km • Bình ${fuelLevel}`,
            },
            {
              label: 'Vùng kiểm tra & Ảnh',
              value: `${selectedZones.length} vùng • ${photos.length} ảnh`,
              highlight: true,
            },
          ],
        },
        actions: [
          {
            label: 'Tiếp nhận xe mới',
            variant: 'primary',
            onPress: resetIntake,
          },
        ],
      });
    } catch (error) {
      if (error instanceof ExistingAppointmentCard) {
        setSavedCards((cards) => [error.card, ...cards.filter((item) => item.id !== error.card.id)]);
        setIntakeComplete(true);
        await openSavedCard(error.card.id, 'Lịch hẹn đã có phiếu. Ảnh vừa chọn chưa được gửi vào phiếu này.');
        return;
      }
      const message = error instanceof Error ? error.message : 'Vui lòng thử lại.';
      showModal({
        type: 'error',
        title: savedProgress ? 'Phiếu đã lưu, ảnh chưa gửi hết' : 'Chưa xác nhận được phiếu',
        message: savedProgress
          ? `${savedProgress.card.jobCardNumber} • ${message} Dùng nút Gửi lại ảnh để tiếp tục trên cùng phiếu.`
          : message,
      });
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const handleOpenRecallModal = (initialIndex = 0) => {
    if (!vehicle) {
      showModal({
        type: 'confirm',
        title: 'Chưa có xe được tra cứu',
        message: 'Hãy quét hoặc nhập số khung VIN 17 ký tự trước để kiểm tra chiến dịch triệu hồi hãng.',
        actions: advisorTab === 'LOOKUP'
          ? [{ label: 'Đã hiểu', variant: 'primary' }]
          : [
              { label: 'Đóng', variant: 'secondary' },
              { label: 'Về Tra VIN', variant: 'primary', onPress: () => switchAdvisorTab('LOOKUP') },
            ],
      });
      return;
    }

    if (recallError) {
      showModal({
        type: 'error',
        title: 'Chưa kiểm tra được triệu hồi',
        message: 'Không tải được dữ liệu triệu hồi từ Workshop. Hãy kéo xuống để đồng bộ lại VIN.',
        actions: [{ label: 'Đã hiểu', variant: 'primary' }],
      });
      return;
    }

    if (recallAlerts.length === 0) {
      showModal({
        type: 'success',
        title: 'Không có chiến dịch triệu hồi',
        message: `Xe ${vehicle.license_plate} (${vehicle.vin}) hiện không thuộc diện chiến dịch triệu hồi hãng nào.`,
        actions: [{ label: 'Đóng', variant: 'primary' }],
      });
      return;
    }

    setRecallModalIndex(initialIndex);
  };

  if (USE_WORKSHOP_INTAKE_API && !workshopIntakeService.hasSession()) {
    return <Redirect href={{ pathname: '/', params: { step: 'login' } }} />;
  }

  const hasProfile = !!vehicle && vehicle.vin === vinInput.trim().toUpperCase();
  const activeStep = !hasProfile ? 1 : intakeComplete || intakeOdometer.trim() ? 3 : 2;
  const trimmedOdo = intakeOdometer.trim();
  const parsedOdo = Number(trimmedOdo);
  const odoTooLow =
    !!vehicle &&
    trimmedOdo.length > 0 &&
    /^\d+$/.test(trimmedOdo) &&
    parsedOdo < vehicle.current_mileage;
  const odoInvalidFormat =
    trimmedOdo.length > 0 && (!/^\d+$/.test(trimmedOdo) || parsedOdo > 2147483647);

  const advisorProfile = USE_IDENTITY_WORKSHOP ? identitySession.profile('SERVICE_ADVISOR') : null;
  const advisorAvatarInitials = staffInitials(
    advisorProfile?.displayName ?? advisorProfile?.username ?? '',
    'CV',
  );
  const historyTotalCount =
    vehicleServiceHistory.length +
    (vehicleLifecycle?.totalEvents ?? vehicleLifecycle?.events.length ?? 0);
  const showCompactVinBar = Boolean(vehicle && !vinSearchExpanded && !missingVin);

  const advisorTitle =
    advisorTab === 'LOOKUP'
      ? 'Tra VIN & Hồ sơ xe'
      : advisorTab === 'INTAKE'
      ? 'Tiếp nhận dịch vụ'
      : 'Phiếu đã lưu';
  const advisorCompactSubtitle = `${vehicle ? vehicle.license_plate : 'Chờ tra VIN'} · ${recallAlerts.length} triệu hồi`;

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.safeArea}>
      <AutomotiveBackdrop scrollY={scrollY} refreshing={refreshing} />
      <StaffHeader
        onOpenSecurity={() => setSecurityModalOpen(true)}
        staffInitials={advisorAvatarInitials}
        online={USE_WORKSHOP_INTAKE_API}
        biometricActive={biometricActive}
        disabled={submitting || pickingPhoto || creatingVehicle}
        scrollY={scrollY}
        canopyHeight={canopyHeight}
        compactTitle={advisorTitle}
        compactSubtitle={advisorCompactSubtitle}
      />

      <Animated.ScrollView
        ref={scrollRef}
        onLayout={onScrollViewLayout}
        onContentSizeChange={onContentSizeChange}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: dockBottomInset }]}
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
            title="Đang đồng bộ dữ liệu hồ sơ VIN..."
            titleColor={theme.muted}
          />
        }
      >
        <StaffOverview
          title={advisorTitle}
          context="Cố vấn dịch vụ"
          status={USE_WORKSHOP_INTAKE_API ? undefined : 'Dữ liệu mẫu'}
          scrollY={scrollY}
          canopyHeight={canopyHeight}
          onHeightMeasured={onCanopyHeightMeasured}
        >
          <TodaySummaryBar
            metrics={[
              {
                id: 'vin-profile',
                label: 'Hồ sơ xe',
                value: vehicle ? '1' : '0',
                icon: 'car-outline',
                tone: vehicle ? 'brand' : 'neutral',
                active: advisorTab === 'LOOKUP',
                onPress: () => switchAdvisorTab('LOOKUP'),
              },
              {
                id: 'recall-count',
                label: 'Triệu hồi',
                value: recallAlerts.length,
                icon: 'warning-outline',
                tone: recallAlerts.length > 0 ? 'danger' : 'success',
                onPress: () => handleOpenRecallModal(0),
              },
              {
                id: 'saved-intake',
                label: 'Phiếu lưu',
                value: receptions.length + savedCards.length,
                icon: 'document-text-outline',
                tone: 'brand',
                active: advisorTab === 'SAVED',
                onPress: () => switchAdvisorTab('SAVED'),
              },
            ]}
          />
        </StaffOverview>
        {advisorTab !== 'SAVED' && (
          <View style={styles.stepperBar}>
            {['Tra VIN', 'Hồ sơ xe', 'Lập phiếu'].map((label, index) => {
              const step = index + 1;
              const done = hasProfile && (step < activeStep || intakeComplete);
              const active = step === activeStep;
              return (
                <React.Fragment key={label}>
                  {index > 0 && <View style={[styles.stepConnector, step <= activeStep && styles.stepConnectorActive]} />}
                  <View style={styles.stepItem} accessible accessibilityLabel={`Bước ${step}, ${label}${done ? ', đã xong' : active ? ', hiện tại' : ''}`}>
                    <View style={[styles.stepCircle, (active || done) && styles.stepCircleActive]}>
                      {done
                        ? <Ionicons name="checkmark" size={13} color={COLORS.white} />
                        : <Text style={[styles.stepNumber, active && styles.stepNumberActive]}>{step}</Text>}
                    </View>
                    <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{label}</Text>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        )}

        <DirectionalTabStage tabIndex={ADVISOR_TAB_ORDER.indexOf(advisorTab)}>

        {advisorTab === 'LOOKUP' && recentVins.length > 0 && (
          <View style={styles.recentVinSection}>
            <View style={styles.recentVinHeader}>
              <Text style={styles.recentVinTitle}>Xe vừa tra trong ca</Text>
              <Text style={styles.recentVinCount}>{recentVins.length} xe</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recentVinScroll}
            >
              {recentVins.map((item) => {
                const isActive = vehicle?.vin === item.vin;
                return (
                  <TouchableOpacity
                    key={item.vin}
                    activeOpacity={0.82}
                    disabled={formLocked || loading || pickingPhoto || creatingVehicle}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`Tra lại xe ${item.licensePlate || item.vin}`}
                    onPress={() => {
                      hapticSelection();
                      setVinInput(item.vin);
                      setMissingVin(null);
                      void handleLookupVin(item.vin);
                    }}
                    style={[
                      styles.recentVinChip,
                      isActive && styles.recentVinChipActive,
                    ]}
                  >
                    <View style={styles.recentVinChipTop}>
                      <View
                        style={[
                          styles.recentVinDot,
                          isActive && styles.recentVinDotActive,
                        ]}
                      />
                      <Text
                        style={[
                          styles.recentVinPlate,
                          isActive && styles.recentVinPlateActive,
                        ]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        {item.licensePlate || `…${item.vin.slice(-6)}`}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.recentVinModel,
                        isActive && styles.recentVinModelActive,
                      ]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      {formatShortVehicleModel(item.model)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {advisorTab === 'LOOKUP' && showCompactVinBar && vehicle ? (
          <View style={styles.compactVinBar}>
            <View style={styles.compactVinInfo}>
              <Text style={styles.compactVinEyebrow}>ĐANG XEM VIN</Text>
              <Text
                selectable
                style={styles.compactVinCode}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {vehicle.vin}
              </Text>
            </View>
            <View style={styles.compactVinActions}>
              <TouchableOpacity
                style={styles.compactVinChangeBtn}
                disabled={formLocked || loading || pickingPhoto || creatingVehicle}
                accessibilityRole="button"
                accessibilityLabel="Đổi số khung VIN"
                onPress={() => {
                  hapticSelection();
                  setVinSearchExpanded(true);
                }}
              >
                <Ionicons name="create-outline" size={15} color={COLORS.ink3} accessible={false} />
                <Text style={styles.compactVinChangeText}>Đổi</Text>
              </TouchableOpacity>
              <View style={styles.compactVinActionDivider} />
              <TouchableOpacity
                style={styles.compactVinScanBtn}
                disabled={formLocked || loading || pickingPhoto || creatingVehicle}
                accessibilityRole="button"
                accessibilityLabel="Quét số VIN mới"
                onPress={handleOpenScanner}
              >
                <Ionicons name="scan-outline" size={15} color={COLORS.peacockDark} accessible={false} />
                <Text style={styles.compactVinScanText}>Quét</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : advisorTab === 'LOOKUP' ? (
          <View style={[styles.heroCard, SHADOWS.card]}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardHeading}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Số khung VIN</Text>
            </View>
            <View style={styles.vinHeaderRight}>
              {vehicle && !missingVin && (
                <TouchableOpacity
                  style={styles.vinCollapsePill}
                  accessibilityRole="button"
                  accessibilityLabel="Thu gọn ô nhập VIN"
                  onPress={() => {
                    hapticSelection();
                    setVinSearchExpanded(false);
                  }}
                >
                  <Ionicons name="chevron-up" size={14} color={COLORS.peacockDark} accessible={false} />
                  <Text style={styles.vinCollapsePillText}>Thu gọn</Text>
                </TouchableOpacity>
              )}
              <View style={styles.vinCountBadge}>
                <Text style={styles.vinCountText}>{vinInput.length}/17</Text>
              </View>
            </View>
          </View>

          <View style={styles.vinRow}>
            <View style={styles.vinInputWrap}>
              <TextInput
                style={styles.vinInput}
                placeholder="Nhập 17 ký tự VIN"
                placeholderTextColor={COLORS.placeholder}
                value={vinInput}
                onChangeText={(value) => {
                  setVinInput(value);
                  setMissingVin(null);
                }}
                accessibilityLabel="Số VIN"
                autoCorrect={false}
                editable={!formLocked && !loading && !pickingPhoto && !creatingVehicle}
                autoCapitalize="characters"
                maxLength={17}
              />
            </View>
            <TouchableOpacity
              style={styles.scanBtn}
              onPress={handleOpenScanner}
              disabled={formLocked || loading || pickingPhoto || creatingVehicle}
              accessibilityRole="button"
              accessibilityLabel="Quét số VIN"
            >
              <Ionicons name="scan-outline" size={16} color={COLORS.peacockDark} />
              <Text style={styles.scanBtnText}>Quét</Text>
            </TouchableOpacity>
          </View>

          {!USE_WORKSHOP_INTAKE_API && (
            <>
              <Text style={styles.quickLabel}>VIN mẫu</Text>
              <View style={styles.quickVinRow}>
                <TouchableOpacity
                  style={[
                    styles.chip,
                    vinInput === WORKSHOP_SAMPLE_VINS.recall && styles.chipActiveWarn,
                  ]}
                  disabled={formLocked || loading || pickingPhoto}
                  onPress={() => {
                    setVinInput(WORKSHOP_SAMPLE_VINS.recall);
                    void handleLookupVin(WORKSHOP_SAMPLE_VINS.recall);
                  }}
                >
                  <Ionicons name="warning-outline" size={12} color={COLORS.warning} />
                  <Text style={styles.chipText}>Vios • 0001</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.chip,
                    vinInput === WORKSHOP_SAMPLE_VINS.standard && styles.chipActiveNormal,
                  ]}
                  disabled={formLocked || loading || pickingPhoto}
                  onPress={() => {
                    setVinInput(WORKSHOP_SAMPLE_VINS.standard);
                    void handleLookupVin(WORKSHOP_SAMPLE_VINS.standard);
                  }}
                >
                  <Ionicons name="shield-checkmark-outline" size={12} color={COLORS.success} />
                  <Text style={styles.chipText}>Fortuner • 0050</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          <MotionPressable
            haptic="medium"
            contentStyle={styles.lookupBtn}
            onPress={() => handleLookupVin()}
            disabled={formLocked || loading || pickingPhoto || creatingVehicle}
            accessibilityRole="button"
            accessibilityLabel="Tra cứu hồ sơ VIN"
            accessibilityState={{ busy: loading }}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="search" size={16} color={COLORS.white} accessible={false} />
                <Text style={styles.lookupBtnText}>Tra cứu hồ sơ VIN</Text>
              </>
            )}
          </MotionPressable>
        </View>
        ) : null}

        {advisorTab === 'LOOKUP' && missingVin && (
          <WorkshopVehicleForm
            key={missingVin}
            vin={missingVin}
            busy={loading || creatingVehicle}
            onCreate={handleCreateVehicle}
            onCancel={() => setMissingVin(null)}
          />
        )}

        {recallError && (
          <View style={styles.recallBanner} accessibilityLiveRegion="polite">
            <Text style={styles.recallDesc}>
              Chưa kiểm tra được triệu hồi. Hồ sơ VIN vẫn có thể sử dụng. Tra cứu lại để thử kiểm tra.
            </Text>
          </View>
        )}
        <WorkshopRecallCarousel
          alerts={recallAlerts}
          autoAttachedInDemo={!USE_WORKSHOP_INTAKE_API}
          onInspect={(index) => handleOpenRecallModal(index)}
          onStartIntake={
            advisorTab === 'LOOKUP' && vehicle && !intakeComplete
              ? () => switchAdvisorTab('INTAKE')
              : undefined
          }
        />

        {advisorTab === 'LOOKUP' && vehicle && (
          <StaggeredEntrance delay={40}>
            <SlidingSegmentControl
              options={[
                { key: 'PROFILE', label: 'Hồ sơ xe' },
                {
                  key: 'HISTORY',
                  label: 'Lịch sử & 360°',
                  count: historyTotalCount > 0 ? historyTotalCount : undefined,
                },
              ]}
              activeKey={lookupSubTab}
              onSelect={(next) => setLookupSubTab(next)}
              style={styles.lookupSubTabSegment}
            />

            {lookupSubTab === 'PROFILE' ? (
              <View style={[styles.dossierCard, SHADOWS.card]}>
                <View style={styles.dossierStage}>
                  <View style={styles.dossierTopBar}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Sao chép biển số ${vehicle.license_plate}`}
                      activeOpacity={0.82}
                      onPress={async () => {
                        const res = await copyOrShareStaffText(vehicle.license_plate, 'Biển số xe');
                        if (res.ok) {
                          showToast(
                            res.mode === 'copied'
                              ? `Đã sao chép biển số ${vehicle.license_plate}`
                              : `Đã mở chia sẻ biển số ${vehicle.license_plate}`,
                            'info',
                          );
                        }
                      }}
                    >
                      <LicensePlateBadge plate={vehicle.license_plate} />
                    </TouchableOpacity>
                    <Text style={styles.dossierSpecTagText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                      SX {vehicle.production_year} · {getBodyTypeLabelVi(detectVehicleBodyType(vehicle.model))}
                    </Text>
                  </View>

                  <Text style={styles.dossierModelTitle} accessibilityRole="header">
                    {vehicle.model}
                  </Text>

                  <View style={styles.dossierCarWrap}>
                    <VehicleThumbnail
                      imageUrl={vehicle.image_url ?? vehicle.imageUrl}
                      modelName={vehicle.model}
                      color={vehicle.color}
                      style={styles.dossierCarImg}
                    />
                    <View style={styles.dossierFloorLine} />
                  </View>
                </View>

                <View style={styles.dossierVinStrip}>
                  <View style={styles.dossierVinCopyCol}>
                    <Text style={styles.dossierVinLabel}>SỐ KHUNG (VIN)</Text>
                    <Text selectable style={styles.dossierVinValue} numberOfLines={1}>
                      {vehicle.vin}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.copyVinPill}
                    accessibilityRole="button"
                    accessibilityLabel={`Sao chép số khung ${vehicle.vin}`}
                    onPress={async () => {
                      const res = await copyOrShareStaffText(vehicle.vin, 'Số khung VIN');
                      if (res.ok) {
                        showToast(
                          res.mode === 'copied'
                            ? `Đã sao chép VIN: ${vehicle.vin}`
                            : `Đã mở chia sẻ VIN: ${vehicle.vin}`,
                          'info',
                        );
                      } else {
                        showToast(res.error, 'warning');
                      }
                    }}
                  >
                    <Ionicons name="copy-outline" size={14} color={COLORS.peacockDark} accessible={false} />
                    <Text style={styles.copyVinPillText}>Sao chép</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.dossierBody}>
                  <View style={styles.infoGrid}>
                    <View style={styles.infoItem}>
                      <Text style={styles.infoLabel}>Chủ sở hữu</Text>
                      <Text style={styles.infoValue}>{vehicle.customer_name ?? 'Chưa có tên trong hồ sơ VIN'}</Text>
                    </View>
                    <View style={styles.infoDivider} />
                    <View style={styles.infoItem}>
                      <Text style={styles.infoLabel}>ODO lịch sử</Text>
                      <Text style={[styles.infoValue, styles.tabularValue]}>
                        {vehicle.current_mileage.toLocaleString('vi-VN')} km
                      </Text>
                    </View>
                  </View>

                  {!!vehicle.customer_phone && (
                    <View style={styles.customerContactRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.infoLabel}>Liên hệ khách hàng</Text>
                        <Text selectable style={styles.phoneText}>{vehicle.customer_phone}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.quickActionCircle}
                        accessibilityRole="button"
                        accessibilityLabel="Gọi khách hàng"
                        onPress={() => handleCallCustomer(vehicle.customer_phone)}
                      >
                        <Ionicons name="call" size={15} color={COLORS.white} accessible={false} />
                        <Text style={styles.quickActionCircleText}>Gọi ngay</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.quickActionOutline}
                        accessibilityRole="button"
                        accessibilityLabel="Nhắn tin cho khách hàng"
                        onPress={() => handleSmsCustomer(vehicle.customer_phone)}
                      >
                        <Ionicons name="chatbubble-ellipses-outline" size={18} color={COLORS.peacockDark} accessible={false} />
                      </TouchableOpacity>
                    </View>
                  )}

                  {warrantyPolicy && (
                    <View style={styles.warrantyStrip}>
                      <View
                        style={[
                          styles.warrantyInset,
                          warrantyPolicy.eligible ? styles.warrantyInsetOk : styles.warrantyInsetMuted,
                        ]}
                      >
                        <View style={styles.warrantyHeaderRow}>
                          <Ionicons
                            name={warrantyPolicy.eligible ? 'shield-checkmark-outline' : 'shield-outline'}
                            size={16}
                            color={warrantyPolicy.eligible ? COLORS.successStrong : COLORS.warning}
                            accessible={false}
                          />
                          <Text
                            style={[
                              styles.warrantyTitle,
                              { color: warrantyPolicy.eligible ? COLORS.successStrong : COLORS.warning },
                            ]}
                          >
                            {warrantyPolicy.eligible ? 'Đủ điều kiện bảo hành hãng' : 'Không còn trong diện bảo hành'}
                          </Text>
                        </View>
                        <Text style={styles.warrantyMeta}>
                          {[
                            warrantyPolicy.endDate ? `Hạn đến ${formatIsoDateVi(warrantyPolicy.endDate)}` : null,
                            warrantyPolicy.kmRemaining != null
                              ? `Còn ${warrantyPolicy.kmRemaining.toLocaleString('vi-VN')} km`
                              : warrantyPolicy.kmLimit != null
                              ? `Giới hạn ${warrantyPolicy.kmLimit.toLocaleString('vi-VN')} km`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || warrantyPolicy.reason || 'Đã tra cứu chính sách bảo hành từ Workshop.'}
                        </Text>
                        {!!warrantyPolicy.reason && (warrantyPolicy.endDate || warrantyPolicy.kmRemaining != null) && (
                          <Text style={styles.warrantyReason}>{warrantyPolicy.reason}</Text>
                        )}
                      </View>
                    </View>
                  )}

                  {!intakeComplete && (
                    <MotionPressable
                      haptic="light"
                      contentStyle={styles.proceedIntakeBtn}
                      onPress={() => switchAdvisorTab('INTAKE')}
                      accessibilityLabel="Chuyển sang lập phiếu tiếp nhận"
                    >
                      <Text style={styles.proceedIntakeBtnText}>Tiếp tục lập phiếu tiếp nhận</Text>
                      <Ionicons name="arrow-forward" size={16} color={COLORS.white} accessible={false} />
                    </MotionPressable>
                  )}
                </View>
              </View>
            ) : (
              <>
                {vehicleServiceHistory.length > 0 && (
                  <View style={[styles.card, SHADOWS.card]}>
                    <View style={styles.historyHeaderRow}>
                      <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                        Lịch sử dịch vụ xe ({vehicleServiceHistory.length})
                      </Text>
                      {vehicleServiceHistory.length > 3 && (
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={() => {
                            hapticSelection();
                            setShowAllServiceHistory((prev) => !prev);
                          }}
                        >
                          <Text style={styles.historyToggleText}>
                            {showAllServiceHistory ? 'Thu gọn' : 'Xem tất cả'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {(showAllServiceHistory ? vehicleServiceHistory : vehicleServiceHistory.slice(0, 3)).map((item) => {
                      const completedText = formatSavedCardTime(item.completedAt);
                      const typeText = serviceTypeLabel(item.serviceType);
                      const canOpen = USE_WORKSHOP_INTAKE_API && isWorkshopId(item.jobCardId);
                      const isOpeningThis = openingCardId === item.jobCardId;
                      return (
                        <TouchableOpacity
                          key={item.jobCardId}
                          style={styles.historyItemRow}
                          disabled={!canOpen || submitting || openingCardId !== null}
                          activeOpacity={canOpen ? 0.72 : 1}
                          accessibilityRole={canOpen ? 'button' : undefined}
                          accessibilityLabel={
                            canOpen ? `Mở chi tiết lịch sử phiếu ${item.jobCardNumber}` : undefined
                          }
                          onPress={canOpen ? () => void openSavedCard(item.jobCardId) : undefined}
                        >
                          <View style={styles.historyItemBody}>
                            <View style={styles.historyItemTop}>
                              <Text selectable={!canOpen} style={styles.historyCardNo} numberOfLines={1}>
                                {item.jobCardNumber}
                              </Text>
                              {!!typeText && (
                                <Text style={styles.historyTypeText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                                  {typeText}
                                </Text>
                              )}
                            </View>
                            <Text style={styles.historyMetaLine}>
                              {[
                                completedText,
                                item.intakeOdometer != null ? `${item.intakeOdometer.toLocaleString('vi-VN')} km` : null,
                                item.totalAmount != null ? `${item.totalAmount.toLocaleString('vi-VN')} đ` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || cardStatusLabel(item.status)}
                            </Text>
                            {item.services.length > 0 && (
                              <Text style={styles.historyServicesText} numberOfLines={2}>
                                {item.services.join(' · ')}
                              </Text>
                            )}
                          </View>
                          {canOpen && (
                            isOpeningThis ? (
                              <ActivityIndicator size="small" color={COLORS.peacockDark} />
                            ) : (
                              <Ionicons name="chevron-forward" size={16} color={COLORS.muted} accessible={false} />
                            )
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <WorkshopVehicleLifecycleCard
                  key={vehicle.vin}
                  lifecycle={vehicleLifecycle}
                  error={vehicleLifecycleError}
                  canOpenJobCard={USE_WORKSHOP_INTAKE_API}
                  openingCardId={openingCardId}
                  disabled={submitting}
                  onOpenJobCard={(cardId) => void openSavedCard(cardId)}
                />

                {vehicleServiceHistory.length === 0 &&
                  !vehicleLifecycleError &&
                  (!vehicleLifecycle || vehicleLifecycle.events.length === 0) && (
                    <EmptyStateCard
                      illustration="workshop"
                      title="Chưa có lịch sử dịch vụ"
                      description="Xe chưa ghi nhận phiếu sửa chữa hay sự kiện vòng đời 360° nào trong hệ thống."
                    />
                  )}
              </>
            )}
          </StaggeredEntrance>
        )}

        {advisorTab === 'LOOKUP' && loading && !vehicle && (
          <RoleSkeletonCard variant="card" count={2} label="Đang tra cứu hồ sơ xe theo số khung" />
        )}

        {advisorTab === 'INTAKE' && !vehicle && (
          <EmptyStateCard
            illustration="workshop"
            title="Chưa chọn phương tiện tiếp nhận"
            description="Tra cứu hoặc quét mã VIN của xe trước khi tạo phiếu tiếp nhận và lập lệnh sửa chữa."
            actionLabel="Về màn Tra VIN"
            actionIcon="search-outline"
            onAction={() => switchAdvisorTab('LOOKUP')}
          />
        )}

        {advisorTab === 'INTAKE' && USE_WORKSHOP_INTAKE_API && vehicle && !intakeComplete && (
          <SlidingSegmentControl
            options={[
              { key: 'RECEPTION', label: 'Tiếp nhận chuẩn', count: receptions.length || undefined },
              { key: 'DIRECT_JOB_CARD', label: 'Lập nhanh lệnh' },
            ]}
            activeKey={intakeMode}
            onSelect={(next) => setIntakeMode(next)}
            style={styles.intakeModeSegment}
          />
        )}

        {advisorTab === 'INTAKE' && USE_WORKSHOP_INTAKE_API && vehicle && (intakeComplete || intakeMode === 'RECEPTION') && (
          <View style={[styles.card, SHADOWS.card]}>
            <View style={styles.receptionCardHeader}>
              <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Biên bản tiếp nhận dịch vụ</Text>
              <MotionPressable
                haptic="medium"
                contentStyle={styles.walkInBtn}
                disabled={creatingWalkIn || formLocked || loading}
                accessibilityRole="button"
                accessibilityLabel="Tạo phiếu tiếp nhận khách vãng lai"
                onPress={() => void handleCreateWalkInReception()}
              >
                {creatingWalkIn ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <>
                    <Ionicons name="add-outline" size={15} color={COLORS.white} accessible={false} />
                    <Text style={styles.walkInBtnText}>Khách vãng lai</Text>
                  </>
                )}
              </MotionPressable>
            </View>

            {appointmentsError && (
              <Text style={styles.infoLabel} accessibilityLiveRegion="polite">
                Chưa tải được lịch hẹn. Tra cứu lại VIN nếu khách đã đặt lịch.
              </Text>
            )}

            {appointments.length > 0 && (
              <View style={styles.receptionGroup}>
                <Text style={styles.receptionGroupLabel}>
                  LỊCH HẸN CHỜ CHECK-IN ({appointments.length})
                </Text>
                {appointments.map((item, idx) => {
                  const date = Date.parse(item.appointmentDate);
                  const punctuality = punctualityLabel(item.punctualityStatus, item.earlyMinutes, item.lateMinutes);
                  const canAdvance = ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(item.status);
                  const punctualityColor =
                    item.punctualityStatus === 'LATE'
                      ? COLORS.warning
                      : item.punctualityStatus === 'EARLY' || item.punctualityStatus === 'ON_TIME'
                      ? COLORS.successStrong
                      : COLORS.peacockDark;
                  return (
                    <View
                      key={item.id}
                      style={[styles.receptionRow, idx === 0 && styles.receptionRowFirst]}
                    >
                      <View style={styles.receptionTopRow}>
                        <Text style={styles.receptionCode}>
                          {item.appointmentCode || 'Lịch bảo dưỡng'}
                          {Number.isFinite(date) ? ` · ${appointmentTime.format(date)}` : ''}
                        </Text>
                        {!!punctuality && (
                          <View style={styles.statusInline}>
                            <View style={[styles.statusDot, { backgroundColor: punctualityColor }]} />
                            <Text style={[styles.statusInlineText, { color: punctualityColor }]}>
                              {punctuality}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.infoLabel}>{appointmentStatusLabel(item.status)}</Text>
                      {canAdvance && (
                        <View style={styles.appointmentActionRow}>
                          <TouchableOpacity
                            style={styles.appointmentSecondaryBtn}
                            onPress={() => void handleAdvanceAppointment(item)}
                            disabled={formLocked || loading || updatingAppointmentId !== null || checkingInAppointmentId !== null}
                            accessibilityRole="button"
                          >
                            {updatingAppointmentId === item.id ? (
                              <ActivityIndicator size="small" color={COLORS.peacockDark} />
                            ) : (
                              <>
                                <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.peacockDark} accessible={false} />
                                <Text style={styles.appointmentSecondaryBtnText}>
                                  {item.status === 'PENDING_CONFIRMATION'
                                    ? 'Xác nhận lịch hẹn'
                                    : 'Đã đến xưởng'}
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.appointmentPrimaryBtn}
                            onPress={() => void handleCheckInAppointmentToReception(item)}
                            disabled={formLocked || loading || updatingAppointmentId !== null || checkingInAppointmentId !== null}
                            accessibilityRole="button"
                          >
                            {checkingInAppointmentId === item.id ? (
                              <ActivityIndicator size="small" color={COLORS.white} />
                            ) : (
                              <>
                                <Ionicons name="clipboard-outline" size={16} color={COLORS.white} accessible={false} />
                                <Text style={styles.appointmentPrimaryBtnText}>
                                  Check-in tạo phiếu
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {receptions.length === 0 ? (
              <Text style={[styles.infoLabel, styles.receptionEmptyHint]}>
                {appointments.length > 0
                  ? 'Chưa có phiếu tiếp nhận cho VIN này. Bấm Check-in từ lịch hẹn phía trên hoặc chọn Khách vãng lai.'
                  : 'Chưa có phiếu tiếp nhận cho VIN này. Bấm + Khách vãng lai ở góc phải để mở biên bản kiểm tra.'}
              </Text>
            ) : (
              <View style={styles.receptionGroup}>
                <Text style={styles.receptionGroupLabel}>
                  PHIẾU TIẾP NHẬN ({receptions.length})
                </Text>
                {receptions.slice(0, 5).map((reception, idx) => {
                  const openVinCard = savedCards.find(
                    (card) => isOpenJobCardStatus(card.status),
                  );
                  const canCreateCard = reception.status === 'RECEIVED';
                  const busyReception = creatingFromReceptionId === reception.id;
                  const busyOpeningCard = Boolean(openVinCard && openingCardId === openVinCard.id);
                  const statusColor = receptionStatusColor(reception.status, COLORS);
                  return (
                    <View
                      key={reception.id}
                      style={[styles.receptionRow, idx === 0 && styles.receptionRowFirst]}
                    >
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Mở chi tiết phiếu tiếp nhận ${reception.receptionNumber}`}
                        onPress={() => setOpeningReceptionId(reception.id)}
                        style={styles.receptionHeaderTap}
                      >
                        <View style={styles.receptionTopRow}>
                          <Text selectable style={styles.receptionCode}>{reception.receptionNumber}</Text>
                          <View style={styles.statusInline}>
                            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                            <Text style={[styles.statusInlineText, { color: statusColor }]}>
                              {receptionStatusLabel(reception.status)}
                            </Text>
                            <Ionicons name="chevron-forward" size={14} color={COLORS.muted} accessible={false} />
                          </View>
                        </View>
                        <Text style={styles.infoLabel}>
                          {reception.type === 'WALK_IN' ? 'Khách vãng lai' : 'Theo lịch hẹn'} · {reception.itemCount} hạng mục · Chạm để mở
                        </Text>
                      </TouchableOpacity>
                      {canCreateCard && (
                        <TouchableOpacity
                          style={styles.receptionActionBtn}
                          onPress={() =>
                            openVinCard
                              ? void openSavedCard(openVinCard.id)
                              : void handleCreateCardFromReception(reception)
                          }
                          disabled={busyReception || busyOpeningCard || submitting || loading}
                          accessibilityRole="button"
                          accessibilityLabel={
                            openVinCard
                              ? `Mở Lệnh sửa chữa đang mở ${openVinCard.jobCardNumber}`
                              : `Lập Lệnh sửa chữa từ ${reception.receptionNumber}`
                          }
                        >
                          {busyReception || busyOpeningCard ? (
                            <ActivityIndicator size="small" color={COLORS.white} />
                          ) : (
                            <>
                              <Ionicons name="document-text-outline" size={15} color={COLORS.white} />
                              <Text style={styles.receptionActionText}>
                                {openVinCard
                                  ? `Mở lệnh đang mở (${openVinCard.jobCardNumber})`
                                  : 'Lập Lệnh sửa chữa từ phiếu tiếp nhận'}
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {advisorTab === 'SAVED' && !vehicle && (
          <EmptyStateCard
            illustration="history"
            title="Chưa chọn xe để xem phiếu đã lưu"
            description="Tra cứu số VIN ở tab đầu tiên để xem lịch sử lệnh sửa chữa và báo giá dịch vụ của xe."
            actionLabel="Tra cứu số VIN"
            actionIcon="search-outline"
            onAction={() => switchAdvisorTab('LOOKUP')}
          />
        )}

        {advisorTab === 'SAVED' && vehicle && (
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.sectionTitle}>
              Lệnh sửa chữa · {vehicle.license_plate}
              {savedCards.length > 0 ? ` (${savedCards.length})` : ''}
            </Text>
            {savedCardsError && (
              <Text style={styles.infoLabel} accessibilityLiveRegion="polite">
                Chưa tải được danh sách phiếu. Tra cứu VIN lại để thử tiếp.
              </Text>
            )}
            {!savedCardsError && !loading && savedCards.length === 0 && (
              <EmptyStateCard
                compact
                illustration="history"
                title="Chưa có lệnh sửa chữa nào"
                description={`Xe ${vehicle.license_plate} hiện chưa có phiếu sửa chữa lưu trên hệ thống.`}
                actionLabel={!intakeComplete ? 'Lập phiếu tiếp nhận' : undefined}
                actionIcon="document-text-outline"
                onAction={!intakeComplete ? () => switchAdvisorTab('INTAKE') : undefined}
              />
            )}
            {savedCards.length > 0 && (
              <>
                {savedCards
                  .slice(
                    (Math.min(savedCardsPage, Math.max(1, Math.ceil(savedCards.length / SAVED_CARDS_PER_PAGE))) - 1) *
                      SAVED_CARDS_PER_PAGE,
                    Math.min(savedCardsPage, Math.max(1, Math.ceil(savedCards.length / SAVED_CARDS_PER_PAGE))) *
                      SAVED_CARDS_PER_PAGE,
                  )
                  .map((card, rowIdx) => {
                    const statusColor = savedCardStatusColor(card.status, COLORS);
                    const createdLabel = formatSavedCardTime(card.createdAt);
                    const billingLabel =
                      card.billingMode === 'RECALL'
                        ? 'Triệu hồi 0đ'
                        : card.billingMode === 'WARRANTY'
                        ? 'Bảo hành 0đ'
                        : null;
                    const techSummary = card.technicianNames?.length
                      ? `KTV ${card.technicianNames.join(', ')}`
                      : null;
                    const metaParts = [
                      createdLabel,
                      card.bayNumber ? `Khoang ${card.bayNumber}` : null,
                      billingLabel,
                      techSummary,
                      card.intakeOdometer != null ? `${card.intakeOdometer.toLocaleString('vi-VN')} km` : null,
                      card.intakePhotos?.length ? `${card.intakePhotos.length} ảnh` : null,
                    ].filter(Boolean);
                    return (
                      <StaggeredEntrance key={card.id} delay={rowIdx < 6 ? rowIdx * 28 : 0}>
                        <TouchableOpacity
                          style={[styles.savedCardRow, rowIdx === 0 && styles.savedCardRowFirst]}
                          onPress={() => void openSavedCard(card.id)}
                          disabled={submitting || openingCardId !== null}
                          accessibilityRole="button"
                          accessibilityLabel={`Mở phiếu ${card.jobCardNumber}, trạng thái ${cardStatusLabel(card.status)}`}
                        >
                          <View style={styles.savedCardCopy}>
                            <View style={styles.savedCardTop}>
                              <Text style={styles.savedCardCode} numberOfLines={1}>
                                {card.jobCardNumber}
                              </Text>
                              <View style={styles.statusInline}>
                                <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                                <Text style={[styles.statusInlineText, { color: statusColor }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                                  {cardStatusLabel(card.status)}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.savedCardMeta} numberOfLines={1}>
                              {metaParts.length > 0 ? metaParts.join(' · ') : `VIN ${card.vin}`}
                            </Text>
                          </View>
                          {openingCardId === card.id
                            ? <ActivityIndicator size="small" color={COLORS.ink} />
                            : <Ionicons name="chevron-forward" size={17} color={COLORS.muted} accessible={false} />}
                        </TouchableOpacity>
                      </StaggeredEntrance>
                    );
                  })}
                {savedCards.length > SAVED_CARDS_PER_PAGE && (
                  <PaginationBar
                    page={Math.min(savedCardsPage, Math.ceil(savedCards.length / SAVED_CARDS_PER_PAGE))}
                    totalPages={Math.ceil(savedCards.length / SAVED_CARDS_PER_PAGE)}
                    onChangePage={(nextPage) => {
                      setSavedCardsPage(nextPage);
                      scrollRef.current?.scrollTo({ y: 0, animated: true });
                    }}
                  />
                )}
              </>
            )}
            {intakeComplete && (
              <MotionPressable
                haptic="medium"
                contentStyle={styles.submitBtn}
                onPress={() => {
                  resetIntake();
                  switchAdvisorTab('LOOKUP');
                }}
                accessibilityRole="button"
              >
                <Text style={styles.submitBtnText}>Tiếp nhận xe mới</Text>
              </MotionPressable>
            )}
          </View>
        )}

        {advisorTab === 'INTAKE' && vehicle && !intakeComplete && (!USE_WORKSHOP_INTAKE_API || intakeMode === 'DIRECT_JOB_CARD') && (
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.sectionTitle}>
              {USE_WORKSHOP_INTAKE_API ? 'Lập nhanh Lệnh sửa chữa' : 'Lập phiếu tiếp nhận'}
            </Text>
            {restoredDraftLabel && (
              <View style={styles.draftRestoredBanner} accessibilityLiveRegion="polite">
                <Ionicons name="document-attach-outline" size={16} color={COLORS.peacockDark} accessible={false} />
                <Text style={styles.draftRestoredText}>
                  Đã khôi phục bản nháp lưu tự động ({restoredDraftLabel}).
                </Text>
                <TouchableOpacity
                  style={styles.draftClearBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Xóa bản nháp đã lưu"
                  onPress={() => {
                    hapticSelection();
                    clearAdvisorIntakeDraft(vehicle.vin);
                    setRestoredDraftLabel(null);
                    setIntakeOdometer(String(vehicle.current_mileage));
                    setInitialSymptoms('');
                    setPhotos([]);
                    setSelectedZones(['Cản trước']);
                  }}
                >
                  <Text style={styles.draftClearBtnText}>Xóa nháp</Text>
                </TouchableOpacity>
              </View>
            )}

            {USE_WORKSHOP_INTAKE_API && (
              <>
                {appointmentsError && (
                  <Text style={styles.infoLabel} accessibilityLiveRegion="polite">
                    Chưa tải được lịch hẹn. Tra cứu lại VIN nếu khách đã đặt lịch.
                  </Text>
                )}
                {appointments.length > 0 && (
                  <>
                    <Text style={styles.fieldLabel}>Gắn lịch hẹn (tùy chọn)</Text>
                    {[undefined, ...appointments].map((item) => {
                      const selected = item?.id === appointmentId;
                      const date = item ? Date.parse(item.appointmentDate) : NaN;
                      const punctuality = item
                        ? punctualityLabel(item.punctualityStatus, item.earlyMinutes, item.lateMinutes)
                        : null;
                      return (
                        <TouchableOpacity key={item?.id ?? 'walk-in'} accessibilityRole="button"
                          accessibilityState={{ selected, disabled: formLocked || loading }}
                          disabled={formLocked || loading} style={[styles.optionPill, selected && styles.optionPillActive]}
                          onPress={() => {
                            if (selected) return;
                            draftCardNumber.current = null;
                            setAppointmentId(item?.id);
                          }}>
                          <Text style={[styles.optionPillText, selected && styles.optionPillTextActive]}>
                            {item
                              ? `${item.appointmentCode || 'Lịch bảo dưỡng'}${Number.isFinite(date) ? ` · ${appointmentTime.format(date)}` : ''} · ${appointmentStatusLabel(item.status)}${punctuality ? ` (${punctuality})` : ''}`
                              : 'Tiếp nhận trực tiếp (không gắn lịch hẹn)'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {selectedAppointment && ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(selectedAppointment.status) && (
                      <View style={styles.appointmentActionCol}>
                        <TouchableOpacity
                          style={styles.appointmentSecondaryBtn}
                          onPress={() => void handleAdvanceAppointment(selectedAppointment)}
                          disabled={formLocked || loading || updatingAppointmentId !== null || checkingInAppointmentId !== null}
                          accessibilityRole="button"
                        >
                          {updatingAppointmentId === selectedAppointment.id ? (
                            <ActivityIndicator size="small" color={COLORS.peacockDark} />
                          ) : (
                            <>
                              <Ionicons name="checkmark-circle-outline" size={16} color={COLORS.peacockDark} accessible={false} />
                              <Text style={styles.appointmentSecondaryBtnText}>
                                {selectedAppointment.status === 'PENDING_CONFIRMATION'
                                  ? 'Xác nhận lịch hẹn'
                                  : 'Đánh dấu xe đã đến xưởng'}
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}
                <WorkshopCustomerPicker
                  customerId={intakeCustomerId}
                  customerName={
                    selectedAppointment
                      ? vehicle.customer_id === selectedAppointment.customerId
                        ? vehicle.customer_name
                        : null
                      : selectedCustomerMeta.fullName ?? vehicle.customer_name
                  }
                  customerPhone={
                    selectedAppointment
                      ? vehicle.customer_id === selectedAppointment.customerId
                        ? vehicle.customer_phone
                        : null
                      : selectedCustomerMeta.phone ?? vehicle.customer_phone
                  }
                  locked={Boolean(selectedAppointment)}
                  lockedReason="Khách hàng được gắn tự động từ lịch hẹn đã chọn."
                  disabled={formLocked || loading}
                  onChangeCustomer={({ customerId: nextId, fullName, phone }) => {
                    setCustomerId(nextId);
                    setSelectedCustomerMeta({ fullName, phone });
                  }}
                />
              </>
            )}
            <View style={styles.odoLabelRow}>
              <Text style={[styles.fieldLabel, styles.odoFieldLabel]}>
                Số ODO thực tế lúc vào xưởng (km) *
              </Text>
              {vehicle && (
                <Text style={styles.odoHistoryBadge}>
                  Lịch sử: {vehicle.current_mileage.toLocaleString('vi-VN')} km
                </Text>
              )}
            </View>
            <View
              style={[
                styles.odoInputWrap,
                (odoTooLow || odoInvalidFormat) && styles.odoInputWrapError,
              ]}
            >
              <Ionicons
                name="speedometer-outline"
                size={18}
                color={odoTooLow || odoInvalidFormat ? COLORS.error : COLORS.ink}
              />
              <TextInput
                style={styles.odoInput}
                accessibilityLabel="Số ODO lúc tiếp nhận, kilômét"
                keyboardType="numeric"
                value={intakeOdometer}
                onChangeText={(text) => setIntakeOdometer(text.replace(/[^\d]/g, ''))}
                editable={!formLocked}
                placeholder={
                  vehicle ? `Từ ${vehicle.current_mileage.toLocaleString('vi-VN')} trở lên` : 'VD: 15000'
                }
                placeholderTextColor={COLORS.placeholder}
              />
              <Text style={styles.odoUnit}>km</Text>
            </View>
            {odoTooLow && vehicle ? (
              <Text style={styles.odoErrorText}>
                Không thể nhỏ hơn ODO lịch sử ({vehicle.current_mileage.toLocaleString('vi-VN')} km).
              </Text>
            ) : odoInvalidFormat ? (
              <Text style={styles.odoErrorText}>Vui lòng nhập số km nguyên hợp lệ.</Text>
            ) : vehicle ? (
              <Text style={styles.odoHelperText}>
                Cập nhật theo đồng hồ xe thực tế.
              </Text>
            ) : null}

            <Text style={styles.fieldLabel}>Gói mốc bảo dưỡng định kỳ</Text>
            <View style={styles.optionRow}>
              {MILESTONES.map((km) => (
                <TouchableOpacity
                  key={km}
                  accessibilityRole="button" accessibilityState={{ selected: selectedMilestone === km, disabled: formLocked }}
                  style={[
                    styles.optionPill,
                    selectedMilestone === km && styles.optionPillActive,
                  ]}
                  disabled={formLocked}
                  onPress={() => setSelectedMilestone(km)}
                >
                  <Text
                    style={[
                      styles.optionPillText,
                      selectedMilestone === km && styles.optionPillTextActive,
                    ]}
                  >
                    {km / 1000}k km
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.fuelLabelRow}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>
                Mức nhiên liệu hiện tại *
              </Text>
              <Text style={styles.fuelPercentBadge}>
                {currentFuelPercent}%
              </Text>
            </View>

            <View style={styles.fuelGaugeTrack}>
              {currentFuelPercent <= 25 || currentFuelPercent === 100 ? (
                <View
                  style={[
                    styles.fuelGaugeFill,
                    {
                      width: `${currentFuelPercent}%`,
                      backgroundColor:
                        currentFuelPercent <= 25 ? COLORS.warningBright : COLORS.success,
                    },
                  ]}
                />
              ) : (
                <View style={[styles.fuelGaugeFill, { width: `${currentFuelPercent}%`, overflow: 'hidden' }]}>
                  <Svg width="100%" height="100%" viewBox="0 0 200 8" preserveAspectRatio="none">
                    <Defs>
                      <LinearGradient id="advisorFuelGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <Stop offset="0%" stopColor={COLORS.peacockDark} />
                        <Stop offset="100%" stopColor={COLORS.seaGlass} />
                      </LinearGradient>
                    </Defs>
                    <Rect x="0" y="0" width="200" height="8" fill="url(#advisorFuelGrad)" />
                  </Svg>
                </View>
              )}
            </View>

            <View style={styles.optionRow}>
              {FUEL_LEVELS.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  accessibilityRole="button" accessibilityState={{ selected: fuelLevel === item.label, disabled: formLocked }}
                  style={[
                    styles.optionPill,
                    fuelLevel === item.label && styles.optionPillActive,
                  ]}
                  disabled={formLocked}
                  onPress={() => setFuelLevel(item.label)}
                >
                  <Text
                    style={[
                      styles.optionPillText,
                      fuelLevel === item.label && styles.optionPillTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.photoHeaderRow}>
              <Text style={[styles.fieldLabel, styles.photoHeaderLabel]}>
                Vùng kiểm tra thân vỏ & Ảnh hiện trạng
              </Text>
              <Text style={styles.photoCountTag}>
                Đang chọn: {activeZoneLabel}
              </Text>
            </View>

            <CarWalkaroundDiagram
              zones={BODY_ZONES}
              selectedZones={selectedZones}
              photoCountByZone={photos.reduce<Record<string, number>>((acc, item) => {
                acc[item.zone] = (acc[item.zone] ?? 0) + 1;
                return acc;
              }, {})}
              disabled={formLocked}
              onToggleZone={handleToggleZone}
            />

            <View style={styles.photoActionRow}>
              <TouchableOpacity
                style={styles.photoBtn}
                onPress={() => void handlePickPhoto(true)}
                disabled={submitting || loading || pickingPhoto}
              >
                <Ionicons name="camera-outline" size={16} color={COLORS.peacockDark} />
                <Text style={styles.photoBtnText}>Chụp ({activeZoneLabel})</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.photoBtnOutline}
                onPress={() => void handlePickPhoto(false)}
                disabled={submitting || loading || pickingPhoto}
              >
                <Ionicons name="images-outline" size={16} color={COLORS.ink3} />
                <Text style={styles.photoBtnOutlineText}>Chọn từ thư viện</Text>
              </TouchableOpacity>
            </View>

            {photos.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.imageScroll}
              >
                {photos.map(({ asset, zone }, idx) => (
                  <View key={`${asset.uri}-${idx}`} style={styles.thumbWrapper}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleOpenImageViewer(idx)}
                    >
                      <Image source={{ uri: asset.uri }} style={styles.thumbImage} />
                      <View style={styles.zoneTagOnThumb}>
                        <Text style={styles.zoneTagOnThumbText} numberOfLines={1} ellipsizeMode="tail">
                          {zone}
                        </Text>
                      </View>
                      <View style={styles.zoomBadge}>
                        <Ionicons name="expand-outline" size={11} color={COLORS.white} accessible={false} />
                        <Text style={styles.zoomBadgeText} maxFontSizeMultiplier={1.15}>Phóng to</Text>
                      </View>
                    </TouchableOpacity>
                    {idx >= (uploadProgress?.nextPhoto ?? 0) && <TouchableOpacity
                      style={styles.removeImgBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      onPress={() => handleRemoveImage(idx)}
                      disabled={submitting}
                      accessibilityRole="button"
                      accessibilityLabel={`Xóa ảnh ${idx + 1}`}
                    >
                      <Ionicons name="close" size={14} color={COLORS.white} accessible={false} />
                    </TouchableOpacity>}
                  </View>
                ))}
              </ScrollView>
            )}

            <Text style={styles.fieldLabel}>
              Yêu cầu khách hàng / Triệu chứng ban đầu *
            </Text>
            <View style={styles.quickSymptomWrap}>
              {QUICK_SYMPTOM_CHIPS.map((chip) => {
                const active = initialSymptoms.toLowerCase().includes(chip.toLowerCase());
                return (
                  <TouchableOpacity
                    key={chip}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: formLocked }}
                    disabled={formLocked}
                    style={[styles.quickSymptomChip, active && styles.quickSymptomChipActive]}
                    onPress={() => {
                      hapticSelection();
                      setInitialSymptoms((prev) => {
                        const trimmed = prev.trim();
                        if (!trimmed) return chip;
                        if (trimmed.toLowerCase().includes(chip.toLowerCase())) {
                          return trimmed
                            .split(/\s*[;,]\s*/)
                            .filter((part) => part.toLowerCase() !== chip.toLowerCase())
                            .join('; ');
                        }
                        return `${trimmed.replace(/[;,\s]+$/, '')}; ${chip}`;
                      });
                    }}
                  >
                    <Ionicons
                      name={active ? 'checkmark' : 'add'}
                      size={13}
                      color={active ? COLORS.peacockDark : COLORS.muted}
                      accessible={false}
                    />
                    <Text
                      style={[
                        styles.quickSymptomChipText,
                        active && styles.quickSymptomChipTextActive,
                      ]}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      {chip}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={[styles.inputBox, styles.textArea]}
              multiline
              numberOfLines={3}
              value={initialSymptoms}
              onChangeText={setInitialSymptoms}
              editable={!formLocked}
              placeholder="Ghi nhận vết xước, tiếng kêu lạ hoặc yêu cầu bảo dưỡng..."
              placeholderTextColor={COLORS.placeholder}
            />

            {uploadProgress && (
              <Text style={styles.infoLabel} accessibilityLiveRegion="polite">
                {uploadProgress.card.jobCardNumber} • Đã gửi {uploadProgress.nextPhoto}/{photos.length} ảnh
              </Text>
            )}
            <MotionPressable
              haptic="medium"
              contentStyle={styles.submitBtn}
              onPress={handleSubmitIntake}
              disabled={submitting || loading || pickingPhoto}
              accessibilityRole="button"
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Text style={styles.submitBtnText}>
                    {uploadProgress ? 'Gửi lại ảnh' : 'Lập lệnh sửa chữa'}
                  </Text>
                  <Ionicons name="arrow-forward" size={16} color={COLORS.white} accessible={false} />
                </>
              )}
            </MotionPressable>
          </View>
        )}
        </DirectionalTabStage>
        {spacerHeight > 0 && <View style={{ height: spacerHeight }} />}
      </Animated.ScrollView>

      <FloatingDock hiddenProgress={dockHidden}>
        <AnimatedDockTabs
          tabs={[
            { id: 'LOOKUP', label: 'Tra VIN', icon: 'scan-outline' },
            { id: 'INTAKE', label: 'Tiếp nhận', icon: 'clipboard-outline' },
            { id: 'SAVED', label: 'Phiếu lưu', icon: 'document-text-outline' },
          ] as const}
          activeId={advisorTab}
          onSelect={switchAdvisorTab}
        />
      </FloatingDock>

      <ImageViewer
        visible={viewer !== null}
        images={viewer?.images ?? []}
        initialIndex={viewer?.index ?? 0}
        title={viewer?.title ?? ''}
        onClose={() => setViewer(null)}
      />

      <Modal
        visible={isScanning}
        animationType="slide"
        onDismiss={Platform.OS === 'ios' ? flushPendingScannedVin : undefined}
        onRequestClose={closeScanner}
      >
        {isScanning && (
          <SafeAreaView style={styles.scannerContainer}>
            <View style={styles.scannerHeader}>
              <Text style={styles.scannerTitle} numberOfLines={1}>Quét mã vạch / QR số VIN</Text>
              {Platform.OS !== 'web' && (
                <TouchableOpacity
                  style={[styles.torchScannerBtn, torchEnabled && styles.torchScannerBtnActive]}
                  onPress={() => {
                    hapticSelection();
                    setTorchEnabled((prev) => !prev);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: torchEnabled }}
                  accessibilityLabel={torchEnabled ? 'Tắt đèn pin' : 'Bật đèn pin hỗ trợ quét VIN'}
                >
                  <Ionicons
                    name={torchEnabled ? 'flashlight' : 'flashlight-outline'}
                    size={17}
                    color={torchEnabled ? '#1B1406' : '#F4F9FA'}
                    accessible={false}
                  />
                  <Text style={[styles.torchScannerText, torchEnabled && styles.torchScannerTextActive]}>
                    {torchEnabled ? 'Đèn bật' : 'Đèn pin'}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.closeScanner}
                onPress={closeScanner}
                accessibilityRole="button"
                accessibilityLabel="Đóng quét VIN"
              >
                <Ionicons name="close" size={18} color="#FF9C8C" accessible={false} />
                <Text style={styles.closeScannerText}>Đóng</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.scannerViewport}>
              <CameraView
                style={styles.cameraPreview}
                enableTorch={torchEnabled}
                barcodeScannerSettings={Platform.OS === 'web' ? webVinScanner : undefined}
                onBarcodeScanned={({ data }) => {
                  if (!scannerActive.current || !data.trim()) return;
                  const vin = data.trim().toUpperCase();
                  setVinInput(vin);
                  if (Platform.OS === 'ios') {
                    pendingScannedVinRef.current = vin;
                    closeScanner();
                    scannerDismissTimerRef.current = setTimeout(flushPendingScannedVin, 700);
                    return;
                  }
                  closeScanner();
                  void handleLookupVin(vin);
                }}
              />
              <View style={styles.scannerOverlay} pointerEvents="none">
                <View style={styles.scannerReticle}>
                  <View style={[styles.reticleCorner, styles.reticleTL]} />
                  <View style={[styles.reticleCorner, styles.reticleTR]} />
                  <View style={[styles.reticleCorner, styles.reticleBL]} />
                  <View style={[styles.reticleCorner, styles.reticleBR]} />
                </View>
                <View style={styles.scannerHintPill}>
                  <Text style={styles.scannerHintText}>
                    Căn mã vạch VIN vào giữa khung
                  </Text>
                </View>
              </View>
            </View>
          </SafeAreaView>
        )}
      </Modal>
      {quotationCard && (
        <WorkshopQuotationsScreen key={quotationCard.id} card={quotationCard} onClose={() => setQuotationCard(null)} />
      )}
      {recallModalIndex !== null && recallAlerts.length > 0 && (
        <WorkshopRecallModal
          key={`${vehicle?.vin ?? 'vin'}-${recallModalIndex}`}
          visible
          alerts={recallAlerts}
          vehicle={vehicle}
          initialIndex={recallModalIndex}
          liveWorkshop={USE_WORKSHOP_INTAKE_API}
          showIntakeAction={advisorTab !== 'INTAKE'}
          onClose={() => setRecallModalIndex(null)}
          onStartIntake={() => switchAdvisorTab('INTAKE')}
        />
      )}
      {openingReceptionId && (() => {
        const openedSummary = receptions.find((item) => item.id === openingReceptionId);
        const linkedAppointment = openedSummary?.appointmentId
          ? appointments.find((apt) => apt.id === openedSummary.appointmentId)
          : undefined;
        const modalMinOdometer =
          vehicle?.current_mileage != null || linkedAppointment?.mileageMilestone != null
            ? Math.max(vehicle?.current_mileage ?? 0, linkedAppointment?.mileageMilestone ?? 0)
            : undefined;
        return (
          <WorkshopReceptionModal
            key={openingReceptionId}
            receptionId={openingReceptionId}
            defaultCustomerName={vehicle?.customer_name}
            defaultOdometer={vehicle?.current_mileage}
            minOdometer={modalMinOdometer}
            onClose={() => setOpeningReceptionId(null)}
            onUpdated={upsertReceptionSummary}
            onJobCardCreated={(card, receptionCode) => {
              setOpeningReceptionId(null);
              setSavedCards((cards) => [card, ...cards.filter((item) => item.id !== card.id)]);
              void openSavedCard(card.id, `Đã chuyển giao từ phiếu tiếp nhận ${receptionCode}.`);
            }}
          />
        );
      })()}
      <StaffSecuritySettingsModal
        visible={securityModalOpen}
        role="SERVICE_ADVISOR"
        identityMode={USE_IDENTITY_WORKSHOP}
        pendingWorkItems={receptions
          .filter((item) => item.status === 'WAITING' || item.status === 'CHECKING')
          .map((item) => ({
            id: `reception:${item.id}`,
            kind: 'task' as const,
            title: item.receptionNumber,
            detail: `${receptionStatusLabel(item.status)} · ${item.vin}`,
          }))}
        onClose={() => setSecurityModalOpen(false)}
        onStatusChange={setBiometricActive}
        onQuickLock={() => {
          workshopIntakeService.lockSession();
          router.replace({ pathname: '/', params: { step: 'login' } });
        }}
        onSignOut={async () => {
          clearRecentAdvisorVins();
          setRecentVins([]);
          await workshopIntakeService.signOut();
          router.replace({ pathname: '/', params: { step: 'login' } });
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.canvas },
  scrollContent: { ...STAFF_CONTENT, padding: SPACING.lg, paddingBottom: 40 },

  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingBottom: SPACING.md,
    marginBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  stepItem: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepCircle: {
    flexShrink: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.mist,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepCircleActive: {
    backgroundColor: COLORS.peacock,
  },
  stepNumber: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.muted,
  },
  stepNumberActive: {
    color: COLORS.white,
  },
  stepLabel: {
    flexShrink: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
  },
  stepLabelActive: {
    color: COLORS.text,
    fontFamily: FONTS.bold,
  },
  stepConnector: {
    flex: 1,
    height: 1.5,
    backgroundColor: COLORS.line,
    marginHorizontal: 6,
  },
  stepConnectorActive: {
    backgroundColor: COLORS.seaGlass,
  },

  heroCard: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: AUTOMOTIVE.panelRadius,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
  },
  card: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: AUTOMOTIVE.panelRadius,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  cardHeading: { flex: 1 },
  vinHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vinCollapsePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
  },
  vinCollapsePillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.peacockDark,
  },
  recentVinSection: {
    marginBottom: SPACING.md,
  },
  recentVinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  recentVinTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.3,
    color: COLORS.muted,
  },
  recentVinCount: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
  },
  recentVinScroll: {
    gap: 8,
    paddingRight: 4,
  },
  recentVinChip: {
    minHeight: 46,
    minWidth: 118,
    maxWidth: 162,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    backgroundColor: theme.mist2,
    borderWidth: 1,
    borderColor: 'transparent',
    justifyContent: 'center',
    gap: 2,
  },
  recentVinChipActive: {
    backgroundColor: theme.soft,
    borderColor: COLORS.seaGlassBorder,
  },
  recentVinChipTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recentVinDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.muted,
  },
  recentVinDotActive: {
    backgroundColor: theme.interactiveAccent,
  },
  recentVinPlate: {
    flexShrink: 1,
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  recentVinPlateActive: {
    color: theme.primaryDark,
  },
  recentVinModel: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    color: COLORS.muted,
    paddingLeft: 12,
  },
  recentVinModelActive: {
    color: COLORS.ink3,
  },
  compactVinBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  compactVinInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  compactVinEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: COLORS.muted,
  },
  compactVinCode: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    letterSpacing: 0.4,
    color: COLORS.ink,
  },
  compactVinActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  compactVinChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
  },
  compactVinChangeText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.ink3,
  },
  compactVinActionDivider: {
    width: 1,
    height: 18,
    backgroundColor: COLORS.line,
  },
  compactVinScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: 11,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.seaGlassSoft,
  },
  compactVinScanText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.peacockDark,
  },
  lookupSubTabSegment: {
    marginBottom: SPACING.md,
  },
  vinCountBadge: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  vinCountText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.ink,
  },
  eyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: COLORS.muted,
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: -0.3,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },

  vinRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  vinInputWrap: {
    flexBasis: 170,
    minWidth: 0,
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
  },
  vinInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.bold,
    fontSize: 14,
    letterSpacing: 0.5,
    color: COLORS.text,
  },
  scanBtn: {
    minWidth: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderWidth: 1.25,
    borderColor: COLORS.seaGlass,
    backgroundColor: COLORS.seaGlassSoft,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
  scanBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.peacockDark,
    fontSize: 13,
  },

  quickVinRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  quickLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActiveWarn: {
    borderColor: COLORS.warningBright,
    backgroundColor: COLORS.warningSoft,
  },
  chipActiveNormal: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.successSoft,
  },
  chipText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.text,
  },

  lookupBtn: {
    marginTop: 14,
    minHeight: 50,
    backgroundColor: COLORS.brand700,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    ...SHADOWS.card,
  },
  lookupBtnText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 14,
  },

  recallBanner: {
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  recallDesc: {
    fontFamily: FONTS.medium,
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },

  dossierCard: {
    backgroundColor: COLORS.surfaceGlass,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
  },
  dossierStage: {
    backgroundColor: theme.stage,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  dossierTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  dossierSpecTagText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    color: COLORS.muted,
  },
  dossierModelTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: COLORS.ink,
    marginTop: SPACING.md,
  },
  dossierCarWrap: {
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  dossierCarImg: {
    width: '100%',
    aspectRatio: 2.35,
    minHeight: 124,
    maxHeight: 164,
  },
  dossierFloorLine: {
    width: '68%',
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(17, 17, 19, 0.12)',
    marginTop: -4,
  },
  dossierVinStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.line,
  },
  dossierVinCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  copyVinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
  },
  copyVinPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.peacockDark,
  },
  quickSymptomWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: SPACING.sm,
  },
  quickSymptomChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.xs,
    backgroundColor: theme.mist2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  quickSymptomChipActive: {
    backgroundColor: COLORS.seaGlassSoft,
    borderColor: COLORS.peacock,
  },
  quickSymptomChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.ink3,
  },
  quickSymptomChipTextActive: {
    color: COLORS.peacockDark,
    fontFamily: FONTS.bold,
  },
  dossierVinLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: COLORS.muted,
  },
  dossierVinValue: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  dossierBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },

  infoGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 4,
  },
  infoItem: {
    flex: 1,
    paddingVertical: 4,
  },
  infoDivider: {
    width: 1,
    backgroundColor: COLORS.line,
    marginHorizontal: SPACING.md,
    marginVertical: 2,
  },
  infoLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.muted,
    marginBottom: 3,
  },
  infoValue: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 20,
    color: COLORS.ink,
  },
  tabularValue: {
    fontVariant: ['tabular-nums'],
  },
  customerContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  phoneText: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  quickActionCircle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: MOTION.touchMinSize,
    backgroundColor: COLORS.peacock,
    paddingHorizontal: 14,
    borderRadius: RADIUS.sm,
  },
  quickActionCircleText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.white,
  },
  quickActionOutline: {
    width: MOTION.touchMinSize,
    height: MOTION.touchMinSize,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.seaGlassSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },

  fieldLabel: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 8,
  },
  odoLabelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    marginBottom: 8,
  },
  odoFieldLabel: {
    marginTop: 0,
    marginBottom: 0,
    flexShrink: 1,
  },
  odoHistoryBadge: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: COLORS.peacockDark,
  },
  odoInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    height: 50,
  },
  odoInputWrapError: {
    borderColor: COLORS.error,
    backgroundColor: COLORS.errorSoft,
  },
  odoHelperText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.muted,
    marginTop: 6,
  },
  odoErrorText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.error,
    marginTop: 6,
  },
  odoInput: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.text,
  },
  odoUnit: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.muted,
  },
  inputBox: {
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    height: 50,
    fontFamily: FONTS.medium,
    fontSize: 14,
    color: COLORS.text,
  },
  textArea: { height: 82, paddingTop: 12, textAlignVertical: 'top' },

  fuelLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  fuelPercentBadge: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    color: COLORS.peacockDark,
  },
  fuelGaugeTrack: {
    height: 8,
    backgroundColor: COLORS.mist2,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginBottom: 10,
  },
  fuelGaugeFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },

  optionRow: { flexDirection: 'row', gap: 8 },
  optionPill: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSubtle,
  },
  optionPillActive: {
    backgroundColor: COLORS.seaGlassSoft,
    borderColor: COLORS.seaGlass,
    borderWidth: 1.5,
  },
  optionPillText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
  },
  optionPillTextActive: { color: COLORS.peacockDark, fontFamily: FONTS.bold },

  photoHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: SPACING.sm,
    rowGap: SPACING.xs,
    marginTop: 16,
    marginBottom: 8,
  },
  photoHeaderLabel: {
    maxWidth: '100%',
    marginTop: 0,
    marginBottom: 0,
  },
  photoCountTag: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  zoneWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: 5,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  zoneChipActive: {
    backgroundColor: COLORS.seaGlassSoft,
    borderColor: COLORS.seaGlass,
    borderWidth: 1.5,
  },
  zoneChipText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.muted,
  },
  zoneChipTextActive: {
    color: COLORS.peacockDark,
  },

  photoActionRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    minHeight: 46,
    backgroundColor: COLORS.seaGlassSoft,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
  },
  photoBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.peacockDark,
    fontSize: 12.5,
  },
  photoBtnOutline: {
    flex: 1,
    minHeight: 46,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
  },
  photoBtnOutlineText: {
    fontFamily: FONTS.bold,
    color: COLORS.ink3,
    fontSize: 12.5,
  },
  savedCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    minHeight: 62,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  savedCardRowFirst: {
    marginTop: 4,
  },
  savedCardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  savedCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  savedCardCode: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusInlineText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  savedCardMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
  },

  imageScroll: { marginTop: 12 },
  thumbWrapper: { marginRight: 10, position: 'relative' },
  thumbImage: {
    width: 92,
    height: 92,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  zoneTagOnThumb: {
    position: 'absolute',
    top: 5,
    left: 5,
    right: 40,
    backgroundColor: 'rgba(17, 17, 19, 0.88)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  zoneTagOnThumbText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },
  zoomBadge: {
    position: 'absolute',
    bottom: 5,
    left: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(10,12,16,0.78)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  zoomBadgeText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },
  removeImgBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(14,15,17,0.86)',
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },

  submitBtn: {
    marginTop: 22,
    minHeight: 52,
    backgroundColor: COLORS.brand700,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  submitBtnText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 15,
  },

  scannerContainer: { flex: 1, backgroundColor: '#000' },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: '#0B1A1E',
  },
  scannerTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    color: '#F4F9FA',
    fontSize: 16,
  },
  closeScanner: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  closeScannerText: {
    fontFamily: FONTS.bold,
    color: '#FF9C8C',
    fontSize: 14,
  },
  torchScannerBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  torchScannerBtnActive: {
    backgroundColor: '#FDE68A',
    borderColor: '#FDE68A',
  },
  torchScannerText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: '#F4F9FA',
  },
  torchScannerTextActive: {
    color: '#1B1406',
  },
  scannerViewport: { flex: 1, position: 'relative' },
  cameraPreview: { flex: 1 },
  scannerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.lg,
  },
  scannerReticle: {
    width: '100%',
    maxWidth: 320,
    height: 150,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  reticleCorner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#5EE3F2',
  },
  reticleTL: { top: -2, left: -2, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: RADIUS.md },
  reticleTR: { top: -2, right: -2, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: RADIUS.md },
  reticleBL: { bottom: -2, left: -2, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: RADIUS.md },
  reticleBR: { bottom: -2, right: -2, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: RADIUS.md },
  scannerHintPill: {
    backgroundColor: 'rgba(11, 42, 47, 0.84)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
  },
  scannerHintText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.white,
    textAlign: 'center',
  },
  receptionGroup: {
    paddingTop: SPACING.md,
  },
  receptionGroupLabel: {
    fontFamily: FONTS.extraBold,
    fontSize: 11.5,
    letterSpacing: 0.6,
    color: COLORS.muted,
    marginBottom: 4,
  },
  receptionEmptyHint: {
    marginTop: SPACING.md,
  },
  receptionRow: {
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: SPACING.xs,
  },
  receptionRowFirst: {
    borderTopWidth: 0,
    paddingTop: SPACING.xs,
  },
  receptionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  receptionCode: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 14,
    color: COLORS.navy,
    fontVariant: ['tabular-nums'],
  },
  receptionActionBtn: {
    marginTop: SPACING.sm,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  receptionActionText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.white,
  },
  appointmentActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  appointmentSecondaryBtn: {
    flexGrow: 1,
    flexBasis: 132,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.seaGlassSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  appointmentSecondaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.peacockDark,
  },
  appointmentPrimaryBtn: {
    flexGrow: 1.15,
    flexBasis: 148,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  appointmentPrimaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.white,
  },
  appointmentActionCol: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  receptionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  walkInBtn: {
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  walkInBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.white,
  },
  receptionHeaderTap: {
    gap: 4,
  },
  proceedIntakeBtn: {
    marginTop: SPACING.md,
    minHeight: 48,
    backgroundColor: COLORS.brand700,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  proceedIntakeBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
  advisorTabBar: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  advisorTabItem: {
    flex: 1,
    minHeight: 58,
    gap: 3,
    paddingVertical: SPACING.xs,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  advisorTabIcon: {
    minWidth: 44,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
  },
  advisorTabIconActive: {
    backgroundColor: theme.badgeBg,
  },
  advisorTabText: {
    textAlign: 'center',
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: theme.muted,
  },
  advisorTabTextActive: {
    color: theme.ink,
    fontFamily: FONTS.bold,
  },
  warrantyStrip: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  warrantyInset: {
    borderLeftWidth: 3,
    paddingLeft: 10,
    paddingVertical: 2,
    gap: 4,
  },
  warrantyInsetOk: {
    borderLeftColor: COLORS.successStrong,
  },
  warrantyInsetMuted: {
    borderLeftColor: COLORS.warning,
  },
  warrantyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  warrantyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  warrantyMeta: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    color: COLORS.ink3,
  },
  warrantyReason: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.muted,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  historyToggleText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.peacockDark,
  },
  intakeModeSegment: {
    marginBottom: SPACING.md,
  },
  draftRestoredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    marginBottom: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.seaGlassSoft,
  },
  draftRestoredText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.ink,
  },
  draftClearBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.sm,
    justifyContent: 'center',
  },
  draftClearBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.error,
  },
  historyItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 52,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  historyItemBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  historyItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  historyCardNo: {
    flex: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 13.5,
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  historyTypeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.peacockDark,
  },
  historyMetaLine: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
  },
  historyServicesText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.ink3,
  },
});
