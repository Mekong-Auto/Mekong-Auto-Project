// src/components/SalesTestDriveRequestsPanel.tsx
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import type { Lead, VehicleInventoryItem } from '../types/database';
import {
  formatTestDriveRequestError,
  formatVehicleDisplayName,
  salesService,
  type CustomerTestDriveRequestStatus,
  type SalesLicenseAttachment,
  type SalesTestDriveRecord,
  type SalesTestDriveRequestRecord,
} from '../services/salesService';
import { ApiRequestError } from '../services/axiosClient';
import { AUTOMOTIVE, FONTS, MOTION, RADIUS, SHADOWS, SPACING, type RoleThemePalette } from '../theme/tokens';
import { useRoleTheme, useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { EmptyStateCard } from './EmptyStateCard';
import { MotionPressable } from './MotionPrimitives';
import { RoleSkeletonCard } from './RoleSkeletonCard';
import { SalesAppointmentPicker } from './SalesAppointmentPicker';
import { SlidingSegmentControl } from './AutomotiveSurface';
import { useToast } from './LiquidToast';
import { hapticSelection } from '../utils/haptics';
import { defaultSalesAppointment, formatSalesAppointment } from '../utils/salesAppointment';

type StatusFilter = 'ALL' | CustomerTestDriveRequestStatus;
type ConfirmMode = 'NEW' | 'EXISTING';

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xử lý' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'REJECTED', label: 'Từ chối' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

const QUICK_REJECT_REASONS = [
  'Xe lái thử đang bảo dưỡng định kỳ',
  'Khung giờ đã kín lịch lái thử',
  'Khách hẹn đổi sang ngày khác',
] as const;

const VIETNAM_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatPreferredRange(startIso: string, endIso: string): string {
  const startText = Number.isFinite(Date.parse(startIso)) ? formatSalesAppointment(startIso) : startIso;
  const endTs = Date.parse(endIso);
  if (!Number.isFinite(endTs)) return startText;
  return `${startText} → ${VIETNAM_TIME_FMT.format(new Date(endTs))}`;
}

function statusMeta(
  status: CustomerTestDriveRequestStatus,
  COLORS: ThemedColors,
  theme: RoleThemePalette,
): { label: string; bg: string; border: string; ink: string } {
  switch (status) {
    case 'PENDING':
      return {
        label: 'Chờ xử lý',
        bg: COLORS.warningSoft,
        border: COLORS.warningBg,
        ink: COLORS.warning,
      };
    case 'CONFIRMED':
      return {
        label: 'Đã xác nhận',
        bg: COLORS.successSoft,
        border: COLORS.successBg,
        ink: COLORS.successStrong,
      };
    case 'REJECTED':
      return {
        label: 'Đã từ chối',
        bg: COLORS.errorSoft,
        border: COLORS.errorBg,
        ink: COLORS.error,
      };
    default:
      return {
        label: 'Khách đã hủy',
        bg: theme.mist2,
        border: theme.line,
        ink: theme.muted,
      };
  }
}

export interface SalesTestDriveRequestsPanelProps {
  requests: SalesTestDriveRequestRecord[];
  loading: boolean;
  error: string | null;
  leads: Lead[];
  testDriveCars: VehicleInventoryItem[];
  appointments: SalesTestDriveRecord[];
  onRetry: () => void;
  onCallPhone: (phone?: string) => void;
  onSmsPhone: (phone?: string) => void;
  onRequestUpdated: (updated: SalesTestDriveRequestRecord, didConfirm: boolean) => void;
}

export function SalesTestDriveRequestsPanel({
  requests,
  loading,
  error,
  leads,
  testDriveCars,
  appointments,
  onRetry,
  onCallPhone,
  onSmsPhone,
  onRequestUpdated,
}: SalesTestDriveRequestsPanelProps) {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  // Confirm modal state
  const [confirmTarget, setConfirmTarget] = useState<SalesTestDriveRequestRecord | null>(null);
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>('NEW');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [selectedVin, setSelectedVin] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(defaultSalesAppointment());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [licenseDraft, setLicenseDraft] = useState<{
    photo: SalesLicenseAttachment;
    uploadedUrl?: string;
    leadId?: string;
  } | null>(null);
  const [selectedExistingId, setSelectedExistingId] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [submittingConfirm, setSubmittingConfirm] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<SalesTestDriveRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [submittingReject, setSubmittingReject] = useState(false);

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      ALL: requests.length,
      PENDING: 0,
      CONFIRMED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };
    for (const item of requests) {
      map[item.status] += 1;
    }
    return map;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((item) => item.status === statusFilter);
  }, [requests, statusFilter]);

  const eligibleLeads = useMemo(
    () => leads.filter((lead) => lead.lead_status !== 'LOST'),
    [leads],
  );

  const scheduledAppointments = useMemo(
    () => appointments.filter((item) => item.status === 'SCHEDULED'),
    [appointments],
  );

  const openConfirmModal = (req: SalesTestDriveRequestRecord) => {
    hapticSelection();
    const matchedLead = eligibleLeads.find(
      (lead) =>
        (req.customerId && lead.customer_id === req.customerId) ||
        (req.contactPhone && lead.customer_phone === req.contactPhone),
    );
    const matchedAppointment = scheduledAppointments.find(
      (item) => req.customerId && item.customer_id === req.customerId,
    );
    const preferredFuture =
      Number.isFinite(Date.parse(req.preferredStartAt)) && Date.parse(req.preferredStartAt) > Date.now()
        ? formatSalesAppointment(req.preferredStartAt)
        : defaultSalesAppointment();

    setConfirmTarget(req);
    setConfirmMode('NEW');
    setSelectedLeadId(matchedLead?.lead_id ?? eligibleLeads[0]?.lead_id ?? '');
    setSelectedVin(testDriveCars[0]?.vin ?? '');
    setAppointmentDate(preferredFuture);
    setPickerOpen(false);
    setLicenseDraft(null);
    setSelectedExistingId(matchedAppointment?.appointment_id ?? scheduledAppointments[0]?.appointment_id ?? '');
    setConfirmError('');
  };

  const closeConfirmModal = () => {
    if (submittingConfirm) return;
    setPickerOpen(false);
    setConfirmTarget(null);
    setConfirmError('');
  };

  const pickLicensePhoto = async (camera: boolean) => {
    if (submittingConfirm) return;
    setConfirmError('');
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setConfirmError('Vui lòng cấp quyền Camera để chụp ảnh giấy phép lái xe.');
          return;
        }
      }
      const res = camera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        setLicenseDraft({
          photo: {
            uri: asset.uri,
            mimeType: asset.mimeType,
            fileName: asset.fileName,
            fileSize: asset.fileSize,
            file: asset.file,
            width: asset.width,
            height: asset.height,
          },
        });
      }
    } catch {
      setConfirmError('Không thể đọc ảnh giấy phép lái xe. Vui lòng thử lại.');
    }
  };

  const handleSubmitConfirm = async () => {
    if (!confirmTarget || submittingConfirm) return;
    setConfirmError('');
    if (confirmMode === 'EXISTING') {
      if (!selectedExistingId) {
        setConfirmError('Vui lòng chọn lịch lái thử đang hoạt động để liên kết.');
        return;
      }
    } else {
      if (!selectedLeadId) {
        setConfirmError('Vui lòng chọn Lead khách hàng phù hợp.');
        return;
      }
      if (!selectedVin) {
        setConfirmError('Chưa có xe lái thử trong kho để gán cho lịch hẹn.');
        return;
      }
      if (!licenseDraft) {
        setConfirmError('Vui lòng chụp hoặc chọn ảnh giấy phép lái xe của khách hàng.');
        return;
      }
    }

    setSubmittingConfirm(true);
    try {
      const updated =
        confirmMode === 'EXISTING'
          ? await salesService.confirmTestDriveRequest(confirmTarget.id, {
              mode: 'EXISTING',
              existingAppointmentId: selectedExistingId,
            })
          : await salesService.confirmTestDriveRequest(confirmTarget.id, {
              mode: 'NEW',
              leadId: selectedLeadId,
              vin: selectedVin,
              appointmentDate,
              photo: licenseDraft!.photo,
              uploadedUrl: licenseDraft?.leadId === selectedLeadId ? licenseDraft.uploadedUrl : undefined,
              rememberUpload: (url) => {
                setLicenseDraft((curr) =>
                  curr ? { ...curr, uploadedUrl: url, leadId: selectedLeadId } : curr,
                );
              },
            });

      setConfirmTarget(null);
      setLicenseDraft(null);
      showToast(`Đã xác nhận yêu cầu ${updated.requestCode}`, 'success');
      onRequestUpdated(updated, true);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) return;
      setConfirmError(formatTestDriveRequestError(err, 'Không thể xác nhận yêu cầu lái thử.'));
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const openRejectModal = (req: SalesTestDriveRequestRecord) => {
    hapticSelection();
    setRejectTarget(req);
    setRejectReason('');
    setRejectError('');
  };

  const handleSubmitReject = async () => {
    if (!rejectTarget || submittingReject) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('Vui lòng nhập hoặc chọn lý do từ chối.');
      return;
    }
    setSubmittingReject(true);
    setRejectError('');
    try {
      const updated = await salesService.rejectTestDriveRequest(rejectTarget.id, trimmed);
      setRejectTarget(null);
      setRejectReason('');
      showToast(`Đã từ chối yêu cầu ${updated.requestCode}`, 'info');
      onRequestUpdated(updated, false);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) return;
      setRejectError(formatTestDriveRequestError(err, 'Không thể từ chối yêu cầu lái thử.'));
    } finally {
      setSubmittingReject(false);
    }
  };

  if (loading && requests.length === 0) {
    return <RoleSkeletonCard variant="card" count={2} label="Đang tải yêu cầu lái thử từ khách hàng" />;
  }

  if (error && requests.length === 0) {
    return (
      <View style={[styles.errorCard, { backgroundColor: COLORS.warningSoft, borderColor: COLORS.warningBg }]}>
        <View style={styles.errorHeader}>
          <Ionicons name="alert-circle-outline" size={18} color={COLORS.warning} accessible={false} />
          <Text style={[styles.errorTitle, { color: COLORS.warning }]}>Chưa tải được yêu cầu lái thử</Text>
        </View>
        <Text style={[styles.errorBody, { color: theme.ink3 }]}>{error}</Text>
        <TouchableOpacity
          style={[styles.retryBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          accessibilityRole="button"
          onPress={onRetry}
        >
          <Ionicons name="refresh" size={15} color={theme.primaryDark} accessible={false} />
          <Text style={[styles.retryBtnText, { color: theme.primaryDark }]}>Thử tải lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {STATUS_FILTERS.map((item) => {
          const active = statusFilter === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                hapticSelection();
                setStatusFilter(item.key);
              }}
              style={[
                styles.filterChip,
                { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder },
                active && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
              ]}
            >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: theme.muted },
                    active && { color: theme.primaryDark, fontFamily: FONTS.bold },
                  ]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {item.label} ({counts[item.key]})
                </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {filteredRequests.length === 0 ? (
        <EmptyStateCard
          illustration="leads"
          title={
            statusFilter === 'ALL'
              ? 'Chưa có yêu cầu lái thử online'
              : 'Không có yêu cầu ở trạng thái này'
          }
          description={
            statusFilter === 'ALL'
              ? 'Các yêu cầu khách hàng đặt từ cổng trực tuyến và phân công cho bạn sẽ xuất hiện tại đây.'
              : 'Chuyển sang mục Tất cả để xem các yêu cầu lái thử khác.'
          }
          actionLabel={statusFilter !== 'ALL' ? 'Xem tất cả' : undefined}
          onAction={statusFilter !== 'ALL' ? () => setStatusFilter('ALL') : undefined}
        />
      ) : (
        filteredRequests.map((req) => {
          const meta = statusMeta(req.status, COLORS, theme);
          const vehicleLabel = [req.trimName, req.modelCode].filter(Boolean).join(' · ') || 'Xe lái thử';
          return (
            <View
              key={req.id}
              style={[
                styles.requestCard,
                SHADOWS.card,
                { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder },
                req.status === 'PENDING' && { borderColor: COLORS.warningBg },
              ]}
            >
              <View style={styles.cardTopRow}>
                <Text selectable style={[styles.requestCode, { color: theme.primaryDark }]}>
                  {req.requestCode}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: meta.bg, borderColor: meta.border }]}>
                  <Text style={[styles.statusBadgeText, { color: meta.ink }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    {meta.label}
                  </Text>
                </View>
              </View>

              <View style={styles.customerRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.customerName, { color: theme.ink }]} numberOfLines={1}>
                    {req.contactFullName}
                  </Text>
                  <Text selectable style={[styles.customerPhone, { color: theme.muted }]} numberOfLines={1}>
                    {req.contactPhone}
                    {req.contactEmail ? ` · ${req.contactEmail}` : ''}
                  </Text>
                </View>
                <View style={styles.contactBtnPair}>
                  <TouchableOpacity
                    style={[styles.contactIconBtn, { backgroundColor: theme.mist, borderColor: theme.line }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Gọi khách hàng ${req.contactFullName}`}
                    onPress={() => onCallPhone(req.contactPhone)}
                  >
                    <Ionicons name="call-outline" size={16} color={theme.interactiveAccent} accessible={false} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.contactIconBtn, { backgroundColor: theme.mist, borderColor: theme.line }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Nhắn tin cho ${req.contactFullName}`}
                    onPress={() => onSmsPhone(req.contactPhone)}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color={theme.interactiveAccent} accessible={false} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.detailBox, { backgroundColor: theme.mist, borderColor: theme.line }]}>
                <View style={styles.detailLine}>
                  <Ionicons name="car-sport-outline" size={14} color={theme.primaryDark} accessible={false} />
                  <Text style={[styles.detailTextBold, { color: theme.ink }]} numberOfLines={1}>
                    {vehicleLabel}
                  </Text>
                </View>
                <View style={styles.detailLine}>
                  <Ionicons name="calendar-outline" size={14} color={theme.muted} accessible={false} />
                  <Text style={[styles.detailText, { color: theme.ink3 }]}>
                    {formatPreferredRange(req.preferredStartAt, req.preferredEndAt)}
                  </Text>
                </View>
                <View style={styles.detailLine}>
                  <Ionicons name="location-outline" size={14} color={theme.muted} accessible={false} />
                  <Text style={[styles.detailText, { color: theme.muted }]} numberOfLines={2}>
                    {req.location}
                  </Text>
                </View>
                {!!req.note && (
                  <View style={styles.detailLine}>
                    <Ionicons name="document-text-outline" size={14} color={theme.muted} accessible={false} />
                    <Text style={[styles.detailText, { color: theme.ink3 }]} numberOfLines={3}>
                      {req.note}
                    </Text>
                  </View>
                )}
              </View>

              {req.status === 'CONFIRMED' && (req.appointmentVin || req.appointmentDate) && (
                <View style={[styles.outcomeStrip, { backgroundColor: COLORS.successSoft, borderColor: COLORS.successBg }]}>
                  <Ionicons name="checkmark-circle-outline" size={15} color={COLORS.successStrong} accessible={false} />
                  <Text style={[styles.outcomeText, { color: COLORS.successStrong }]}>
                    Đã lên lịch
                    {req.appointmentDate ? ` · ${formatSalesAppointment(req.appointmentDate)}` : ''}
                    {req.appointmentVin ? ` · VIN …${req.appointmentVin.slice(-6)}` : ''}
                  </Text>
                </View>
              )}

              {(req.rejectionReason || req.cancellationReason) && (
                <View style={[styles.outcomeStrip, { backgroundColor: COLORS.errorSoft, borderColor: COLORS.errorBg }]}>
                  <Ionicons name="information-circle-outline" size={15} color={COLORS.error} accessible={false} />
                  <Text style={[styles.outcomeText, { color: COLORS.error }]}>
                    Lý do: {req.rejectionReason ?? req.cancellationReason}
                  </Text>
                </View>
              )}

              {req.status === 'PENDING' && (
                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={[styles.rejectOutlineBtn, { backgroundColor: COLORS.errorSoft, borderColor: COLORS.errorBg }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Từ chối yêu cầu ${req.requestCode}`}
                    onPress={() => openRejectModal(req)}
                  >
                    <Ionicons name="close-outline" size={16} color={COLORS.error} accessible={false} />
                    <Text style={[styles.rejectOutlineText, { color: COLORS.error }]}>Từ chối</Text>
                  </TouchableOpacity>
                  <MotionPressable
                    haptic="medium"
                    style={{ flex: 1.4 }}
                    contentStyle={[styles.confirmPrimaryBtn, { backgroundColor: theme.primary }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Xác nhận yêu cầu lái thử ${req.requestCode}`}
                    onPress={() => openConfirmModal(req)}
                  >
                    <Ionicons name="checkmark-outline" size={16} color={COLORS.white} accessible={false} />
                    <Text style={styles.confirmPrimaryText}>Xác nhận lịch</Text>
                  </MotionPressable>
                </View>
              )}
            </View>
          );
        })
      )}

      {/* CONFIRM TEST DRIVE REQUEST MODAL */}
      <Modal
        visible={confirmTarget !== null}
        animationType="slide"
        onRequestClose={closeConfirmModal}
      >
        <View style={[styles.modalRoot, { backgroundColor: theme.canvas }]}>
          <View
            style={[
              styles.modalHeader,
              {
                paddingTop: Math.max(insets.top, SPACING.md) + 4,
                backgroundColor: theme.surface,
                borderBottomColor: theme.border,
              },
            ]}
          >
            <TouchableOpacity
              style={[styles.modalCloseBtn, { backgroundColor: theme.mist }]}
              onPress={closeConfirmModal}
              disabled={submittingConfirm}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <Ionicons name="close" size={20} color={theme.ink} />
            </TouchableOpacity>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.modalTitle, { color: theme.ink }]} numberOfLines={1}>
                Xác nhận yêu cầu {confirmTarget?.requestCode}
              </Text>
              {!!confirmTarget && (
                <Text style={[styles.modalSub, { color: theme.muted }]} numberOfLines={1}>
                  {confirmTarget.contactFullName} · {confirmTarget.contactPhone}
                </Text>
              )}
            </View>
          </View>

          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <SlidingSegmentControl
                options={[
                  { key: 'NEW', label: 'Tạo lịch mới' },
                  {
                    key: 'EXISTING',
                    label: 'Liên kết lịch sẵn',
                    count: scheduledAppointments.length || undefined,
                  },
                ]}
                activeKey={confirmMode}
                onSelect={(mode) => {
                  setConfirmMode(mode);
                  setConfirmError('');
                }}
                style={{ marginBottom: SPACING.sm }}
              />

              {confirmMode === 'NEW' ? (
                <>
                  <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Text style={[styles.fieldLabel, { color: theme.ink, marginTop: 0 }]}>
                      Chọn Lead khách hàng *
                    </Text>
                    {eligibleLeads.length === 0 ? (
                      <Text style={[styles.helperText, { color: theme.muted }]}>
                        Chưa có Lead phù hợp. Tạo Lead gắn đúng hồ sơ khách hàng trước khi xác nhận.
                      </Text>
                    ) : (
                      <View style={styles.optionList}>
                        {eligibleLeads.slice(0, 12).map((lead) => {
                          const active = lead.lead_id === selectedLeadId;
                          return (
                            <TouchableOpacity
                              key={lead.lead_id}
                              style={[
                                styles.optionRow,
                                { backgroundColor: theme.mist, borderColor: theme.line },
                                active && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              onPress={() => {
                                hapticSelection();
                                setSelectedLeadId(lead.lead_id);
                                setConfirmError('');
                              }}
                            >
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={[styles.optionTitle, { color: theme.ink }]} numberOfLines={1}>
                                  {lead.customer_name}
                                </Text>
                                <Text style={[styles.optionSub, { color: theme.muted }]} numberOfLines={1}>
                                  {lead.customer_phone || 'Chưa có SĐT'}
                                  {lead.lead_code ? ` · ${lead.lead_code}` : ''}
                                </Text>
                              </View>
                              <Ionicons
                                name={active ? 'radio-button-on' : 'radio-button-off'}
                                size={18}
                                color={active ? theme.interactiveAccent : theme.muted}
                                accessible={false}
                              />
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}

                    <Text style={[styles.fieldLabel, { color: theme.ink }]}>Chọn xe lái thử (VIN) *</Text>
                    {testDriveCars.length === 0 ? (
                      <Text style={[styles.helperText, { color: COLORS.warning }]}>
                        Hiện chưa có xe ở trạng thái lái thử trong kho.
                      </Text>
                    ) : (
                      <View style={styles.chipWrap}>
                        {testDriveCars.map((car) => {
                          const active = car.vin === selectedVin;
                          const label = formatVehicleDisplayName(car.model_name, car.variant_name)
                            .replace(/^Toyota\s+/i, '');
                          return (
                            <TouchableOpacity
                              key={car.vin}
                              style={[
                                styles.vinChip,
                                { backgroundColor: theme.mist, borderColor: theme.line },
                                active && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              onPress={() => {
                                hapticSelection();
                                setSelectedVin(car.vin);
                                setConfirmError('');
                              }}
                            >
                              <Text
                                style={[
                                  styles.vinChipText,
                                  { color: active ? theme.primaryDark : theme.ink },
                                ]}
                                numberOfLines={1}
                              >
                                {label} · …{car.vin.slice(-4)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}

                    <Text style={[styles.fieldLabel, { color: theme.ink }]}>Thời gian lái thử *</Text>
                    <View style={[styles.dateInputRow, { backgroundColor: theme.mist, borderColor: theme.line }]}>
                      <TouchableOpacity
                        style={styles.datePickerIconBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Chọn ngày giờ lái thử"
                        onPress={() => {
                          Keyboard.dismiss();
                          setPickerOpen(true);
                        }}
                      >
                        <Ionicons name="calendar-outline" size={18} color={theme.ink} />
                      </TouchableOpacity>
                      <TextInput
                        style={[styles.dateInput, { color: theme.ink }]}
                        value={appointmentDate}
                        onChangeText={(val) => {
                          setAppointmentDate(val);
                          setConfirmError('');
                        }}
                        placeholder="DD/MM/YYYY - HH:mm"
                        placeholderTextColor={theme.muted}
                        editable={!submittingConfirm}
                      />
                    </View>

                    <Text style={[styles.fieldLabel, { color: theme.ink }]}>Ảnh giấy phép lái xe *</Text>
                    <View style={styles.photoBtnRow}>
                      <TouchableOpacity
                        style={[styles.photoBtn, { backgroundColor: theme.soft, borderColor: theme.accent }]}
                        disabled={submittingConfirm}
                        onPress={() => void pickLicensePhoto(true)}
                      >
                        <Ionicons name="camera-outline" size={15} color={theme.primaryDark} accessible={false} />
                        <Text style={[styles.photoBtnText, { color: theme.primaryDark }]}>Chụp ảnh</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.photoBtn, { backgroundColor: theme.mist, borderColor: theme.borderInput }]}
                        disabled={submittingConfirm}
                        onPress={() => void pickLicensePhoto(false)}
                      >
                        <Ionicons name="images-outline" size={15} color={theme.ink3} accessible={false} />
                        <Text style={[styles.photoBtnText, { color: theme.ink3 }]}>Thư viện</Text>
                      </TouchableOpacity>
                    </View>

                    {licenseDraft && (
                      <Image source={{ uri: licenseDraft.photo.uri }} style={styles.licenseThumb} />
                    )}
                  </View>
                </>
              ) : (
                <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.fieldLabel, { color: theme.ink, marginTop: 0 }]}>
                    Chọn lịch lái thử đã đặt *
                  </Text>
                  {scheduledAppointments.length === 0 ? (
                    <Text style={[styles.helperText, { color: theme.muted }]}>
                      Chưa có lịch lái thử ở trạng thái Đã lên lịch để liên kết. Hãy chuyển sang Tạo lịch mới.
                    </Text>
                  ) : (
                    <View style={styles.optionList}>
                      {scheduledAppointments.map((apt) => {
                        const active = apt.appointment_id === selectedExistingId;
                        return (
                          <TouchableOpacity
                            key={apt.appointment_id}
                            style={[
                              styles.optionRow,
                              { backgroundColor: theme.mist, borderColor: theme.line },
                              active && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => {
                              hapticSelection();
                              setSelectedExistingId(apt.appointment_id);
                              setConfirmError('');
                            }}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[styles.optionTitle, { color: theme.ink }]} numberOfLines={1}>
                                {apt.customer_name} · {formatSalesAppointment(apt.appointment_date)}
                              </Text>
                              <Text style={[styles.optionSub, { color: theme.muted }]} numberOfLines={1}>
                                VIN {apt.vehicle_inventory_id}
                              </Text>
                            </View>
                            <Ionicons
                              name={active ? 'radio-button-on' : 'radio-button-off'}
                              size={18}
                              color={active ? theme.interactiveAccent : theme.muted}
                              accessible={false}
                            />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {confirmError !== '' && (
                <View
                  style={[styles.inlineErrorBox, { backgroundColor: COLORS.errorSoft, borderColor: COLORS.errorBg }]}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  <Ionicons name="alert-circle-outline" size={16} color={COLORS.error} accessible={false} />
                  <Text style={[styles.inlineErrorText, { color: COLORS.error }]}>{confirmError}</Text>
                </View>
              )}
            </ScrollView>

            <View
              style={[
                styles.modalFooter,
                {
                  paddingBottom: Math.max(insets.bottom, SPACING.md),
                  backgroundColor: theme.surface,
                  borderTopColor: theme.border,
                },
              ]}
            >
              <MotionPressable
                haptic="medium"
                contentStyle={[styles.modalSubmitBtn, { backgroundColor: theme.primary }]}
                disabled={submittingConfirm}
                onPress={() => void handleSubmitConfirm()}
              >
                {submittingConfirm ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Text style={styles.confirmPrimaryText}>
                      {confirmMode === 'EXISTING' ? 'Xác nhận & Liên kết lịch' : 'Xác nhận & Tạo lịch lái thử'}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.white} accessible={false} />
                  </>
                )}
              </MotionPressable>
            </View>
          </KeyboardAvoidingView>

          {pickerOpen && (
            <SalesAppointmentPicker
              inline
              value={appointmentDate}
              onApply={(val) => {
                setAppointmentDate(val);
                setConfirmError('');
                setPickerOpen(false);
              }}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </View>
      </Modal>

      {/* REJECT TEST DRIVE REQUEST MODAL */}
      <Modal
        visible={rejectTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submittingReject) setRejectTarget(null);
        }}
      >
        <KeyboardAvoidingView
          style={[styles.rejectBackdrop, { backgroundColor: theme.backdrop }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.rejectCard,
              SHADOWS.modal,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.rejectHeader}>
              <Text style={[styles.modalTitle, { color: theme.ink, flex: 1 }]}>
                Từ chối yêu cầu {rejectTarget?.requestCode}
              </Text>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: theme.mist }]}
                disabled={submittingReject}
                onPress={() => setRejectTarget(null)}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <Ionicons name="close" size={20} color={theme.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.chipWrap}>
              {QUICK_REJECT_REASONS.map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={[
                    styles.vinChip,
                    { backgroundColor: theme.mist, borderColor: theme.line },
                    rejectReason === preset && { backgroundColor: theme.soft, borderColor: theme.interactiveAccent },
                  ]}
                  onPress={() => {
                    hapticSelection();
                    setRejectReason(preset);
                    setRejectError('');
                  }}
                >
                  <Text style={[styles.vinChipText, { color: theme.ink3 }]}>{preset}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[
                styles.rejectInput,
                { backgroundColor: theme.mist, borderColor: theme.borderInput, color: theme.ink },
              ]}
              placeholder="Nhập lý do từ chối gửi tới khách hàng *"
              placeholderTextColor={theme.muted}
              value={rejectReason}
              onChangeText={(val) => {
                setRejectReason(val);
                setRejectError('');
              }}
              multiline
              maxLength={500}
              editable={!submittingReject}
            />

            {rejectError !== '' && (
              <Text style={[styles.inlineErrorText, { color: COLORS.error }]}>{rejectError}</Text>
            )}

            <View style={styles.cardActions}>
              <TouchableOpacity
                style={[styles.rejectCancelBtn, { backgroundColor: theme.mist, borderColor: theme.line }]}
                disabled={submittingReject}
                onPress={() => setRejectTarget(null)}
              >
                <Text style={[styles.rejectCancelText, { color: theme.ink3 }]}>Quay lại</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rejectConfirmBtn, { backgroundColor: COLORS.error }]}
                disabled={submittingReject}
                onPress={() => void handleSubmitReject()}
              >
                {submittingReject ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.confirmPrimaryText}>Xác nhận từ chối</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  filterChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
  },
  requestCard: {
    borderRadius: AUTOMOTIVE.panelRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  requestCode: {
    fontFamily: FONTS.extraBold,
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  customerName: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    lineHeight: 22,
  },
  customerPhone: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    marginTop: 1,
  },
  contactBtnPair: {
    flexDirection: 'row',
    gap: 6,
  },
  contactIconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  detailLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  detailTextBold: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 18,
  },
  detailText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
  },
  outcomeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  outcomeText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 17,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  rejectOutlineBtn: {
    flex: 0.9,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  rejectOutlineText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  confirmPrimaryBtn: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  confirmPrimaryText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.white,
  },
  errorCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  errorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  errorBody: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  retryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
  },
  modalCloseBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 23,
  },
  modalSub: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    marginTop: 1,
  },
  modalScroll: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  modalCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  fieldLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    marginTop: SPACING.sm,
  },
  helperText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 50,
  },
  optionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  optionSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: 1,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  vinChip: {
    minHeight: 38,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  vinChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
  },
  dateInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 46,
    paddingRight: 10,
  },
  datePickerIconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateInput: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  photoBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  licenseThumb: {
    width: '100%',
    height: 150,
    borderRadius: RADIUS.md,
    marginTop: 4,
    backgroundColor: theme.mist,
  },
  inlineErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  inlineErrorText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 18,
  },
  modalFooter: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  modalSubmitBtn: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  rejectBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  rejectCard: {
    borderRadius: RADIUS.modal,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rejectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rejectInput: {
    minHeight: 92,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  rejectCancelBtn: {
    flex: 0.9,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectCancelText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  rejectConfirmBtn: {
    flex: 1.3,
    minHeight: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
