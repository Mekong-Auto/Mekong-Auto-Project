// src/components/SalesInventoryList.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useMemo, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { type ScrollHandlerProcessed, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import {
  AUTOMOTIVE,
  FONTS,
  HIT_SLOP,
  MOTION,
  RADIUS,
  SHADOWS,
  SPACING,
  STAFF_CONTENT,
  TYPOGRAPHY,
  type RoleThemePalette,
} from '../theme/tokens';
import type { Lead, VehicleInventoryItem, VehicleInventoryStatus, VinReservation } from '../types/database';
import type { SalesQuotationRecord } from '../services/salesService';
import { type DockScrollSlackBridge, useDockBottomInset } from './AutomotiveSurface';
import { EmptyStateCard } from './EmptyStateCard';
import { MotionPressable } from './MotionPrimitives';
import { useCanopyScrollSlack } from './StaffShell';
import { VehicleThumbnail } from './VehicleThumbnail';
import { SalesLeadPickerBar } from './SalesLeadPickerBar';
import { useRoleTheme, useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';
import { useToast } from './LiquidToast';
import { RoleSkeletonCard } from './RoleSkeletonCard';
import { copyOrShareStaffText } from '../utils/staffQuickActions';
import { hapticSelection } from '../utils/haptics';

type InventoryQuickFilter = 'ALL' | 'READY' | 'DISPLAY' | 'HELD';

function paintGradientStops(colorName?: string): { light: string; mid: string; dark: string } {
  const norm = (colorName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
  if (norm.includes('do')) return { light: '#F29494', mid: '#B83B3B', dark: '#6E1616' };
  if (norm.includes('trang')) return { light: '#FFFFFF', mid: '#ECF2F4', dark: '#C6D4D8' };
  if (norm.includes('den')) return { light: '#5E6D75', mid: '#1F262A', dark: '#0B0E10' };
  if (norm.includes('xanh')) return { light: '#6DA6C4', mid: '#1B5E7A', dark: '#0D3345' };
  if (norm.includes('bac') || norm.includes('xam')) return { light: '#E6EEF0', mid: '#95A6AC', dark: '#54646A' };
  return { light: '#B4C6CA', mid: '#637C80', dark: '#394D52' };
}

const formatInventoryStatusVi = (status: VehicleInventoryStatus): string => {
  switch (status) {
    case 'IN_WAREHOUSE':
      return 'Sẵn xe tại kho';
    case 'INCOMING':
      return 'Đang về kho';
    case 'HOLD':
      return 'Đã khóa giữ';
    case 'TEST_DRIVE':
      return 'Xe lái thử';
    case 'DISPLAY':
      return 'Trưng bày';
    case 'SOLD':
      return 'Đã bán';
    case 'DELIVERED':
      return 'Đã bàn giao';
    default:
      return status;
  }
};

const formatPdiStatusVi = (
  status: VehicleInventoryItem['pdi_status'],
  COLORS: ThemedColors,
): { label: string; color: string; bg: string } => {
  switch (status) {
    case 'PASSED':
      return { label: 'PDI đạt', color: COLORS.success, bg: COLORS.successSoft };
    case 'FAILED':
      return { label: 'PDI chưa đạt', color: COLORS.error, bg: COLORS.errorSoft };
    default:
      return { label: 'Chờ PDI', color: COLORS.warning, bg: COLORS.warningSoft };
  }
};

const formatReservationStatusVi = (
  status: VinReservation['status'],
): { label: string; tone: 'warning' | 'brand' | 'success' | 'muted' } => {
  switch (status) {
    case 'PENDING_DEPOSIT':
      return { label: 'Chờ đặt cọc', tone: 'warning' };
    case 'LOCKED':
      return { label: 'Đã khóa cọc', tone: 'brand' };
    case 'CONVERTED_CONTRACT':
      return { label: 'Đã lên hợp đồng', tone: 'success' };
    case 'EXPIRED':
      return { label: 'Đã hết hạn', tone: 'muted' };
    case 'CANCELLED':
      return { label: 'Đã hủy', tone: 'muted' };
    default:
      return { label: status, tone: 'muted' };
  }
};

export interface VinHoldSelection {
  car: VehicleInventoryItem;
  lead: Lead;
  quotations: SalesQuotationRecord[];
}

export interface SalesInventoryListProps {
  header: ReactElement;
  inventory: VehicleInventoryItem[];
  inventoryError: string | null;
  leads: Lead[];
  selectedLead: Lead | null;
  onSelectLead: (lead: Lead) => void;
  onOpenCreateLead?: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  workingVin: boolean;
  heldUntil: Record<string, string>;
  unavailableVins: Set<string>;
  vinHoldSelection: VinHoldSelection | null;
  onConfirmVinHold: (selection: VinHoldSelection, quote: SalesQuotationRecord) => void;
  onCancelVinHold: () => void;
  onHoldVin: (car: VehicleInventoryItem, simulateConflict: boolean) => void;
  reservations?: VinReservation[];
  cancellingReservationId?: string | null;
  leadNameById?: Record<string, string>;
  formatExpiry?: (value: string) => string;
  onCancelReservation?: (reservation: VinReservation) => void;
  useMockApi: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  formatMoney: (value: number) => string;
  canopyHeight?: SharedValue<number>;
  dockSlackBridge?: DockScrollSlackBridge;
  onScroll?: ScrollHandlerProcessed<Record<string, unknown>>;
}

export function SalesInventoryList({
  header,
  inventory,
  inventoryError,
  leads,
  selectedLead,
  onSelectLead,
  onOpenCreateLead,
  searchQuery,
  onSearchChange,
  onClearSearch,
  workingVin,
  heldUntil,
  unavailableVins,
  vinHoldSelection,
  onConfirmVinHold,
  onCancelVinHold,
  onHoldVin,
  reservations = [],
  cancellingReservationId = null,
  leadNameById = {},
  formatExpiry,
  onCancelReservation,
  useMockApi,
  refreshing,
  onRefresh,
  formatMoney,
  canopyHeight,
  dockSlackBridge,
  onScroll,
}: SalesInventoryListProps) {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useToast();
  const [reservationsExpanded, setReservationsExpanded] = useState(true);
  const [statusFilter, setStatusFilter] = useState<InventoryQuickFilter>('ALL');

  const isCarHeld = useCallback(
    (car: VehicleInventoryItem) =>
      car.status === 'HOLD' ||
      Boolean(car.has_active_reservation) ||
      car.sales_status === 'HELD' ||
      Boolean(heldUntil[car.vin]),
    [heldUntil],
  );

  const isCarContracted = useCallback(
    (car: VehicleInventoryItem) =>
      Boolean(car.has_contract) ||
      car.status === 'DELIVERED' ||
      car.status === 'SOLD' ||
      car.sales_status === 'DELIVERED' ||
      car.sales_status === 'SOLD' ||
      car.sales_status === 'CONTRACTED',
    [],
  );

  const filteredInventory = useMemo(() => {
    if (statusFilter === 'ALL') return inventory;
    return inventory.filter((car) => {
      const contracted = isCarContracted(car);
      const held = !contracted && isCarHeld(car);
      if (statusFilter === 'HELD') return held;
      if (statusFilter === 'DISPLAY') return !contracted && !held && car.status === 'DISPLAY';
      return (
        !contracted &&
        !held &&
        !unavailableVins.has(car.vin) &&
        ['IN_WAREHOUSE', 'DISPLAY'].includes(car.status)
      );
    });
  }, [inventory, isCarContracted, isCarHeld, statusFilter, unavailableVins]);

  const filterCounts = useMemo(() => {
    let ready = 0;
    let display = 0;
    let heldCount = 0;
    for (const car of inventory) {
      const contracted = isCarContracted(car);
      const held = !contracted && isCarHeld(car);
      if (held) heldCount += 1;
      else if (!contracted && !unavailableVins.has(car.vin)) {
        if (car.status === 'DISPLAY') {
          display += 1;
          ready += 1;
        } else if (car.status === 'IN_WAREHOUSE') {
          ready += 1;
        }
      }
    }
    return { all: inventory.length, ready, display, held: heldCount };
  }, [inventory, isCarContracted, isCarHeld, unavailableVins]);
  const showDevConflictSimulator = Boolean(typeof __DEV__ !== 'undefined' && __DEV__ && useMockApi);
  const activeReservationCount = reservations.filter(
    (item) => item.status === 'PENDING_DEPOSIT' || item.status === 'LOCKED',
  ).length;
  const dockBottomInset = useDockBottomInset();
  const { spacerHeight, onScrollViewLayout, onContentSizeChange } = useCanopyScrollSlack(
    canopyHeight,
    dockSlackBridge,
  );

  const renderItem = useCallback(
    ({ item: car }: { item: VehicleInventoryItem }) => {
      const isDelivered = car.status === 'DELIVERED' || car.sales_status === 'DELIVERED';
      const isSold = car.status === 'SOLD' || car.sales_status === 'SOLD';
      const isContracted =
        Boolean(car.has_contract) ||
        isDelivered ||
        isSold ||
        car.sales_status === 'CONTRACTED';
      const isHeld =
        !isContracted &&
        (car.status === 'HOLD' ||
          Boolean(car.has_active_reservation) ||
          car.sales_status === 'HELD' ||
          Boolean(heldUntil[car.vin]));
      const isUnavailable = unavailableVins.has(car.vin);
      const isIncoming = car.status === 'INCOMING';
      const hasSalesReserveFlags =
        car.can_reserve_stock_hold !== undefined || car.can_reserve_pre_order !== undefined;
      const canHold =
        !isContracted &&
        !isHeld &&
        !isUnavailable &&
        (useMockApi
          ? car.status !== 'TEST_DRIVE'
          : hasSalesReserveFlags
            ? Boolean(car.can_reserve_stock_hold || car.can_reserve_pre_order)
            : ['INCOMING', 'IN_WAREHOUSE', 'DISPLAY'].includes(car.status));
      const colorLabel = car.color || 'Tiêu chuẩn';
      const locationLabel = car.location || 'Kho đại lý';
      const paintStops = paintGradientStops(colorLabel);
      const swatchUid = car.vin.replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'car';
      const statusDotColor =
        isContracted || isHeld || isUnavailable
          ? COLORS.error
          : isIncoming
          ? COLORS.warningBright
          : COLORS.success;
      const statusLabel = isUnavailable
        ? 'Không khả dụng'
        : isDelivered
        ? 'Đã bàn giao'
        : isSold
        ? 'Đã bán'
        : isContracted
        ? 'Đã ký hợp đồng'
        : formatInventoryStatusVi(isHeld ? 'HOLD' : car.status);
      const pdiInfo = formatPdiStatusVi(car.pdi_status, COLORS);
      const hasListedPrice = typeof car.listed_price === 'number' && car.listed_price > 0;

      return (
        <View style={[styles.vinCard, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
          <View style={[styles.vinStage, { backgroundColor: theme.stage }]}>
            <View style={styles.stageTopRow}>
              <View style={[styles.colorTag, { borderColor: theme.line }]}>
                <Svg width={16} height={16} viewBox="0 0 16 16" accessible={false}>
                  <Defs>
                    <RadialGradient id={`paint-${swatchUid}`} cx="32%" cy="30%" rx="68%" ry="68%">
                      <Stop offset="0%" stopColor={paintStops.light} />
                      <Stop offset="55%" stopColor={paintStops.mid} />
                      <Stop offset="100%" stopColor={paintStops.dark} />
                    </RadialGradient>
                  </Defs>
                  <Circle cx="8" cy="8" r="7" fill={`url(#paint-${swatchUid})`} stroke="rgba(11,42,47,0.18)" strokeWidth="0.8" />
                </Svg>
                <Text style={[styles.colorTagText, { color: theme.ink }]} maxFontSizeMultiplier={MOTION.maxFontScale} numberOfLines={1}>
                  {colorLabel}
                </Text>
              </View>
              <View style={[styles.statusPill, { borderColor: theme.line }]}>
                <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
                <Text
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                  style={[styles.statusPillText, { color: theme.ink }]}
                >
                  {statusLabel}
                </Text>
              </View>
            </View>

            <View style={styles.stageCarWrap}>
              <VehicleThumbnail
                imageUrl={car.image_url ?? car.imageUrl}
                modelName={`${car.model_name} ${car.variant_name}`}
                color={colorLabel}
                style={styles.vinCarThumb}
              />
              <View style={styles.stageFloorLine} />
            </View>
          </View>

          <View style={[styles.vinMetaBar, { backgroundColor: theme.mist, borderColor: theme.line }]}>
            <Text selectable style={[styles.vinCode, { color: theme.ink }]} numberOfLines={1}>
              VIN · {car.vin}
            </Text>
            <View style={styles.vinRightActions}>
              <View style={styles.locationInline}>
                <Ionicons name="location-outline" size={13} color={theme.muted} accessible={false} />
                <Text style={[styles.locationText, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale} numberOfLines={1}>
                  {locationLabel}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Sao chép số khung ${car.vin}`}
                hitSlop={HIT_SLOP}
                style={[styles.copyVinChip, { backgroundColor: theme.soft, borderColor: theme.border }]}
                onPress={async () => {
                  const res = await copyOrShareStaffText(car.vin, 'Số khung VIN');
                  if (res.ok) {
                    showToast(
                      res.mode === 'copied'
                        ? `Đã sao chép VIN: ${car.vin}`
                        : `Đã mở chia sẻ VIN: ${car.vin}`,
                      'info',
                    );
                  }
                }}
              >
                <Ionicons name="copy-outline" size={13} color={theme.primaryDark} accessible={false} />
                <Text style={[styles.copyVinText, { color: theme.primaryDark }]}>Copy</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.vinDetails}>
            <Text style={[styles.carTitle, { color: theme.ink }]}>{car.model_name}</Text>
            <Text style={[styles.carVariant, { color: theme.muted }]}>{car.variant_name}</Text>

            <View style={[styles.carPriceRow, { borderTopColor: theme.line }]}>
              <View style={styles.carPriceCol}>
                <Text style={[styles.carPriceLabel, { color: theme.muted }]}>GIÁ NIÊM YẾT</Text>
                <Text style={hasListedPrice ? [styles.carPrice, { color: theme.primaryDark }] : [styles.carPricePending, { color: theme.muted }]}>
                  {hasListedPrice ? `${car.listed_price!.toLocaleString('vi-VN')} đ` : 'Xem tại Báo giá'}
                </Text>
              </View>
              <View style={[styles.pdiBadge, { backgroundColor: pdiInfo.bg }]}>
                <View style={[styles.statusDot, { backgroundColor: pdiInfo.color }]} />
                <Text style={[styles.pdiBadgeText, { color: pdiInfo.color }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
                  {pdiInfo.label}
                </Text>
              </View>
            </View>

            {canHold && (
              <View style={styles.holdBtnRow}>
                <MotionPressable
                  haptic="medium"
                  style={styles.holdBtnFlex}
                  contentStyle={[styles.holdBtn, { backgroundColor: theme.primary }]}
                  disabled={workingVin}
                  accessibilityLabel={isIncoming ? `Giữ xe đang về ${car.model_name}` : `Khóa giữ VIN ${car.vin}`}
                  onPress={() => onHoldVin(car, false)}
                >
                  <Ionicons name="lock-closed" size={15} color={COLORS.white} accessible={false} />
                  <Text style={styles.holdBtnText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    {isIncoming ? 'Giữ xe đang về' : 'Khóa giữ VIN'}
                  </Text>
                </MotionPressable>

                {showDevConflictSimulator && car.vin === 'VN1PICKUP2026RED1' && (
                  <MotionPressable
                    haptic="light"
                    style={styles.holdBtnFlex}
                    contentStyle={styles.conflictBtn}
                    disabled={workingVin}
                    accessibilityLabel="Mô phỏng xung đột giữ VIN"
                    onPress={() => onHoldVin(car, true)}
                  >
                    <Ionicons name="flash-outline" size={15} color={COLORS.error} accessible={false} />
                    <Text style={styles.conflictBtnText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                      Mô phỏng trùng VIN
                    </Text>
                  </MotionPressable>
                )}
              </View>
            )}
          </View>
        </View>
      );
    },
    [COLORS, heldUntil, onHoldVin, showDevConflictSimulator, showToast, styles, theme, unavailableVins, useMockApi, workingVin],
  );

  const listHeader = (
    <View>
      {header}
      <View style={styles.inventoryHeader}>
        <Text style={[styles.sectionTitle, { color: theme.ink }]}>Tồn kho theo số khung (VIN)</Text>
        <SalesLeadPickerBar
          leads={leads}
          selectedLead={selectedLead}
          onSelectLead={onSelectLead}
          onCreateLead={onOpenCreateLead}
          contextHint="Chọn khách hàng để khóa giữ số khung tại kho."
        />

        {workingVin && (
          <ActivityIndicator
            color={theme.primary}
            style={{ marginBottom: SPACING.sm }}
            accessibilityLabel="Đang xử lý yêu cầu giữ VIN"
          />
        )}

        {vinHoldSelection && vinHoldSelection.lead.lead_id === selectedLead?.lead_id && (
          <View style={[styles.vinHoldCard, { borderColor: theme.accent, backgroundColor: theme.cardGlass }]}>
            <Text style={[styles.fieldLabel, { color: theme.ink }]}>Chọn báo giá để giữ VIN</Text>
            <Text style={[styles.subHint, { color: theme.muted }]}>
              {vinHoldSelection.car.vin} · {vinHoldSelection.lead.customer_name}
            </Text>
            {vinHoldSelection.quotations.map((quote) => (
              <TouchableOpacity
                key={quote.quotation_id}
                style={[styles.variantSelectBtn, { borderColor: theme.border, backgroundColor: theme.canvas }]}
                accessibilityRole="button"
                accessibilityState={{ disabled: workingVin }}
                disabled={workingVin}
                onPress={() => onConfirmVinHold(vinHoldSelection, quote)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.variantSelectText, { color: theme.ink }]}>
                    Giữ VIN với {quote.quotation_code ?? quote.quotation_id}
                  </Text>
                  <Text style={[styles.variantSelectSub, { color: theme.muted }]}>{formatMoney(quote.total_amount)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.muted} accessible={false} />
              </TouchableOpacity>
            ))}
            <MotionPressable
              haptic="light"
              disabled={workingVin}
              onPress={onCancelVinHold}
              contentStyle={[styles.resetFilterBtn, { backgroundColor: theme.soft, borderColor: theme.accent }]}
            >
              <Text style={[styles.resetFilterBtnText, { color: theme.primaryDark }]}>Hủy chọn báo giá</Text>
            </MotionPressable>
          </View>
        )}

        {reservations.length > 0 && (
          <View style={[styles.reservationPanel, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: reservationsExpanded }}
              style={styles.reservationHeaderBtn}
              onPress={() => setReservationsExpanded((prev) => !prev)}
            >
              <View style={styles.reservationHeaderCopy}>
                <Text style={[styles.reservationHeading, { color: theme.ink }]}>
                  Phiếu giữ VIN của tôi ({reservations.length})
                </Text>
                <Text style={[styles.reservationSub, { color: theme.muted }]}>
                  {activeReservationCount > 0
                    ? `${activeReservationCount} phiếu đang hiệu lực`
                    : 'Chưa có phiếu đang giữ hiệu lực'}
                </Text>
              </View>
              <Ionicons
                name={reservationsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={theme.muted}
                accessible={false}
              />
            </TouchableOpacity>

            {reservationsExpanded && (
              <View style={styles.reservationList}>
                {reservations.slice(0, 6).map((item) => {
                  const badge = formatReservationStatusVi(item.status);
                  const badgeBg =
                    badge.tone === 'warning'
                      ? COLORS.warningSoft
                      : badge.tone === 'success'
                      ? COLORS.successSoft
                      : badge.tone === 'brand'
                      ? theme.soft
                      : theme.mist;
                  const badgeColor =
                    badge.tone === 'warning'
                      ? COLORS.warning
                      : badge.tone === 'success'
                      ? COLORS.successStrong
                      : badge.tone === 'brand'
                      ? theme.primaryDark
                      : theme.muted;
                  const leadName = leadNameById[item.lead_id];
                  const expiryText = formatExpiry ? formatExpiry(item.expires_at) : item.expires_at;
                  const isCancelling = cancellingReservationId === item.reservation_id;
                  const canCancel = item.status === 'PENDING_DEPOSIT' && Boolean(onCancelReservation);

                  return (
                    <View
                      key={item.reservation_id}
                      style={[styles.reservationRow, { borderTopColor: theme.line }]}
                    >
                      <View style={styles.reservationTopRow}>
                        <Text selectable style={[styles.reservationVin, { color: theme.ink }]} numberOfLines={1}>
                          {item.vin}
                        </Text>
                        <View style={[styles.reservationBadge, { backgroundColor: badgeBg }]}>
                          <Text
                            style={[styles.reservationBadgeText, { color: badgeColor }]}
                            maxFontSizeMultiplier={MOTION.maxFontScale}
                          >
                            {badge.label}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.reservationMeta, { color: theme.muted }]}>
                        {[
                          leadName || null,
                          item.hold_type === 'PRE_ORDER_INCOMING' ? 'Xe đang về' : 'Xe có sẵn',
                          expiryText ? `Hạn: ${expiryText}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {item.status === 'LOCKED' && (
                        <Text style={[styles.reservationLockedNote, { color: theme.muted }]}>
                          Đã khóa cọc · Liên hệ Trưởng phòng nếu cần hủy
                        </Text>
                      )}
                      {canCancel && (
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`Hủy phiếu giữ VIN ${item.vin}`}
                          accessibilityState={{ busy: isCancelling, disabled: isCancelling || workingVin }}
                          disabled={isCancelling || workingVin}
                          style={[styles.cancelReservationBtn, (isCancelling || workingVin) && { opacity: 0.6 }]}
                          onPress={() => onCancelReservation?.(item)}
                        >
                          {isCancelling ? (
                            <ActivityIndicator size="small" color={COLORS.error} />
                          ) : (
                            <>
                              <Ionicons name="close-circle-outline" size={15} color={COLORS.error} accessible={false} />
                              <Text style={styles.cancelReservationText}>Hủy giữ VIN</Text>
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

        <View style={[styles.searchBarWrap, { backgroundColor: theme.cardGlass, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={18} color={theme.muted} accessible={false} />
          <TextInput
            style={[styles.searchInput, { color: theme.ink }]}
            placeholder="Tìm VIN, dòng xe, màu xe"
            placeholderTextColor={theme.muted}
            value={searchQuery}
            onChangeText={onSearchChange}
            autoCapitalize="none"
            accessibilityLabel="Tìm theo màu, dòng xe hoặc VIN"
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Xóa tìm kiếm kho VIN"
              onPress={onClearSearch}
              hitSlop={HIT_SLOP}
              style={styles.clearBtn}
            >
              <Ionicons name="close-circle" size={19} color={theme.muted} accessible={false} />
            </TouchableOpacity>
          )}
        </View>

        {/* #10 1-Tap Quick Stock Status Filter */}
        <View style={styles.quickFilterRow}>
          {([
            { key: 'ALL' as const, label: `Tất cả (${filterCounts.all})` },
            { key: 'READY' as const, label: `Sẵn giao (${filterCounts.ready})` },
            { key: 'DISPLAY' as const, label: `Trưng bày (${filterCounts.display})` },
            { key: 'HELD' as const, label: `Đang giữ (${filterCounts.held})` },
          ]).map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  hapticSelection();
                  setStatusFilter(chip.key);
                }}
                style={[
                  styles.quickFilterChip,
                  { backgroundColor: theme.surface, borderColor: theme.line },
                  active && { backgroundColor: theme.primary, borderColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.quickFilterText,
                    { color: theme.muted },
                    active && { color: COLORS.white },
                  ]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {chip.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );

  const listEmpty = refreshing && inventory.length === 0 ? (
    <RoleSkeletonCard variant="inventory" count={3} label="Đang tải danh sách kho xe" />
  ) : inventoryError ? (
    <EmptyStateCard
      illustration="inventory"
      title="Chưa thể tải kho xe"
      description={inventoryError}
      actionLabel="Thử tải lại"
      actionIcon="refresh-outline"
      onAction={onRefresh}
    />
  ) : (
    <EmptyStateCard
      illustration="inventory"
      title={
        statusFilter !== 'ALL'
          ? 'Không có xe trong trạng thái này'
          : searchQuery.trim()
          ? `Không tìm thấy xe khớp "${searchQuery.trim()}"`
          : 'Kho xe hiện chưa có phương tiện'
      }
      description="Thử chọn bộ lọc khác, tìm theo dòng xe/màu sắc khác hoặc kéo xuống để đồng bộ lại tồn kho."
      actionLabel={
        statusFilter !== 'ALL'
          ? 'Xem tất cả xe trong kho'
          : searchQuery.trim()
          ? 'Xóa bộ lọc tìm kiếm'
          : undefined
      }
      actionIcon={statusFilter !== 'ALL' ? 'car-sport-outline' : searchQuery.trim() ? 'close-circle-outline' : undefined}
      onAction={
        statusFilter !== 'ALL'
          ? () => setStatusFilter('ALL')
          : searchQuery.trim()
          ? onClearSearch
          : undefined
      }
    />
  );

  return (
    <Animated.FlatList
      data={inventoryError ? [] : filteredInventory}
      keyExtractor={(item) => item.vin}
      renderItem={renderItem}
      extraData={theme.mode}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={listEmpty}
      ListFooterComponent={spacerHeight > 0 ? <View style={{ height: spacerHeight }} /> : undefined}
      onLayout={onScrollViewLayout}
      onContentSizeChange={onContentSizeChange}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: dockBottomInset }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      initialNumToRender={8}
      maxToRenderPerBatch={10}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[theme.interactiveAccent]}
          progressBackgroundColor={theme.surface}
          tintColor={theme.interactiveAccent}
          title="Đang đồng bộ danh sách kho VIN…"
          titleColor={theme.muted}
        />
      }
    />
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  scrollContent: {
    ...STAFF_CONTENT,
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  inventoryHeader: {
    marginBottom: SPACING.xs,
  },
  quickFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  quickFilterChip: {
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  quickFilterText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  vinRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  copyVinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  copyVinText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: theme.ink,
    marginBottom: SPACING.xs,
  },
  subHint: {
    ...TYPOGRAPHY.caption,
    color: COLORS.muted,
    marginBottom: SPACING.sm,
  },
  highlightLead: {
    fontFamily: FONTS.bold,
    color: COLORS.ink,
  },
  fieldLabel: {
    ...TYPOGRAPHY.bodyBold,
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    minHeight: 50,
    marginBottom: SPACING.md,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.text,
  },
  clearBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  vinHoldCard: {
    padding: SPACING.lg,
    borderRadius: AUTOMOTIVE.panelRadius,
    borderWidth: 1.5,
    borderColor: COLORS.seaGlass,
    marginBottom: SPACING.md,
    backgroundColor: COLORS.surfaceGlass,
    ...SHADOWS.card,
  },
  vinCard: {
    borderRadius: AUTOMOTIVE.panelRadius,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
    marginBottom: SPACING.md,
    backgroundColor: COLORS.surfaceGlass,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  vinStage: {
    backgroundColor: theme.stage,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  stageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  colorTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.glassSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    flexShrink: 1,
  },
  colorTagText: {
    flexShrink: 1,
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.ink,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.ink,
  },
  stageCarWrap: {
    alignItems: 'center',
  },
  vinCarThumb: {
    width: '100%',
    aspectRatio: 2.35,
    minHeight: 118,
    maxHeight: 176,
  },
  stageFloorLine: {
    width: '68%',
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(17, 17, 19, 0.12)',
    marginTop: -4,
  },
  vinMetaBar: {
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
  vinCode: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  locationInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  locationText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
  },
  vinDetails: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  carTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: COLORS.ink,
  },
  carVariant: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    marginTop: 2,
  },
  colorSwatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  carPriceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  carPriceCol: {
    flex: 1,
    minWidth: 0,
  },
  carPriceLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: COLORS.muted,
    marginBottom: 2,
  },
  carPrice: {
    fontFamily: FONTS.extraBold,
    fontSize: 23,
    lineHeight: 28,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  carPricePending: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.muted,
  },
  pdiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  pdiBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  holdBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  holdBtnFlex: {
    flex: 1,
    minWidth: 132,
  },
  holdBtn: {
    minHeight: 48,
    paddingHorizontal: SPACING.md,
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
    fontSize: 13,
  },
  conflictBtn: {
    minHeight: 48,
    paddingHorizontal: SPACING.sm,
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.errorBright,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  conflictBtnText: {
    textAlign: 'center',
    fontFamily: FONTS.bold,
    color: COLORS.error,
    fontSize: 13,
  },
  variantSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    minHeight: 52,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 8,
    backgroundColor: theme.canvas,
  },
  variantSelectText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.text,
  },
  variantSelectSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.muted,
    marginTop: 2,
  },
  resetFilterBtn: {
    marginTop: 8,
    minHeight: MOTION.touchMinSize,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1.25,
    borderColor: COLORS.seaGlass,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  resetFilterBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.peacockDark,
    fontSize: 12,
  },
  reservationPanel: {
    borderRadius: AUTOMOTIVE.panelRadius,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  reservationHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    minHeight: 40,
  },
  reservationHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reservationHeading: {
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
  reservationSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  reservationList: {
    marginTop: SPACING.xs,
  },
  reservationRow: {
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: 1,
    gap: 5,
  },
  reservationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  reservationVin: {
    flex: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  reservationBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  reservationBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  reservationMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  reservationLockedNote: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontStyle: 'italic',
  },
  cancelReservationBtn: {
    marginTop: 6,
    minHeight: 44,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.errorBg,
  },
  cancelReservationText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.error,
  },
});
