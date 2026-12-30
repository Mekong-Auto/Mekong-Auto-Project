import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { CustomerVehicle, RecallAlert } from '../types/database';
import { recallRemedyLabel } from '../utils/workshopDisplay';
import { hapticSelection, hapticWarning } from '../utils/haptics';
import { FONTS, MOTION, RADIUS, SHADOWS, SPACING, type RoleThemePalette } from '../theme/tokens';
import { useThemedColors, useThemedStyles, type ThemedColors } from '../theme/RoleThemeContext';

export type RecallPanelItem = Pick<
  RecallAlert,
  'campaign_code' | 'title' | 'description' | 'is_serviced' | 'remedy_type' | 'completion_status' | 'labor_hours'
>;

type ScrollViewHandle = React.ComponentRef<typeof ScrollView>;

function RecallDot({ active }: { active: boolean }) {
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const dotStyle = useAnimatedStyle(() => {
    const targetWidth = active ? 20 : 6;
    const targetOpacity = active ? 1 : 0.35;
    return {
      width: reducedMotion
        ? targetWidth
        : withTiming(targetWidth, { duration: 220, easing: Easing.out(Easing.cubic) }),
      opacity: reducedMotion ? targetOpacity : withTiming(targetOpacity, { duration: 200 }),
    };
  }, [active, reducedMotion]);

  return <Animated.View style={[styles.dot, active && styles.dotActive, dotStyle]} />;
}

/**
 * Compact horizontal paging carousel for recall banners on the Advisor dashboard.
 * Keeps the screen tidy even when a VIN has 2+ active recall campaigns.
 */
export function WorkshopRecallCarousel({
  alerts,
  autoAttachedInDemo,
  onInspect,
  onStartIntake,
}: {
  alerts: RecallPanelItem[];
  autoAttachedInDemo: boolean;
  onInspect: (index: number) => void;
  onStartIntake?: () => void;
}) {
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const pagerRef = useRef<ScrollViewHandle>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const listKey = alerts.map((item) => `${item.campaign_code}-${item.title}`).join('|');
  const [selection, setSelection] = useState<{ key: string; index: number }>({
    key: listKey,
    index: 0,
  });
  const activeIndex = selection.key === listKey ? selection.index : 0;

  useEffect(() => {
    pagerRef.current?.scrollTo({ x: 0, animated: false });
  }, [listKey]);

  if (!alerts.length) return null;

  const hasMultiple = alerts.length > 1;
  const safeIndex = Math.min(activeIndex, alerts.length - 1);

  const jumpTo = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(alerts.length - 1, nextIndex));
    if (clamped === safeIndex) return;
    hapticSelection();
    setSelection({ key: listKey, index: clamped });
    if (cardWidth > 0) {
      pagerRef.current?.scrollTo({ x: clamped * cardWidth, animated: !reducedMotion });
    }
  };

  const handleMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (cardWidth <= 0) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const nextIndex = Math.max(0, Math.min(alerts.length - 1, Math.round(offsetX / cardWidth)));
    if (nextIndex !== activeIndex) {
      hapticSelection();
      setSelection({ key: listKey, index: nextIndex });
    }
  };

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown.duration(320).easing(Easing.out(Easing.cubic))}
      style={styles.carouselShell}
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width);
        if (nextWidth > 0 && nextWidth !== cardWidth) {
          setCardWidth(nextWidth);
        }
      }}
    >
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        scrollEnabled={hasMultiple}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        onMomentumScrollEnd={handleMomentumEnd}
        scrollEventThrottle={16}
      >
        {alerts.map((alert, index) => (
          <Pressable
            key={`${alert.campaign_code}-${index}`}
            style={[styles.bannerSlide, cardWidth > 0 && { width: cardWidth }]}
            onPress={() => onInspect(index)}
            accessibilityRole="button"
            accessibilityLabel={`Xem chi tiết chiến dịch triệu hồi ${alert.campaign_code}: ${alert.title}`}
          >
            <View style={styles.bannerTopRow}>
              <View style={styles.bannerTitleWrap}>
                <Ionicons name="warning" size={16} color={COLORS.warning} />
                <Text
                  style={styles.bannerEyebrow}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  TRIỆU HỒI HÃNG · {alert.campaign_code}
                </Text>
              </View>
              {hasMultiple && (
                <View style={styles.counterPill}>
                  <Text style={styles.counterPillText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    {index + 1}/{alerts.length}
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.bannerName}>{alert.title}</Text>
            {!!alert.description && (
              <Text style={styles.bannerDesc} numberOfLines={2}>
                {alert.description}
              </Text>
            )}
            {(alert.remedy_type || alert.labor_hours != null) && (
              <Text style={styles.bannerMeta}>
                {recallRemedyLabel(alert.remedy_type)}
                {alert.labor_hours != null ? ` · Định mức ${alert.labor_hours} giờ` : ''}
                {alert.remedy_type?.startsWith('INSPECT') ? ' (cần kiểm tra checklist hãng)' : ''}
              </Text>
            )}

            <View style={styles.bannerFooterRow}>
              <View style={styles.bannerFooterLeft}>
                {autoAttachedInDemo ? (
                  <View style={styles.autoTagWrap}>
                    <Ionicons name="checkmark-circle" size={14} color={COLORS.success} />
                    <Text style={styles.autoTagText} numberOfLines={1}>
                      Đã gắn tự động vào lệnh
                    </Text>
                  </View>
                ) : (
                  <View style={styles.inspectHintRow}>
                    <Text style={styles.inspectHintText}>Xem chi tiết</Text>
                    <Ionicons name="chevron-forward" size={14} color={COLORS.warning} />
                  </View>
                )}
              </View>
              {onStartIntake && (
                <TouchableOpacity
                  style={styles.quickIntakeBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Chuyển sang tiếp nhận kèm triệu hồi"
                  onPress={(event) => {
                    event.stopPropagation?.();
                    hapticSelection();
                    onStartIntake();
                  }}
                >
                  <Text style={styles.quickIntakeBtnText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                    Tiếp nhận
                  </Text>
                  <Ionicons name="arrow-forward" size={13} color={COLORS.white} accessible={false} />
                </TouchableOpacity>
              )}
            </View>
          </Pressable>
        ))}
      </ScrollView>

      {hasMultiple && (
        <View style={styles.carouselControls}>
          <TouchableOpacity
            style={[styles.arrowBtn, safeIndex === 0 && styles.arrowBtnDisabled]}
            disabled={safeIndex === 0}
            hitSlop={8}
            onPress={() => jumpTo(safeIndex - 1)}
            accessibilityRole="button"
            accessibilityLabel="Chiến dịch triệu hồi trước"
          >
            <Ionicons
              name="chevron-back"
              size={16}
              color={safeIndex === 0 ? COLORS.placeholder : COLORS.warning}
            />
          </TouchableOpacity>

          <View style={styles.dotsRow}>
            {alerts.map((alert, idx) => (
              <Pressable
                key={`dot-${alert.campaign_code}-${idx}`}
                onPress={() => jumpTo(idx)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Xem triệu hồi ${idx + 1} trên ${alerts.length}`}
              >
                <RecallDot active={idx === safeIndex} />
              </Pressable>
            ))}
            <Text style={styles.swipeHintText} maxFontSizeMultiplier={MOTION.maxFontScale}>
              Vuốt để xem {alerts.length} triệu hồi
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.arrowBtn, safeIndex === alerts.length - 1 && styles.arrowBtnDisabled]}
            disabled={safeIndex === alerts.length - 1}
            hitSlop={8}
            onPress={() => jumpTo(safeIndex + 1)}
            accessibilityRole="button"
            accessibilityLabel="Chiến dịch triệu hồi tiếp theo"
          >
            <Ionicons
              name="chevron-forward"
              size={16}
              color={safeIndex === alerts.length - 1 ? COLORS.placeholder : COLORS.warning}
            />
          </TouchableOpacity>
        </View>
      )}
    </Animated.View>
  );
}

/**
 * Full multi-campaign Recall Detail Modal.
 * Lets advisors swipe or tap campaign pills to inspect 100% details of every recall campaign.
 */
export function WorkshopRecallModal({
  visible,
  alerts,
  vehicle,
  initialIndex = 0,
  liveWorkshop,
  showIntakeAction,
  onClose,
  onStartIntake,
}: {
  visible: boolean;
  alerts: RecallPanelItem[];
  vehicle: CustomerVehicle | null;
  initialIndex?: number;
  liveWorkshop: boolean;
  showIntakeAction: boolean;
  onClose: () => void;
  onStartIntake: () => void;
}) {
  const COLORS = useThemedColors();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const pagerRef = useRef<ScrollViewHandle>(null);
  const [slideWidth, setSlideWidth] = useState(0);
  const clampedInitial = Math.max(0, Math.min(Math.max(alerts.length - 1, 0), initialIndex));
  const [activeIndex, setActiveIndex] = useState(clampedInitial);

  const backdropOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.94);
  const cardY = useSharedValue(16);

  useEffect(() => {
    if (!visible) return;
    hapticWarning();
    if (reducedMotion) {
      backdropOpacity.set(1);
      cardScale.set(1);
      cardY.set(0);
    } else {
      backdropOpacity.set(0);
      cardScale.set(0.94);
      cardY.set(16);
      backdropOpacity.set(withTiming(1, { duration: 200 }));
      cardScale.set(withSpring(1, { damping: 20, stiffness: 260 }));
      cardY.set(withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }));
    }
  }, [backdropOpacity, cardScale, cardY, reducedMotion, visible]);

  useEffect(() => {
    if (!visible || slideWidth <= 0) return;
    const timer = setTimeout(() => {
      pagerRef.current?.scrollTo({ x: clampedInitial * slideWidth, animated: false });
    }, 0);
    return () => clearTimeout(timer);
  }, [clampedInitial, slideWidth, visible]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  const dialogStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
    transform: [{ translateY: cardY.get() }, { scale: cardScale.get() }],
  }));

  if (!visible || !alerts.length) return null;

  const hasMultiple = alerts.length > 1;
  const safeIndex = Math.min(activeIndex, alerts.length - 1);
  const modalMaxWidth = Math.min(width - 28, 460);

  const goToCampaign = (index: number) => {
    const clamped = Math.max(0, Math.min(alerts.length - 1, index));
    if (clamped === safeIndex) return;
    hapticSelection();
    setActiveIndex(clamped);
    if (slideWidth > 0) {
      pagerRef.current?.scrollTo({ x: clamped * slideWidth, animated: !reducedMotion });
    }
  };

  const handleSlideEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (slideWidth <= 0) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const nextIndex = Math.max(0, Math.min(alerts.length - 1, Math.round(offsetX / slideWidth)));
    if (nextIndex !== activeIndex) {
      hapticSelection();
      setActiveIndex(nextIndex);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.modalBackdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng hộp thoại triệu hồi" />
        </Animated.View>

        <Animated.View
          style={[
            styles.modalCard,
            { width: modalMaxWidth, maxHeight: Math.min(height * 0.86, 680) },
            dialogStyle,
          ]}
        >
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.warningIconBadge}>
              <Ionicons name="warning" size={22} color={COLORS.warning} />
            </View>
            <View style={styles.modalHeaderText}>
              <Text style={styles.modalTitle}>
                {hasMultiple
                  ? `Cảnh báo ${alerts.length} chiến dịch triệu hồi`
                  : 'Chi tiết chiến dịch triệu hồi'}
              </Text>
              <Text style={styles.modalSub}>
                {liveWorkshop
                  ? 'Nhắc khách hàng và ghi nhận hạng mục triệu hồi miễn phí khi lập phiếu.'
                  : 'Đã tự động đính kèm hạng mục triệu hồi miễn phí vào Lệnh sửa chữa.'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <Ionicons name="close" size={20} color={COLORS.muted} />
            </TouchableOpacity>
          </View>

          {/* Compact Vehicle Strip */}
          {vehicle && (
            <View style={styles.vehicleStrip}>
              <View style={styles.vehicleStripLeft}>
                <Ionicons name="car-sport-outline" size={15} color={COLORS.ink} />
                <Text style={styles.vehicleStripPlate} numberOfLines={1}>
                  {vehicle.license_plate} · {vehicle.model}
                </Text>
              </View>
              <Text style={styles.vehicleStripVin} numberOfLines={1} selectable>
                {vehicle.vin}
              </Text>
            </View>
          )}

          {/* Campaign Switcher Tabs when >= 2 recalls */}
          {hasMultiple && (
            <View style={styles.switcherWrap}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.switcherRow}
              >
                {alerts.map((item, idx) => {
                  const selected = idx === safeIndex;
                  return (
                    <Pressable
                      key={`tab-${item.campaign_code}-${idx}`}
                      onPress={() => goToCampaign(idx)}
                      style={[styles.switcherPill, selected && styles.switcherPillActive]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[styles.switcherPillNum, selected && styles.switcherPillNumActive]}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        #{idx + 1}
                      </Text>
                      <Text
                        style={[styles.switcherPillCode, selected && styles.switcherPillCodeActive]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        {item.campaign_code}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Swipeable Full Detail Slides */}
          <View
            style={styles.modalPagerBox}
            onLayout={(event) => {
              const nextWidth = Math.round(event.nativeEvent.layout.width);
              if (nextWidth > 0 && nextWidth !== slideWidth) {
                setSlideWidth(nextWidth);
              }
            }}
          >
            <ScrollView
              ref={pagerRef}
              horizontal
              pagingEnabled
              scrollEnabled={hasMultiple}
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              onMomentumScrollEnd={handleSlideEnd}
              scrollEventThrottle={16}
            >
              {alerts.map((alert, idx) => (
                <ScrollView
                  key={`detail-${alert.campaign_code}-${idx}`}
                  style={[styles.detailSlideScroll, slideWidth > 0 && { width: slideWidth }]}
                  contentContainerStyle={styles.detailSlideContent}
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                >
                  <View style={styles.detailCard}>
                    <View style={styles.detailCodeBlock}>
                      <View style={styles.detailCodeTop}>
                        <Text style={styles.detailLabel}>
                          {hasMultiple ? `Mã chiến dịch (${idx + 1}/${alerts.length})` : 'Mã chiến dịch'}
                        </Text>
                        <View
                          style={[
                            styles.statusBadge,
                            alert.is_serviced ? styles.statusBadgeDone : styles.statusBadgePending,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              alert.is_serviced
                                ? styles.statusBadgeTextDone
                                : styles.statusBadgeTextPending,
                            ]}
                            maxFontSizeMultiplier={MOTION.maxFontScale}
                          >
                            {alert.is_serviced ? 'Đã xử lý' : 'Cần triệu hồi'}
                          </Text>
                        </View>
                      </View>
                      <Text selectable style={styles.detailCodeValue}>
                        {alert.campaign_code}
                      </Text>
                    </View>

                    <View style={styles.detailDivider} />

                    <View style={styles.detailSection}>
                      <Text style={styles.detailLabel}>Tên chiến dịch</Text>
                      <Text style={styles.detailPrimaryTitle}>{alert.title}</Text>
                    </View>

                    <View style={styles.detailDivider} />

                    {!!alert.description && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Chi tiết / Phụ tùng</Text>
                        <Text style={styles.detailRowValue}>{alert.description}</Text>
                      </View>
                    )}

                    {!!alert.remedy_type && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Phương án hãng</Text>
                        <Text style={[styles.detailRowValue, styles.detailRowHighlight]}>
                          {recallRemedyLabel(alert.remedy_type)}
                        </Text>
                      </View>
                    )}

                    {alert.labor_hours != null && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Giờ công định mức</Text>
                        <Text style={styles.detailRowValue}>{alert.labor_hours} giờ</Text>
                      </View>
                    )}

                    <View style={styles.detailRow}>
                      <Text style={styles.detailRowLabel}>Trạng thái xử lý</Text>
                      <Text
                        style={[
                          styles.detailRowValue,
                          !alert.is_serviced && styles.detailRowDanger,
                        ]}
                      >
                        {alert.is_serviced
                          ? 'Đã hoàn tất triệu hồi'
                          : 'Chưa thực hiện (Miễn phí hãng)'}
                      </Text>
                    </View>
                  </View>
                </ScrollView>
              ))}
            </ScrollView>
          </View>

          {/* Pager Controls when >= 2 recalls */}
          {hasMultiple && (
            <View style={styles.modalPagerNav}>
              <TouchableOpacity
                style={[styles.modalNavBtn, safeIndex === 0 && styles.modalNavBtnDisabled]}
                disabled={safeIndex === 0}
                onPress={() => goToCampaign(safeIndex - 1)}
                accessibilityRole="button"
                accessibilityLabel="Xem chiến dịch trước"
              >
                <Ionicons
                  name="chevron-back"
                  size={15}
                  color={safeIndex === 0 ? COLORS.placeholder : COLORS.ink}
                />
                <Text
                  style={[styles.modalNavText, safeIndex === 0 && styles.modalNavTextDisabled]}
                >
                  Trước
                </Text>
              </TouchableOpacity>

              <View style={styles.modalDotsWrap}>
                {alerts.map((item, idx) => (
                  <RecallDot key={`mdot-${item.campaign_code}-${idx}`} active={idx === safeIndex} />
                ))}
                <Text style={styles.modalCounterText}>
                  {safeIndex + 1} / {alerts.length}
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.modalNavBtn,
                  safeIndex === alerts.length - 1 && styles.modalNavBtnDisabled,
                ]}
                disabled={safeIndex === alerts.length - 1}
                onPress={() => goToCampaign(safeIndex + 1)}
                accessibilityRole="button"
                accessibilityLabel="Xem chiến dịch sau"
              >
                <Text
                  style={[
                    styles.modalNavText,
                    safeIndex === alerts.length - 1 && styles.modalNavTextDisabled,
                  ]}
                >
                  Sau
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={15}
                  color={safeIndex === alerts.length - 1 ? COLORS.placeholder : COLORS.ink}
                />
              </TouchableOpacity>
            </View>
          )}

          {/* Footer Buttons */}
          <View style={styles.modalFooter}>
            {showIntakeAction ? (
              <>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={onClose}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryBtnText}>Đóng</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    onClose();
                    onStartIntake();
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.primaryBtnText}>Lập phiếu tiếp nhận</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={[styles.primaryBtn, styles.primaryBtnFull]}
                onPress={onClose}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>Đã hiểu</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = (COLORS: ThemedColors, theme: RoleThemePalette) => StyleSheet.create({
  carouselShell: {
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
    borderRadius: RADIUS.card,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  bannerSlide: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  bannerEyebrow: {
    fontFamily: FONTS.bold,
    color: COLORS.warning,
    fontSize: 12,
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  counterPill: {
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  counterPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.warning,
  },
  bannerName: {
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 7,
  },
  bannerDesc: {
    fontFamily: FONTS.medium,
    color: COLORS.muted,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  bannerMeta: {
    fontFamily: FONTS.medium,
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  bannerFooterRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerFooterLeft: {
    flex: 1,
    minWidth: 0,
  },
  quickIntakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.warning,
  },
  quickIntakeBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.white,
  },
  autoTagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  autoTagText: {
    fontFamily: FONTS.bold,
    color: COLORS.success,
    fontSize: 12,
    flexShrink: 1,
  },
  inspectHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  inspectHintText: {
    fontFamily: FONTS.bold,
    color: COLORS.warning,
    fontSize: 12,
  },
  carouselControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.warningBg,
    backgroundColor: theme.isDark ? 'rgba(86, 64, 31, 0.34)' : 'rgba(230, 207, 175, 0.34)',
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.warningBg,
  },
  arrowBtnDisabled: {
    opacity: 0.45,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.warning,
  },
  dotActive: {
    backgroundColor: COLORS.warning,
  },
  swipeHintText: {
    marginLeft: 4,
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.warning,
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  modalBackdrop: {
    backgroundColor: COLORS.backdrop,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 20,
    ...SHADOWS.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  warningIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.warningBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderText: {
    flex: 1,
  },
  modalTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.ink,
  },
  modalSub: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.muted,
    marginTop: 4,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.mist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleStrip: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  vehicleStripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  vehicleStripPlate: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    flexShrink: 1,
  },
  vehicleStripVin: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
  },
  switcherWrap: {
    marginTop: 12,
  },
  switcherRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  switcherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    maxWidth: 210,
  },
  switcherPillActive: {
    backgroundColor: COLORS.warningSoft,
    borderColor: COLORS.warningBright,
    borderWidth: 1.5,
  },
  switcherPillNum: {
    fontFamily: FONTS.extraBold,
    fontSize: 12,
    color: COLORS.warning,
  },
  switcherPillNumActive: {
    color: COLORS.warning,
  },
  switcherPillCode: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.ink,
    flexShrink: 1,
  },
  switcherPillCodeActive: {
    color: COLORS.ink,
    fontFamily: FONTS.bold,
  },
  modalPagerBox: {
    marginTop: 12,
    flexShrink: 1,
  },
  detailSlideScroll: {
    maxHeight: 330,
  },
  detailSlideContent: {
    paddingBottom: 2,
  },
  detailCard: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 14,
  },
  detailCodeBlock: {
    gap: 6,
  },
  detailCodeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusBadgePending: {
    backgroundColor: COLORS.warningBg,
  },
  statusBadgeDone: {
    backgroundColor: COLORS.successBg,
  },
  statusBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  statusBadgeTextPending: {
    color: COLORS.warning,
  },
  statusBadgeTextDone: {
    color: COLORS.successStrong,
  },
  detailCodeValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    color: COLORS.ink,
  },
  detailDivider: {
    height: 1,
    backgroundColor: COLORS.line,
    marginVertical: 11,
  },
  detailSection: {
    gap: 4,
  },
  detailPrimaryTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.ink,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 5,
  },
  detailRowLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.muted,
    flexShrink: 0,
  },
  detailRowValue: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.ink,
    textAlign: 'right',
    flex: 1,
  },
  detailRowHighlight: {
    color: COLORS.warning,
    fontFamily: FONTS.bold,
  },
  detailRowDanger: {
    color: COLORS.error,
    fontFamily: FONTS.bold,
  },
  modalPagerNav: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  modalNavBtnDisabled: {
    opacity: 0.45,
  },
  modalNavText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.ink,
  },
  modalNavTextDisabled: {
    color: COLORS.placeholder,
  },
  modalDotsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalCounterText: {
    marginLeft: 4,
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.muted,
  },
  modalFooter: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.mist,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.ink,
  },
  primaryBtn: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnFull: {
    flex: 1,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
});
