// src/components/AutomotiveSurface.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import React, { startTransition, useCallback, useEffect, useId, useMemo, useState, type PropsWithChildren } from 'react';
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
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
import { hapticLight, hapticSelection } from '../utils/haptics';

const DOCK_BAR_PAD = 5;
const SEGMENT_PAD = 4;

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
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bgId = `jadeBg-${uid}`;
  const topGlowId = `jadeTopGlow-${uid}`;
  const botGlowId = `jadeBotGlow-${uid}`;
  const logoGradId = `jadeLogoGrad-${uid}`;
  const roadGradId = `jadeRoadGrad-${uid}`;

  return (
    <View pointerEvents="none" style={styles.backdrop}>
      <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={COLORS.jadeBgTop} />
            <Stop offset="36%" stopColor={COLORS.jadeBgMid} />
            <Stop offset="100%" stopColor={COLORS.jadeBgBottom} />
          </LinearGradient>
          <RadialGradient id={topGlowId} cx="78%" cy="10%" rx="68%" ry="46%">
            <Stop offset="0%" stopColor={COLORS.jadeTiffany} stopOpacity="0.34" />
            <Stop offset="55%" stopColor={COLORS.jadePaleTurq} stopOpacity="0.14" />
            <Stop offset="100%" stopColor="#EDF9F7" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={botGlowId} cx="15%" cy="88%" rx="60%" ry="40%">
            <Stop offset="0%" stopColor={COLORS.jadeAquaMist} stopOpacity="0.22" />
            <Stop offset="100%" stopColor="#EDF9F7" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={logoGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={COLORS.jadePersian} />
            <Stop offset="52%" stopColor={COLORS.jadeLightSea} />
            <Stop offset="100%" stopColor={COLORS.jadeTiffany} />
          </LinearGradient>
          <LinearGradient id={roadGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={COLORS.jadePine} />
            <Stop offset="100%" stopColor={COLORS.jadeTiffany} />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width="390" height="844" fill={`url(#${bgId})`} />
        <Rect x="0" y="0" width="390" height="844" fill={`url(#${topGlowId})`} />
        <Rect x="0" y="0" width="390" height="844" fill={`url(#${botGlowId})`} />

        {/* Top-right floating emblem behind Header & StaffOverview canopy */}
        <G translateX={174} translateY={64} rotation={-6} scale={0.92} opacity={0.14}>
          <MekongJadeEmblemPaths
            roofFill={COLORS.jadePine}
            bodyFill={`url(#${logoGradId})`}
            roadFill={`url(#${roadGradId})`}
          />
        </G>

        {/* Lower-center monumental fixed emblem subtly visible behind frosted cards while scrolling */}
        <G translateX={-48} translateY={436} rotation={-8} scale={1.66} opacity={0.095}>
          <MekongJadeEmblemPaths
            roofFill={COLORS.jadePine}
            bodyFill={`url(#${logoGradId})`}
            roadFill={`url(#${roadGradId})`}
          />
        </G>
      </Svg>
    </View>
  );
}

export function VehicleStage({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.vehicleStage, style]}>{children}</View>;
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
 * Floating Light Crystal Liquid Glass Dock anchored as an overlay at the bottom of the screen
 * so cards and media glide visibly underneath the translucent glass capsule.
 */
export function FloatingDock({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[styles.dockFrame, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}
    >
      <View pointerEvents="box-none" style={styles.dockInner}>
        {children}
      </View>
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
  const slotUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const solidIcon = filledIconFor(icon);

  const slotScaleStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { transform: [{ scale: 1 }] };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const proximity = interpolate(dist, [0, slotWidth * 0.62], [1, 0], Extrapolation.CLAMP);
    const magScale = 1 + proximity * dragProgress.get() * 0.12;
    return {
      transform: [{ scale: magScale }],
    };
  }, [dragProgress, index, indicatorX, slotWidth]);

  // Tight circular Sea-Glass bloom strictly behind THIS icon: lights up ONLY while dragging
  // when the crystal loupe edge physically overlaps this icon (0 teal in the gap between icons!)
  const iconBloomStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: 0, transform: [{ scale: 0.85 }] };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const dp = dragProgress.get();
    const overlap = interpolate(
      dist,
      [0, slotWidth * 0.44, slotWidth * 0.60],
      [1, 0.76, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity: dp * overlap,
      transform: [{ scale: 0.86 + overlap * 0.22 }],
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
        {/* Icon crossfade + tight 56x56 circular Sea-Glass bloom anchored strictly to this icon */}
        <View style={styles.tabIconBox}>
          {!reduceTransparency && (
            <Animated.View pointerEvents="none" style={[styles.iconTouchBloom, iconBloomStyle]}>
              <Svg width={56} height={56} viewBox="0 0 56 56">
                <Defs>
                  <RadialGradient id={`dockIconBloom-${slotUid}`} cx="50%" cy="50%" rx="50%" ry="50%">
                    <Stop offset="0%" stopColor="#5CD0DF" stopOpacity="0.82" />
                    <Stop offset="48%" stopColor="#77B2BD" stopOpacity="0.46" />
                    <Stop offset="82%" stopColor="#77B2BD" stopOpacity="0.12" />
                    <Stop offset="100%" stopColor="#77B2BD" stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Rect x="0" y="0" width="56" height="56" fill={`url(#dockIconBloom-${slotUid})`} />
              </Svg>
            </Animated.View>
          )}
          <Animated.View style={[styles.tabLayerCenter, inactiveLayerStyle]}>
            <Ionicons name={icon} size={19} color={COLORS.muted} accessible={false} />
          </Animated.View>
          <Animated.View style={[styles.tabLayerCenter, activeLayerStyle]}>
            <Ionicons name={solidIcon} size={19} color={COLORS.peacockDark} accessible={false} />
          </Animated.View>
        </View>

        {/* Label crossfade: calm charcoal -> crisp bold Obsidian without layout shift */}
        <View style={styles.tabLabelBox}>
          <Animated.View style={[styles.tabLabelLayer, inactiveLayerStyle]}>
            <Text
              style={[styles.tabText, compact && styles.tabTextCompact]}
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
              style={[styles.tabText, styles.tabTextActive, compact && styles.tabTextCompact]}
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
 * Interactive Light Crystal Liquid Glass Dock with a finger-draggable magnifying droplet lens:
 * - Native iOS 26+ GlassContainer + GlassView for real live backdrop refraction.
 * - Multi-layer optical crystal glass (meniscus highlight, caustic bounce, inset bevel & subtle
 *   refractive edge rim on drag) for Android, Web, and earlier iOS versions.
 * - UI-thread Gesture.Pan scrubbing (1.08× lens bulge, rubber-band edge resistance, boundary haptics,
 *   velocity-preserving spring handoff, and commit on release).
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
  const dockUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reducedMotion = useReducedMotion();
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [barWidth, setBarWidth] = useState(0);

  const tabCount = tabs.length;
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === activeId));
  const slotWidth = barWidth > 0 ? (barWidth - DOCK_BAR_PAD * 2) / tabCount : 0;
  const maxX = Math.max(0, (tabCount - 1) * slotWidth);

  const indicatorX = useSharedValue(0);
  const dragOriginX = useSharedValue(0);
  const dragProgress = useSharedValue(0);
  const dragVelocityRatio = useSharedValue(0);
  const lastHoveredIdx = useSharedValue(activeIndex);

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

  useEffect(() => {
    if (slotWidth <= 0) return;
    lastHoveredIdx.set(activeIndex);
    const target = activeIndex * slotWidth;
    if (reducedMotion) {
      indicatorX.set(target);
      return;
    }
    indicatorX.set(withSpring(target, { damping: 18, stiffness: 260, mass: 0.78 }));
  }, [activeIndex, indicatorX, lastHoveredIdx, reducedMotion, slotWidth]);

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
        .failOffsetY([-18, 18])
        .onBegin((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const currentX = indicatorX.get();
          const touchLocalX = e.x - DOCK_BAR_PAD;
          const touchedInsideBubble =
            touchLocalX >= currentX - 10 && touchLocalX <= currentX + slotWidth + 10;
          const origin = touchedInsideBubble
            ? currentX
            : Math.min(Math.max(touchLocalX - slotWidth / 2, 0), maxX);
          dragOriginX.set(origin);
          if (touchedInsideBubble && !reducedMotion) {
            dragProgress.set(withSpring(1, { damping: 14, stiffness: 340, mass: 0.7 }));
          }
        })
        .onStart(() => {
          'worklet';
          if (slotWidth <= 0) return;
          const origin = dragOriginX.get();
          if (Math.abs(indicatorX.get() - origin) > 2) {
            indicatorX.set(
              reducedMotion
                ? origin
                : withSpring(origin, { damping: 16, stiffness: 320, mass: 0.72 }),
            );
          }
          if (!reducedMotion) {
            dragProgress.set(withSpring(1, { damping: 14, stiffness: 340, mass: 0.7 }));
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
          if (rawX < 0) {
            nextX = reducedMotion ? 0 : rawX * 0.24;
          } else if (rawX > maxX) {
            nextX = reducedMotion ? maxX : maxX + (rawX - maxX) * 0.24;
          }
          indicatorX.set(nextX);

          if (!reducedMotion) {
            const vRatio = Math.min(Math.abs(e.velocityX) / 2200, 1);
            dragVelocityRatio.set(vRatio);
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
            Math.max(indicatorX.get() + e.velocityX * 0.055, 0),
            maxX,
          );
          const targetIdx = Math.min(
            Math.max(Math.round(projectedX / slotWidth), 0),
            tabCount - 1,
          );
          const targetX = targetIdx * slotWidth;
          lastHoveredIdx.set(targetIdx);
          if (reducedMotion) {
            indicatorX.set(targetX);
          } else {
            indicatorX.set(
              withSpring(targetX, {
                damping: 16,
                stiffness: 240,
                mass: 0.78,
                velocity: e.velocityX,
              }),
            );
          }
          scheduleOnRN(commitIndex, targetIdx);
        })
        .onFinalize(() => {
          'worklet';
          dragVelocityRatio.set(withSpring(0, { damping: 18, stiffness: 280, mass: 0.75 }));
          dragProgress.set(withSpring(0, { damping: 16, stiffness: 240, mass: 0.82 }));
        }),
    [
      commitIndex,
      dragOriginX,
      dragProgress,
      dragVelocityRatio,
      indicatorX,
      lastHoveredIdx,
      maxX,
      reducedMotion,
      slotWidth,
      tabCount,
      triggerBoundaryTick,
      triggerGrabHaptic,
    ],
  );

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;
  const useOpticalGlass = !useNativeGlass && !reduceTransparency;
  const compactLabels = tabCount >= 4;

  // Layer 1 (BEHIND tab icons/text, zIndex 1): Resting Liquid Glass capsule with real live backdrop
  // refraction + soft Sea-Glass jewel — keeps active label/icon 100% razor sharp! Stays at 0.04
  // while dragging so iOS 26 UIGlassEffect stays warm for an instant zero-flicker return on release.
  const restBubbleStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const opacity = reduceTransparency
      ? 1
      : interpolate(dp, [0, 0.22], [1, 0.04], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateX: indicatorX.get() }],
    };
  }, [dragProgress, indicatorX, reduceTransparency]);

  // Inner Sea-Glass jewel strictly visible at rest (drops to 0.0 on drag -> 0 teal in empty gaps!)
  const restGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragProgress.get(), [0, 0.22], [1, 0], Extrapolation.CLAMP),
  }), [dragProgress]);

  // Layer 3 (ABOVE tab icons/text, zIndex 10): Pure 100% Clear 3D Overflowing Liquid Glass Loupe
  // used ONLY during touch/drag (stays at 0.04 at rest so icons stay 100% sharp & glass stays warm).
  const dragLoupeStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const v = dragVelocityRatio.get();
    const scaleX = 1 + dp * 0.14 + v * 0.085;
    const scaleY = 1 + dp * 0.42 - v * 0.06;
    const opacity = interpolate(dp, [0, 0.22, 1], [0.04, 0.96, 1], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [
        { translateX: indicatorX.get() },
        { scaleX },
        { scaleY },
      ],
    };
  }, [dragProgress, dragVelocityRatio, indicatorX]);

  // Crystal meniscus rim strictly visible during drag (0 at rest so no stray ring touches text)
  const dragRimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragProgress.get(), [0, 0.22, 1], [0, 0.92, 1], Extrapolation.CLAMP),
  }), [dragProgress]);

  return (
    <GestureDetector gesture={panGesture}>
      <View
        style={styles.dockShellWrap}
        accessibilityRole="tablist"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Layer 0 & 1 (BEHIND tabBar): Frosted White Glass Dock + Resting Liquid Glass Capsule */}
        {useNativeGlass ? (
          <GlassContainer spacing={6} pointerEvents="none" style={StyleSheet.absoluteFill}>
            <GlassView
              colorScheme="light"
              glassEffectStyle="regular"
              tintColor="rgba(255, 255, 255, 0.46)"
              style={styles.dockNativeShell}
            />
            {slotWidth > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[styles.slidingSlot, { width: slotWidth }, restBubbleStyle]}
              >
                <Animated.View pointerEvents="none" style={[styles.bubbleNativeAquaSheen, restGlowStyle]}>
                  <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
                    <Defs>
                      <RadialGradient id={`dockNativeRest-${dockUid}`} cx="50%" cy="50%" rx="54%" ry="58%">
                        <Stop offset="0%" stopColor="#7FD5E0" stopOpacity="0.66" />
                        <Stop offset="56%" stopColor="#77B2BD" stopOpacity="0.40" />
                        <Stop offset="88%" stopColor="#77B2BD" stopOpacity="0.14" />
                        <Stop offset="100%" stopColor="#77B2BD" stopOpacity="0" />
                      </RadialGradient>
                    </Defs>
                    <Rect x="0" y="0" width="120" height="56" fill={`url(#dockNativeRest-${dockUid})`} />
                  </Svg>
                </Animated.View>
                <GlassView
                  isInteractive
                  colorScheme="light"
                  glassEffectStyle="clear"
                  style={styles.bubbleNativeGlass}
                />
              </Animated.View>
            )}
          </GlassContainer>
        ) : (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <View
              style={[
                styles.dockOpticalShell,
                reduceTransparency && styles.dockSolidFallback,
              ]}
            >
              {useOpticalGlass && (
                <Svg width="100%" height="100%" viewBox="0 0 360 66" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id={`dockShellGrad-${dockUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <Stop offset="100%" stopColor="#F7FBFC" stopOpacity="0.90" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="360" height="66" fill={`url(#dockShellGrad-${dockUid})`} />
                </Svg>
              )}
            </View>
            {slotWidth > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.slidingSlot,
                  styles.bubbleOpticalShadow,
                  { width: slotWidth },
                  restBubbleStyle,
                ]}
              >
                <View
                  style={[
                    styles.bubbleOpticalBody,
                    reduceTransparency && styles.bubbleSolidFallback,
                  ]}
                >
                  {useOpticalGlass && (
                    <Animated.View style={[StyleSheet.absoluteFill, restGlowStyle]} pointerEvents="none">
                      <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
                        <Defs>
                          <RadialGradient id={`dockOptRest-${dockUid}`} cx="50%" cy="50%" rx="54%" ry="58%">
                            <Stop offset="0%" stopColor="#7FD5E0" stopOpacity="0.62" />
                            <Stop offset="56%" stopColor="#77B2BD" stopOpacity="0.38" />
                            <Stop offset="88%" stopColor="#77B2BD" stopOpacity="0.14" />
                            <Stop offset="100%" stopColor="#77B2BD" stopOpacity="0" />
                          </RadialGradient>
                        </Defs>
                        <Rect x="0" y="0" width="120" height="56" fill={`url(#dockOptRest-${dockUid})`} />
                      </Svg>
                    </Animated.View>
                  )}
                </View>
              </Animated.View>
            )}
          </View>
        )}

        {/* Layer 2 (MIDDLE, zIndex 2): Crisp tab icons & labels + tight icon-only drag bloom */}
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
                onPress={() => {
                  if (!selected) {
                    hapticSelection();
                    startTransition(() => {
                      onSelect(id);
                    });
                  }
                }}
              />
            );
          })}
        </View>

        {/* Layer 3 (TOP, zIndex 10): Pure 100% Clear 3D Overflowing Liquid Glass Loupe on drag */}
        {!reduceTransparency && slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingSlot,
              styles.lensTopLayer,
              styles.loupePopShadow,
              { width: slotWidth },
              dragLoupeStyle,
            ]}
          >
            {useNativeGlass && (
              <GlassView
                pointerEvents="none"
                isInteractive
                colorScheme="light"
                glassEffectStyle="clear"
                style={styles.bubbleNativeGlass}
              />
            )}
            {/* Crisp 3D crystal top/bottom curved meniscus reflection (0% fill in center) */}
            <Animated.View pointerEvents="none" style={[styles.bubbleCrystalRim, dragRimStyle]}>
              <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id={`dockLoupeMeniscus-${dockUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                    <Stop offset="16%" stopColor="#FFFFFF" stopOpacity="0.18" />
                    <Stop offset="34%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="72%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="90%" stopColor="#FFFFFF" stopOpacity="0.22" />
                    <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.78" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="120" height="56" fill={`url(#dockLoupeMeniscus-${dockUid})`} />
              </Svg>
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
  const segSlotUid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const slotScaleStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { transform: [{ scale: 1 }] };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const proximity = interpolate(dist, [0, slotWidth * 0.62], [1, 0], Extrapolation.CLAMP);
    const magScale = 1 + proximity * dragProgress.get() * 0.08;
    return {
      transform: [{ scale: magScale }],
    };
  }, [dragProgress, index, slideX, slotWidth]);

  // Tight centered Sea-Glass bloom behind label ONLY when overlapped during drag (0 teal in gaps!)
  const segTouchBloomStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: 0, transform: [{ scale: 0.85 }] };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const dp = dragProgress.get();
    const overlap = interpolate(
      dist,
      [0, slotWidth * 0.44, slotWidth * 0.58],
      [1, 0.76, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity: dp * overlap,
      transform: [{ scale: 0.86 + overlap * 0.2 }],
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
      {!reduceTransparency && (
        <Animated.View pointerEvents="none" style={[styles.segTouchBloom, segTouchBloomStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 96 48" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id={`segSlotBloom-${segSlotUid}`} cx="50%" cy="50%" rx="48%" ry="48%">
                <Stop offset="0%" stopColor="#5CD0DF" stopOpacity="0.78" />
                <Stop offset="50%" stopColor="#77B2BD" stopOpacity="0.40" />
                <Stop offset="85%" stopColor="#77B2BD" stopOpacity="0.10" />
                <Stop offset="100%" stopColor="#77B2BD" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="96" height="48" fill={`url(#segSlotBloom-${segSlotUid})`} />
          </Svg>
        </Animated.View>
      )}
      <Animated.View style={[styles.segmentSlotContent, slotScaleStyle]}>
        {count !== undefined ? (
          <View style={styles.segmentCountStack}>
            <View style={styles.segmentCountBox}>
              <Animated.View style={[styles.segmentTextLayer, inactiveLayerStyle]}>
                <Text style={styles.segmentCount} maxFontSizeMultiplier={1.2}>
                  {count}
                </Text>
              </Animated.View>
              <Animated.View style={[styles.segmentTextLayer, activeLayerStyle]}>
                <Text style={[styles.segmentCount, styles.segmentCountActive]} maxFontSizeMultiplier={1.2}>
                  {count}
                </Text>
              </Animated.View>
            </View>
            <View style={styles.segmentSubLabelBox}>
              <Animated.View style={[styles.segmentTextLayer, inactiveLayerStyle]}>
                <Text style={styles.segmentLabel} maxFontSizeMultiplier={1.2} numberOfLines={1}>
                  {label}
                </Text>
              </Animated.View>
              <Animated.View style={[styles.segmentTextLayer, activeLayerStyle]}>
                <Text
                  style={[styles.segmentLabel, styles.segmentLabelActive]}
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
                style={styles.segmentSingleLabel}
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
                style={[styles.segmentSingleLabel, styles.segmentLabelActive]}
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
  const dragOriginX = useSharedValue(0);
  const dragProgress = useSharedValue(0);
  const dragVelocityRatio = useSharedValue(0);
  const lastHoveredIdx = useSharedValue(activeIndex);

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

  useEffect(() => {
    if (slotWidth <= 0) return;
    lastHoveredIdx.set(activeIndex);
    const target = activeIndex * slotWidth;
    if (reducedMotion) {
      slideX.set(target);
      return;
    }
    slideX.set(withSpring(target, { duration: 300, dampingRatio: 0.82 }));
  }, [activeIndex, lastHoveredIdx, reducedMotion, slideX, slotWidth]);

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
        .failOffsetY([-14, 14])
        .onBegin((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const currentX = slideX.get();
          const touchLocalX = e.x - SEGMENT_PAD;
          const touchedInsideBubble =
            touchLocalX >= currentX - 10 && touchLocalX <= currentX + slotWidth + 10;
          const origin = touchedInsideBubble
            ? currentX
            : Math.min(Math.max(touchLocalX - slotWidth / 2, 0), maxX);
          dragOriginX.set(origin);
          if (touchedInsideBubble && !reducedMotion) {
            dragProgress.set(withSpring(1, { damping: 14, stiffness: 340, mass: 0.7 }));
          }
        })
        .onStart(() => {
          'worklet';
          if (slotWidth <= 0) return;
          const origin = dragOriginX.get();
          if (Math.abs(slideX.get() - origin) > 2) {
            slideX.set(
              reducedMotion
                ? origin
                : withSpring(origin, { damping: 16, stiffness: 320, mass: 0.72 }),
            );
          }
          const startIdx = Math.min(
            Math.max(Math.round(origin / slotWidth), 0),
            optionCount - 1,
          );
          lastHoveredIdx.set(startIdx);
          if (!reducedMotion) {
            dragProgress.set(withSpring(1, { damping: 14, stiffness: 340, mass: 0.7 }));
          }
          scheduleOnRN(triggerGrabHaptic);
        })
        .onUpdate((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const rawX = dragOriginX.get() + e.translationX;
          let nextX = rawX;
          if (rawX < 0) {
            nextX = reducedMotion ? 0 : rawX * 0.22;
          } else if (rawX > maxX) {
            nextX = reducedMotion ? maxX : maxX + (rawX - maxX) * 0.22;
          }
          slideX.set(nextX);

          if (!reducedMotion) {
            const vRatio = Math.min(Math.abs(e.velocityX) / 2200, 1);
            dragVelocityRatio.set(vRatio);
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
            Math.max(slideX.get() + e.velocityX * 0.055, 0),
            maxX,
          );
          const targetIdx = Math.min(
            Math.max(Math.round(projectedX / slotWidth), 0),
            optionCount - 1,
          );
          const targetX = targetIdx * slotWidth;
          lastHoveredIdx.set(targetIdx);
          if (reducedMotion) {
            slideX.set(targetX);
          } else {
            slideX.set(
              withSpring(targetX, {
                damping: 16,
                stiffness: 240,
                mass: 0.78,
                velocity: e.velocityX,
              }),
            );
          }
          scheduleOnRN(commitIndex, targetIdx);
        })
        .onFinalize(() => {
          'worklet';
          dragVelocityRatio.set(withSpring(0, { damping: 18, stiffness: 280, mass: 0.75 }));
          dragProgress.set(withSpring(0, { damping: 17, stiffness: 240, mass: 0.85 }));
        }),
    [
      commitIndex,
      dragOriginX,
      dragProgress,
      dragVelocityRatio,
      lastHoveredIdx,
      maxX,
      optionCount,
      reducedMotion,
      slideX,
      slotWidth,
      triggerBoundaryTick,
      triggerGrabHaptic,
    ],
  );

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;
  const useOpticalGlass = !useNativeGlass && !reduceTransparency;

  // Layer 1 (BEHIND labels, zIndex 1): Resting Liquid Glass pill keeping labels 100% razor sharp
  const restPillStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const opacity = reduceTransparency
      ? 1
      : interpolate(dp, [0, 0.22], [1, 0.04], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateX: slideX.get() }],
    };
  }, [dragProgress, reduceTransparency, slideX]);

  const segRestGlowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragProgress.get(), [0, 0.22], [1, 0], Extrapolation.CLAMP),
  }), [dragProgress]);

  // Layer 3 (ABOVE labels, zIndex 10): Pure Clear 3D Overflowing Crystal Loupe during drag only
  const dragPillStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const v = dragVelocityRatio.get();
    const scaleX = 1 + dp * 0.10 + v * 0.075;
    const scaleY = 1 + dp * 0.34 - v * 0.05;
    const opacity = interpolate(dp, [0, 0.22, 1], [0.04, 0.96, 1], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [
        { translateX: slideX.get() },
        { scaleX },
        { scaleY },
      ],
    };
  }, [dragProgress, dragVelocityRatio, slideX]);

  const segDragRimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragProgress.get(), [0, 0.22, 1], [0, 0.92, 1], Extrapolation.CLAMP),
  }), [dragProgress]);

  return (
    <GestureDetector gesture={panGesture}>
      <View
        accessibilityRole="tablist"
        style={[styles.segmentTrack, { borderRadius: trackRadius }, style]}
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
                  { left: SEGMENT_PAD + (idx + 1) * slotWidth },
                  hideDivider && styles.segmentDividerHidden,
                ]}
              />
            );
          })}

        {/* Layer 1 (BEHIND labels, zIndex 1): Resting Liquid Glass Capsule + Feathered Sea-Glass Jewel */}
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentBubbleAnchor,
              { width: slotWidth, borderRadius: bubbleRadius },
              !useNativeGlass && styles.bubbleOpticalShadow,
              restPillStyle,
            ]}
          >
            {useNativeGlass ? (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={[styles.segmentNativeAquaSheen, { borderRadius: bubbleRadius }, segRestGlowStyle]}
                >
                  <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                    <Defs>
                      <RadialGradient id={`segNativeRest-${gradUid}`} cx="50%" cy="50%" rx="54%" ry="58%">
                        <Stop offset="0%" stopColor="#7FD5E0" stopOpacity="0.64" />
                        <Stop offset="56%" stopColor="#77B2BD" stopOpacity="0.38" />
                        <Stop offset="88%" stopColor="#77B2BD" stopOpacity="0.14" />
                        <Stop offset="100%" stopColor="#77B2BD" stopOpacity="0" />
                      </RadialGradient>
                    </Defs>
                    <Rect x="0" y="0" width="160" height="54" fill={`url(#segNativeRest-${gradUid})`} />
                  </Svg>
                </Animated.View>
                <GlassView
                  isInteractive
                  colorScheme="light"
                  glassEffectStyle="clear"
                  style={[styles.segmentNativeGlass, { borderRadius: bubbleRadius }]}
                />
              </>
            ) : (
              <View
                style={[
                  styles.segmentOpticalBubble,
                  { borderRadius: bubbleRadius },
                  reduceTransparency && styles.segmentSolidFallback,
                ]}
              >
                {useOpticalGlass && (
                  <Animated.View style={[StyleSheet.absoluteFill, segRestGlowStyle]} pointerEvents="none">
                    <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                      <Defs>
                        <RadialGradient id={`segBody-${gradUid}`} cx="50%" cy="50%" rx="54%" ry="58%">
                          <Stop offset="0%" stopColor="#7FD5E0" stopOpacity="0.62" />
                          <Stop offset="56%" stopColor="#77B2BD" stopOpacity="0.38" />
                          <Stop offset="88%" stopColor="#77B2BD" stopOpacity="0.14" />
                          <Stop offset="100%" stopColor="#77B2BD" stopOpacity="0" />
                        </RadialGradient>
                      </Defs>
                      <Rect x="0" y="0" width="160" height="54" fill={`url(#segBody-${gradUid})`} />
                    </Svg>
                  </Animated.View>
                )}
              </View>
            )}
          </Animated.View>
        )}

        {/* Layer 2 (MIDDLE, zIndex 2): Crisp segment labels & counts + tight drag touch bloom */}
        {options.map((opt, index) => (
          <LiquidSegmentSlot
            key={opt.key}
            index={index}
            slotWidth={slotWidth}
            label={opt.label}
            count={opt.count}
            selected={opt.key === activeKey}
            hasCount={hasCount}
            reduceTransparency={reduceTransparency}
            slideX={slideX}
            dragProgress={dragProgress}
            onPress={() => {
              hapticSelection();
              startTransition(() => {
                onSelect(opt.key);
              });
            }}
          />
        ))}

        {/* Layer 3 (TOP, zIndex 10): Pure 100% Clear 3D Overflowing Crystal Loupe on drag */}
        {!reduceTransparency && slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentBubbleAnchor,
              styles.lensTopLayer,
              styles.loupePopShadow,
              { width: slotWidth, borderRadius: bubbleRadius },
              dragPillStyle,
            ]}
          >
            {useNativeGlass && (
              <GlassView
                pointerEvents="none"
                isInteractive
                colorScheme="light"
                glassEffectStyle="clear"
                style={[styles.segmentNativeGlass, { borderRadius: bubbleRadius }]}
              />
            )}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.segmentCrystalRim,
                { borderRadius: bubbleRadius },
                segDragRimStyle,
              ]}
            >
              <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id={`segLoupeMeniscus-${gradUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                    <Stop offset="16%" stopColor="#FFFFFF" stopOpacity="0.18" />
                    <Stop offset="34%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="72%" stopColor="#FFFFFF" stopOpacity="0" />
                    <Stop offset="90%" stopColor="#FFFFFF" stopOpacity="0.22" />
                    <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.78" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="160" height="54" fill={`url(#segLoupeMeniscus-${gradUid})`} />
              </Svg>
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
  },
  dockOpticalShell: {
    ...StyleSheet.absoluteFill,
    borderRadius: 34,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.10)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1px 1px rgba(255, 255, 255, 0.98), inset 0 -1px 1px rgba(11, 42, 47, 0.03)',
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
  bubbleOpticalShadow: {
    boxShadow: '0 4px 14px rgba(11, 42, 47, 0.08)',
  },
  bubbleNativeAquaSheen: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  bubbleOpticalBody: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 2px rgba(255, 255, 255, 0.95), inset 0 -1px 1.5px rgba(11, 42, 47, 0.06)',
  },
  bubbleSolidFallback: {
    backgroundColor: '#D4EBF0',
    borderColor: COLORS.seaGlassBorder,
  },
  iconTouchBloom: {
    position: 'absolute',
    width: 56,
    height: 56,
    left: '50%',
    top: '50%',
    marginLeft: -28,
    marginTop: -28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segTouchBloom: {
    position: 'absolute',
    width: '56%',
    height: '88%',
    alignSelf: 'center',
    borderRadius: 22,
    overflow: 'hidden',
  },
  loupePopShadow: {
    boxShadow: '0 10px 28px rgba(11, 42, 47, 0.13), 0 2px 7px rgba(11, 42, 47, 0.06)',
  },
  bubbleNativeGlass: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
  },
  bubbleCrystalRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    backgroundColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.14)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 2px 3px rgba(255, 255, 255, 0.98), inset 0 -1.5px 2.5px rgba(11, 42, 47, 0.10)',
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
    fontSize: 11,
    lineHeight: 14,
  },
  tabTextActive: {
    color: COLORS.peacockDark,
    fontFamily: FONTS.bold,
  },
  segmentTrack: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderCurve: 'continuous',
    padding: SEGMENT_PAD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.10)',
    boxShadow:
      '0 4px 14px rgba(11, 42, 47, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.98)',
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
  segmentOpticalBubble: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 2px rgba(255, 255, 255, 0.95), inset 0 -1px 1.5px rgba(11, 42, 47, 0.06)',
  },
  segmentSolidFallback: {
    backgroundColor: '#D4EBF0',
    borderColor: COLORS.seaGlassBorder,
  },
  segmentCrystalRim: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    backgroundColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 42, 47, 0.14)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 2px 3px rgba(255, 255, 255, 0.98), inset 0 -1.5px 2.5px rgba(11, 42, 47, 0.10)',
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
