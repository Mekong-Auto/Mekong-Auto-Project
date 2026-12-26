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
import { useActiveRoleTheme } from '../theme/RoleThemeContext';
import { FONTS, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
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

const TONE_ICON: Record<ToastTone, keyof typeof Ionicons.glyphMap> = {
  success: 'checkmark-circle',
  info: 'information-circle',
  warning: 'alert-circle',
  error: 'close-circle',
};

export function LiquidToastProvider({ children }: { children: React.ReactNode }) {
  const roleTheme = useActiveRoleTheme();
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
  const tone = toast?.tone ?? 'info';
  const dotColor =
    tone === 'success'
      ? roleTheme.success
      : tone === 'error'
      ? roleTheme.error
      : tone === 'warning'
      ? roleTheme.warning
      : roleTheme.interactiveAccent;
  const borderColor =
    tone === 'success'
      ? roleTheme.successBg
      : tone === 'error'
      ? roleTheme.errorBg
      : tone === 'warning'
      ? roleTheme.warningBg
      : roleTheme.border;
  const textColor = tone === 'error' ? roleTheme.errorDark : roleTheme.ink;
  const pillBg = roleTheme.surface;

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
                  backgroundColor: pillBg,
                  borderColor,
                },
                useNativeGlass && { borderColor },
              ]}
            >
              {useNativeGlass && (
                <GlassView
                  pointerEvents="none"
                  colorScheme={roleTheme.isDark ? 'dark' : 'light'}
                  glassEffectStyle="regular"
                  tintColor={roleTheme.isDark ? 'rgba(26, 34, 37, 0.72)' : 'rgba(255, 255, 255, 0.65)'}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <Ionicons name={TONE_ICON[tone]} size={18} color={dotColor} accessible={false} />
              <Text
                style={[styles.text, { color: textColor }]}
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
