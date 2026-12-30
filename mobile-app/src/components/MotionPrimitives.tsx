// src/components/MotionPrimitives.tsx
import React, { useEffect, useRef, type PropsWithChildren } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AUTOMOTIVE, COLORS, HIT_SLOP, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const TAB_GLIDE_EASE = Easing.bezier(0.23, 1, 0.32, 1);

export type MotionHapticKind = 'none' | 'selection' | 'light' | 'medium';

export interface MotionPressableProps extends PropsWithChildren {
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  haptic?: MotionHapticKind;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  pressScale?: number;
}

/**
 * UI-thread tactile pressable (Reanimated 4) with crisp press-in and weighted spring rebound,
 * optional haptics, stable layout bounds, and reduced-motion support.
 */
export function MotionPressable({
  children,
  onPress,
  disabled = false,
  style,
  contentStyle,
  haptic = 'light',
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  pressScale = MOTION.pressScale,
}: MotionPressableProps) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  const handlePressIn = () => {
    if (disabled) return;
    if (!reducedMotion) {
      scale.set(withTiming(pressScale, { duration: MOTION.pressDuration, easing: EASE_OUT }));
    }
    opacity.set(withTiming(0.88, { duration: MOTION.pressDuration, easing: EASE_OUT }));
  };

  const handlePressOut = () => {
    if (!reducedMotion) {
      scale.set(withSpring(1, { duration: 220, dampingRatio: 0.78 }));
    }
    opacity.set(withTiming(1, { duration: MOTION.stateDuration, easing: EASE_OUT }));
  };

  const handlePress = () => {
    if (disabled) return;
    if (haptic === 'selection') hapticSelection();
    else if (haptic === 'light') hapticLight();
    else if (haptic === 'medium') hapticMedium();
    onPress?.();
  };

  return (
    <Pressable
      disabled={disabled}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={HIT_SLOP}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, ...accessibilityState }}
      style={style}
    >
      <Animated.View style={[contentStyle, animatedStyle, disabled && styles.disabledVisual]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Staggered UI-thread entrance for cards and lists (capped delay, respects Reduced Motion).
 */
export function StaggeredEntrance({
  children,
  delay = 0,
  style,
}: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    const clampedDelay = Math.min(Math.max(delay, 0), 220);
    progress.set(
      withDelay(
        clampedDelay,
        withTiming(1, { duration: 260, easing: EASE_OUT }),
      ),
    );
  }, [delay, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 10 }],
    };
  });

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

/**
 * UI-thread Directional Micro-Glide container (Mẫu 2 — synced 1:1 with Liquid Glass Dock):
 *  - Animates only GPU-composited `transform` (±distance px) and `opacity` (0 -> 1) in 190ms
 *  - Never remounts children (preserves FlatList/ScrollView instances and interrupts cleanly)
 *  - Automatically degrades to a gentle 110ms opacity fade with zero translation under Reduce Motion
 */
export function DirectionalTabStage({
  tabIndex,
  distance = 18,
  duration = 190,
  style,
  children,
}: PropsWithChildren<{
  tabIndex: number;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const reducedMotion = useReducedMotion();
  const prevIndexRef = useRef(tabIndex);
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    const prev = prevIndexRef.current;
    if (prev === tabIndex) return;
    const direction = tabIndex > prev ? 1 : -1;
    prevIndexRef.current = tabIndex;

    if (reducedMotion) {
      translateX.set(0);
      opacity.set(0.45);
      opacity.set(withTiming(1, { duration: 110, easing: TAB_GLIDE_EASE }));
      return;
    }

    translateX.set(direction * distance);
    opacity.set(0);
    translateX.set(withTiming(0, { duration, easing: TAB_GLIDE_EASE }));
    opacity.set(withTiming(1, { duration, easing: TAB_GLIDE_EASE }));
  }, [distance, duration, opacity, reducedMotion, tabIndex, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: translateX.get() }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

/**
 * Calm pulsing shimmer block for skeletons (static when reduced motion is enabled).
 */
export function SkeletonBox({
  width = '100%',
  height = 16,
  radius = RADIUS.sm,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useRoleTheme();
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(0.62);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(pulse);
      pulse.set(0.75);
      return;
    }
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 750, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.5, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(pulse);
    };
  }, [pulse, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  return (
    <Animated.View
      accessible={false}
      style={[
        styles.skeletonBone,
        { backgroundColor: theme.border, width, height, borderRadius: radius },
        style,
        animatedStyle,
      ]}
    />
  );
}

/**
 * Shape-accurate skeleton placeholders matching Lead, Showroom VIN, and Bay Cockpit cards.
 */
export function DashboardSkeletonList({
  variant = 'card',
  count = 3,
}: {
  variant?: 'lead' | 'inventory' | 'task' | 'card';
  count?: number;
}) {
  const theme = useRoleTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Đang tải dữ liệu"
      accessibilityState={{ busy: true }}
      style={styles.skeletonStack}
    >
      {/* Asymmetric Telemetry skeleton mirroring the real layout */}
      <View
        style={[
          styles.telemetrySkeleton,
          { backgroundColor: theme.surface, borderColor: theme.border },
          SHADOWS.card,
        ]}
      >
        <View style={styles.telemetryHeroSkeleton}>
          <SkeletonBox width="60%" height={12} radius={6} />
          <SkeletonBox width="48%" height={34} radius={8} style={{ marginTop: 10 }} />
        </View>
        <View style={[styles.telemetryDividerSkeleton, { backgroundColor: theme.border }]} />
        <View style={styles.telemetrySideSkeleton}>
          <View style={styles.skeletonBetween}>
            <SkeletonBox width="52%" height={12} radius={6} />
            <SkeletonBox width={36} height={18} radius={6} />
          </View>
          <View style={styles.skeletonBetween}>
            <SkeletonBox width="48%" height={12} radius={6} />
            <SkeletonBox width={36} height={18} radius={6} />
          </View>
        </View>
      </View>

      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={[
            styles.skeletonCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
            SHADOWS.card,
          ]}
        >
          {variant === 'inventory' ? (
            <>
              <SkeletonBox width="100%" height={128} radius={RADIUS.md} />
              <SkeletonBox width="64%" height={20} style={{ marginTop: 14 }} />
              <SkeletonBox width="44%" height={13} style={{ marginTop: 8 }} />
              <View style={[styles.skeletonBetween, { marginTop: 14 }]}>
                <SkeletonBox width="38%" height={12} />
                <SkeletonBox width="42%" height={22} />
              </View>
            </>
          ) : variant === 'task' ? (
            <>
              <View style={styles.skeletonBetween}>
                <SkeletonBox width={104} height={28} radius={RADIUS.sm} />
                <SkeletonBox width={82} height={22} radius={RADIUS.pill} />
              </View>
              <SkeletonBox width="78%" height={20} style={{ marginTop: 14 }} />
              <SkeletonBox width="58%" height={14} style={{ marginTop: 8 }} />
              <SkeletonBox width="100%" height={46} radius={RADIUS.md} style={{ marginTop: 16 }} />
            </>
          ) : (
            <>
              <View style={styles.skeletonBetween}>
                <SkeletonBox width="56%" height={18} />
                <SkeletonBox width={84} height={22} radius={RADIUS.pill} />
              </View>
              <SkeletonBox width="42%" height={13} style={{ marginTop: 8 }} />
              <SkeletonBox width="78%" height={14} style={{ marginTop: 10 }} />
              <View style={[styles.skeletonRow, { marginTop: 14 }]}>
                <SkeletonBox width={116} height={38} radius={RADIUS.pill} />
                <SkeletonBox width={44} height={38} radius={RADIUS.pill} />
              </View>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  disabledVisual: { opacity: 0.55 },
  skeletonBone: {
    backgroundColor: AUTOMOTIVE.border,
  },
  skeletonStack: {
    gap: SPACING.md,
    paddingTop: SPACING.xs,
  },
  telemetrySkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
    gap: SPACING.md,
  },
  telemetryHeroSkeleton: {
    flex: 1,
  },
  telemetryDividerSkeleton: {
    width: 1,
    height: 52,
    backgroundColor: AUTOMOTIVE.border,
  },
  telemetrySideSkeleton: {
    flex: 1.2,
    gap: 14,
  },
  skeletonCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  skeletonBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
