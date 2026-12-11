// src/components/StaffShell.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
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
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { hapticLight } from '../utils/haptics';

const logoLight = require('../../assets/images/brand/logo-lockup.webp');
const logoDark = require('../../assets/images/brand/logo-lockup-dark.webp');
const emblemDark = require('../../assets/images/brand/emblem-dark.webp');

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
 * Sticky Obsidian-to-Royal-Cobalt Mesh Header that seamlessly joins StaffOverview when expanded
 * and smoothly morphs into a compact rounded mesh-gradient pill bar when scrolling down.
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
    const scale = interpolate(scrollY.get(), [start, end], [0.82, 1], Extrapolation.CLAMP);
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
    const r = interpolate(scrollY.get(), [threshold - 4, threshold + 16], [0, 22], Extrapolation.CLAMP);
    return {
      borderBottomLeftRadius: r,
      borderBottomRightRadius: r,
    };
  });

  const collapsedMeshStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { opacity: 0 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const opacity = interpolate(scrollY.get(), [threshold - 92, threshold - 6], [0, 1], Extrapolation.CLAMP);
    return { opacity };
  });

  const collapsedRimStyle = useAnimatedStyle(() => {
    if (!scrollY || !hasCollapsible) return { opacity: 0 };
    const threshold = canopyHeight ? Math.max(120, canopyHeight.get()) : 216;
    const opacity = interpolate(scrollY.get(), [threshold - 4, threshold + 16], [0, 1], Extrapolation.CLAMP);
    return { opacity };
  });

  return (
    <Animated.View style={[styles.header, { paddingTop: insets.top }, collapsedShellStyle]}>
      {/* Seamless top base matching StaffOverview top edge (#08090B -> #131418) */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 400 100" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="hdrExpandedBase" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#08090B" />
              <Stop offset="100%" stopColor="#131418" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="100" fill="url(#hdrExpandedBase)" />
        </Svg>
      </View>

      {/* Obsidian Black to Platinum-White Mist Mesh Gradient fading in cleanly when collapsed */}
      {hasCollapsible && (
        <Animated.View style={[StyleSheet.absoluteFill, collapsedMeshStyle]} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 400 100" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="hdrCollapsedBase" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#08090B" />
                <Stop offset="48%" stopColor="#1D1F24" />
                <Stop offset="100%" stopColor="#434750" />
              </LinearGradient>
              <RadialGradient id="hdrCollapsedGlowL" cx="18%" cy="100%" rx="54%" ry="88%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                <Stop offset="60%" stopColor="#E4E4E7" stopOpacity="0.1" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="hdrCollapsedGlowR" cx="84%" cy="94%" rx="46%" ry="82%">
                <Stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.24" />
                <Stop offset="100%" stopColor="#F4F4F5" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="100" fill="url(#hdrCollapsedBase)" />
            <Rect x="0" y="0" width="400" height="100" fill="url(#hdrCollapsedGlowL)" />
            <Rect x="0" y="0" width="400" height="100" fill="url(#hdrCollapsedGlowR)" />
          </Svg>
        </Animated.View>
      )}

      <View style={styles.headerInner}>
        {/* Left slot: Full logo crossfades into compact Mekong Emblem when collapsed */}
        <View style={styles.leftSlot}>
          <Animated.View style={fullLogoStyle}>
            <MekongBrand width={132} variant="dark" />
          </Animated.View>
          {hasCollapsible && (
            <Animated.View style={[styles.compactEmblemWrap, compactEmblemStyle]} pointerEvents="none">
              <View style={styles.compactEmblemCircle}>
                <Image source={emblemDark} style={styles.compactEmblemImg} contentFit="contain" accessible={false} />
              </View>
            </Animated.View>
          )}
        </View>

        {/* Center slot: Collapses in cleanly with crisp white Title + high-contrast KPI summary */}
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

        {/* Right slot: Optional quick action + luminous frosted-glass Logout pill */}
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
            <Ionicons name="log-out-outline" size={16} color={COLORS.white} accessible={false} />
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
 * Screens that already fit on 1 viewport stay unscrollable with 0 extra space.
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
 * Scroll-driven Obsidian-to-Platinum Mesh Gradient Canopy wrapping role title + TodaySummaryBar KPIs.
 * High-contrast ice-white labels guarantee effortless outdoor sunlight legibility.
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
    const scale = interpolate(scrollY.get(), [0, end], [1, 0.96], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.get(), [0, end], [0, -10], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale }],
    };
  });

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
      {/* Seamless Obsidian Black -> Platinum-White Mist Mesh Gradient (zero navy tint) */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="canopyMeshBase" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#131418" />
              <Stop offset="48%" stopColor="#23252B" />
              <Stop offset="100%" stopColor="#464A54" />
            </LinearGradient>
            <RadialGradient id="canopyOrbLeft" cx="16%" cy="96%" rx="60%" ry="60%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
              <Stop offset="58%" stopColor="#E4E4E7" stopOpacity="0.1" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="canopyOrbRight" cx="86%" cy="88%" rx="52%" ry="56%">
              <Stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.24" />
              <Stop offset="100%" stopColor="#F4F4F5" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="240" fill="url(#canopyMeshBase)" />
          <Rect x="0" y="0" width="400" height="240" fill="url(#canopyOrbLeft)" />
          <Rect x="0" y="0" width="400" height="240" fill="url(#canopyOrbRight)" />
        </Svg>
      </View>

      <Animated.View style={[styles.canopyInner, heroInnerStyle]}>
        <View style={styles.contextRow}>
          <Text style={styles.context} maxFontSizeMultiplier={MOTION.maxFontScale}>
            {context}
          </Text>
          {status && (
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText} maxFontSizeMultiplier={MOTION.maxFontScale}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#08090B',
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
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactEmblemImg: {
    width: 24,
    height: 20,
  },
  compactCenter: {
    position: 'absolute',
    left: 64,
    right: 98,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTitle: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    lineHeight: 19,
    color: COLORS.white,
    letterSpacing: -0.3,
  },
  compactSubtitle: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 15,
    color: '#F4F4F5',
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
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderTopColor: 'rgba(255, 255, 255, 0.38)',
  },
  dimmed: { opacity: 0.62 },
  logoutText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.white },
  collapsedRim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  canopy: {
    marginHorizontal: -SPACING.lg,
    marginTop: -SPACING.lg,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
    backgroundColor: '#131418',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  canopyInner: {
    gap: 6,
  },
  contextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 28,
    lineHeight: 35,
    letterSpacing: -0.85,
    color: COLORS.white,
  },
  context: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#F4F4F5',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.26)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#60A5FA',
  },
  statusText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.white,
  },
  canopyChildren: {
    marginTop: SPACING.sm,
  },
});
