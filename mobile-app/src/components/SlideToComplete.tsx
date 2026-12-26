// src/components/SlideToComplete.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { COLORS, FONTS, MOTION, RADIUS } from '../theme/tokens';
import { hapticMedium, hapticSuccess } from '../utils/haptics';

const KNOB_SIZE = 42;
const TRACK_PAD = 4;

export interface SlideToCompleteProps {
  label?: string;
  loading?: boolean;
  disabled?: boolean;
  onComplete: () => void;
}

/**
 * #7 Tactile Slide-to-Complete control for Technicians working near lifts.
 * Prevents accidental completions when handling phone one-handed or with gloves,
 * while retaining full accessibility tap support when reduced motion is enabled.
 */
export function SlideToComplete({
  label = 'Trượt để hoàn thành',
  loading = false,
  disabled = false,
  onComplete,
}: SlideToCompleteProps) {
  const theme = useRoleTheme();
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const maxSlide = Math.max(0, trackWidth - KNOB_SIZE - TRACK_PAD * 2);

  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const chevronPulse = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || loading || disabled) {
      chevronPulse.set(0.65);
      return;
    }
    chevronPulse.set(
      withRepeat(
        withTiming(1, { duration: 1150, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
  }, [chevronPulse, disabled, loading, reduceMotion]);

  useEffect(() => {
    if (!loading) {
      translateX.set(withSpring(0, { damping: 20, stiffness: 260 }));
    }
  }, [loading, translateX]);

  const fireComplete = () => {
    hapticSuccess();
    onComplete();
  };

  const panGesture = Gesture.Pan()
    .enabled(!disabled && !loading && maxSlide > 16)
    .activeOffsetX([-6, 6])
    .onBegin(() => {
      startX.set(translateX.get());
      runOnJS(hapticMedium)();
    })
    .onUpdate((e) => {
      const next = Math.max(0, Math.min(maxSlide, startX.get() + e.translationX));
      translateX.set(next);
    })
    .onEnd(() => {
      if (maxSlide > 0 && translateX.get() >= maxSlide * 0.78) {
        translateX.set(withSpring(maxSlide, { damping: 20, stiffness: 280 }));
        runOnJS(fireComplete)();
      } else {
        translateX.set(withSpring(0, { damping: 18, stiffness: 240 }));
      }
    });

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: KNOB_SIZE + TRACK_PAD * 2 + translateX.get(),
  }));

  const labelStyle = useAnimatedStyle(() => {
    const ratio = maxSlide > 0 ? translateX.get() / maxSlide : 0;
    return {
      opacity: interpolate(ratio, [0, 0.55], [1, 0.15], Extrapolation.CLAMP),
    };
  });

  const chevStyle = useAnimatedStyle(() => ({
    opacity: interpolate(chevronPulse.get(), [0, 1], [0.35, 0.95], Extrapolation.CLAMP),
  }));

  if (reduceMotion) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: disabled || loading, busy: loading }}
        disabled={disabled || loading}
        onPress={fireComplete}
        style={({ pressed }) => [
          styles.reducedBtn,
          { backgroundColor: theme.isDark ? theme.successSoft : theme.successStrong, borderWidth: theme.isDark ? 1 : 0, borderColor: theme.successBg },
          (disabled || loading) && styles.disabled,
          pressed && { opacity: 0.85 },
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={theme.isDark ? theme.success : COLORS.white} />
        ) : (
          <>
            <Ionicons name="checkmark-done" size={18} color={theme.isDark ? theme.success : COLORS.white} accessible={false} />
            <Text style={[styles.reducedBtnText, theme.isDark && { color: theme.success }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
              Hoàn thành hạng mục
            </Text>
          </>
        )}
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: theme.successSoft, borderColor: theme.successBg },
        (disabled || loading) && styles.disabled,
      ]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${label}. Nhấn đúp để xác nhận hoàn thành`}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !disabled && !loading) {
          fireComplete();
        }
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          { backgroundColor: theme.isDark ? theme.successBg : theme.successStrong },
          fillStyle,
        ]}
      />

      <Animated.View pointerEvents="none" style={[styles.labelRow, labelStyle]}>
        {loading ? (
          <ActivityIndicator size="small" color={theme.success} />
        ) : (
          <>
            <Text style={[styles.labelText, { color: theme.success }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
              {label}
            </Text>
            <Animated.Text style={[styles.chevrons, { color: theme.success }, chevStyle]} accessible={false}>
              ›››
            </Animated.Text>
          </>
        )}
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.knob, { backgroundColor: theme.surface }, knobStyle]}>
          {loading ? (
            <ActivityIndicator size="small" color={theme.success} />
          ) : (
            <Ionicons name="checkmark-done" size={19} color={theme.success} accessible={false} />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flex: 1.7,
    minHeight: 50,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.successSoft,
    borderWidth: 1.25,
    borderColor: COLORS.successBg,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.successStrong,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingLeft: KNOB_SIZE + 8,
    paddingRight: 14,
  },
  labelText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    color: COLORS.successStrong,
  },
  chevrons: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    color: COLORS.successStrong,
    letterSpacing: 1,
  },
  knob: {
    position: 'absolute',
    left: TRACK_PAD,
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 3px 10px rgba(17, 100, 77, 0.25)',
  },
  reducedBtn: {
    flex: 1.7,
    minHeight: 50,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.successStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  reducedBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.white,
  },
  disabled: {
    opacity: 0.55,
  },
});
