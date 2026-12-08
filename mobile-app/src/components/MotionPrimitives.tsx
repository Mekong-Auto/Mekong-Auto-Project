// src/components/MotionPrimitives.tsx
import React, { useEffect, type PropsWithChildren } from 'react';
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
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AUTOMOTIVE, COLORS, HIT_SLOP, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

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
 * UI-thread tactile pressable (Reanimated 4) with subtle springless ease-out scale,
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
      scale.set(withTiming(1, { duration: MOTION.stateDuration, easing: EASE_OUT }));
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
 * Subtle UI-thread entrance for cards and sections (respects Reduced Motion).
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
    const clampedDelay = Math.min(Math.max(delay, 0), 180);
    progress.set(
      withDelay(
        clampedDelay,
        withTiming(1, { duration: MOTION.entranceDuration, easing: EASE_OUT }),
      ),
    );
  }, [delay, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 8 }],
    };
  });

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
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(0.62);

  useEffect(() => {
    if (reducedMotion) {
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
  }, [pulse, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  return (
    <Animated.View
      accessible={false}
      style={[
        styles.skeletonBone,
        { width, height, borderRadius: radius },
        style,
        animatedStyle,
      ]}
    />
  );
}

/**
 * Shape-accurate skeleton placeholders matching Lead, VIN Inventory, and Bay Task cards.
 */
export function DashboardSkeletonList({
  variant = 'card',
  count = 3,
}: {
  variant?: 'lead' | 'inventory' | 'task' | 'card';
  count?: number;
}) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Đang tải dữ liệu"
      accessibilityState={{ busy: true }}
      style={styles.skeletonStack}
    >
      {/* Top Today KPI Strip skeleton */}
      <View style={styles.kpiRowSkeleton}>
        {[0, 1, 2].map((idx) => (
          <View key={idx} style={[styles.kpiTileSkeleton, SHADOWS.card]}>
            <SkeletonBox width="52%" height={12} radius={6} />
            <SkeletonBox width="38%" height={24} radius={8} style={{ marginTop: 10 }} />
          </View>
        ))}
      </View>

      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={[styles.skeletonCard, SHADOWS.card]}>
          {variant === 'inventory' ? (
            <View style={styles.skeletonRow}>
              <SkeletonBox width={104} height={74} radius={RADIUS.md} />
              <View style={styles.skeletonCol}>
                <SkeletonBox width="68%" height={18} />
                <SkeletonBox width="48%" height={14} style={{ marginTop: 8 }} />
                <SkeletonBox width="84%" height={12} style={{ marginTop: 10 }} />
              </View>
            </View>
          ) : variant === 'task' ? (
            <>
              <View style={styles.skeletonBetween}>
                <SkeletonBox width={92} height={24} radius={RADIUS.pill} />
                <SkeletonBox width={76} height={22} radius={RADIUS.pill} />
              </View>
              <SkeletonBox width="74%" height={20} style={{ marginTop: 12 }} />
              <SkeletonBox width="52%" height={14} style={{ marginTop: 8 }} />
              <SkeletonBox width="100%" height={44} radius={RADIUS.md} style={{ marginTop: 14 }} />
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
                <SkeletonBox width={116} height={36} radius={RADIUS.pill} />
                <SkeletonBox width={44} height={36} radius={RADIUS.pill} />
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
    paddingTop: SPACING.sm,
  },
  kpiRowSkeleton: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  kpiTileSkeleton: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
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
  skeletonCol: {
    flex: 1,
  },
  skeletonBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
