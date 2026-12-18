// src/components/SalesInventoryList.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, type ReactElement } from 'react';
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
import {
  AUTOMOTIVE,
  COLORS,
  FONTS,
  HIT_SLOP,
  MOTION,
  RADIUS,
  SHADOWS,
  SPACING,
  STAFF_CONTENT,
  TYPOGRAPHY,
} from '../theme/tokens';
import type { Lead, VehicleInventoryItem, VehicleInventoryStatus } from '../types/database';
import type { SalesQuotationRecord } from '../services/salesService';
import { type DockScrollSlackBridge, useDockBottomInset } from './AutomotiveSurface';
import { EmptyStateCard } from './EmptyStateCard';
import { MotionPressable, StaggeredEntrance } from './MotionPrimitives';
import { useCanopyScrollSlack } from './StaffShell';
import { VehicleThumbnail } from './VehicleThumbnail';
import { useRoleTheme } from '../theme/RoleThemeContext';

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

const formatPdiStatusVi = (status: VehicleInventoryItem['pdi_status']): { label: string; color: string; bg: string } => {
  switch (status) {
    case 'PASSED':
      return { label: 'PDI đạt', color: COLORS.success, bg: COLORS.successSoft };
    case 'FAILED':
      return { label: 'PDI chưa đạt', color: COLORS.error, bg: COLORS.errorSoft };
    default:
      return { label: 'Chờ PDI', color: COLORS.warning, bg: COLORS.warningSoft };
  }
};

const getColorSwatchHex = (colorName?: string): string => {
  const norm = (colorName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
  if (norm.includes('do')) return '#B83B3B';
  if (norm.includes('trang')) return '#F7FAFB';
  if (norm.includes('den')) return '#1C2022';
  if (norm.includes('xanh')) return '#1B5E7A';
  return '#637C80';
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
  selectedLead: Lead | null;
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
  selectedLead,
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
  useMockApi,
  refreshing,
  onRefresh,
  formatMoney,
  canopyHeight,
  dockSlackBridge,
  onScroll,
}: SalesInventoryListProps) {
  const theme = useRoleTheme();
  const showDevConflictSimulator = Boolean(typeof __DEV__ !== 'undefined' && __DEV__ && useMockApi);
  const dockBottomInset = useDockBottomInset();
  const { spacerHeight, onScrollViewLayout, onContentSizeChange } = useCanopyScrollSlack(
    canopyHeight,
    dockSlackBridge,
  );

  const renderItem = useCallback(
    ({ item: car, index }: { item: VehicleInventoryItem; index: number }) => {
      const isContracted = Boolean(car.has_contract) || car.status === 'SOLD' || car.status === 'DELIVERED';
      const isHeld =
        !isContracted &&
        (car.status === 'HOLD' || Boolean(car.has_active_reservation) || Boolean(heldUntil[car.vin]));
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
      const swatchColor = getColorSwatchHex(colorLabel);
      const statusDotColor =
        isContracted || isHeld || isUnavailable
          ? COLORS.error
          : isIncoming
          ? COLORS.warningBright
          : COLORS.success;
      const statusLabel = isUnavailable
        ? 'Không khả dụng'
        : car.has_contract && car.status !== 'SOLD' && car.status !== 'DELIVERED'
        ? 'Đã ký hợp đồng'
        : formatInventoryStatusVi(isHeld ? 'HOLD' : car.status);
      const pdiInfo = formatPdiStatusVi(car.pdi_status);
      const hasListedPrice = typeof car.listed_price === 'number' && car.listed_price > 0;

      return (
        <StaggeredEntrance delay={index < 5 ? index * 32 : 0}>
        <View style={[styles.vinCard, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }]}>
          <View style={[styles.vinStage, { backgroundColor: theme.stage }]}>
            <View style={styles.stageTopRow}>
              <View style={[styles.colorTag, { borderColor: theme.line }]}>
                <View style={[styles.colorSwatchDot, { backgroundColor: swatchColor }]} />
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
            <View style={styles.locationInline}>
              <Ionicons name="location-outline" size={13} color={theme.muted} accessible={false} />
              <Text style={[styles.locationText, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale} numberOfLines={1}>
                {locationLabel}
              </Text>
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
        </StaggeredEntrance>
      );
    },
    [heldUntil, onHoldVin, showDevConflictSimulator, theme, unavailableVins, useMockApi, workingVin],
  );

  const listHeader = (
    <View>
      {header}
      <View style={styles.inventoryHeader}>
        <Text style={[styles.sectionTitle, { color: theme.ink }]}>Tồn kho theo số khung (VIN)</Text>
        <Text style={[styles.subHint, { color: theme.muted }]}>
          Khách hàng đang chọn:{' '}
          <Text style={[styles.highlightLead, { color: theme.ink }]}>
            {selectedLead?.customer_name ?? 'Chưa chọn khách hàng'}
          </Text>
        </Text>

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
      </View>
    </View>
  );

  const listEmpty = inventoryError ? (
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
        searchQuery.trim()
          ? `Không tìm thấy xe khớp "${searchQuery.trim()}"`
          : 'Kho xe hiện chưa có phương tiện'
      }
      description="Thử tìm theo dòng xe, màu sắc khác hoặc kéo xuống để đồng bộ lại tồn kho."
      actionLabel={searchQuery.trim() ? 'Xóa bộ lọc tìm kiếm' : undefined}
      actionIcon={searchQuery.trim() ? 'close-circle-outline' : undefined}
      onAction={searchQuery.trim() ? onClearSearch : undefined}
    />
  );

  return (
    <Animated.FlatList
      data={inventoryError ? [] : inventory}
      keyExtractor={(item) => item.vin}
      renderItem={renderItem}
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
          colors={[theme.primary]}
          progressBackgroundColor={COLORS.white}
          tintColor={theme.primary}
          title="Đang đồng bộ danh sách kho VIN…"
          titleColor={theme.muted}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...STAFF_CONTENT,
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  inventoryHeader: {
    marginBottom: SPACING.xs,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: AUTOMOTIVE.midnight,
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
    backgroundColor: AUTOMOTIVE.glass,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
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
    backgroundColor: AUTOMOTIVE.stage,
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
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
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
    backgroundColor: COLORS.white,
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
    borderColor: AUTOMOTIVE.border,
    marginBottom: 8,
    backgroundColor: AUTOMOTIVE.canvas,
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
});
