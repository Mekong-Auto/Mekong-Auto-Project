// src/components/AutomotiveSurface.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import React, { useCallback, useEffect, useId, useMemo, useState, type PropsWithChildren } from 'react';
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
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
import { hapticLight, hapticSelection } from '../utils/haptics';

const OVERSCROLL_CURTAIN_HEIGHT = 760;
const DOCK_BAR_PAD = 5;
const SEGMENT_PAD = 4;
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

export function AutomotiveBackdrop({
  scrollY,
  refreshing = false,
}: {
  scrollY?: SharedValue<number>;
  refreshing?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const restBottom = insets.top + 84;
  const minRetractedBottom = insets.top + 16;

  const curtainStyle = useAnimatedStyle(() => {
    const y = scrollY ? scrollY.get() : 0;
    const rawBottom = restBottom - y;
    const refreshFloor = refreshing && y <= 4 ? 96 : 0;
    const bottomEdge =
      y > 4
        ? Math.max(minRetractedBottom, rawBottom)
        : Math.max(rawBottom, restBottom + refreshFloor);
    const translateY = Math.min(0, bottomEdge - OVERSCROLL_CURTAIN_HEIGHT);
    return {
      transform: [{ translateY }],
    };
  }, [minRetractedBottom, refreshing, restBottom, scrollY]);

  return (
    <View pointerEvents="none" style={styles.backdrop}>
      {scrollY && (
        <Animated.View
          pointerEvents="none"
          style={[styles.canopyOverscrollCurtain, curtainStyle]}
        />
      )}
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
  indicatorX: SharedValue<number>;
  dragProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const solidIcon = filledIconFor(icon);

  const slotScaleStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { transform: [{ scale: 1 }] };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const proximity = interpolate(dist, [0, slotWidth * 0.72], [1, 0], Extrapolation.CLAMP);
    const magScale = 1 + proximity * dragProgress.get() * 0.055;
    return {
      transform: [{ scale: magScale }],
    };
  }, [dragProgress, index, indicatorX, slotWidth]);

  const activeLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 1 : 0 };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.65], [1, 0], Extrapolation.CLAMP);
    return { opacity };
  }, [index, indicatorX, selected, slotWidth]);

  const inactiveLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 0 : 1 };
    const dist = Math.abs(indicatorX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.65], [0, 1], Extrapolation.CLAMP);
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
        {/* Icon crossfade: muted hairline outline -> crisp solid Obsidian when droplet covers slot */}
        <View style={styles.tabIconBox}>
          <Animated.View style={[styles.tabLayerCenter, inactiveLayerStyle]}>
            <Ionicons name={icon} size={19} color={COLORS.muted} accessible={false} />
          </Animated.View>
          <Animated.View style={[styles.tabLayerCenter, activeLayerStyle]}>
            <Ionicons name={solidIcon} size={19} color={COLORS.ink} accessible={false} />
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
  const isPanning = useSharedValue(false);
  const lastHoveredIdx = useSharedValue(activeIndex);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (mounted) setReduceTransparency(Boolean(enabled));
      })
      .catch(() => {});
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
    indicatorX.set(withSpring(target, { duration: 320, dampingRatio: 0.82 }));
  }, [activeIndex, indicatorX, lastHoveredIdx, reducedMotion, slotWidth]);

  const commitIndex = useCallback(
    (index: number) => {
      const targetTab = tabs[index];
      if (!targetTab) return;
      hapticLight();
      if (targetTab.id !== activeId) {
        onSelect(targetTab.id);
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
        .activeOffsetX([-6, 6])
        .failOffsetY([-18, 18])
        .onStart((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          isPanning.set(true);
          const currentX = indicatorX.get();
          const touchLocalX = e.x - DOCK_BAR_PAD;
          const touchedInsideBubble =
            touchLocalX >= currentX - 10 && touchLocalX <= currentX + slotWidth + 10;
          const origin = touchedInsideBubble
            ? currentX
            : Math.min(Math.max(touchLocalX - slotWidth / 2, 0), maxX);
          dragOriginX.set(origin);
          if (!touchedInsideBubble) {
            indicatorX.set(
              reducedMotion
                ? origin
                : withSpring(origin, { duration: 200, dampingRatio: 0.85 }),
            );
          }
          const startIdx = Math.min(
            Math.max(Math.round(origin / slotWidth), 0),
            tabCount - 1,
          );
          lastHoveredIdx.set(startIdx);
          if (!reducedMotion) {
            dragProgress.set(withSpring(1, { duration: 220, dampingRatio: 0.78 }));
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
          indicatorX.set(nextX);

          if (!reducedMotion) {
            const vRatio = Math.min(Math.abs(e.velocityX) / 2800, 1);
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
                duration: 340,
                dampingRatio: 0.82,
                velocity: e.velocityX,
              }),
            );
          }
          scheduleOnRN(commitIndex, targetIdx);
        })
        .onFinalize(() => {
          'worklet';
          isPanning.set(false);
          dragVelocityRatio.set(withSpring(0, { duration: 220, dampingRatio: 0.85 }));
          dragProgress.set(withSpring(0, { duration: 260, dampingRatio: 0.82 }));
        }),
    [
      commitIndex,
      dragOriginX,
      dragProgress,
      dragVelocityRatio,
      indicatorX,
      isPanning,
      lastHoveredIdx,
      maxX,
      reducedMotion,
      slotWidth,
      tabCount,
      triggerBoundaryTick,
      triggerGrabHaptic,
    ],
  );

  const bubbleTransformStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const stretch = dragVelocityRatio.get() * 0.045;
    const scaleX = 1 + dp * 0.075 + stretch;
    const scaleY = 1 + dp * 0.08 - stretch * 0.45;
    const liftY = -dp * 1.5;
    return {
      transform: [
        { translateX: indicatorX.get() },
        { translateY: liftY },
        { scaleX },
        { scaleY },
      ],
    };
  }, [dragProgress, dragVelocityRatio, indicatorX]);

  const dragRimStyle = useAnimatedStyle(() => ({
    opacity: dragProgress.get(),
  }), [dragProgress]);

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;
  const useOpticalGlass = !useNativeGlass && !reduceTransparency;
  const compactLabels = tabCount >= 4;

  const opticalBubble = (
    <View
      style={[
        styles.bubbleOpticalBody,
        reduceTransparency && styles.bubbleSolidFallback,
      ]}
    >
      {useOpticalGlass && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="dockBubbleBody" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <Stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.62" />
                <Stop offset="62%" stopColor="#EEF0F4" stopOpacity="0.40" />
                <Stop offset="88%" stopColor="#FFFFFF" stopOpacity="0.66" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.96" />
              </LinearGradient>
              <LinearGradient id="dockBubbleMeniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <Stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.26" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
              <RadialGradient id="dockBubbleCausticL" cx="18%" cy="14%" rx="46%" ry="64%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="dockBubbleCausticR" cx="84%" cy="92%" rx="42%" ry="60%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.90" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="120" height="56" fill="url(#dockBubbleBody)" />
            <Rect x="0" y="0" width="120" height="56" fill="url(#dockBubbleCausticL)" />
            <Rect x="0" y="0" width="120" height="56" fill="url(#dockBubbleCausticR)" />
            <Ellipse cx="60" cy="4" rx="54" ry="20" fill="url(#dockBubbleMeniscus)" />
          </Svg>
        </View>
      )}
      {/* Subtle refractive pearlescent edge highlight appearing while dragging the lens */}
      {useOpticalGlass && (
        <Animated.View pointerEvents="none" style={[styles.bubbleDragGlint, dragRimStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 120 56" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="dockLensDispersion" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
                <Stop offset="34%" stopColor="#F3E6D3" stopOpacity="0.38" />
                <Stop offset="68%" stopColor="#EFECE6" stopOpacity="0.24" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.82" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="120" height="56" fill="url(#dockLensDispersion)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );

  return (
    <GestureDetector gesture={panGesture}>
      <View
        style={styles.dockShellWrap}
        accessibilityRole="tablist"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Layer 0 & 1: Liquid Glass Shell + Draggable Lens Bubble (siblings for native GlassContainer merge) */}
        {useNativeGlass ? (
          <GlassContainer spacing={6} pointerEvents="none" style={StyleSheet.absoluteFill}>
            <GlassView
              colorScheme="light"
              glassEffectStyle="regular"
              tintColor="rgba(255, 255, 255, 0.24)"
              style={styles.dockNativeShell}
            />
            {slotWidth > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[styles.slidingSlot, { width: slotWidth }, bubbleTransformStyle]}
              >
                <GlassView
                  isInteractive
                  colorScheme="light"
                  glassEffectStyle="clear"
                  tintColor="rgba(255, 255, 255, 0.56)"
                  style={styles.bubbleNativeGlass}
                />
                <Animated.View pointerEvents="none" style={[styles.bubbleNativeDragRim, dragRimStyle]} />
              </Animated.View>
            )}
          </GlassContainer>
        ) : (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Translucent Light Crystal outer dock shell */}
            <View
              style={[
                styles.dockOpticalShell,
                reduceTransparency && styles.dockSolidFallback,
              ]}
            >
              {useOpticalGlass && (
                <Svg width="100%" height="100%" viewBox="0 0 360 66" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id="dockShellGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
                      <Stop offset="45%" stopColor="#F5F5F3" stopOpacity="0.64" />
                      <Stop offset="100%" stopColor="#EAEAE6" stopOpacity="0.72" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="360" height="66" fill="url(#dockShellGrad)" />
                </Svg>
              )}
            </View>

            {/* Draggable bulging crystal droplet bubble */}
            {slotWidth > 0 && (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.slidingSlot,
                  styles.bubbleElevation,
                  { width: slotWidth },
                  bubbleTransformStyle,
                ]}
              >
                {opticalBubble}
              </Animated.View>
            )}
          </View>
        )}

        {/* Layer 2: Interactive tab slots layered cleanly above the sliding glass bubble */}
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
                indicatorX={indicatorX}
                dragProgress={dragProgress}
                onPress={() => {
                  if (!selected) hapticSelection();
                  onSelect(id);
                }}
              />
            );
          })}
        </View>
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
  slideX: SharedValue<number>;
  dragProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const slotScaleStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { transform: [{ scale: 1 }] };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const proximity = interpolate(dist, [0, slotWidth * 0.72], [1, 0], Extrapolation.CLAMP);
    const magScale = 1 + proximity * dragProgress.get() * 0.04;
    return {
      transform: [{ scale: magScale }],
    };
  }, [dragProgress, index, slideX, slotWidth]);

  const activeLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 1 : 0 };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.65], [1, 0], Extrapolation.CLAMP);
    return { opacity };
  }, [index, selected, slideX, slotWidth]);

  const inactiveLayerStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0) return { opacity: selected ? 0 : 1 };
    const dist = Math.abs(slideX.get() - index * slotWidth);
    const opacity = interpolate(dist, [0, slotWidth * 0.65], [0, 1], Extrapolation.CLAMP);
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
 * Matte Obsidian Recessed Capsule + Draggable Translucent Liquid Glass Bubble:
 * - Dark Matte Obsidian track (#141519) echoes the StaffOverview canopy above and makes
 *   the translucent luminous Liquid Glass droplet pop with maximum optical clarity.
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
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (mounted) setReduceTransparency(Boolean(enabled));
      })
      .catch(() => {});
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
        onSelect(targetOpt.key);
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
        .activeOffsetX([-6, 6])
        .failOffsetY([-14, 14])
        .onStart((e) => {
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
          if (!touchedInsideBubble) {
            slideX.set(
              reducedMotion
                ? origin
                : withSpring(origin, { duration: 190, dampingRatio: 0.85 }),
            );
          }
          const startIdx = Math.min(
            Math.max(Math.round(origin / slotWidth), 0),
            optionCount - 1,
          );
          lastHoveredIdx.set(startIdx);
          if (!reducedMotion) {
            dragProgress.set(withSpring(1, { duration: 200, dampingRatio: 0.78 }));
          }
          scheduleOnRN(triggerGrabHaptic);
        })
        .onUpdate((e) => {
          'worklet';
          if (slotWidth <= 0) return;
          const rawX = dragOriginX.get() + e.translationX;
          let nextX = rawX;
          if (rawX < 0) {
            nextX = reducedMotion ? 0 : rawX * 0.2;
          } else if (rawX > maxX) {
            nextX = reducedMotion ? maxX : maxX + (rawX - maxX) * 0.2;
          }
          slideX.set(nextX);

          if (!reducedMotion) {
            const vRatio = Math.min(Math.abs(e.velocityX) / 2800, 1);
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
            Math.max(slideX.get() + e.velocityX * 0.05, 0),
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
                duration: 320,
                dampingRatio: 0.82,
                velocity: e.velocityX,
              }),
            );
          }
          scheduleOnRN(commitIndex, targetIdx);
        })
        .onFinalize(() => {
          'worklet';
          dragVelocityRatio.set(withSpring(0, { duration: 220, dampingRatio: 0.85 }));
          dragProgress.set(withSpring(0, { duration: 240, dampingRatio: 0.82 }));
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

  const activePillStyle = useAnimatedStyle(() => {
    const dp = dragProgress.get();
    const stretch = dragVelocityRatio.get() * 0.038;
    const scaleX = 1 + dp * 0.05 + stretch;
    const scaleY = 1 + dp * 0.055 - stretch * 0.4;
    const liftY = -dp * 1;
    return {
      transform: [
        { translateX: slideX.get() },
        { translateY: liftY },
        { scaleX },
        { scaleY },
      ],
    };
  }, [dragProgress, dragVelocityRatio, slideX]);

  const dragRimStyle = useAnimatedStyle(() => ({
    opacity: dragProgress.get(),
  }), [dragProgress]);

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;
  const useOpticalGlass = !useNativeGlass && !reduceTransparency;

  return (
    <GestureDetector gesture={panGesture}>
      <View
        accessibilityRole="tablist"
        style={[styles.segmentTrack, { borderRadius: trackRadius }, style]}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      >
        {/* Subtle vertical obsidian hairlines between adjacent unselected slots */}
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

        {/* Draggable translucent Liquid Glass bubble gliding over the dark Matte Obsidian track */}
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentBubbleAnchor,
              { width: slotWidth, borderRadius: bubbleRadius },
              !useNativeGlass && styles.segmentBubbleElevation,
              activePillStyle,
            ]}
          >
            {useNativeGlass ? (
              <>
                <GlassView
                  isInteractive
                  colorScheme="dark"
                  glassEffectStyle="clear"
                  tintColor="rgba(255, 255, 255, 0.16)"
                  style={[styles.segmentNativeGlass, { borderRadius: bubbleRadius }]}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[styles.segmentNativeDragRim, { borderRadius: bubbleRadius }, dragRimStyle]}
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
                  <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                      <Defs>
                        <LinearGradient id={`segBody-${gradUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
                          <Stop offset="26%" stopColor="#FFFFFF" stopOpacity="0.14" />
                          <Stop offset="62%" stopColor="#FFFFFF" stopOpacity="0.08" />
                          <Stop offset="90%" stopColor="#FFFFFF" stopOpacity="0.18" />
                          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.30" />
                        </LinearGradient>
                        <LinearGradient id={`segMeniscus-${gradUid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.38" />
                          <Stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.08" />
                          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                        </LinearGradient>
                        <RadialGradient id={`segCausticL-${gradUid}`} cx="16%" cy="12%" rx="44%" ry="66%">
                          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                        </RadialGradient>
                        <RadialGradient id={`segCausticR-${gradUid}`} cx="86%" cy="92%" rx="42%" ry="64%">
                          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
                          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                        </RadialGradient>
                      </Defs>
                      <Rect x="0" y="0" width="160" height="54" fill={`url(#segBody-${gradUid})`} />
                      <Rect x="0" y="0" width="160" height="54" fill={`url(#segCausticL-${gradUid})`} />
                      <Rect x="0" y="0" width="160" height="54" fill={`url(#segCausticR-${gradUid})`} />
                      <Ellipse cx="80" cy="4" rx="72" ry="18" fill={`url(#segMeniscus-${gradUid})`} />
                    </Svg>
                  </View>
                )}
                {useOpticalGlass && (
                  <Animated.View pointerEvents="none" style={[styles.bubbleDragGlint, dragRimStyle]}>
                    <Svg width="100%" height="100%" viewBox="0 0 160 54" preserveAspectRatio="none">
                      <Defs>
                        <LinearGradient id={`segDisp-${gradUid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                          <Stop offset="36%" stopColor="#E6CFAF" stopOpacity="0.20" />
                          <Stop offset="70%" stopColor="#E8E6E1" stopOpacity="0.12" />
                          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.30" />
                        </LinearGradient>
                      </Defs>
                      <Rect x="0" y="0" width="160" height="54" fill={`url(#segDisp-${gradUid})`} />
                    </Svg>
                  </Animated.View>
                )}
              </View>
            )}
          </Animated.View>
        )}

        {options.map((opt, index) => (
          <LiquidSegmentSlot
            key={opt.key}
            index={index}
            slotWidth={slotWidth}
            label={opt.label}
            count={opt.count}
            selected={opt.key === activeKey}
            hasCount={hasCount}
            slideX={slideX}
            dragProgress={dragProgress}
            onPress={() => {
              hapticSelection();
              onSelect(opt.key);
            }}
          />
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: AUTOMOTIVE.canvas,
  },
  canopyOverscrollCurtain: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: OVERSCROLL_CURTAIN_HEIGHT,
    backgroundColor: '#141416',
  },
  vehicleStage: {
    backgroundColor: '#ECECE8',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  plateOuter: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.white,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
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
    borderColor: 'rgba(17, 17, 19, 0.25)',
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
    color: COLORS.ink,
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
    paddingTop: SPACING.xs,
  },
  dockInner: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 34,
    boxShadow: '0 14px 34px rgba(17, 17, 19, 0.14), 0 3px 10px rgba(17, 17, 19, 0.07)',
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
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.72)',
  },
  dockOpticalShell: {
    ...StyleSheet.absoluteFill,
    borderRadius: 34,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(253, 253, 252, 0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 1.5px rgba(255, 255, 255, 0.98), inset 0 -1px 1.5px rgba(24, 24, 26, 0.06), inset 0 0 0 1px rgba(24, 24, 26, 0.06)',
  },
  dockSolidFallback: {
    backgroundColor: '#F5F5F3',
    borderColor: COLORS.borderInput,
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
  bubbleElevation: {
    boxShadow: '0 6px 18px rgba(17, 17, 19, 0.13), 0 2px 5px rgba(17, 17, 19, 0.07)',
  },
  bubbleNativeGlass: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  bubbleNativeDragRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    boxShadow: '0 8px 22px rgba(17, 17, 19, 0.16), inset 0 1px 2px rgba(255, 255, 255, 1)',
  },
  bubbleOpticalBody: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 1.5px rgba(255, 255, 255, 1), inset 0 -1.5px 2px rgba(17, 17, 19, 0.09), inset 0 0 0 1px rgba(17, 17, 19, 0.08)',
  },
  bubbleSolidFallback: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.ink,
  },
  bubbleDragGlint: {
    ...StyleSheet.absoluteFill,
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
    color: COLORS.ink,
    fontFamily: FONTS.bold,
  },
  segmentTrack: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: '#18181A',
    borderCurve: 'continuous',
    padding: SEGMENT_PAD,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    boxShadow:
      '0 6px 18px rgba(24, 24, 26, 0.14), inset 0 2px 5px rgba(0, 0, 0, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.08)',
  },
  segmentDivider: {
    position: 'absolute',
    top: 12,
    bottom: 12,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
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
  segmentBubbleElevation: {
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.45), 0 1px 3px rgba(0, 0, 0, 0.30)',
  },
  segmentNativeGlass: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
  },
  segmentNativeDragRim: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.58)',
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45), inset 0 1px 1.5px rgba(255, 255, 255, 0.65)',
  },
  segmentOpticalBubble: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 1.5px rgba(255, 255, 255, 0.48), inset 0 -1px 2px rgba(255, 255, 255, 0.16), inset 0 0 10px rgba(255, 255, 255, 0.06)',
  },
  segmentSolidFallback: {
    backgroundColor: '#2A2C33',
    borderColor: 'rgba(255, 255, 255, 0.38)',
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
    color: '#A1A1AA',
  },
  segmentCountActive: {
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
  },
  segmentLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 15,
    color: '#A1A1AA',
    textAlign: 'center',
  },
  segmentSingleLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: '#A1A1AA',
    textAlign: 'center',
  },
  segmentLabelActive: {
    color: COLORS.white,
    fontFamily: FONTS.bold,
  },
});
