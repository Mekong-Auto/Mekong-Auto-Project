// src/components/MoodThemeSwitch.tsx
import React, { useEffect, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { ThemeMode } from '../services/staffPreferences';
import { playMoodFeedback } from '../utils/moodSounds';

const MOOD_ORDER: readonly ThemeMode[] = ['day', 'dusk', 'night'];
const ROLL_EASE = Easing.bezier(0.28, 1.02, 0.34, 1);
const BREATH_EASE = Easing.inOut(Easing.sin);

export interface MoodThemeSwitchProps {
  value: ThemeMode;
  onChange: (next: ThemeMode) => void;
  compact?: boolean;
}

function AnimatedSunOrbIcon({ size, reducedMotion }: { size: number; reducedMotion: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const rotation = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(rotation);
      cancelAnimation(pulse);
      rotation.set(0);
      pulse.set(0);
      return;
    }
    rotation.set(0);
    rotation.set(
      withRepeat(
        withTiming(360, { duration: 12000, easing: Easing.linear }),
        -1,
        false,
      ),
    );
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1400, easing: BREATH_EASE }),
          withTiming(0, { duration: 1400, easing: BREATH_EASE }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(rotation);
      cancelAnimation(pulse);
    };
  }, [pulse, reducedMotion, rotation]);

  const raysStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  const auraStyle = useAnimatedStyle(() => ({
    opacity: 0.34 + pulse.get() * 0.32,
    transform: [{ scale: 0.92 + pulse.get() * 0.2 }],
  }));

  const coreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.get() * 0.08 }],
  }));

  return (
    <View style={[styles.iconBox, { width: size, height: size }]} accessible={false}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, auraStyle]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Defs>
            <RadialGradient id={`sunAura-${uid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.82" />
              <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="21" cy="21" r="15" fill={`url(#sunAura-${uid})`} />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, styles.center, raysStyle]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <G stroke="#EA8C16" strokeWidth="2.35" strokeLinecap="round">
            <Line x1="21" y1="4.4" x2="21" y2="8.2" />
            <Line x1="21" y1="33.8" x2="21" y2="37.6" />
            <Line x1="4.4" y1="21" x2="8.2" y2="21" />
            <Line x1="33.8" y1="21" x2="37.6" y2="21" />
            <Line x1="9.3" y1="9.3" x2="12.0" y2="12.0" />
            <Line x1="30.0" y1="30.0" x2="32.7" y2="32.7" />
            <Line x1="9.3" y1="32.7" x2="12.0" y2="30.0" />
            <Line x1="30.0" y1="12.0" x2="32.7" y2="9.3" />
          </G>
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, styles.center, coreStyle]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Defs>
            <RadialGradient id={`sunCore-${uid}`} cx="35%" cy="32%" r="68%">
              <Stop offset="0%" stopColor="#FEF08A" />
              <Stop offset="55%" stopColor="#FBBF24" />
              <Stop offset="100%" stopColor="#EA8C16" />
            </RadialGradient>
          </Defs>
          <Circle cx="21" cy="21" r="8.2" fill={`url(#sunCore-${uid})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function AnimatedDuskOrbIcon({ size, reducedMotion }: { size: number; reducedMotion: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const halo = useSharedValue(0);
  const w1 = useSharedValue(0);
  const w2 = useSharedValue(0);
  const w3 = useSharedValue(0);
  const glint1 = useSharedValue(0);
  const glint2 = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      [halo, w1, w2, w3, glint1, glint2].forEach((sv) => {
        cancelAnimation(sv);
        sv.set(0.5);
      });
      return;
    }
    const loop = (dur: number, delayMs = 0) =>
      withDelay(
        delayMs,
        withRepeat(
          withSequence(
            withTiming(1, { duration: dur, easing: BREATH_EASE }),
            withTiming(0, { duration: dur, easing: BREATH_EASE }),
          ),
          -1,
          false,
        ),
      );
    halo.set(loop(1400, 0));
    w1.set(loop(1050, 0));
    w2.set(loop(1250, 420));
    w3.set(loop(1450, 840));
    glint1.set(loop(1300, 180));
    glint2.set(loop(1550, 950));
    return () => {
      [halo, w1, w2, w3, glint1, glint2].forEach((sv) => cancelAnimation(sv));
    };
  }, [glint1, glint2, halo, reducedMotion, w1, w2, w3]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.44 + halo.get() * 0.44,
    transform: [{ scale: 0.94 + halo.get() * 0.16 }],
  }));
  const wave1Style = useAnimatedStyle(() => ({
    opacity: 0.45 + w1.get() * 0.55,
    transform: [{ scaleX: 0.86 + w1.get() * 0.2 }],
  }));
  const wave2Style = useAnimatedStyle(() => ({
    opacity: 0.4 + w2.get() * 0.55,
    transform: [{ scaleX: 0.84 + w2.get() * 0.22 }],
  }));
  const wave3Style = useAnimatedStyle(() => ({
    opacity: 0.35 + w3.get() * 0.55,
    transform: [{ scaleX: 0.82 + w3.get() * 0.24 }],
  }));
  const glint1Style = useAnimatedStyle(() => ({
    opacity: 0.18 + glint1.get() * 0.82,
    transform: [{ scale: 0.72 + glint1.get() * 0.36 }],
  }));
  const glint2Style = useAnimatedStyle(() => ({
    opacity: 0.18 + glint2.get() * 0.82,
    transform: [{ scale: 0.72 + glint2.get() * 0.36 }],
  }));

  return (
    <View style={[styles.iconBox, { width: size, height: size }]} accessible={false}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, haloStyle]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Defs>
            <RadialGradient id={`duskHalo-${uid}`} cx="50%" cy="60%" r="54%">
              <Stop offset="0%" stopColor="#FFE6AE" stopOpacity="0.78" />
              <Stop offset="58%" stopColor="#F49A6E" stopOpacity="0.32" />
              <Stop offset="100%" stopColor="#F49A6E" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="21" cy="23" r="16" fill={`url(#duskHalo-${uid})`} />
        </Svg>
      </Animated.View>

      {/* Twilight glints */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, glint1Style]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Path d="M11 12l.6 1.4L13 14l-1.4.6L11 16l-.6-1.4L9 14l1.4-.6Z" fill="#FFE7BA" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, glint2Style]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Path d="M31 14.2l.48 1.12L32.6 15.8l-1.12.48L31 17.4l-.48-1.12L29.4 15.8l1.12-.48Z" fill="#FFD9A8" />
        </Svg>
      </Animated.View>

      {/* Half-sun + horizon */}
      <Svg width={size} height={size} viewBox="0 0 42 42" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`duskSun-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFF5CF" />
            <Stop offset="58%" stopColor="#FBC185" />
            <Stop offset="100%" stopColor="#EE8561" />
          </LinearGradient>
          <LinearGradient id={`duskHor-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#F6B287" stopOpacity="0.38" />
            <Stop offset="50%" stopColor="#FFF1C9" stopOpacity="1" />
            <Stop offset="100%" stopColor="#F6B287" stopOpacity="0.38" />
          </LinearGradient>
        </Defs>
        <Path d="M12.2 24a8.8 8.8 0 0 1 17.6 0Z" fill={`url(#duskSun-${uid})`} />
        <Line x1="6.2" y1="24.4" x2="35.8" y2="24.4" stroke={`url(#duskHor-${uid})`} strokeWidth="2.1" strokeLinecap="round" />
      </Svg>

      {/* 3 shimmering water reflection streaks */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, wave1Style]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Line x1="11.2" y1="27.8" x2="30.8" y2="27.8" stroke="#FCD5A4" strokeWidth="1.8" strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, wave2Style]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Line x1="14.2" y1="31.2" x2="27.8" y2="31.2" stroke="#E8AA86" strokeWidth="1.65" strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, wave3Style]}>
        <Svg width={size} height={size} viewBox="0 0 42 42">
          <Line x1="17.4" y1="34.4" x2="24.6" y2="34.4" stroke="#CE8C78" strokeWidth="1.45" strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function AnimatedNightOrbIcon({ size, reducedMotion }: { size: number; reducedMotion: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const sway = useSharedValue(0);
  const s1 = useSharedValue(0);
  const s2 = useSharedValue(0);
  const d1 = useSharedValue(0);
  const d2 = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      [sway, s1, s2, d1, d2].forEach((sv) => {
        cancelAnimation(sv);
        sv.set(0.6);
      });
      return;
    }
    const loop = (dur: number, delayMs = 0) =>
      withDelay(
        delayMs,
        withRepeat(
          withSequence(
            withTiming(1, { duration: dur, easing: BREATH_EASE }),
            withTiming(0, { duration: dur, easing: BREATH_EASE }),
          ),
          -1,
          false,
        ),
      );
    sway.set(loop(2100, 0));
    s1.set(loop(1050, 0));
    s2.set(loop(1350, 620));
    d1.set(loop(950, 320));
    d2.set(loop(1250, 1020));
    return () => {
      [sway, s1, s2, d1, d2].forEach((sv) => cancelAnimation(sv));
    };
  }, [d1, d2, reducedMotion, s1, s2, sway]);

  const moonStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -1.1 * sway.get() },
      { rotate: `${-3 * sway.get()}deg` },
    ],
  }));
  const star1Style = useAnimatedStyle(() => ({
    opacity: 0.3 + s1.get() * 0.7,
    transform: [{ scale: 0.78 + s1.get() * 0.3 }],
  }));
  const star2Style = useAnimatedStyle(() => ({
    opacity: 0.28 + s2.get() * 0.72,
    transform: [{ scale: 0.76 + s2.get() * 0.3 }],
  }));
  const dot1Style = useAnimatedStyle(() => ({
    opacity: 0.22 + d1.get() * 0.78,
  }));
  const dot2Style = useAnimatedStyle(() => ({
    opacity: 0.22 + d2.get() * 0.78,
  }));

  return (
    <View style={[styles.iconBox, { width: size, height: size }]} accessible={false}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, moonStyle]}>
        <Svg width={size} height={size} viewBox="0 0 40 40">
          <Defs>
            <RadialGradient id={`moonFill-${uid}`} cx="35%" cy="30%" r="70%">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="100%" stopColor="#DCE4F8" />
            </RadialGradient>
          </Defs>
          <Path
            d="M26.8 24.4A10.4 10.4 0 0 1 15.2 11.2a10.4 10.4 0 1 0 11.6 13.2Z"
            fill={`url(#moonFill-${uid})`}
          />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, styles.center, star1Style]}>
        <Svg width={size} height={size} viewBox="0 0 40 40">
          <Path
            d="M27 8.8l1.1 2.55 2.55 1.1-2.55 1.1L27 16.1l-1.1-2.55-2.55-1.1 2.55-1.1Z"
            fill="#FFFFFF"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, star2Style]}>
        <Svg width={size} height={size} viewBox="0 0 40 40">
          <Path
            d="M32 16.5l.65 1.6 1.6.65-1.6.65L32 21l-.65-1.6-1.6-.65 1.6-.65Z"
            fill="#E8EEFF"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, dot1Style]}>
        <Svg width={size} height={size} viewBox="0 0 40 40">
          <Circle cx="23" cy="16.5" r="1.25" fill="#DCE6FF" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, dot2Style]}>
        <Svg width={size} height={size} viewBox="0 0 40 40">
          <Circle cx="29" cy="24.5" r="1.05" fill="#C7D5F6" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * 3-Stop Celestial Theme Toggle (Day · Dusk · Night):
 *  - Video-faithful heavy 700ms rolling orb glide with smooth mid-flight capsule elongation
 *  - Two-stage icon departure/entrance morph
 *  - Continuous living animations on Sun (360° rays), Dusk (glistening water waves & glints), and Night (twinkling stars)
 *  - 3 distinct synthesized Web Audio + native haptic signatures
 */
export function MoodThemeSwitch({ value, onChange, compact = false }: MoodThemeSwitchProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reducedMotion = useReducedMotion();

  const trackWidth = compact ? 204 : 224;
  const trackHeight = compact ? 54 : 56;
  const trackBorderWidth = 1.5;
  const trackInnerWidth = trackWidth - trackBorderWidth * 2;
  const trackInnerHeight = trackHeight - trackBorderWidth * 2;
  const pad = compact ? 3.5 : 4.5;
  const orbSize = trackInnerHeight - pad * 2; // 44px minimum touch target
  const orbInnerSize = orbSize - trackBorderWidth * 2;
  const maxTravel = trackInnerWidth - pad * 2 - orbSize;
  const posFor = (mode: ThemeMode) =>
    mode === 'day' ? 0 : mode === 'dusk' ? maxTravel / 2 : maxTravel;

  const [displayedIconMode, setDisplayedIconMode] = useState<ThemeMode>(value);
  const displayedIconModeRef = useRef<ThemeMode>(value);
  const prevModeRef = useRef<ThemeMode>(value);
  const swapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const orbX = useSharedValue(posFor(value));
  const stretchX = useSharedValue(1);
  const stretchY = useSharedValue(1);
  const iconOpacity = useSharedValue(1);
  const iconScale = useSharedValue(1);
  const iconRotate = useSharedValue(0);
  const dayBgOpacity = useSharedValue(value === 'day' ? 1 : 0);
  const duskBgOpacity = useSharedValue(value === 'dusk' ? 1 : 0);
  const nightBgOpacity = useSharedValue(value === 'night' ? 1 : 0);

  useEffect(() => {
    const prev = prevModeRef.current;
    prevModeRef.current = value;
    const targetX = value === 'day' ? 0 : value === 'dusk' ? maxTravel / 2 : maxTravel;
    const distance = Math.abs(MOOD_ORDER.indexOf(value) - MOOD_ORDER.indexOf(prev));

    if (swapTimerRef.current) {
      clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }

    const bgDur = reducedMotion ? 160 : 650;
    dayBgOpacity.set(withTiming(value === 'day' ? 1 : 0, { duration: bgDur }));
    duskBgOpacity.set(withTiming(value === 'dusk' ? 1 : 0, { duration: bgDur }));
    nightBgOpacity.set(withTiming(value === 'night' ? 1 : 0, { duration: bgDur }));

    if (reducedMotion || distance === 0) {
      orbX.set(withTiming(targetX, { duration: reducedMotion ? 180 : 0 }));
      stretchX.set(1);
      stretchY.set(1);
      iconOpacity.set(1);
      iconScale.set(1);
      iconRotate.set(0);
      if (displayedIconModeRef.current !== value) {
        swapTimerRef.current = setTimeout(() => {
          displayedIconModeRef.current = value;
          setDisplayedIconMode(value);
        }, 0);
      }
      return;
    }

    // Weighted deliberate 700ms orb roll + gentle mid-flight pill elongation
    orbX.set(withTiming(targetX, { duration: 700, easing: ROLL_EASE }));
    const peakX = distance >= 2 ? 1.18 : 1.11;
    const peakY = distance >= 2 ? 0.9 : 0.94;
    stretchX.set(
      withSequence(
        withTiming(peakX, { duration: 270, easing: Easing.out(Easing.quad) }),
        withTiming(0.97, { duration: 250, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }),
      ),
    );
    stretchY.set(
      withSequence(
        withTiming(peakY, { duration: 270, easing: Easing.out(Easing.quad) }),
        withTiming(1.03, { duration: 250, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }),
      ),
    );

    // Two-stage celestial morph: outgoing tilts & shrinks, then incoming blooms mid-roll
    iconOpacity.set(withTiming(0, { duration: 175, easing: Easing.in(Easing.quad) }));
    iconScale.set(withTiming(0.56, { duration: 175, easing: Easing.in(Easing.quad) }));
    iconRotate.set(withTiming(-48, { duration: 175, easing: Easing.in(Easing.quad) }));

    swapTimerRef.current = setTimeout(() => {
      displayedIconModeRef.current = value;
      setDisplayedIconMode(value);
      iconRotate.set(30);
      iconScale.set(0.54);
      iconOpacity.set(withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
      iconScale.set(withTiming(1, { duration: 420, easing: ROLL_EASE }));
      iconRotate.set(withTiming(0, { duration: 420, easing: ROLL_EASE }));
    }, 185);

    return () => {
      if (swapTimerRef.current) clearTimeout(swapTimerRef.current);
    };
  }, [
    dayBgOpacity,
    duskBgOpacity,
    iconOpacity,
    iconRotate,
    iconScale,
    maxTravel,
    nightBgOpacity,
    orbX,
    reducedMotion,
    stretchX,
    stretchY,
    value,
  ]);

  const orbTranslateStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: orbX.get() }],
  }));

  const orbShellStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: stretchX.get() }, { scaleY: stretchY.get() }],
  }));

  const iconMotionStyle = useAnimatedStyle(() => ({
    opacity: iconOpacity.get(),
    transform: [{ scale: iconScale.get() }, { rotate: `${iconRotate.get()}deg` }],
  }));

  const dayLayerStyle = useAnimatedStyle(() => ({ opacity: dayBgOpacity.get() }));
  const duskLayerStyle = useAnimatedStyle(() => ({ opacity: duskBgOpacity.get() }));
  const nightLayerStyle = useAnimatedStyle(() => ({ opacity: nightBgOpacity.get() }));

  const inactiveColor = value === 'day' ? '#58527A' : 'rgba(255, 255, 255, 0.84)';
  const trackBorderColor =
    value === 'day'
      ? 'rgba(160, 145, 232, 0.48)'
      : value === 'dusk'
      ? 'rgba(255, 206, 168, 0.46)'
      : 'rgba(166, 148, 224, 0.34)';

  const trackFallbackBg =
    value === 'day' ? '#DFD8FA' : value === 'dusk' ? '#8D5C7A' : '#403864';
  const orbFallbackBg =
    value === 'day' ? '#F8F9FD' : value === 'dusk' ? '#2A2139' : '#191829';

  const handleSelect = (next: ThemeMode) => {
    playMoodFeedback(next);
    if (next !== value) {
      onChange(next);
    }
  };

  const iconSize = compact ? 28 : 30;
  const inactiveIconSize = compact ? 19 : 20;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Chế độ hiển thị Sáng, Chiều dịu, Tối"
      style={[
        styles.track,
        {
          width: trackWidth,
          height: trackHeight,
          borderRadius: trackHeight / 2,
          borderColor: trackBorderColor,
          backgroundColor: trackFallbackBg,
        },
      ]}
    >
      {/* Crossfading 3-stop track gradients — full-bleed Rect clipped cleanly by pill container */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dayLayerStyle]}>
        <Svg
          width={trackInnerWidth}
          height={trackInnerHeight}
          viewBox={`0 0 ${trackInnerWidth} ${trackInnerHeight}`}
        >
          <Defs>
            <LinearGradient id={`trDay-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#F3F6FD" />
              <Stop offset="48%" stopColor="#DFD8FA" />
              <Stop offset="100%" stopColor="#C6B7F8" />
            </LinearGradient>
          </Defs>
          <Rect
            x="-1"
            y="-1"
            width={trackInnerWidth + 2}
            height={trackInnerHeight + 2}
            fill={`url(#trDay-${uid})`}
          />
        </Svg>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, duskLayerStyle]}>
        <Svg
          width={trackInnerWidth}
          height={trackInnerHeight}
          viewBox={`0 0 ${trackInnerWidth} ${trackInnerHeight}`}
        >
          <Defs>
            <LinearGradient id={`trDusk-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#4E4274" />
              <Stop offset="48%" stopColor="#9E657D" />
              <Stop offset="100%" stopColor="#F4AE82" />
            </LinearGradient>
          </Defs>
          <Rect
            x="-1"
            y="-1"
            width={trackInnerWidth + 2}
            height={trackInnerHeight + 2}
            fill={`url(#trDusk-${uid})`}
          />
        </Svg>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, nightLayerStyle]}>
        <Svg
          width={trackInnerWidth}
          height={trackInnerHeight}
          viewBox={`0 0 ${trackInnerWidth} ${trackInnerHeight}`}
        >
          <Defs>
            <LinearGradient id={`trNight-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#27253B" />
              <Stop offset="52%" stopColor="#443B69" />
              <Stop offset="100%" stopColor="#635190" />
            </LinearGradient>
          </Defs>
          <Rect
            x="-1"
            y="-1"
            width={trackInnerWidth + 2}
            height={trackInnerHeight + 2}
            fill={`url(#trNight-${uid})`}
          />
        </Svg>
      </Animated.View>

      {/* Rolling Orb */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbWrapper,
          {
            top: pad,
            left: pad,
            width: orbSize,
            height: orbSize,
          },
          orbTranslateStyle,
        ]}
      >
        <Animated.View
          style={[
            styles.orbShell,
            {
              borderRadius: orbSize / 2,
              backgroundColor: orbFallbackBg,
              borderColor:
                value === 'day'
                  ? 'rgba(255, 255, 255, 0.96)'
                  : value === 'dusk'
                  ? 'rgba(250, 198, 152, 0.80)'
                  : 'rgba(154, 140, 214, 0.40)',
            },
            orbShellStyle,
          ]}
        >
          {/* Crossfading Orb Fills */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dayLayerStyle]}>
            <Svg width={orbInnerSize} height={orbInnerSize} viewBox="0 0 64 64">
              <Defs>
                <RadialGradient id={`orbDay-${uid}`} cx="35%" cy="30%" r="72%">
                  <Stop offset="0%" stopColor="#FFFFFF" />
                  <Stop offset="100%" stopColor="#F5F7FC" />
                </RadialGradient>
              </Defs>
              <Rect x="-1" y="-1" width="66" height="66" fill={`url(#orbDay-${uid})`} />
            </Svg>
          </Animated.View>

          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, duskLayerStyle]}>
            <Svg width={orbInnerSize} height={orbInnerSize} viewBox="0 0 64 64">
              <Defs>
                <RadialGradient id={`orbDusk-${uid}`} cx="50%" cy="66%" r="66%">
                  <Stop offset="0%" stopColor="#664253" />
                  <Stop offset="56%" stopColor="#312541" />
                  <Stop offset="100%" stopColor="#1B182C" />
                </RadialGradient>
              </Defs>
              <Rect x="-1" y="-1" width="66" height="66" fill={`url(#orbDusk-${uid})`} />
            </Svg>
          </Animated.View>

          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, nightLayerStyle]}>
            <Svg width={orbInnerSize} height={orbInnerSize} viewBox="0 0 64 64">
              <Defs>
                <RadialGradient id={`orbNight-${uid}`} cx="35%" cy="30%" r="72%">
                  <Stop offset="0%" stopColor="#232236" />
                  <Stop offset="100%" stopColor="#11111C" />
                </RadialGradient>
              </Defs>
              <Rect x="-1" y="-1" width="66" height="66" fill={`url(#orbNight-${uid})`} />
            </Svg>
          </Animated.View>

          {/* Living Celestial Icon */}
          <Animated.View style={[styles.center, iconMotionStyle]}>
            {displayedIconMode === 'day' ? (
              <AnimatedSunOrbIcon size={iconSize} reducedMotion={reducedMotion} />
            ) : displayedIconMode === 'dusk' ? (
              <AnimatedDuskOrbIcon size={iconSize} reducedMotion={reducedMotion} />
            ) : (
              <AnimatedNightOrbIcon size={iconSize - 2} reducedMotion={reducedMotion} />
            )}
          </Animated.View>
        </Animated.View>
      </Animated.View>

      {/* 3 Interactive Stop Hit Targets (>= 44px touch area) */}
      <View style={[styles.stopsRow, { paddingHorizontal: pad }]}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: value === 'day' }}
          accessibilityLabel="Chế độ Sáng"
          style={[
            styles.stopBtn,
            { width: orbSize, height: orbSize, opacity: value === 'day' ? 0 : 1 },
          ]}
          onPress={() => handleSelect('day')}
        >
          <Svg width={inactiveIconSize} height={inactiveIconSize} viewBox="0 0 24 24" fill="none">
            <Circle cx="12" cy="12" r="4" stroke={inactiveColor} strokeWidth="1.8" />
            <Path
              d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"
              stroke={inactiveColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </Svg>
        </Pressable>

        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: value === 'dusk' }}
          accessibilityLabel="Chế độ Chiều dịu"
          style={[
            styles.stopBtn,
            { width: orbSize, height: orbSize, opacity: value === 'dusk' ? 0 : 1 },
          ]}
          onPress={() => handleSelect('dusk')}
        >
          <Svg width={inactiveIconSize} height={inactiveIconSize} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 5v2M5.6 8.6l1.4 1.4M18.4 8.6l-1.4 1.4"
              stroke={inactiveColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <Path
              d="M8 14a4 4 0 0 1 8 0"
              stroke={inactiveColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <Path
              d="M3.5 14h17M6.5 17.5h11M9.5 20.5h5"
              stroke={inactiveColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </Svg>
        </Pressable>

        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: value === 'night' }}
          accessibilityLabel="Chế độ Tối"
          style={[
            styles.stopBtn,
            { width: orbSize, height: orbSize, opacity: value === 'night' ? 0 : 1 },
          ]}
          onPress={() => handleSelect('night')}
        >
          <Svg width={inactiveIconSize - 1} height={inactiveIconSize - 1} viewBox="0 0 24 24" fill="none">
            <Path
              d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
              stroke={inactiveColor}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'relative',
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  stopsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  stopBtn: {
    zIndex: 2,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbWrapper: {
    position: 'absolute',
    zIndex: 3,
  },
  orbShell: {
    width: '100%',
    height: '100%',
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
