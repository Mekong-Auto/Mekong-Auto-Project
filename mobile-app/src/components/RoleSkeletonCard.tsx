// src/components/RoleSkeletonCard.tsx
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { AUTOMOTIVE, RADIUS, SPACING } from '../theme/tokens';

export type RoleSkeletonVariant = 'card' | 'list' | 'quotation' | 'inventory';

export function RoleSkeletonCard({
  variant = 'card',
  count = 2,
  label = 'Đang tải dữ liệu',
}: {
  variant?: RoleSkeletonVariant;
  count?: number;
  label?: string;
}) {
  const theme = useRoleTheme();
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    if (reduceMotion) {
      pulse.set(0.72);
      return;
    }
    pulse.set(
      withRepeat(
        withTiming(0.95, { duration: 920, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
  }, [pulse, reduceMotion]);

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  const items = Array.from({ length: Math.max(1, count) });

  return (
    <View
      style={styles.stack}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      {items.map((_, index) => (
        <View
          key={`skel-${variant}-${index}`}
          style={[
            styles.card,
            { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder },
          ]}
        >
          {variant === 'quotation' ? (
            <>
              <View style={styles.rowBetween}>
                <Animated.View
                  style={[styles.bar, shimmerStyle, { width: '44%', height: 14, backgroundColor: theme.mist2 }]}
                />
                <Animated.View
                  style={[styles.pill, shimmerStyle, { width: 88, height: 24, backgroundColor: theme.soft }]}
                />
              </View>
              <Animated.View
                style={[styles.bar, shimmerStyle, { width: '58%', height: 26, backgroundColor: theme.mist2 }]}
              />
              <Animated.View
                style={[styles.bar, shimmerStyle, { width: '100%', height: 10, backgroundColor: theme.soft }]}
              />
              <View style={styles.rowGap}>
                <Animated.View
                  style={[styles.bar, shimmerStyle, { flex: 1, height: 34, borderRadius: RADIUS.md, backgroundColor: theme.mist }]}
                />
                <Animated.View
                  style={[styles.bar, shimmerStyle, { flex: 1, height: 34, borderRadius: RADIUS.md, backgroundColor: theme.soft }]}
                />
              </View>
            </>
          ) : variant === 'inventory' ? (
            <>
              <View style={styles.rowGap}>
                <Animated.View
                  style={[shimmerStyle, { width: 76, height: 52, borderRadius: RADIUS.md, backgroundColor: theme.soft }]}
                />
                <View style={styles.colFlex}>
                  <Animated.View
                    style={[styles.bar, shimmerStyle, { width: '74%', height: 15, backgroundColor: theme.mist2 }]}
                  />
                  <Animated.View
                    style={[styles.bar, shimmerStyle, { width: '52%', height: 12, backgroundColor: theme.soft }]}
                  />
                  <Animated.View
                    style={[styles.bar, shimmerStyle, { width: '40%', height: 12, backgroundColor: theme.mist }]}
                  />
                </View>
              </View>
              <Animated.View
                style={[styles.bar, shimmerStyle, { width: '100%', height: 42, borderRadius: RADIUS.md, backgroundColor: theme.soft }]}
              />
            </>
          ) : variant === 'list' ? (
            <View style={styles.rowGap}>
              <Animated.View
                style={[shimmerStyle, { width: 42, height: 42, borderRadius: RADIUS.md, backgroundColor: theme.soft }]}
              />
              <View style={styles.colFlex}>
                <Animated.View
                  style={[styles.bar, shimmerStyle, { width: '68%', height: 14, backgroundColor: theme.mist2 }]}
                />
                <Animated.View
                  style={[styles.bar, shimmerStyle, { width: '46%', height: 12, backgroundColor: theme.soft }]}
                />
              </View>
            </View>
          ) : (
            <>
              <View style={styles.rowGap}>
                <Animated.View
                  style={[shimmerStyle, { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: theme.soft }]}
                />
                <View style={styles.colFlex}>
                  <Animated.View
                    style={[styles.bar, shimmerStyle, { width: '70%', height: 15, backgroundColor: theme.mist2 }]}
                  />
                  <Animated.View
                    style={[styles.bar, shimmerStyle, { width: '48%', height: 12, backgroundColor: theme.soft }]}
                  />
                </View>
              </View>
              <Animated.View
                style={[styles.bar, shimmerStyle, { width: '100%', height: 38, borderRadius: RADIUS.md, backgroundColor: theme.mist }]}
              />
              <View style={styles.rowGap}>
                <Animated.View
                  style={[styles.bar, shimmerStyle, { flex: 1, height: 36, borderRadius: RADIUS.pill, backgroundColor: theme.soft }]}
                />
                <Animated.View
                  style={[styles.bar, shimmerStyle, { flex: 1, height: 36, borderRadius: RADIUS.pill, backgroundColor: theme.mist2 }]}
                />
              </View>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: SPACING.md,
  },
  card: {
    borderWidth: 1,
    borderRadius: AUTOMOTIVE.panelRadius,
    padding: SPACING.lg,
    gap: SPACING.sm + 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  colFlex: {
    flex: 1,
    gap: SPACING.xs + 2,
  },
  bar: {
    borderRadius: RADIUS.sm,
  },
  pill: {
    borderRadius: RADIUS.pill,
  },
});
