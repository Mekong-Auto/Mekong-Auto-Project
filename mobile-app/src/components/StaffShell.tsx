// src/components/StaffShell.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { AUTOMOTIVE, COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { hapticLight } from '../utils/haptics';

const logoLight = require('../../assets/images/brand/logo-lockup.webp');
const logoDark = require('../../assets/images/brand/logo-lockup-dark.webp');
const emblemLight = require('../../assets/images/brand/emblem-light.webp');

export function MekongBrand({
  width = 146,
  variant = 'light',
  tintColor,
}: {
  width?: number;
  variant?: 'light' | 'dark';
  tintColor?: string;
}) {
  return (
    <Image
      source={variant === 'dark' ? logoDark : logoLight}
      style={{ width, aspectRatio: 900 / 222, maxWidth: '100%' }}
      contentFit="contain"
      tintColor={tintColor}
      accessibilityLabel="Mekong Auto 3S"
      accessible
    />
  );
}

/**
 * Sticky Bright Porcelain Header (Bản A — Trắng Sứ Tinh Khiết) that joins StaffOverview
 * seamlessly and collapses into a crisp white showroom top bar with the on-light Mekong emblem.
 */
export function StaffHeader({
  onLogout,
  disabled = false,
  scrollY,
  canopyHeight,
  compactTitle,
  compactSubtitle,
  rightAction,
}: {
  onLogout: () => void;
  disabled?: boolean;
  scrollY?: SharedValue<number>;
  canopyHeight?: SharedValue<number>;
  compactTitle?: string;
  compactSubtitle?: string;
  rightAction?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const hasCollapsible = Boolean(scrollY && compactTitle);

  const fullLogoStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { opacity: 1 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const start = Math.max(24, threshold - 125);
    const end = Math.max(start + 55, threshold - 55);
    const opacity = interpolate(scrollY.get(), [start, end], [1, 0], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.get(), [start, end], [0, -6], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  const compactEmblemStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { opacity: 0 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const start = Math.max(56, threshold - 85);
    const end = Math.max(start + 55, threshold - 18);
    const opacity = interpolate(scrollY.get(), [start, end], [0, 1], Extrapolation.CLAMP);
    const scale = interpolate(scrollY.get(), [start, end], [0.84, 1], Extrapolation.CLAMP);
    return { opacity, transform: [{ scale }] };
  });

  const compactCenterStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { opacity: 0 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const start = Math.max(56, threshold - 85);
    const end = Math.max(start + 55, threshold - 18);
    const opacity = interpolate(scrollY.get(), [start, end], [0, 1], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.get(), [start, end], [10, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }] };
  });

  const collapsedShellStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const r = interpolate(scrollY.get(), [threshold - 4, threshold + 16], [0, 20], Extrapolation.CLAMP);
    return {
      borderBottomLeftRadius: r,
      borderBottomRightRadius: r,
    };
  });

  const collapsedRimStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { opacity: 0 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const opacity = interpolate(scrollY.get(), [threshold - 4, threshold + 16], [0, 1], Extrapolation.CLAMP);
    return { opacity };
  });

  return (
    <Animated.View style={[styles.header, { paddingTop: insets.top }, collapsedShellStyle]}>
      <StatusBar style="dark" />
      <View style={styles.headerInner}>
        {/* Left slot: Full on-light logo crossfades into compact Mekong Emblem when collapsed */}
        <View style={styles.leftSlot}>
          <Animated.View style={fullLogoStyle}>
            <MekongBrand width={128} variant="light" />
          </Animated.View>
          {hasCollapsible && (
            <Animated.View style={[styles.compactEmblemWrap, compactEmblemStyle]} pointerEvents="none">
              <View style={styles.compactEmblemCircle}>
                <Image source={emblemLight} style={styles.compactEmblemImg} contentFit="contain" accessible={false} />
              </View>
            </Animated.View>
          )}
        </View>

        {/* Center slot: Collapses in cleanly with crisp Title + tabular KPI readout */}
        {hasCollapsible && (
          <Animated.View style={[styles.compactCenter, compactCenterStyle]} pointerEvents="none">
            <Text style={styles.compactTitle} numberOfLines={1} maxFontSizeMultiplier={1.15}>
              {compactTitle}
            </Text>
            {!!compactSubtitle && (
              <Text style={styles.compactSubtitle} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                {compactSubtitle}
              </Text>
            )}
          </Animated.View>
        )}

        {/* Right slot: Optional quick action + clean Porcelain Logout pill */}
        <View style={styles.rightSlot}>
          {rightAction}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đăng xuất"
            accessibilityState={{ disabled }}
            disabled={disabled}
            hitSlop={HIT_SLOP}
            onPress={() => {
              hapticLight();
              onLogout();
            }}
            style={({ pressed }) => [styles.logout, (pressed || disabled) && styles.dimmed]}
          >
            <Ionicons name="log-out-outline" size={15} color={COLORS.peacockDark} accessible={false} />
            <Text style={styles.logoutText} maxFontSizeMultiplier={1.2}>
              Thoát
            </Text>
          </Pressable>
        </View>
      </View>
      <Animated.View pointerEvents="none" style={[styles.collapsedRim, collapsedRimStyle]} />
    </Animated.View>
  );
}

/**
 * Guarantees that any scrollable screen has enough bottom slack to scroll completely past
 * StaffOverview so the header finishes collapsing cleanly (never stuck half-collapsed at the bottom).
 */
export function useCanopyScrollSlack(canopyHeight?: SharedValue<number>) {
  const [spacerHeight, setSpacerHeight] = useState(0);
  const spacerRef = useRef(0);
  const viewportRef = useRef(0);
  const contentRef = useRef(0);
  const canopyPxRef = useRef(216);

  const recompute = useCallback(() => {
    const viewport = viewportRef.current;
    const totalContent = contentRef.current;
    if (viewport <= 0 || totalContent <= 0) return;
    const naturalContent = Math.max(0, totalContent - spacerRef.current);
    const naturalMaxScroll = naturalContent - viewport;
    const minFullCollapseScroll = Math.max(120, canopyPxRef.current) + 24;
    const next =
      naturalMaxScroll > 4 && naturalMaxScroll < minFullCollapseScroll
        ? Math.ceil(minFullCollapseScroll - naturalMaxScroll)
        : 0;
    if (Math.abs(next - spacerRef.current) > 2) {
      spacerRef.current = next;
      setSpacerHeight(next);
    }
  }, []);

  const onScrollViewLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = Math.round(event.nativeEvent.layout.height);
      if (height > 0 && height !== viewportRef.current) {
        viewportRef.current = height;
        recompute();
      }
    },
    [recompute],
  );

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      const rounded = Math.round(height);
      if (rounded > 0 && rounded !== contentRef.current) {
        contentRef.current = rounded;
        recompute();
      }
    },
    [recompute],
  );

  const onCanopyHeightMeasured = useCallback(
    (height: number) => {
      const rounded = Math.round(height);
      if (canopyHeight) {
        canopyHeight.set(rounded);
      }
      if (rounded > 0 && Math.abs(rounded - canopyPxRef.current) > 1) {
        canopyPxRef.current = rounded;
        recompute();
      }
    },
    [canopyHeight, recompute],
  );

  return {
    spacerHeight,
    onScrollViewLayout,
    onContentSizeChange,
    onCanopyHeightMeasured,
  };
}

/**
 * Bright Porcelain Telemetry Canopy (Bản A — Trắng Sứ Tinh Khiết).
 * Pure white top fading subtly into sea-glass mist (#FFFFFF → #F4FAFB) with an
 * architectural diagonal sheen and crisp #D4E6EA bottom rim.
 */
export function StaffOverview({
  title,
  context,
  status,
  action,
  scrollY,
  canopyHeight,
  onHeightMeasured,
  children,
}: {
  title: string;
  context: string;
  status?: string;
  action?: ReactNode;
  scrollY?: SharedValue<number>;
  canopyHeight?: SharedValue<number>;
  onHeightMeasured?: (height: number) => void;
  children?: ReactNode;
}) {
  const heroInnerStyle = useAnimatedStyle(() => {
    if (!scrollY) return { opacity: 1 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const end = Math.max(115, threshold - 38);
    const opacity = interpolate(scrollY.get(), [0, end], [1, 0.08], Extrapolation.CLAMP);
    const scale = interpolate(scrollY.get(), [0, end], [1, 0.97], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.get(), [0, end], [0, -10], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale }],
    };
  });

  const isWarningStatus = Boolean(
    status && (status.toLowerCase().includes('mẫu') || status.toLowerCase().includes('ngắt') || status.toLowerCase().includes('lỗi')),
  );

  return (
    <View
      style={styles.canopy}
      onLayout={(e) => {
        const measured = e.nativeEvent.layout.height;
        if (onHeightMeasured) {
          onHeightMeasured(measured);
        } else if (canopyHeight) {
          canopyHeight.set(measured);
        }
      }}
    >
      {/* Porcelain white-to-mist plane with an architectural subtle sea-glass facet */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="canopyPorcelainBase" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={AUTOMOTIVE.canopyTop} />
              <Stop offset="100%" stopColor={AUTOMOTIVE.canopyBottom} />
            </LinearGradient>
            <LinearGradient id="canopyPorcelainFacet" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={COLORS.seaGlass} stopOpacity="0" />
              <Stop offset="34%" stopColor={COLORS.seaGlass} stopOpacity="0.065" />
              <Stop offset="100%" stopColor={COLORS.seaGlass} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="240" fill="url(#canopyPorcelainBase)" />
          <Polygon points="210,0 400,0 400,240 135,240" fill="url(#canopyPorcelainFacet)" />
        </Svg>
      </View>

      <Animated.View style={[styles.canopyInner, heroInnerStyle]}>
        <View style={styles.contextRow}>
          <Text style={styles.context} maxFontSizeMultiplier={MOTION.maxFontScale}>
            {context}
          </Text>
          {status && (
            <View
              style={[
                styles.statusPill,
                isWarningStatus ? styles.statusPillWarning : styles.statusPillLive,
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: isWarningStatus ? COLORS.warningBright : COLORS.success },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: isWarningStatus ? COLORS.warning : COLORS.success },
                ]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                {status}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            style={styles.title}
            maxFontSizeMultiplier={MOTION.maxFontScale}
          >
            {title}
          </Text>
          {action}
        </View>
        {children && <View style={styles.canopyChildren}>{children}</View>}
      </Animated.View>
      <View pointerEvents="none" style={styles.canopyBottomLine} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: AUTOMOTIVE.canopyTop,
    zIndex: 20,
    overflow: 'hidden',
  },
  headerInner: {
    ...STAFF_CONTENT,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    minHeight: 54,
  },
  leftSlot: {
    justifyContent: 'center',
    position: 'relative',
  },
  compactEmblemWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  compactEmblemCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.seaGlassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactEmblemImg: {
    width: 22,
    height: 18,
  },
  compactCenter: {
    position: 'absolute',
    left: 60,
    right: 98,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    lineHeight: 19,
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  compactSubtitle: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 15,
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 42,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: '#F1F7F8',
    borderWidth: 1,
    borderColor: '#D2E5E9',
  },
  dimmed: { opacity: 0.58 },
  logoutText: { fontFamily: FONTS.semibold, fontSize: 12, color: COLORS.peacockDark },
  collapsedRim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: AUTOMOTIVE.canopyBorder,
  },
  canopy: {
    marginHorizontal: -SPACING.lg,
    marginTop: -SPACING.lg,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xl,
    backgroundColor: AUTOMOTIVE.canopyTop,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
  canopyBottomLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: AUTOMOTIVE.canopyBorder,
  },
  canopyInner: {
    gap: 4,
  },
  contextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 10,
    rowGap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: 2,
  },
  title: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.9,
    color: COLORS.ink,
  },
  context: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: COLORS.muted,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusPillLive: {
    backgroundColor: COLORS.successSoft,
    borderColor: COLORS.successBg,
  },
  statusPillWarning: {
    backgroundColor: COLORS.warningSoft,
    borderColor: COLORS.warningBg,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 15,
  },
  canopyChildren: {
    marginTop: SPACING.md,
  },
});
