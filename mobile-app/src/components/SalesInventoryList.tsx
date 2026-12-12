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
import { VehicleStage } from './AutomotiveSurface';
import { EmptyStateCard } from './EmptyStateCard';
import { MotionPressable } from './MotionPrimitives';
import { useCanopyScrollSlack } from './StaffShell';
import { VehicleThumbnail } from './VehicleThumbnail';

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
    default:
      return status;
  }
};

const getColorSwatchHex = (colorName: string): string => {
  const norm = colorName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
  if (norm.includes('do')) return '#dc2626';
  if (norm.includes('trang')) return '#f8fafc';
  if (norm.includes('den')) return '#0f172a';
  if (norm.includes('xanh')) return '#2563eb';
  return '#64748b';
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
  onScroll,
}: SalesInventoryListProps) {
  const showDevConflictSimulator = Boolean(typeof __DEV__ !== 'undefined' && __DEV__ && useMockApi);
  const { spacerHeight, onScrollViewLayout, onContentSizeChange } = useCanopyScrollSlack(canopyHeight);

  const renderItem = useCallback(
    ({ item: car }: { item: VehicleInventoryItem }) => {
      const isHeld = car.status === 'HOLD' || Boolean(heldUntil[car.vin]);
      const isUnavailable = unavailableVins.has(car.vin);
      const isIncoming = car.status === 'INCOMING';
      const canHold =
        !isHeld &&
        !isUnavailable &&
        (useMockApi
          ? car.status !== 'TEST_DRIVE'
          : ['INCOMING', 'IN_WAREHOUSE', 'DISPLAY'].includes(car.status));
      const swatchColor = getColorSwatchHex(car.color);

      return (
        <View style={styles.vinCard}>
          <VehicleStage style={styles.vinStage}>
            <VehicleThumbnail
              imageUrl={car.image_url ?? car.imageUrl}
              modelName={`${car.model_name} ${car.variant_name}`}
              color={car.color}
              style={styles.vinCarThumb}
            />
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
                maxFontSizeMultiplier={MOTION.maxFontScale}
                style={[
                  styles.statusPillText,
                  isHeld || isUnavailable
                    ? { color: COLORS.error }
                    : isIncoming
                    ? { color: COLORS.warning }
                    : { color: COLORS.successStrong },
                ]}
              >
                {isUnavailable
                  ? 'Không còn khả dụng'
                  : formatInventoryStatusVi(isHeld ? 'HOLD' : car.status)}
              </Text>
            </View>
          </VehicleStage>

          <View style={styles.vinDetails}>
            <Text style={styles.carTitle}>{car.model_name}</Text>
            <Text style={styles.carVariant}>{car.variant_name}</Text>
            <Text selectable style={styles.vinCode}>
              VIN · {car.vin}
            </Text>
            <View style={styles.carSpecRow}>
              <View style={styles.carSpecChip}>
                <View style={[styles.colorSwatchDot, { backgroundColor: swatchColor }]} />
                <Text style={styles.carSpecText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                  {car.color}
                </Text>
              </View>
              <View style={styles.carSpecChip}>
                <Ionicons name="location-outline" size={14} color={COLORS.muted} accessible={false} />
                <Text style={styles.carSpecText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                  {car.location}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.carPriceRow}>
            <Text style={styles.carPriceLabel}>Giá niêm yết</Text>
            <Text style={styles.carPrice}>
              {(car.listed_price ?? 0).toLocaleString('vi-VN')} đ
            </Text>
          </View>

          {canHold && (
            <View style={styles.holdBtnRow}>
              <MotionPressable
                haptic="medium"
                style={styles.holdBtnFlex}
                contentStyle={styles.holdBtn}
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
      );
    },
    [heldUntil, onHoldVin, showDevConflictSimulator, unavailableVins, useMockApi, workingVin],
  );

  const listHeader = (
    <View>
      {header}
      <View style={styles.inventoryHeader}>
        <Text style={styles.sectionTitle}>Tồn kho theo số khung (VIN)</Text>
        <Text style={styles.subHint}>
          Khách hàng đang chọn:{' '}
          <Text style={styles.highlightLead}>
            {selectedLead?.customer_name ?? 'Chưa chọn khách hàng'}
          </Text>
        </Text>

        {workingVin && (
          <ActivityIndicator
            color={COLORS.ink}
            style={{ marginBottom: SPACING.sm }}
            accessibilityLabel="Đang xử lý yêu cầu giữ VIN"
          />
        )}

        {vinHoldSelection && vinHoldSelection.lead.lead_id === selectedLead?.lead_id && (
          <View style={styles.vinCard}>
            <Text style={styles.fieldLabel}>Chọn báo giá để giữ VIN</Text>
            <Text style={styles.subHint}>
              {vinHoldSelection.car.vin} · {vinHoldSelection.lead.customer_name}
            </Text>
            {vinHoldSelection.quotations.map((quote) => (
              <TouchableOpacity
                key={quote.quotation_id}
                style={styles.variantSelectBtn}
                accessibilityRole="button"
                accessibilityState={{ disabled: workingVin }}
                disabled={workingVin}
                onPress={() => onConfirmVinHold(vinHoldSelection, quote)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.variantSelectText}>
                    Giữ VIN với {quote.quotation_code ?? quote.quotation_id}
                  </Text>
                  <Text style={styles.variantSelectSub}>{formatMoney(quote.total_amount)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.muted} accessible={false} />
              </TouchableOpacity>
            ))}
            <MotionPressable
              haptic="light"
              disabled={workingVin}
              onPress={onCancelVinHold}
              contentStyle={styles.resetFilterBtn}
            >
              <Text style={styles.resetFilterBtnText}>Hủy chọn báo giá</Text>
            </MotionPressable>
          </View>
        )}

        <View style={styles.searchBarWrap}>
          <Ionicons name="search-outline" size={18} color={COLORS.muted} accessible={false} />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm VIN, dòng xe, màu xe"
            placeholderTextColor={COLORS.placeholder}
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
              <Ionicons name="close-circle" size={19} color={COLORS.muted} accessible={false} />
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
      contentContainerStyle={styles.scrollContent}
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
          colors={[COLORS.ink]}
          tintColor={COLORS.ink}
          title="Đang đồng bộ danh sách kho VIN…"
          titleColor={COLORS.muted}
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
  vinCard: {
    padding: SPACING.md,
    borderRadius: AUTOMOTIVE.panelRadius,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
    marginBottom: SPACING.md,
    backgroundColor: COLORS.white,
    ...SHADOWS.card,
  },
  vinStage: {
    position: 'relative',
    paddingTop: 28,
    paddingHorizontal: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  vinCarThumb: {
    aspectRatio: 2.35,
    minHeight: 106,
    maxHeight: 220,
  },
  statusPill: {
    alignSelf: 'flex-start',
    position: 'absolute',
    top: SPACING.sm,
    left: SPACING.sm,
    maxWidth: '92%',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  statusPillText: {
    ...TYPOGRAPHY.badge,
  },
  vinDetails: { marginTop: SPACING.md },
  carTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 21,
    lineHeight: 28,
    color: AUTOMOTIVE.midnight,
  },
  carVariant: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: AUTOMOTIVE.steel,
  },
  vinCode: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 18,
    color: AUTOMOTIVE.steel,
    marginTop: SPACING.xs,
  },
  carSpecRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  carSpecChip: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: AUTOMOTIVE.canvas,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
  },
  colorSwatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  carSpecText: {
    flexShrink: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.text,
  },
  carPriceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  carPriceLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.muted,
  },
  carPrice: {
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
    color: AUTOMOTIVE.midnight,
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
    backgroundColor: COLORS.ink,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  resetFilterBtnText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 12,
  },
});
