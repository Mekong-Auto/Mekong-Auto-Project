// src/components/LiquidToast.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { hapticError, hapticLight, hapticSuccess } from '../utils/haptics';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

interface ToastPayload {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

interface LiquidToastContextValue {
  showToast: (message: string, tone?: ToastTone, durationMs?: number) => void;
  hideToast: () => void;
}

const noopToast: LiquidToastContextValue = {
  showToast: () => {},
  hideToast: () => {},
};

const LiquidToastContext = createContext<LiquidToastContextValue>(noopToast);

export function useToast(): LiquidToastContextValue {
  return useContext(LiquidToastContext);
}

const TONE_META: Record<
  ToastTone,
  { icon: keyof typeof Ionicons.glyphMap; dot: string; bg: string; border: string; text: string }
> = {
  success: {
    icon: 'checkmark-circle',
    dot: COLORS.success,
    bg: 'rgba(255, 255, 255, 0.94)',
    border: 'rgba(21, 122, 94, 0.28)',
    text: COLORS.ink,
  },
  info: {
    icon: 'information-circle',
    dot: COLORS.peacock,
    bg: 'rgba(255, 255, 255, 0.94)',
    border: 'rgba(0, 95, 105, 0.26)',
    text: COLORS.ink,
  },
  warning: {
    icon: 'alert-circle',
    dot: COLORS.warning,
    bg: 'rgba(255, 252, 246, 0.96)',
    border: 'rgba(138, 90, 32, 0.30)',
    text: COLORS.ink,
  },
  error: {
    icon: 'close-circle',
    dot: COLORS.error,
    bg: 'rgba(254, 248, 246, 0.96)',
    border: 'rgba(181, 62, 40, 0.32)',
    text: COLORS.errorDark,
  },
};

export function LiquidToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idCounter = useRef(0);

  const translateY = useSharedValue(-96);
  const opacity = useSharedValue(0);

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    opacity.set(withTiming(0, { duration: reduceMotion ? 90 : 180 }));
    translateY.set(withTiming(-84, { duration: reduceMotion ? 90 : 200 }));
    setTimeout(() => {
      setToast((curr) => (curr ? null : curr));
    }, 210);
  }, [opacity, reduceMotion, translateY]);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info', durationMs = 2400) => {
      const cleaned = message.trim();
      if (!cleaned) return;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      idCounter.current += 1;
      const nextId = idCounter.current;
      setToast({ id: nextId, message: cleaned, tone, durationMs });

      if (tone === 'success') hapticSuccess();
      else if (tone === 'error') hapticError();
      else hapticLight();

      if (reduceMotion) {
        translateY.set(0);
        opacity.set(withTiming(1, { duration: 120 }));
      } else {
        translateY.set(-72);
        opacity.set(0);
        translateY.set(withSpring(0, { damping: 20, stiffness: 260, mass: 0.78 }));
        opacity.set(withTiming(1, { duration: 160 }));
      }

      timerRef.current = setTimeout(() => {
        opacity.set(withTiming(0, { duration: reduceMotion ? 90 : 180 }));
        translateY.set(withTiming(-84, { duration: reduceMotion ? 90 : 200 }));
        setTimeout(() => {
          setToast((curr) => (curr && curr.id === nextId ? null : curr));
        }, 210);
      }, durationMs);
    },
    [opacity, reduceMotion, translateY],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  const value = useMemo(() => ({ showToast, hideToast }), [hideToast, showToast]);
  const useNativeGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const meta = toast ? TONE_META[toast.tone] : TONE_META.info;

  return (
    <LiquidToastContext.Provider value={value}>
      {children}
      {toast && (
        <View
          pointerEvents="box-none"
          style={[styles.host, { top: Math.max(insets.top, 10) + 8 }]}
        >
          <Animated.View style={[styles.wrap, animStyle]}>
            <Pressable
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              accessibilityLabel={toast.message}
              onPress={hideToast}
              style={[
                styles.pill,
                SHADOWS.floating,
                !useNativeGlass && {
                  backgroundColor: meta.bg,
                  borderColor: meta.border,
                },
                useNativeGlass && { borderColor: meta.border },
              ]}
            >
              {useNativeGlass && (
                <GlassView
                  pointerEvents="none"
                  colorScheme="light"
                  glassEffectStyle="regular"
                  tintColor="rgba(255, 255, 255, 0.65)"
                  style={StyleSheet.absoluteFill}
                />
              )}
              <Ionicons name={meta.icon} size={18} color={meta.dot} accessible={false} />
              <Text
                style={[styles.text, { color: meta.text }]}
                numberOfLines={2}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                {toast.message}
              </Text>
            </Pressable>
          </Animated.View>
        </View>
      )}
    </LiquidToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 20,
  },
  wrap: {
    maxWidth: 460,
    width: '100%',
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    overflow: 'hidden',
    maxWidth: '100%',
  },
  text: {
    flexShrink: 1,
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 18,
  },
});
