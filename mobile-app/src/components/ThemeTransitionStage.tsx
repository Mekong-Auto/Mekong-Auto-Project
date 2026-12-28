// src/components/ThemeTransitionStage.tsx
import React, { useEffect, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { subscribeThemeTransition } from '../services/staffPreferences';
import { useActiveRoleTheme } from '../theme/RoleThemeContext';

const DEPTH_IN_EASE = Easing.bezier(0.23, 1, 0.32, 1);
const DEPTH_OUT_EASE = Easing.bezier(0.22, 1.24, 0.36, 1);
const RING_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Reusable Reanimated 4 UI-thread hook for Approved Animation 3 ("Nhún 3D + Sóng Haptic"):
 *  - Subtle 3D tactile depth press & rebound on the surface (scale 1 -> 0.974 -> 1, 380ms)
 *  - Expanding accent-tinted Haptic Ring wave (scale 0.45 -> 4.8, opacity 0.82 -> 0, 520ms)
 *  - Gracefully degrades to instant clean swap when Reduce Motion is enabled.
 */
export function useThemeDepthTransition() {
  const reducedMotion = useReducedMotion();
  const stageScale = useSharedValue(1);
  const ringScale = useSharedValue(0.45);
  const ringOpacity = useSharedValue(0);

  useEffect(() => {
    return subscribeThemeTransition(() => {
      if (reducedMotion) return;
      stageScale.set(
        withSequence(
          withTiming(0.974, { duration: 135, easing: DEPTH_IN_EASE }),
          withTiming(1, { duration: 245, easing: DEPTH_OUT_EASE }),
        ),
      );
      ringScale.set(0.45);
      ringOpacity.set(0.82);
      ringScale.set(withTiming(4.8, { duration: 520, easing: RING_EASE }));
      ringOpacity.set(withTiming(0, { duration: 520, easing: RING_EASE }));
    });
  }, [reducedMotion, ringOpacity, ringScale, stageScale]);

  const stageAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: stageScale.get() }],
  }));

  const ringAnimStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.get(),
    transform: [{ scale: ringScale.get() }],
  }));

  return { stageAnimStyle, ringAnimStyle };
}

export function ThemeTransitionStage({ children }: PropsWithChildren) {
  const theme = useActiveRoleTheme();
  const { stageAnimStyle, ringAnimStyle } = useThemeDepthTransition();

  return (
    <View style={[styles.root, { backgroundColor: theme.canvas }]}>
      <Animated.View style={[styles.stage, stageAnimStyle]}>
        {children}
      </Animated.View>
      <View pointerEvents="none" style={styles.ringOverlay}>
        <Animated.View
          style={[
            styles.hapticRing,
            { borderColor: theme.interactiveAccent },
            ringAnimStyle,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  stage: {
    flex: 1,
  },
  ringOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9000,
  },
  hapticRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2.5,
  },
});
