// src/components/AutomotiveSurface.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import React, {
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { hapticLight, hapticSelection } from '../utils/haptics';

const DOCK_BAR_PAD = 5;
const SEGMENT_PAD = 4;
const DOCK_HIDE_MIN_SCROLLABLE = 96;
const DOCK_SHOW_SPRING = { duration: 340, dampingRatio: 0.88 } as const;

export interface DockScrollSlackBridge {
  readonly spacerHeightSv: SharedValue<number>;
  readonly onNaturalMaxScrollChange: (naturalMaxScroll: number) => void;
}

// Viscous molten-glass Liquid Glass spring dynamics (inspired by Edoardo Lunardi's Liquid Glass Tab Bar)
// Weighted, dense trailing follow + composed low-overshoot settle (ζ ≈ 0.66–0.77, zero jittery jelly wobble)
const LIQUID_DRAG_FOLLOW_SPRING = { damping: 22, stiffness: 300, mass: 0.86 } as const;
const LIQUID_RELEASE_SPRING = { damping: 20, stiffness: 195, mass: 0.95 } as const;
const LIQUID_LIFT_SPRING = { damping: 18, stiffness: 220, mass: 0.85 } as const;
const LIQUID_SETTLE_SPRING = { damping: 20, stiffness: 175, mass: 0.96 } as const;
const LIQUID_JELLY_SPRING = { damping: 16.5, stiffness: 180, mass: 0.88 } as const;
const LIQUID_TILT_SPRING = { damping: 17, stiffness: 175, mass: 0.88 } as const;
const LIQUID_FLOAT_Y_SPRING = { damping: 17, stiffness: 170, mass: 0.88 } as const;

function rubberBand(offset: number, maxStretch: number): number {
  'worklet';
  if (offset === 0) return 0;
  const sign = offset < 0 ? -1 : 1;
  return sign * maxStretch * (1 - Math.exp(-Math.abs(offset) / (maxStretch * 2.3)));
}

// Smooth vector geometry of the official Mekong Auto emblem (car roof + italic M + twin highway swooshes, 280×200)
const MEKONG_ROOF_HOOD_PATH = 'M 7 40 C 30 22, 68 21, 131 31 C 82 30, 42 29, 7 40 Z';
const MEKONG_ROOF_ARCH_PATH =
  'M 66 22 C 102 3, 152 2, 198 20 C 210 24, 218 26, 232 27 C 248 28, 264 30, 274 33 L 270 40 C 248 31, 205 30, 154 31 C 172 26, 184 24, 194 24 C 158 10, 108 10, 74 22 Z';
const MEKONG_M_UPPER_PATH =
  'M 78 54 L 114 54 C 118 54, 120 57, 122 61 L 140 104 L 191 57 C 194 54, 198 54, 203 54 L 260 54 L 249 85 C 192 93, 134 114, 101 130 L 87 98 L 76 144 C 50 160, 26 177, 4 196 L 68 62 C 71 56, 74 54, 78 54 Z';
const MEKONG_M_RIGHT_LEG_PATH = 'M 183 128 C 204 115, 224 106, 243 100 L 211 198 L 160 198 Z';
const MEKONG_ROAD_UPPER_PATH = 'M 18 198 C 82 146, 166 102, 274 87 C 186 108, 116 146, 65 198 Z';
const MEKONG_ROAD_LOWER_PATH = 'M 77 198 C 118 156, 168 124, 228 103 C 178 130, 140 162, 119 198 Z';
const CAN_USE_NATIVE_LIQUID_GLASS =
  Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
const IS_ANDROID = Platform.OS === 'android';

function filledIconFor(icon: keyof typeof Ionicons.glyphMap): keyof typeof Ionicons.glyphMap {
  if (icon.endsWith('-outline')) {
    const candidate = icon.slice(0, -8) as keyof typeof Ionicons.glyphMap;
    if (candidate in Ionicons.glyphMap) return candidate;
  }
  return icon;
}

/**
 * Bottom scroll clearance so cards and buttons scroll cleanly above the floating Liquid Glass dock
 * while still flowing behind the translucent glass capsule to the bottom edge of the screen.
 */
export function useDockBottomInset() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 12) + 92;
}

function MekongJadeEmblemPaths({
  roofFill,
  bodyFill,
  roadFill,
}: {
  roofFill: string;
  bodyFill: string;
  roadFill: string;
}) {
  return (
    <>
      <Path d={MEKONG_ROOF_HOOD_PATH} fill={roofFill} />
      <Path d={MEKONG_ROOF_ARCH_PATH} fill={roofFill} />
      <Path d={MEKONG_M_UPPER_PATH} fill={bodyFill} />
      <Path d={MEKONG_M_RIGHT_LEG_PATH} fill={bodyFill} />
      <Path d={MEKONG_ROAD_UPPER_PATH} fill={roadFill} />
      <Path d={MEKONG_ROAD_LOWER_PATH} fill={roadFill} />
    </>
  );
}

/**
 * Full-screen fixed Mẫu 1 "Ngọc Bích Sương Mai" Jade Logo Watermark backdrop:
 * - Uses verified csstools.io jade/turquoise harmonies (Tiffany #81D8D0, Persian #00A693,
 *   Light Sea #20B2AA, Pine #01796F, Pale Turquoise #AFEEEE, Aqua Mist #80D0C7).
 * - Stays fixed behind the scroll plane so the brand emblem remains subtly visible while scrolling
 *   without ever competing with typography, KPIs, or #005F69 primary actions.
 */
export function AutomotiveBackdrop(_props: {
  scrollY?: SharedValue<number>;
  refreshing?: boolean;
}) {
  const theme = useRoleTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bgId = `jadeBg-${uid}`;
  const topGlowId = `jadeTopGlow-${uid}`;
  const botGlowId = `jadeBotGlow-${uid}`;
  const logoGradId = `jadeLogoGrad-${uid}`;
  const roadGradId = `jadeRoadGrad-${uid}`;

  return (
    <View pointerEvents="none" style={[styles.backdrop, { backgroundColor: theme.canvas }]}>
      <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={theme.bgTop} />
            <Stop offset="36%" stopColor={theme.bgMid} />
            <Stop offset="100%" stopColor={theme.bgBottom} />
          </LinearGradient>
          <RadialGradient id={topGlowId} cx="78%" cy="10%" rx="68%" ry="46%">
            <Stop offset="0%" stopColor={theme.glowTop} stopOpacity="0.34" />
            <Stop offset="55%" stopColor={theme.glowMid} stopOpacity="0.14" />
            <Stop offset="100%" stopColor={theme.fadeOut} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={botGlowId} cx="15%" cy="88%" rx="60%" ry="40%">
            <Stop offset="0%" stopColor={theme.glowBot} stopOpacity="0.22" />
            <Stop offset="100%" stopColor={theme.fadeOut} stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={logoGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={theme.logoA} />
            <Stop offset="52%" stopColor={theme.logoB} />
            <Stop offset="100%" stopColor={theme.logoC} />
          </LinearGradient>
          <LinearGradient id={roadGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={theme.roadA} />
            <Stop offset="100%" stopColor={theme.logoC} />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width="390" height="844" fill={`url(#${bgId})`} />
        <Rect x="0" y="0" width="390" height="844" fill={`url(#${topGlowId})`} />
        <Rect x="0" y="0" width="390" height="844" fill={`url(#${botGlowId})`} />

        {/* Top-right floating emblem behind Header & StaffOverview canopy */}
        <G transform="translate(174 64) rotate(-6) scale(0.92)" opacity={0.14}>
          <MekongJadeEmblemPaths
            roofFill={theme.roadA}
            bodyFill={`url(#${logoGradId})`}
            roadFill={`url(#${roadGradId})`}
          />
        </G>

        {/* Lower-center monumental fixed emblem subtly visible behind frosted cards while scrolling */}
        <G transform="translate(-48 436) rotate(-8) scale(1.66)" opacity={0.095}>
          <MekongJadeEmblemPaths
            roofFill={theme.roadA}
            bodyFill={`url(#${logoGradId})`}
            roadFill={`url(#${roadGradId})`}
          />
        </G>
      </Svg>
    </View>
  );
}

export function VehicleStage({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const theme = useRoleTheme();
  return <View style={[styles.vehicleStage, { backgroundColor: theme.stage }, style]}>{children}</View>;
}

/**
 * Authentic Vietnamese License Plate badge — crisp double-framed metal plate typography.
 */
export function LicensePlateBadge({
  plate,
  compact = false,
}: {
  plate: string;
  compact?: boolean;
}) {
  return (
    <View style={[styles.plateOuter, compact && styles.plateOuterCompact]}>
      <View style={[styles.plateInner, compact && styles.plateInnerCompact]}>
        <Text
          selectable
          style={[styles.plateText, compact && styles.plateTextCompact]}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
        >
          {plate}
        </Text>
      </View>
    </View>
  );
}

/**
 * UI-thread scroll handler that synchronizes `scrollY` (for header collapse) and drives
 * smooth auto-hide of `FloatingDock` when scrolling down long content, while returning
 * immediately on upward scroll and staying stationary on short / non-scrollable screens.
 */
export function useCollapsibleDockScroll(scrollY: SharedValue<number>) {
  const reducedMotion = useReducedMotion();
  const dockHidden = useSharedValue(0);
  const dockSpacerHeight = useSharedValue(0);
  const prevY = useSharedValue(0);
  const scrollAccum = useSharedValue(0);
  const isHiddenTarget = useSharedValue(0);

  const showDock = useCallback(() => {
    scrollAccum.set(0);
    isHiddenTarget.set(0);
    dockHidden.set(withSpring(0, DOCK_SHOW_SPRING));
  }, [dockHidden, isHiddenTarget, scrollAccum]);

  const resetDock = useCallback(() => {
    prevY.set(0);
    scrollAccum.set(0);
    dockSpacerHeight.set(0);
    isHiddenTarget.set(0);
    dockHidden.set(withSpring(0, DOCK_SHOW_SPRING));
  }, [dockHidden, dockSpacerHeight, isHiddenTarget, prevY, scrollAccum]);

  const onNaturalMaxScrollChange = useCallback(
    (naturalMaxScroll: number) => {
      if (naturalMaxScroll < DOCK_HIDE_MIN_SCROLLABLE) {
        showDock();
      }
    },
    [showDock],
  );

  const dockSlackBridge = useMemo<DockScrollSlackBridge>(
    () => ({
      spacerHeightSv: dockSpacerHeight,
      onNaturalMaxScrollChange,
    }),
    [dockSpacerHeight, onNaturalMaxScrollChange],
  );

  const onScroll = useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        const y = event.contentOffset.y;
        scrollY.set(y);
        if (reducedMotion) return;

        const contentH = event.contentSize.height;
        const viewportH = event.layoutMeasurement.height;
        const maxScroll = Math.max(0, contentH - viewportH);
        const realMaxScroll = Math.max(0, maxScroll - dockSpacerHeight.get());

        // Short / non-scrollable page: keep the dock stationary and visible
        if (realMaxScroll < DOCK_HIDE_MIN_SCROLLABLE) {
          scrollAccum.set(0);
          prevY.set(Math.max(0, y));
          if (isHiddenTarget.get() !== 0) {
            isHiddenTarget.set(0);
            dockHidden.set(withSpring(0, DOCK_SHOW_SPRING));
          }
          return;
        }

        // Clamp within [0, maxScroll] so iOS top pull-to-refresh and bottom rubber-band bounce
        // never falsely hide or pop the dock back up at the ends.
        const clampedY = Math.min(Math.max(y, 0), maxScroll);
        const dy = clampedY - prevY.get();
        prevY.set(clampedY);

        if (clampedY <= 24) {
          scrollAccum.set(0);
          if (isHiddenTarget.get() !== 0) {
            isHiddenTarget.set(0);
            dockHidden.set(withSpring(0, DOCK_SHOW_SPRING));
          }
          return;
        }

        if (Math.abs(dy) < 0.5) return;

        if (dy > 0) {
          const nextAccum = scrollAccum.get() < 0 ? dy : scrollAccum.get() + dy;
          scrollAccum.set(nextAccum);
          if (clampedY > 44 && nextAccum >= 18 && isHiddenTarget.get() !== 1) {
            isHiddenTarget.set(1);
            dockHidden.set(
              withTiming(1, {
                duration: 240,
                easing: Easing.bezier(0.23, 1, 0.32, 1),
              }),
            );
          }
        } else {
          const nextAccum = scrollAccum.get() > 0 ? dy : scrollAccum.get() + dy;
          scrollAccum.set(nextAccum);
          if (nextAccum <= -10 && isHiddenTarget.get() !== 0) {
            isHiddenTarget.set(0);
            dockHidden.set(withSpring(0, DOCK_SHOW_SPRING));
          }
        }
      },
    },
    [reducedMotion],
  );

  return {
    dockHidden,
    dockSlackBridge,
    onScroll,
    showDock,
    resetDock,
  };
}

/**
 * Floating Light Crystal Liquid Glass Dock anchored as an overlay at the bottom of the screen
 * so cards and media glide visibly underneath the translucent glass capsule.
 * When `hiddenProgress` is supplied, glides smoothly down off the bottom edge on downward scroll
 * and springs right back up on upward scroll.
 */
export function FloatingDock({
  children,
  hiddenProgress,
}: PropsWithChildren<{
  hiddenProgress?: SharedValue<number>;
}>) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const bottomPad = Math.max(insets.bottom, 12) + 4;
  // Move cleanly past the dock height + bottom safe area so hidden controls sit completely off-screen
  const hideOffset = bottomPad + 104;

  const dockSlideStyle = useAnimatedStyle(() => {
    if (!hiddenProgress || reducedMotion) {
      return {
        opacity: 1,
        transform: [{ translateY: 0 }, { scale: 1 }],
      };
    }
    const p = Math.max(0, Math.min(1, hiddenProgress.get()));
    const translateY = p * hideOffset;
    const scale = interpolate(p, [0, 1], [1, 0.94], Extrapolation.CLAMP);
    // Keep alpha >= 0.04 on native iOS 26 UIGlassEffect while fully off-screen so glass never tears down
    const minOpacity = CAN_USE_NATIVE_LIQUID_GLASS ? 0.04 : 0;
    const opacity = interpolate(p, [0, 0.45, 1], [1, 0.86, minOpacity], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale }],
    };
  }, [hiddenProgress, hideOffset, reducedMotion]);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.dockFrame, { paddingBottom: bottomPad }]}
    >
      <Animated.View pointerEvents="box-none" style={[styles.dockInner, dockSlideStyle]}>
        {children}
      </Animated.View>
    </View>
  );
}

export interface DockTabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly icon: keyof typeof Ionicons.glyphMap;
}

function LiquidDockTabSlot({
  index,
  slotWidth,
  label,
  icon,
  selected,
  compact,
  reduceTransparency,
  indicatorX,
  dragProgress,
  onPress,
}: {
  index: number;
  slotWidth: number;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  compact: boolean;
  reduceTransparency: boolean;
  indicatorX: SharedValue<number>;
  dragProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const theme = useRoleTheme();
  const slotUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const solidIcon = filledIconFor(icon);

  const slotScaleStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { transform: [{ scale: 1 }] };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const proximity = interpolate(dist, [0, slotWidth * 0.62], [1, 0], Extrapolation.CLAMP);
    const dp = Math.max(0, dragProgress.get());
    const magScale = 1 + proximity * dp * 0.13;
    return {
      transform: [{ scale: magScale }],
    };
  }, [dragProgress, index, indicatorX, slotWidth]);

  // Tight circular Aqua Crystal bloom strictly behind THIS icon: lights up ONLY while dragging/gliding
  // when the crystal loupe physically overlaps this icon (0 cyan in the gap between icons!)
  const iconBloomStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: 0, transform: [{ scale: 0.84 }] };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const dp = Math.max(0, Math.min(1, dragProgress.get()));
    const overlap = interpolate(
      dist,
      [0, slotWidth * 0.40, slotWidth * 0.56],
      [1, 0.72, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity: dp * overlap,
      transform: [{ scale: 0.84 + overlap * 0.22 }],
    };
  }, [dragProgress, index, indicatorX, slotWidth]);

  const activeLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 1 : 0 };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.56], [1, 0], Extrapolation.CLAMP);
    return { opacity };
  }, [index, indicatorX, selected, slotWidth]);

  const inactiveLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 0 : 1 };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.56], [0, 1], Extrapolation.CLAMP);
    return { opacity };
  }, [index, indicatorX, selected, slotWidth]);

  return (
    <Pressable
      style={styles.tabItem}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
    >
      <Animated.View style={[styles.tabSlotContent, slotScaleStyle]}>
        {/* Icon crossfade + tight 52x52 circular Aqua Crystal bloom anchored strictly to this icon */}
        <View style={styles.tabIconBox}>
          {!reduceTransparency && !IS_ANDROID && (
            <Animated.View pointerEvents="none" style={[styles.iconTouchBloom, iconBloomStyle]}>
              <Svg width={52} height={52} viewBox="0 0 52 52">
                <Defs>
                  <RadialGradient id={`dockIconBloom-${slotUid}`} cx="50%" cy="50%" rx="48%" ry="48%">
                    <Stop offset="0%" stopColor={theme.dockGlowCore} stopOpacity="0.72" />
                    <Stop offset="36%" stopColor={theme.dockGlowMid} stopOpacity="0.38" />
                    <Stop offset="70%" stopColor={theme.dockGlowEdge} stopOpacity="0.11" />
                    <Stop offset="100%" stopColor={theme.dockGlowEdge} stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Rect x="0" y="0" width="52" height="52" fill={`url(#dockIconBloom-${slotUid})`} />
              </Svg>
            </Animated.View>
          )}
          <Animated.View style={[styles.tabLayerCenter, inactiveLayerStyle]}>
            <Ionicons name={icon} size={19} color={theme.muted} accessible={false} />
          </Animated.View>
          <Animated.View style={[styles.tabLayerCenter, activeLayerStyle]}>
            <Ionicons name={solidIcon} size={19} color={theme.primaryDark} accessible={false} />
          </Animated.View>
        </View>

        {/* Label crossfade: calm charcoal -> crisp bold Obsidian without layout shift */}
        <View style={styles.tabLabelBox}>
          <Animated.View style={[styles.tabLabelLayer, inactiveLayerStyle]}>
            <Text
              style={[styles.tabText, { color: theme.muted }, compact && styles.tabTextCompact]}
              maxFontSizeMultiplier={1.15}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {label}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.tabLabelLayer, activeLayerStyle]}>
            <Text
              style={[styles.tabText, styles.tabTextActive, { color: theme.primaryDark }, compact && styles.tabTextCompact]}
              maxFontSizeMultiplier={1.15}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {label}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Interactive Light Crystal Liquid Glass Dock with a finger-draggable crystal droplet lens:
 * - Native iOS 26+ GlassView sits BEHIND tab icons/labels (zIndex 1) so the lens natively refracts
 *   background cards & dock edges while keeping icons and text 100% razor-sharp during hold/drag.
 * - Single unified droplet geometry shared between Layer 1 (glass body) and Layer 3 (borderless
 *   pure-optical edge meniscus, velocity-reactive chromatic prism, and curved top glint).
 * - UI-thread Gesture.Pan scrubbing (rubber-band edge resistance, boundary haptics, viscous
 *   molten-glass spring handoff, and commit on release).
 */
export function AnimatedDockTabs<T extends string>({
  tabs,
  activeId,
  onSelect,
}: {
  tabs: readonly DockTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
}) {
  const theme = useRoleTheme();
  const dockUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reducedMotion = useReducedMotion();
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [barWidth, setBarWidth] = useState(0);

  const tabCount = tabs.length;
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === activeId));
  const slotWidth = barWidth > 0 ? (barWidth - DOCK_BAR_PAD * 2) / tabCount : 0;
  const maxX = Math.max(0, (tabCount - 1) * slotWidth);

  const indicatorX = useSharedValue(0);
  const fingerTargetX = useSharedValue(0);
  const dragOriginX = useSharedValue(0);
  const dragOffsetY = useSharedValue(0);
  const dragProgress = useSharedValue(0);
  const jellyStretch = useSharedValue(0);
  const plumpRipple = useSharedValue(0);
  const dragTilt = useSharedValue(0);
  const lastHoveredIdx = useSharedValue(activeIndex);
  const lastDrivenIndex = useSharedValue(-1);
  const prevSlotWidth = useSharedValue(0);
  const isPanActive = useSharedValue(false);
  const touchedBubbleOnBegin = useSharedValue(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      ?.then((enabled) => {
        if (mounted) setReduceTransparency(Boolean(enabled));
      })
      ?.catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (enabled) => {
      setReduceTransparency(Boolean(enabled));
    });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  const launchBuoyantJump = useCallback(
    (targetIndex: number) => {
      if (slotWidth <= 0) return;
      const targetX = targetIndex * slotWidth;
      lastDrivenIndex.set(targetIndex);
      lastHoveredIdx.set(targetIndex);
      fingerTargetX.set(targetX);

      if (reducedMotion) {
        indicatorX.set(targetX);
        return;
      }

      const delta = targetX - indicatorX.get();
      indicatorX.set(withSpring(targetX, LIQUID_RELEASE_SPRING));

      if (Math.abs(delta) > 4) {
        const dir = delta >= 0 ? 1 : -1;
        const pulseAmp = Math.min(0.82, Math.max(0.42, Math.abs(delta) / 160));
        dragProgress.set(
          withSequence(
            withTiming(1, { duration: 130, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_SETTLE_SPRING),
          ),
        );
        jellyStretch.set(
          withSequence(
            withTiming(pulseAmp, { duration: 115, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_JELLY_SPRING),
          ),
        );
        dragTilt.set(
          withSequence(
            withTiming(dir * pulseAmp, { duration: 115, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_TILT_SPRING),
          ),
        );
      } else if (dragProgress.get() < 0.2) {
        // Composed dense glass press cushion when re-tapping the active tab
        dragProgress.set(
          withSequence(
            withTiming(0.42, { duration: 105, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_SETTLE_SPRING),
          ),
        );
        plumpRipple.set(
          withSequence(
            withTiming(-0.12, { duration: 90, easing: Easing.out(Easing.quad) }),
            withSpring(0, LIQUID_JELLY_SPRING),
          ),
        );
      }
    },
    [
      dragProgress,
      dragTilt,
      fingerTargetX,
      indicatorX,
      jellyStretch,
      lastDrivenIndex,
      lastHoveredIdx,
      plumpRipple,
      reducedMotion,
      slotWidth,
    ],
  );

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = activeIndex * slotWidth;
    if (prevSlotWidth.get() !== slotWidth) {
      prevSlotWidth.set(slotWidth);
      lastDrivenIndex.set(activeIndex);
      lastHoveredIdx.set(activeIndex);
      fingerTargetX.set(target);
      indicatorX.set(target);
      return;
    }
    if (lastDrivenIndex.get() === activeIndex) {
      return;
    }
    launchBuoyantJump(activeIndex);
  }, [
    activeIndex,
    fingerTargetX,
    indicatorX,
    lastDrivenIndex,
    lastHoveredIdx,
    launchBuoyantJump,
    prevSlotWidth,
    slotWidth,
  ]);

  const commitIndex = useCallback(
    (index: number) => {
      const targetTab = tabs[index];
      if (!targetTab) return;
      hapticLight();
      if (targetTab.id !== activeId) {
        startTransition(() => {
          onSelect(targetTab.id);
        });
      }
    },
    [activeId, onSelect, tabs],
  );

  const handleTabPress = useCallback(
    (index: number, id: T, selected: boolean) => {
      launchBuoyantJump(index);
      hapticSelection();
      if (!selected) {
        startTransition(() => {
          onSelect(id);
        });
      }
    },
    [launchBuoyantJump, onSelect],
  );

  const triggerBoundaryTick = useCallback(() => {
    hapticSelection();
  }, []);

  const triggerGrabHaptic = useCallback(() => {
    hapticLight();
  }, []);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-2, 2])
        .failOffsetY([-42, 42])
        .onBegin((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          isPanActive.set(false);
          const currentX = indicatorX.get();
          const touchLocalX = e.x - DOCK_BAR_PAD;
          const touchedInsideBubble =
            touchLocalX >= currentX - 12 && touchLocalX <= currentX + slotWidth + 12;
          touchedBubbleOnBegin.set(touchedInsideBubble);
          const origin = touchedInsideBubble
            ? currentX
            : Math.min(Math.max(touchLocalX - slotWidth / 2, 0), maxX);
          dragOriginX.set(origin);
          fingerTargetX.set(origin);
          if (touchedInsideBubble && !reducedMotion) {
            dragProgress.set(withSpring(1, LIQUID_LIFT_SPRING));
            plumpRipple.set(
              withSequence(
                withTiming(-0.1, { duration: 80, easing: Easing.out(Easing.quad) }),
                withSpring(0, LIQUID_JELLY_SPRING),
              ),
            );
          }
        })
        .onStart(() => {
          'worklet';
          if (slotWidth <= 0) return;
          isPanActive.set(true);
          const origin = dragOriginX.get();
          fingerTargetX.set(origin);
          if (Math.abs(indicatorX.get() - origin) > 2) {
            indicatorX.set(reducedMotion ? origin : withSpring(origin, LIQUID_DRAG_FOLLOW_SPRING));
          }
          if (!reducedMotion) {
            dragProgress.set(withSpring(1, LIQUID_LIFT_SPRING));
          }
          const startIdx = Math.min(
            Math.max(Math.round(origin / slotWidth), 0),
            tabCount - 1,
          );
          lastHoveredIdx.set(startIdx);
          scheduleOnRN(triggerGrabHaptic);
        })
        .onUpdate((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const rawX = dragOriginX.get() + e.translationX;
          let nextX = rawX;
          let edgeRatio = 0;
          if (rawX < 0) {
            nextX = reducedMotion ? 0 : rubberBand(rawX, 18);
            edgeRatio = reducedMotion ? 0 : Math.min(Math.abs(rawX) / 62, 1);
          } else if (rawX > maxX) {
            const over = rawX - maxX;
            nextX = reducedMotion ? maxX : maxX + rubberBand(over, 18);
            edgeRatio = reducedMotion ? 0 : Math.min(over / 62, 1);
          }

          fingerTargetX.set(nextX);

          if (reducedMotion) {
            indicatorX.set(nextX);
          } else {
            // Viscous molten-glass lens trails thumb smoothly with composed mass
            indicatorX.set(withSpring(nextX, LIQUID_DRAG_FOLLOW_SPRING));

            // Mild velocity-and-lag horizontal elongation; recovers cleanly without jelly oscillation
            const lagDist = Math.abs(nextX - indicatorX.get());
            const pullTension = Math.min(lagDist / 34, 0.9);
            const speedTension = Math.min(Math.abs(e.velocityX) / 960, 0.9);
            const targetStretch = Math.min(1, Math.max(pullTension, speedTension) + edgeRatio * 0.42);
            if (targetStretch < jellyStretch.get() - 0.12) {
              jellyStretch.set(withSpring(targetStretch, LIQUID_JELLY_SPRING));
            } else {
              jellyStretch.set(
                withSequence(
                  withTiming(targetStretch, { duration: 60 }),
                  withSpring(0, LIQUID_JELLY_SPRING),
                ),
              );
            }

            const targetTilt = Math.max(-1, Math.min(1, e.velocityX / 820));
            dragTilt.set(
              withSequence(
                withTiming(targetTilt, { duration: 65 }),
                withSpring(0, LIQUID_TILT_SPRING),
              ),
            );

            const targetFloatY = rubberBand(e.translationY * 0.24, 4.5);
            dragOffsetY.set(withSpring(targetFloatY, LIQUID_FLOAT_Y_SPRING));
          }

          const clampedX = Math.min(Math.max(rawX, 0), maxX);
          const hovered = Math.min(
            Math.max(Math.round(clampedX / slotWidth), 0),
            tabCount - 1,
          );
          if (hovered !== lastHoveredIdx.get()) {
            lastHoveredIdx.set(hovered);
            scheduleOnRN(triggerBoundaryTick);
          }
        })
        .onEnd((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const projectedX = Math.min(
            Math.max(fingerTargetX.get() + e.velocityX * 0.095, 0),
            maxX,
          );
          let targetIdx = Math.min(
            Math.max(Math.round(projectedX / slotWidth), 0),
            tabCount - 1,
          );
          const startIdx = Math.min(
            Math.max(Math.round(dragOriginX.get() / slotWidth), 0),
            tabCount - 1,
          );
          if (targetIdx === startIdx && Math.abs(e.velocityX) > 350) {
            targetIdx = Math.min(
              Math.max(startIdx + (e.velocityX > 0 ? 1 : -1), 0),
              tabCount - 1,
            );
          }
          const targetX = targetIdx * slotWidth;
          fingerTargetX.set(targetX);
          lastDrivenIndex.set(targetIdx);
          lastHoveredIdx.set(targetIdx);
          if (reducedMotion) {
            indicatorX.set(targetX);
          } else {
            indicatorX.set(
              withSpring(targetX, {
                ...LIQUID_RELEASE_SPRING,
                velocity: e.velocityX,
              }),
            );
            // Composed dense surface-tension settle into the target tab
            plumpRipple.set(
              withSequence(
                withTiming(-0.08, { duration: 90, easing: Easing.out(Easing.quad) }),
                withSpring(0, LIQUID_JELLY_SPRING),
              ),
            );
          }
          scheduleOnRN(commitIndex, targetIdx);
        })
        .onFinalize(() => {
          'worklet';
          const shouldSettle = isPanActive.get() || touchedBubbleOnBegin.get();
          isPanActive.set(false);
          touchedBubbleOnBegin.set(false);
          if (!shouldSettle) return;
          jellyStretch.set(withSpring(0, LIQUID_JELLY_SPRING));
          dragTilt.set(withSpring(0, LIQUID_TILT_SPRING));
          dragOffsetY.set(withSpring(0, LIQUID_FLOAT_Y_SPRING));
          dragProgress.set(withSpring(0, LIQUID_SETTLE_SPRING));
        }),
    [
      commitIndex,
      dragOffsetY,
      dragOriginX,
      dragProgress,
      dragTilt,
      fingerTargetX,
      indicatorX,
      isPanActive,
      jellyStretch,
      lastDrivenIndex,
      lastHoveredIdx,
      maxX,
      plumpRipple,
      reducedMotion,
      slotWidth,
      tabCount,
      touchedBubbleOnBegin,
      triggerBoundaryTick,
      triggerGrabHaptic,
    ],
  );

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;
  const useOpticalGlass = !useNativeGlass && !reduceTransparency;
  const renderOpticalSvg = useOpticalGlass && !IS_ANDROID;
  const compactLabels = tabCount >= 4;

  // Unified single-droplet motion transform shared verbatim by Layer 1 (glass body BEHIND icons/text)
  // and Layer 3 (weightless specular/chromatic rim ABOVE icons/text) so silhouettes lock to sub-pixel
  // accuracy with zero double-layer outlines and zero blur over icons/labels!
  const bubbleMotionStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const clampedDp = reduceTransparency ? 0 : Math.max(0, dp);
    const settleCushion = !reduceTransparency && dp < 0 ? 1 + dp * 0.04 : 1;
    const deform = reduceTransparency ? 0 : jellyStretch.get() + plumpRipple.get();
    const tilt = reduceTransparency ? 0 : dragTilt.get();
    const scaleX = Math.max(0.94, (1 + clampedDp * 0.14 + deform * 0.13) * settleCushion);
    const scaleY = Math.max(0.94, (1 + clampedDp * 0.40 - deform * 0.07) * settleCushion);
    const translateY = reduceTransparency ? 0 : dragOffsetY.get() - clampedDp * 2.0;
    const rotateDeg = tilt * 0.7 * Math.min(1, clampedDp);
    return {
      transform: [
        { translateX: indicatorX.get() },
        { translateY },
        { rotate: `${rotateDeg}deg` },
        { scaleX },
        { scaleY },
      ],
    };
  }, [dragOffsetY, dragProgress, dragTilt, indicatorX, jellyStretch, plumpRipple, reduceTransparency]);

  // Compact centered circular aqua jewel & resting hairline rim strictly visible at rest
  // (drops strictly to 0 during drag -> zero cyan in gaps, zero leftover inner ring!)
  const restGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.max(0, dragProgress.get()), [0, 0.18], [1, 0], Extrapolation.CLAMP),
  }), [dragProgress]);

  // On Android/Web optical fallback, fade resting frosted fill down to crystal clear during drag
  const opticalRestBodyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.max(0, dragProgress.get()), [0, 0.22, 1], [1, 0.26, 0.08], Extrapolation.CLAMP),
  }), [dragProgress]);

  // Weightless drag elevation shadow + pure-optical rim sheen strictly visible during drag/glide (0 at rest)
  const dragOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.max(0, dragProgress.get()), [0, 0.18, 1], [0, 0.94, 1], Extrapolation.CLAMP),
  }), [dragProgress]);

  // Subtle prismatic chromatic fringes along the outer curved walls; brightens softly with slide velocity
  const dragChromaticStyle = useAnimatedStyle(() => {
    const clampedDp = Math.max(0, dragProgress.get());
    const tilt = dragTilt.get();
    const velocityBoost = 0.58 + Math.min(Math.abs(tilt), 1) * 0.42;
    return {
      opacity: interpolate(clampedDp, [0, 0.22, 1], [0, 0.55, 1], Extrapolation.CLAMP) * velocityBoost,
      transform: [{ translateX: tilt * 1.5 }],
    };
  }, [dragProgress, dragTilt]);

  // Dynamic moving specular glint along the very top curved glass shoulder (clears icon/text completely)
  const dragGlintStyle = useAnimatedStyle(() => {
    const clampedDp = Math.max(0, dragProgress.get());
    const shiftX = dragTilt.get() * 12;
    return {
      opacity: interpolate(clampedDp, [0, 0.25, 1], [0, 0.72, 1], Extrapolation.CLAMP),
      transform: [{ translateX: shiftX }],
    };
  }, [dragProgress, dragTilt]);

  return (
    <GestureDetector gesture={panGesture}>
      <View
        style={styles.dockShellWrap}
        accessibilityRole="tablist"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Layer 0 (zIndex 0, BEHIND everything): Translucent Crystal Glass Dock Shell */}
        {useNativeGlass ? (
          <GlassView
            pointerEvents="none"
            colorScheme={theme.isDark ? 'dark' : 'light'}
            glassEffectStyle="clear"
            tintColor={theme.isDark ? 'rgba(20, 27, 30, 0.36)' : 'rgba(235, 249, 250, 0.14)'}
            style={styles.dockNativeShell}
          />
        ) : (
          <View
            pointerEvents="none"
            style={[
              styles.dockOpticalShell,
              IS_ANDROID && !theme.isDark && {
                backgroundColor: 'rgba(255, 255, 255, 0.92)',
                borderColor: 'rgba(255, 255, 255, 0.96)',
              },
              theme.isDark && {
                backgroundColor: theme.dockGlassBg,
                borderColor: theme.border,
                boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.08), inset 0 -1px 1px rgba(0, 0, 0, 0.35)',
              },
              reduceTransparency && [
                styles.dockSolidFallback,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ],
            ]}
          >
            {renderOpticalSvg && (
              <Svg width="100%" height="100%" viewBox="0 0 360 66" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id={`dockShellGrad-${dockUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={theme.isDark ? theme.surface : '#FFFFFF'} stopOpacity={theme.isDark ? '0.88' : '0.60'} />
                    <Stop offset="100%" stopColor={theme.dockPillEnd} stopOpacity={theme.isDark ? '0.78' : '0.38'} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="360" height="66" fill={`url(#dockShellGrad-${dockUid})`} />
              </Svg>
            )}
          </View>
        )}

        {/* Layer 1 (zIndex 1, BEHIND tab icons/text): Single Unified Liquid Glass Droplet Body */}
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingSlot,
              !useNativeGlass && styles.bubbleOpticalShadow,
              { width: slotWidth },
              bubbleMotionStyle,
            ]}
          >
            {/* Soft elevated 3D lift shadow while dragging (zero hard border ring) */}
            {!reduceTransparency && (
              <Animated.View
                pointerEvents="none"
                style={[styles.loupeLiftShadow, styles.bubblePillRadius, dragOverlayStyle]}
              />
            )}
            {useNativeGlass ? (
              <>
                {/* Compact centered circular aqua jewel strictly visible at rest (0% during drag) */}
                <Animated.View pointerEvents="none" style={[styles.bubbleNativeAquaSheen, restGlowStyle]}>
                  <View style={styles.restGlowCenterDock}>
                    <Svg width={56} height={56} viewBox="0 0 56 56">
                      <Defs>
                        <RadialGradient id={`dockRestGlow-${dockUid}`} cx="50%" cy="46%" rx="48%" ry="48%">
                          <Stop offset="0%" stopColor={theme.dockGlowCore} stopOpacity="0.62" />
                          <Stop offset="34%" stopColor={theme.dockGlowMid} stopOpacity="0.34" />
                          <Stop offset="66%" stopColor={theme.dockGlowEdge} stopOpacity="0.10" />
                          <Stop offset="100%" stopColor={theme.dockGlowEdge} stopOpacity="0" />
                        </RadialGradient>
                      </Defs>
                      <Rect x="0" y="0" width="56" height="56" fill={`url(#dockRestGlow-${dockUid})`} />
                    </Svg>
                  </View>
                </Animated.View>
                {/* Live iOS 26 UIGlassEffect stays BEHIND icons/text at opacity 1:
                    refracts background cards & dock edges cleanly while keeping icons & text 100% sharp! */}
                <GlassView
                  pointerEvents="none"
                  isInteractive
                  colorScheme={theme.isDark ? 'dark' : 'light'}
                  glassEffectStyle="clear"
                  style={styles.bubbleNativeGlass}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[styles.bubbleNativeRestRim, { borderColor: theme.dockLensBorder }, restGlowStyle]}
                />
              </>
            ) : (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.bubbleOpticalBody,
                  IS_ANDROID && !theme.isDark && {
                    backgroundColor: theme.softActive,
                    borderColor: theme.dockLensBorder,
                  },
                  theme.isDark && {
                    backgroundColor: theme.softActive,
                    borderColor: theme.dockLensBorder,
                    boxShadow: 'inset 0 1px 1.5px rgba(255, 255, 255, 0.14), inset 0 -1px 1.5px rgba(0, 0, 0, 0.35)',
                  },
                  reduceTransparency && [
                    styles.bubbleSolidFallback,
                    { backgroundColor: theme.softActive, borderColor: theme.border },
                  ],
                  renderOpticalSvg && opticalRestBodyStyle,
                ]}
              >
                {renderOpticalSvg && (
                  <>
                    <Svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 120 56"
                      preserveAspectRatio="none"
                      style={StyleSheet.absoluteFill}
                    >
                      <Defs>
                        <LinearGradient id={`dockRestSheen-${dockUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                          <Stop offset="0%" stopColor={theme.dockBubbleTop} stopOpacity={theme.isDark ? '0.92' : '0.88'} />
                          <Stop offset="34%" stopColor={theme.dockBubbleBot} stopOpacity={theme.isDark ? '0.52' : '0.16'} />
                          <Stop offset="100%" stopColor={theme.dockBubbleBot} stopOpacity={theme.isDark ? '0.74' : '0.28'} />
                        </LinearGradient>
                      </Defs>
                      <Rect x="0" y="0" width="120" height="56" fill={`url(#dockRestSheen-${dockUid})`} />
                    </Svg>
                    <Animated.View style={[styles.restGlowCenterDock, restGlowStyle]} pointerEvents="none">
                      <Svg width={56} height={56} viewBox="0 0 56 56">
                        <Defs>
                          <RadialGradient id={`dockRestGlow-${dockUid}`} cx="50%" cy="46%" rx="48%" ry="48%">
                            <Stop offset="0%" stopColor={theme.dockGlowCore} stopOpacity="0.60" />
                            <Stop offset="34%" stopColor={theme.dockGlowMid} stopOpacity="0.32" />
                            <Stop offset="66%" stopColor={theme.dockGlowEdge} stopOpacity="0.09" />
                            <Stop offset="100%" stopColor={theme.dockGlowEdge} stopOpacity="0" />
                          </RadialGradient>
                        </Defs>
                        <Rect x="0" y="0" width="56" height="56" fill={`url(#dockRestGlow-${dockUid})`} />
                      </Svg>
                    </Animated.View>
                  </>
                )}
              </Animated.View>
            )}
          </Animated.View>
        )}

        {/* Layer 2 (zIndex 2, MIDDLE): 100% Razor-Sharp tab icons & labels + tight icon-only drag bloom */}
        <View style={styles.tabBar}>
          {tabs.map(({ id, label, icon }, index) => {
            const selected = activeId === id;
            return (
              <LiquidDockTabSlot
                key={id}
                index={index}
                slotWidth={slotWidth}
                label={label}
                icon={icon}
                selected={selected}
                compact={compactLabels}
                reduceTransparency={reduceTransparency}
                indicatorX={indicatorX}
                dragProgress={dragProgress}
                onPress={() => handleTabPress(index, id, selected)}
              />
            );
          })}
        </View>

        {/* Layer 3 (zIndex 10, TOP): Weightless Pure-Crystal Specular & Chromatic Rim ONLY
            (NO GlassView blur, NO inner second border, 0% center fill -> icons/text stay 100% crisp!) */}
        {!reduceTransparency && !IS_ANDROID && slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingSlot,
              styles.lensTopLayer,
              { width: slotWidth },
              bubbleMotionStyle,
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.loupeSheenShell,
                styles.bubblePillRadius,
                useOpticalGlass && styles.loupeOpticalDragBorder,
                dragOverlayStyle,
              ]}
            >
              {/* Single-rim grazing optical refraction + liquid bottom caustic (100% clear 0% across interior) */}
              <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id={`dockLoupeMeniscus-${dockUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={theme.dockRimShade} stopOpacity="0.15" />
                    <Stop offset="3.5%" stopColor="#FFFFFF" stopOpacity="0.86" />
                    <Stop offset="8%" stopColor="#FFFFFF" stopOpacity="0.16" />
                    <Stop offset="12%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="87%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="93%" stopColor={theme.dockRimBounce} stopOpacity="0.26" />
                    <Stop offset="97.5%" stopColor="#FFFFFF" stopOpacity="0.64" />
                    <Stop offset="100%" stopColor={theme.dockRimHighlight} stopOpacity="0.22" />
                  </LinearGradient>
                  <LinearGradient id={`dockLoupeFresnel-${dockUid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <Stop offset="0%" stopColor={theme.dockRimShade} stopOpacity="0.16" />
                    <Stop offset="3%" stopColor="#FFFFFF" stopOpacity="0.58" />
                    <Stop offset="7%" stopColor={theme.dockSpecularTint} stopOpacity="0.14" />
                    <Stop offset="10%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="90%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="93%" stopColor={theme.dockSpecularTint} stopOpacity="0.14" />
                    <Stop offset="97%" stopColor="#FFFFFF" stopOpacity="0.58" />
                    <Stop offset="100%" stopColor={theme.dockRimShade} stopOpacity="0.16" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="120" height="56" fill={`url(#dockLoupeMeniscus-${dockUid})`} />
                <Rect x="0" y="0" width="120" height="56" fill={`url(#dockLoupeFresnel-${dockUid})`} />
              </Svg>
              {/* Crisp optical chromatic dispersion hugging strictly the outer 0-8% curved rim */}
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dragChromaticStyle]}>
                <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id={`dockLoupeChromaticX-${dockUid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                      <Stop offset="0%" stopColor="#FF7E52" stopOpacity="0.36" />
                      <Stop offset="4%" stopColor="#FFB86C" stopOpacity="0.15" />
                      <Stop offset="8%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="92%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="96%" stopColor="#2CD6FF" stopOpacity="0.20" />
                      <Stop offset="100%" stopColor="#4A80FF" stopOpacity="0.36" />
                    </LinearGradient>
                    <LinearGradient id={`dockLoupeChromaticY-${dockUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#38DCFF" stopOpacity="0.28" />
                      <Stop offset="5%" stopColor="#7296FF" stopOpacity="0.11" />
                      <Stop offset="9.5%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="90.5%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="95%" stopColor="#FF9462" stopOpacity="0.14" />
                      <Stop offset="100%" stopColor="#FF7484" stopOpacity="0.28" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="120" height="56" fill={`url(#dockLoupeChromaticX-${dockUid})`} />
                  <Rect x="0" y="0" width="120" height="56" fill={`url(#dockLoupeChromaticY-${dockUid})`} />
                </Svg>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[styles.loupeSpecularGlint, dragGlintStyle]}>
                <Svg width="100%" height="100%" viewBox="0 0 120 12" preserveAspectRatio="none">
                  <Defs>
                    <RadialGradient id={`dockLoupeGlint-${dockUid}`} cx="50%" cy="28%" rx="42%" ry="46%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <Stop offset="52%" stopColor="#E6FBFE" stopOpacity="0.38" />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </RadialGradient>
                  </Defs>
                  <Ellipse cx="60" cy="4" rx="42" ry="4.2" fill={`url(#dockLoupeGlint-${dockUid})`} />
                </Svg>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        )}
      </View>
    </GestureDetector>
  );
}

export interface SegmentOption<T extends string = string> {
  readonly key: T;
  readonly label: string;
  readonly count?: number;
}

function LiquidSegmentSlot({
  index,
  slotWidth,
  label,
  count,
  selected,
  hasCount,
  reduceTransparency,
  slideX,
  dragProgress,
  onPress,
}: {
  index: number;
  slotWidth: number;
  label: string;
  count?: number;
  selected: boolean;
  hasCount: boolean;
  reduceTransparency: boolean;
  slideX: SharedValue<number>;
  dragProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const theme = useRoleTheme();
  const segSlotUid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const slotScaleStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { transform: [{ scale: 1 }] };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const proximity = interpolate(dist, [0, slotWidth * 0.62], [1, 0], Extrapolation.CLAMP);
    const dp = Math.max(0, dragProgress.get());
    const magScale = 1 + proximity * dp * 0.09;
    return {
      transform: [{ scale: magScale }],
    };
  }, [dragProgress, index, slideX, slotWidth]);

  // Tight centered Aqua Crystal bloom behind label ONLY when overlapped during drag (0 cyan in gaps!)
  const segTouchBloomStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: 0, transform: [{ scale: 0.84 }] };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const dp = Math.max(0, Math.min(1, dragProgress.get()));
    const overlap = interpolate(
      dist,
      [0, slotWidth * 0.40, slotWidth * 0.56],
      [1, 0.72, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity: dp * overlap,
      transform: [{ scale: 0.85 + overlap * 0.2 }],
    };
  }, [dragProgress, index, slideX, slotWidth]);

  const activeLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 1 : 0 };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.56], [1, 0], Extrapolation.CLAMP);
    return { opacity };
  }, [index, selected, slideX, slotWidth]);

  const inactiveLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 0 : 1 };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.56], [0, 1], Extrapolation.CLAMP);
    return { opacity };
  }, [index, selected, slideX, slotWidth]);

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={count !== undefined ? `${label}, ${count} mục` : label}
      accessibilityState={{ selected }}
      style={[styles.segmentItem, hasCount && styles.segmentItemTall]}
      onPress={onPress}
    >
      {!reduceTransparency && !IS_ANDROID && (
        <Animated.View pointerEvents="none" style={[styles.segTouchBloom, segTouchBloomStyle]}>
          <Svg width={76} height={46} viewBox="0 0 76 46">
            <Defs>
              <RadialGradient id={`segSlotBloom-${segSlotUid}`} cx="50%" cy="50%" rx="48%" ry="46%">
                <Stop offset="0%" stopColor={theme.dockGlowCore} stopOpacity="0.68" />
                <Stop offset="36%" stopColor={theme.dockGlowMid} stopOpacity="0.34" />
                <Stop offset="70%" stopColor={theme.dockGlowEdge} stopOpacity="0.10" />
                <Stop offset="100%" stopColor={theme.dockGlowEdge} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="76" height="46" fill={`url(#segSlotBloom-${segSlotUid})`} />
          </Svg>
        </Animated.View>
      )}
      <Animated.View style={[styles.segmentSlotContent, slotScaleStyle]}>
        {count !== undefined ? (
          <View style={styles.segmentCountStack}>
            <View style={styles.segmentCountBox}>
              <Animated.View style={[styles.segmentTextLayer, inactiveLayerStyle]}>
                <Text style={[styles.segmentCount, { color: theme.ink3 }]} maxFontSizeMultiplier={1.2}>
                  {count}
                </Text>
              </Animated.View>
              <Animated.View style={[styles.segmentTextLayer, activeLayerStyle]}>
                <Text style={[styles.segmentCount, styles.segmentCountActive, { color: theme.primaryDark }]} maxFontSizeMultiplier={1.2}>
                  {count}
                </Text>
              </Animated.View>
            </View>
            <View style={styles.segmentSubLabelBox}>
              <Animated.View style={[styles.segmentTextLayer, inactiveLayerStyle]}>
                <Text style={[styles.segmentLabel, { color: theme.muted }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
                  {label}
                </Text>
              </Animated.View>
              <Animated.View style={[styles.segmentTextLayer, activeLayerStyle]}>
                <Text
                  style={[styles.segmentLabel, styles.segmentLabelActive, { color: theme.primaryDark }]}
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </Animated.View>
            </View>
          </View>
        ) : (
          <View style={styles.segmentSingleLabelBox}>
            <Animated.View style={[styles.segmentTextLayer, inactiveLayerStyle]}>
              <Text
                style={[styles.segmentSingleLabel, { color: theme.muted }]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.88}
              >
                {label}
              </Text>
            </Animated.View>
            <Animated.View style={[styles.segmentTextLayer, activeLayerStyle]}>
              <Text
                style={[styles.segmentSingleLabel, styles.segmentLabelActive, { color: theme.primaryDark }]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.88}
              >
                {label}
              </Text>
            </Animated.View>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Recessed Porcelain-Mist Capsule + Draggable Translucent White Crystal Liquid Glass Bubble:
 * - Soft recessed porcelain track (#E6F0F2 + #CFE2E6 border) harmonizing with the Bản A Canopy
 *   and highlighting the luminous White Crystal droplet with Sea-Glass "N" (#77B2BD) edge sheen.
 * - Supports 120fps finger scrubbing (1.05× glass bulge, rubber-band edge resistance,
 *   boundary haptic ticks, commit on release) alongside instant tap switching.
 */
export function SlidingSegmentControl<T extends string>({
  options,
  activeKey,
  onSelect,
  style,
}: {
  options: readonly SegmentOption<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useRoleTheme();
  const gradUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reducedMotion = useReducedMotion();
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);

  const optionCount = options.length;
  const hasCount = options.some((opt) => opt.count !== undefined);
  const trackRadius = hasCount ? 24 : 28;
  const bubbleRadius = hasCount ? 20 : 24;

  const activeIndex = Math.max(0, options.findIndex((opt) => opt.key === activeKey));
  const slotWidth = trackWidth > 0 ? (trackWidth - SEGMENT_PAD * 2) / optionCount : 0;
  const maxX = Math.max(0, (optionCount - 1) * slotWidth);

  const slideX = useSharedValue(0);
  const fingerTargetX = useSharedValue(0);
  const dragOriginX = useSharedValue(0);
  const dragOffsetY = useSharedValue(0);
  const dragProgress = useSharedValue(0);
  const jellyStretch = useSharedValue(0);
  const plumpRipple = useSharedValue(0);
  const dragTilt = useSharedValue(0);
  const lastHoveredIdx = useSharedValue(activeIndex);
  const lastDrivenIndex = useSharedValue(-1);
  const prevSlotWidth = useSharedValue(0);
  const isPanActive = useSharedValue(false);
  const touchedBubbleOnBegin = useSharedValue(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      ?.then((enabled) => {
        if (mounted) setReduceTransparency(Boolean(enabled));
      })
      ?.catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (enabled) => {
      setReduceTransparency(Boolean(enabled));
    });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  const launchBuoyantJump = useCallback(
    (targetIndex: number) => {
      if (slotWidth <= 0) return;
      const targetX = targetIndex * slotWidth;
      lastDrivenIndex.set(targetIndex);
      lastHoveredIdx.set(targetIndex);
      fingerTargetX.set(targetX);

      if (reducedMotion) {
        slideX.set(targetX);
        return;
      }

      const delta = targetX - slideX.get();
      slideX.set(withSpring(targetX, LIQUID_RELEASE_SPRING));

      if (Math.abs(delta) > 4) {
        const dir = delta >= 0 ? 1 : -1;
        const pulseAmp = Math.min(0.78, Math.max(0.4, Math.abs(delta) / 170));
        dragProgress.set(
          withSequence(
            withTiming(1, { duration: 130, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_SETTLE_SPRING),
          ),
        );
        jellyStretch.set(
          withSequence(
            withTiming(pulseAmp, { duration: 115, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_JELLY_SPRING),
          ),
        );
        dragTilt.set(
          withSequence(
            withTiming(dir * pulseAmp, { duration: 115, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_TILT_SPRING),
          ),
        );
      } else if (dragProgress.get() < 0.2) {
        dragProgress.set(
          withSequence(
            withTiming(0.4, { duration: 105, easing: Easing.out(Easing.cubic) }),
            withSpring(0, LIQUID_SETTLE_SPRING),
          ),
        );
        plumpRipple.set(
          withSequence(
            withTiming(-0.1, { duration: 90, easing: Easing.out(Easing.quad) }),
            withSpring(0, LIQUID_JELLY_SPRING),
          ),
        );
      }
    },
    [
      dragProgress,
      dragTilt,
      fingerTargetX,
      jellyStretch,
      lastDrivenIndex,
      lastHoveredIdx,
      plumpRipple,
      reducedMotion,
      slideX,
      slotWidth,
    ],
  );

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = activeIndex * slotWidth;
    if (prevSlotWidth.get() !== slotWidth) {
      prevSlotWidth.set(slotWidth);
      lastDrivenIndex.set(activeIndex);
      lastHoveredIdx.set(activeIndex);
      fingerTargetX.set(target);
      slideX.set(target);
      return;
    }
    if (lastDrivenIndex.get() === activeIndex) {
      return;
    }
    launchBuoyantJump(activeIndex);
  }, [
    activeIndex,
    fingerTargetX,
    lastDrivenIndex,
    lastHoveredIdx,
    launchBuoyantJump,
    prevSlotWidth,
    slideX,
    slotWidth,
  ]);

  const commitIndex = useCallback(
    (index: number) => {
      const targetOpt = options[index];
      if (!targetOpt) return;
      hapticLight();
      if (targetOpt.key !== activeKey) {
        startTransition(() => {
          onSelect(targetOpt.key);
        });
      }
    },
    [activeKey, onSelect, options],
  );

  const handleSegmentPress = useCallback(
    (index: number, key: T, selected: boolean) => {
      launchBuoyantJump(index);
      hapticSelection();
      if (!selected) {
        startTransition(() => {
          onSelect(key);
        });
      }
    },
    [launchBuoyantJump, onSelect],
  );

  const triggerBoundaryTick = useCallback(() => {
    hapticSelection();
  }, []);

  const triggerGrabHaptic = useCallback(() => {
    hapticLight();
  }, []);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-3, 3])
        .failOffsetY([-22, 22])
        .onBegin((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          isPanActive.set(false);
          const currentX = slideX.get();
          const touchLocalX = e.x - SEGMENT_PAD;
          const touchedInsideBubble =
            touchLocalX >= currentX - 12 && touchLocalX <= currentX + slotWidth + 12;
          touchedBubbleOnBegin.set(touchedInsideBubble);
          const origin = touchedInsideBubble
            ? currentX
            : Math.min(Math.max(touchLocalX - slotWidth / 2, 0), maxX);
          dragOriginX.set(origin);
          fingerTargetX.set(origin);
          if (touchedInsideBubble && !reducedMotion) {
            dragProgress.set(withSpring(1, LIQUID_LIFT_SPRING));
            plumpRipple.set(
              withSequence(
                withTiming(-0.09, { duration: 80, easing: Easing.out(Easing.quad) }),
                withSpring(0, LIQUID_JELLY_SPRING),
              ),
            );
          }
        })
        .onStart(() => {
          'worklet';
          if (slotWidth <= 0) return;
          isPanActive.set(true);
          const origin = dragOriginX.get();
          fingerTargetX.set(origin);
          if (Math.abs(slideX.get() - origin) > 2) {
            slideX.set(reducedMotion ? origin : withSpring(origin, LIQUID_DRAG_FOLLOW_SPRING));
          }
          const startIdx = Math.min(
            Math.max(Math.round(origin / slotWidth), 0),
            optionCount - 1,
          );
          lastHoveredIdx.set(startIdx);
          if (!reducedMotion) {
            dragProgress.set(withSpring(1, LIQUID_LIFT_SPRING));
          }
          scheduleOnRN(triggerGrabHaptic);
        })
        .onUpdate((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const rawX = dragOriginX.get() + e.translationX;
          let nextX = rawX;
          let edgeRatio = 0;
          if (rawX < 0) {
            nextX = reducedMotion ? 0 : rubberBand(rawX, 16);
            edgeRatio = reducedMotion ? 0 : Math.min(Math.abs(rawX) / 60, 1);
          } else if (rawX > maxX) {
            const over = rawX - maxX;
            nextX = reducedMotion ? maxX : maxX + rubberBand(over, 16);
            edgeRatio = reducedMotion ? 0 : Math.min(over / 60, 1);
          }

          fingerTargetX.set(nextX);

          if (reducedMotion) {
            slideX.set(nextX);
          } else {
            slideX.set(withSpring(nextX, LIQUID_DRAG_FOLLOW_SPRING));

            const lagDist = Math.abs(nextX - slideX.get());
            const pullTension = Math.min(lagDist / 34, 0.88);
            const speedTension = Math.min(Math.abs(e.velocityX) / 960, 0.88);
            const targetStretch = Math.min(0.98, Math.max(pullTension, speedTension) + edgeRatio * 0.4);
            if (targetStretch < jellyStretch.get() - 0.12) {
              jellyStretch.set(withSpring(targetStretch, LIQUID_JELLY_SPRING));
            } else {
              jellyStretch.set(
                withSequence(
                  withTiming(targetStretch, { duration: 60 }),
                  withSpring(0, LIQUID_JELLY_SPRING),
                ),
              );
            }

            const targetTilt = Math.max(-1, Math.min(1, e.velocityX / 820));
            dragTilt.set(
              withSequence(
                withTiming(targetTilt, { duration: 65 }),
                withSpring(0, LIQUID_TILT_SPRING),
              ),
            );

            const targetFloatY = rubberBand(e.translationY * 0.18, 3.2);
            dragOffsetY.set(withSpring(targetFloatY, LIQUID_FLOAT_Y_SPRING));
          }

          const clampedX = Math.min(Math.max(rawX, 0), maxX);
          const hovered = Math.min(
            Math.max(Math.round(clampedX / slotWidth), 0),
            optionCount - 1,
          );
          if (hovered !== lastHoveredIdx.get()) {
            lastHoveredIdx.set(hovered);
            scheduleOnRN(triggerBoundaryTick);
          }
        })
        .onEnd((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const projectedX = Math.min(
            Math.max(fingerTargetX.get() + e.velocityX * 0.095, 0),
            maxX,
          );
          let targetIdx = Math.min(
            Math.max(Math.round(projectedX / slotWidth), 0),
            optionCount - 1,
          );
          const startIdx = Math.min(
            Math.max(Math.round(dragOriginX.get() / slotWidth), 0),
            optionCount - 1,
          );
          if (targetIdx === startIdx && Math.abs(e.velocityX) > 350) {
            targetIdx = Math.min(
              Math.max(startIdx + (e.velocityX > 0 ? 1 : -1), 0),
              optionCount - 1,
            );
          }
          const targetX = targetIdx * slotWidth;
          fingerTargetX.set(targetX);
          lastDrivenIndex.set(targetIdx);
          lastHoveredIdx.set(targetIdx);
          if (reducedMotion) {
            slideX.set(targetX);
          } else {
            slideX.set(
              withSpring(targetX, {
                ...LIQUID_RELEASE_SPRING,
                velocity: e.velocityX,
              }),
            );
            plumpRipple.set(
              withSequence(
                withTiming(-0.08, { duration: 90, easing: Easing.out(Easing.quad) }),
                withSpring(0, LIQUID_JELLY_SPRING),
              ),
            );
          }
          scheduleOnRN(commitIndex, targetIdx);
        })
        .onFinalize(() => {
          'worklet';
          const shouldSettle = isPanActive.get() || touchedBubbleOnBegin.get();
          isPanActive.set(false);
          touchedBubbleOnBegin.set(false);
          if (!shouldSettle) return;
          jellyStretch.set(withSpring(0, LIQUID_JELLY_SPRING));
          dragTilt.set(withSpring(0, LIQUID_TILT_SPRING));
          dragOffsetY.set(withSpring(0, LIQUID_FLOAT_Y_SPRING));
          dragProgress.set(withSpring(0, LIQUID_SETTLE_SPRING));
        }),
    [
      commitIndex,
      dragOffsetY,
      dragOriginX,
      dragProgress,
      dragTilt,
      fingerTargetX,
      isPanActive,
      jellyStretch,
      lastDrivenIndex,
      lastHoveredIdx,
      maxX,
      optionCount,
      plumpRipple,
      reducedMotion,
      slideX,
      slotWidth,
      touchedBubbleOnBegin,
      triggerBoundaryTick,
      triggerGrabHaptic,
    ],
  );

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;
  const useOpticalGlass = !useNativeGlass && !reduceTransparency;
  const renderOpticalSvg = useOpticalGlass && !IS_ANDROID;

  // Unified single-droplet motion transform shared verbatim by Layer 1 (glass body BEHIND labels)
  // and Layer 3 (weightless pure-optical rim ABOVE labels) -> zero double layer, 100% sharp text!
  const segBubbleMotionStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const clampedDp = reduceTransparency ? 0 : Math.max(0, dp);
    const settleCushion = !reduceTransparency && dp < 0 ? 1 + dp * 0.04 : 1;
    const deform = reduceTransparency ? 0 : jellyStretch.get() + plumpRipple.get();
    const tilt = reduceTransparency ? 0 : dragTilt.get();
    const scaleX = Math.max(0.94, (1 + clampedDp * 0.11 + deform * 0.11) * settleCushion);
    const scaleY = Math.max(0.94, (1 + clampedDp * 0.34 - deform * 0.06) * settleCushion);
    const translateY = reduceTransparency ? 0 : dragOffsetY.get() - clampedDp * 1.6;
    const rotateDeg = tilt * 0.5 * Math.min(1, clampedDp);
    return {
      transform: [
        { translateX: slideX.get() },
        { translateY },
        { rotate: `${rotateDeg}deg` },
        { scaleX },
        { scaleY },
      ],
    };
  }, [dragOffsetY, dragProgress, dragTilt, jellyStretch, plumpRipple, reduceTransparency, slideX]);

  const segRestGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.max(0, dragProgress.get()), [0, 0.18], [1, 0], Extrapolation.CLAMP),
  }), [dragProgress]);

  const segOpticalRestBodyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.max(0, dragProgress.get()), [0, 0.22, 1], [1, 0.26, 0.08], Extrapolation.CLAMP),
  }), [dragProgress]);

  const segDragOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.max(0, dragProgress.get()), [0, 0.18, 1], [0, 0.94, 1], Extrapolation.CLAMP),
  }), [dragProgress]);

  const segDragChromaticStyle = useAnimatedStyle(() => {
    const clampedDp = Math.max(0, dragProgress.get());
    const tilt = dragTilt.get();
    const velocityBoost = 0.58 + Math.min(Math.abs(tilt), 1) * 0.42;
    return {
      opacity: interpolate(clampedDp, [0, 0.22, 1], [0, 0.55, 1], Extrapolation.CLAMP) * velocityBoost,
      transform: [{ translateX: tilt * 1.5 }],
    };
  }, [dragProgress, dragTilt]);

  const segDragGlintStyle = useAnimatedStyle(() => {
    const clampedDp = Math.max(0, dragProgress.get());
    const shiftX = dragTilt.get() * 12;
    return {
      opacity: interpolate(clampedDp, [0, 0.25, 1], [0, 0.72, 1], Extrapolation.CLAMP),
      transform: [{ translateX: shiftX }],
    };
  }, [dragProgress, dragTilt]);

  return (
    <GestureDetector gesture={panGesture}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.segmentTrack,
          { borderRadius: trackRadius },
          theme.isDark && {
            backgroundColor: theme.segmentTrackBg,
            borderColor: theme.border,
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.06)',
          },
          style,
        ]}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      >
        {/* Subtle vertical porcelain hairlines between adjacent unselected slots */}
        {slotWidth > 0 &&
          options.slice(0, -1).map((opt, idx) => {
            const hideDivider = activeIndex === idx || activeIndex === idx + 1;
            return (
              <View
                key={`div-${opt.key}`}
                pointerEvents="none"
                style={[
                  styles.segmentDivider,
                  { left: SEGMENT_PAD + (idx + 1) * slotWidth, backgroundColor: theme.dividerAlpha },
                  hideDivider && styles.segmentDividerHidden,
                ]}
              />
            );
          })}

        {/* Layer 1 (zIndex 1, BEHIND labels): Single Unified Liquid Glass Capsule */}
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentBubbleAnchor,
              { width: slotWidth, borderRadius: bubbleRadius },
              !useNativeGlass && styles.bubbleOpticalShadow,
              segBubbleMotionStyle,
            ]}
          >
            {!reduceTransparency && (
              <Animated.View
                pointerEvents="none"
                style={[styles.loupeLiftShadow, { borderRadius: bubbleRadius }, segDragOverlayStyle]}
              />
            )}
            {useNativeGlass ? (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={[styles.segmentNativeAquaSheen, { borderRadius: bubbleRadius }, segRestGlowStyle]}
                >
                  <View style={styles.restGlowCenterSegment}>
                    <Svg width={78} height={48} viewBox="0 0 78 48">
                      <Defs>
                        <RadialGradient id={`segRestGlow-${gradUid}`} cx="50%" cy="50%" rx="46%" ry="46%">
                          <Stop offset="0%" stopColor={theme.dockGlowCore} stopOpacity="0.56" />
                          <Stop offset="34%" stopColor={theme.dockGlowMid} stopOpacity="0.30" />
                          <Stop offset="66%" stopColor={theme.dockGlowEdge} stopOpacity="0.09" />
                          <Stop offset="100%" stopColor={theme.dockGlowEdge} stopOpacity="0" />
                        </RadialGradient>
                      </Defs>
                      <Rect x="0" y="0" width="78" height="48" fill={`url(#segRestGlow-${gradUid})`} />
                    </Svg>
                  </View>
                </Animated.View>
                <GlassView
                  pointerEvents="none"
                  isInteractive
                  colorScheme={theme.isDark ? 'dark' : 'light'}
                  glassEffectStyle="clear"
                  style={[styles.segmentNativeGlass, { borderRadius: bubbleRadius }]}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.segmentNativeRestRim,
                    { borderRadius: bubbleRadius, borderColor: theme.dockLensBorder },
                    segRestGlowStyle,
                  ]}
                />
              </>
            ) : (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.segmentOpticalBubble,
                  { borderRadius: bubbleRadius },
                  IS_ANDROID && !theme.isDark && {
                    backgroundColor: theme.surface,
                    borderColor: theme.dockLensBorder,
                  },
                  theme.isDark && {
                    backgroundColor: theme.softActive,
                    borderColor: theme.dockLensBorder,
                    boxShadow: 'inset 0 1px 1.5px rgba(255, 255, 255, 0.14), inset 0 -1px 1.5px rgba(0, 0, 0, 0.32)',
                  },
                  reduceTransparency && [
                    styles.segmentSolidFallback,
                    { backgroundColor: theme.softActive, borderColor: theme.border },
                  ],
                  renderOpticalSvg && segOpticalRestBodyStyle,
                ]}
              >
                {renderOpticalSvg && (
                  <>
                    <Svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 160 54"
                      preserveAspectRatio="none"
                      style={StyleSheet.absoluteFill}
                    >
                      <Defs>
                        <LinearGradient id={`segRestSheen-${gradUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                          <Stop offset="0%" stopColor={theme.dockBubbleTop} stopOpacity={theme.isDark ? '0.92' : '0.88'} />
                          <Stop offset="34%" stopColor={theme.dockBubbleBot} stopOpacity={theme.isDark ? '0.52' : '0.16'} />
                          <Stop offset="100%" stopColor={theme.dockBubbleBot} stopOpacity={theme.isDark ? '0.74' : '0.28'} />
                        </LinearGradient>
                      </Defs>
                      <Rect x="0" y="0" width="160" height="54" fill={`url(#segRestSheen-${gradUid})`} />
                    </Svg>
                    <Animated.View style={[styles.restGlowCenterSegment, segRestGlowStyle]} pointerEvents="none">
                      <Svg width={78} height={48} viewBox="0 0 78 48">
                        <Defs>
                          <RadialGradient id={`segRestGlow-${gradUid}`} cx="50%" cy="50%" rx="46%" ry="46%">
                            <Stop offset="0%" stopColor={theme.dockGlowCore} stopOpacity="0.54" />
                            <Stop offset="34%" stopColor={theme.dockGlowMid} stopOpacity="0.28" />
                            <Stop offset="66%" stopColor={theme.dockGlowEdge} stopOpacity="0.08" />
                            <Stop offset="100%" stopColor={theme.dockGlowEdge} stopOpacity="0" />
                          </RadialGradient>
                        </Defs>
                        <Rect x="0" y="0" width="78" height="48" fill={`url(#segRestGlow-${gradUid})`} />
                      </Svg>
                    </Animated.View>
                  </>
                )}
              </Animated.View>
            )}
          </Animated.View>
        )}

        {/* Layer 2 (zIndex 2, MIDDLE): 100% Razor-Sharp segment labels & counts + tight drag touch bloom */}
        {options.map((opt, index) => {
          const selected = opt.key === activeKey;
          return (
            <LiquidSegmentSlot
              key={opt.key}
              index={index}
              slotWidth={slotWidth}
              label={opt.label}
              count={opt.count}
              selected={selected}
              hasCount={hasCount}
              reduceTransparency={reduceTransparency}
              slideX={slideX}
              dragProgress={dragProgress}
              onPress={() => handleSegmentPress(index, opt.key, selected)}
            />
          );
        })}

        {/* Layer 3 (zIndex 10, TOP): Weightless Pure-Crystal Specular & Chromatic Rim ONLY */}
        {!reduceTransparency && !IS_ANDROID && slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentBubbleAnchor,
              styles.lensTopLayer,
              { width: slotWidth, borderRadius: bubbleRadius },
              segBubbleMotionStyle,
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.loupeSheenShell,
                { borderRadius: bubbleRadius },
                useOpticalGlass && styles.loupeOpticalDragBorder,
                segDragOverlayStyle,
              ]}
            >
              <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id={`segLoupeMeniscus-${gradUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={theme.dockRimShade} stopOpacity="0.15" />
                    <Stop offset="3.5%" stopColor="#FFFFFF" stopOpacity="0.86" />
                    <Stop offset="8%" stopColor="#FFFFFF" stopOpacity="0.16" />
                    <Stop offset="12%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="87%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="93%" stopColor={theme.dockRimBounce} stopOpacity="0.26" />
                    <Stop offset="97.5%" stopColor="#FFFFFF" stopOpacity="0.64" />
                    <Stop offset="100%" stopColor={theme.dockRimHighlight} stopOpacity="0.22" />
                  </LinearGradient>
                  <LinearGradient id={`segLoupeFresnel-${gradUid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <Stop offset="0%" stopColor={theme.dockRimShade} stopOpacity="0.16" />
                    <Stop offset="3%" stopColor="#FFFFFF" stopOpacity="0.58" />
                    <Stop offset="7%" stopColor={theme.dockSpecularTint} stopOpacity="0.14" />
                    <Stop offset="10%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="90%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="93%" stopColor={theme.dockSpecularTint} stopOpacity="0.14" />
                    <Stop offset="97%" stopColor="#FFFFFF" stopOpacity="0.58" />
                    <Stop offset="100%" stopColor={theme.dockRimShade} stopOpacity="0.16" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="160" height="54" fill={`url(#segLoupeMeniscus-${gradUid})`} />
                <Rect x="0" y="0" width="160" height="54" fill={`url(#segLoupeFresnel-${gradUid})`} />
              </Svg>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, segDragChromaticStyle]}>
                <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id={`segLoupeChromaticX-${gradUid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                      <Stop offset="0%" stopColor="#FF7E52" stopOpacity="0.36" />
                      <Stop offset="4%" stopColor="#FFB86C" stopOpacity="0.15" />
                      <Stop offset="8%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="92%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="96%" stopColor="#2CD6FF" stopOpacity="0.20" />
                      <Stop offset="100%" stopColor="#4A80FF" stopOpacity="0.36" />
                    </LinearGradient>
                    <LinearGradient id={`segLoupeChromaticY-${gradUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#38DCFF" stopOpacity="0.28" />
                      <Stop offset="5%" stopColor="#7296FF" stopOpacity="0.11" />
                      <Stop offset="9.5%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="90.5%" stopColor="#FFFFFF" stopOpacity="0" />
                      <Stop offset="95%" stopColor="#FF9462" stopOpacity="0.14" />
                      <Stop offset="100%" stopColor="#FF7484" stopOpacity="0.28" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="160" height="54" fill={`url(#segLoupeChromaticX-${gradUid})`} />
                  <Rect x="0" y="0" width="160" height="54" fill={`url(#segLoupeChromaticY-${gradUid})`} />
                </Svg>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[styles.loupeSpecularGlint, segDragGlintStyle]}>
                <Svg width="100%" height="100%" viewBox="0 0 160 12" preserveAspectRatio="none">
                  <Defs>
                    <RadialGradient id={`segLoupeGlint-${gradUid}`} cx="50%" cy="28%" rx="40%" ry="46%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <Stop offset="52%" stopColor="#E6FBFE" stopOpacity="0.38" />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </RadialGradient>
                  </Defs>
                  <Ellipse cx="80" cy="4" rx="54" ry="4.2" fill={`url(#segLoupeGlint-${gradUid})`} />
                </Svg>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: AUTOMOTIVE.canvas,
    overflow: 'hidden',
  },
  vehicleStage: {
    backgroundColor: AUTOMOTIVE.stage,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  plateOuter: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.white,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: COLORS.charcoal,
    padding: 2,
  },
  plateOuterCompact: {
    borderRadius: 6,
    borderWidth: 1.25,
    padding: 1.5,
  },
  plateInner: {
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: 'rgba(28, 32, 34, 0.28)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: COLORS.white,
  },
  plateInnerCompact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  plateText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 0.9,
    fontVariant: ['tabular-nums'],
    color: COLORS.charcoal,
  },
  plateTextCompact: {
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.7,
  },
  dockFrame: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: 14,
  },
  dockInner: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 34,
    boxShadow: '0 8px 24px rgba(11, 42, 47, 0.07), 0 1px 4px rgba(11, 42, 47, 0.03)',
  },
  dockShellWrap: {
    position: 'relative',
    borderRadius: 34,
    borderCurve: 'continuous',
  },
  dockNativeShell: {
    ...StyleSheet.absoluteFill,
    borderRadius: 34,
    borderCurve: 'continuous',
    zIndex: 0,
  },
  dockOpticalShell: {
    ...StyleSheet.absoluteFill,
    borderRadius: 34,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(244, 252, 252, 0.66)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.12)',
    overflow: 'hidden',
    zIndex: 0,
    boxShadow:
      'inset 0 1px 1px rgba(255, 255, 255, 0.96), inset 0 -1px 1px rgba(11, 42, 47, 0.04)',
  },
  dockSolidFallback: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.line,
  },
  tabBar: {
    flexDirection: 'row',
    position: 'relative',
    padding: DOCK_BAR_PAD,
    zIndex: 2,
  },
  slidingSlot: {
    position: 'absolute',
    left: DOCK_BAR_PAD,
    top: DOCK_BAR_PAD,
    bottom: DOCK_BAR_PAD,
    borderRadius: 29,
    borderCurve: 'continuous',
    zIndex: 1,
  },
  lensTopLayer: {
    zIndex: 10,
  },
  bubblePillRadius: {
    borderRadius: 29,
  },
  bubbleOpticalShadow: {
    boxShadow: '0 3px 12px rgba(11, 42, 47, 0.07), 0 1px 3px rgba(11, 42, 47, 0.03)',
  },
  bubbleNativeAquaSheen: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  bubbleNativeRestRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.08)',
    boxShadow: 'inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
  },
  restGlowCenterDock: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restGlowCenterSegment: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleOpticalBody: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.54)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.08)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 2px rgba(255, 255, 255, 0.98), inset 0 -1px 1.5px rgba(11, 42, 47, 0.04)',
  },
  bubbleSolidFallback: {
    backgroundColor: '#D4EBF0',
    borderColor: COLORS.seaGlassBorder,
  },
  iconTouchBloom: {
    position: 'absolute',
    width: 52,
    height: 52,
    left: '50%',
    top: '50%',
    marginLeft: -26,
    marginTop: -26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segTouchBloom: {
    position: 'absolute',
    width: 76,
    height: 46,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loupeLiftShadow: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    backgroundColor: 'transparent',
    boxShadow:
      '0 14px 32px rgba(6, 48, 56, 0.18), 0 4px 12px rgba(0, 102, 112, 0.11)',
  },
  loupeSpecularGlint: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: 1,
    height: 11,
  },
  loupeSheenShell: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  loupeOpticalDragBorder: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    boxShadow:
      'inset 0 1.5px 2.5px rgba(255, 255, 255, 0.96), inset 0 -1px 2px rgba(145, 232, 242, 0.28)',
  },
  bubbleNativeGlass: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
  },
  tabItem: {
    flex: 1,
    minHeight: 54,
    paddingVertical: 7,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabSlotContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIconBox: {
    width: 24,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLayerCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabelBox: {
    width: '100%',
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabelLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    textAlign: 'center',
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 15,
    color: COLORS.muted,
  },
  tabTextCompact: {
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: -0.2,
  },
  tabTextActive: {
    color: COLORS.peacockDark,
    fontFamily: FONTS.bold,
  },
  segmentTrack: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: 'rgba(228, 244, 246, 0.58)',
    borderCurve: 'continuous',
    padding: SEGMENT_PAD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.10)',
    boxShadow:
      '0 4px 14px rgba(11, 42, 47, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.92)',
  },
  segmentDivider: {
    position: 'absolute',
    top: 12,
    bottom: 12,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(0, 95, 105, 0.12)',
  },
  segmentDividerHidden: {
    opacity: 0,
  },
  segmentBubbleAnchor: {
    position: 'absolute',
    left: SEGMENT_PAD,
    top: SEGMENT_PAD,
    bottom: SEGMENT_PAD,
    borderCurve: 'continuous',
    zIndex: 1,
  },
  segmentNativeGlass: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
  },
  segmentNativeAquaSheen: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  segmentNativeRestRim: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.08)',
    boxShadow: 'inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
  },
  segmentOpticalBubble: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.54)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.08)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 2px rgba(255, 255, 255, 0.98), inset 0 -1px 1.5px rgba(11, 42, 47, 0.04)',
  },
  segmentSolidFallback: {
    backgroundColor: '#D4EBF0',
    borderColor: COLORS.seaGlassBorder,
  },
  segmentItem: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    zIndex: 2,
  },
  segmentItemTall: {
    minHeight: 54,
  },
  segmentSlotContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentCountStack: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  segmentCountBox: {
    width: '100%',
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSubLabelBox: {
    width: '100%',
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSingleLabelBox: {
    width: '100%',
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTextLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentCount: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink3,
  },
  segmentCountActive: {
    fontFamily: FONTS.extraBold,
    color: COLORS.peacockDark,
  },
  segmentLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 15,
    color: COLORS.muted,
    textAlign: 'center',
  },
  segmentSingleLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
    textAlign: 'center',
  },
  segmentLabelActive: {
    color: COLORS.peacockDark,
    fontFamily: FONTS.bold,
  },
});
