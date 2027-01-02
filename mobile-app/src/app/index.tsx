// src/app/index.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeOut,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  AUTOMOTIVE,
  COLORS,
  FONTS,
  HIT_SLOP,
  MOTION,
  RADIUS,
  ROLE_THEMES,
  SHADOWS,
  type RoleThemePalette,
} from '../theme/tokens';
import { BrandIntro } from '../components/BrandIntro';
import { MotionPressable } from '../components/MotionPrimitives';
import { useLuxuryModal } from '../components/LuxuryModal';
import { WelcomeVideoBackdrop } from '../components/WelcomeVideoBackdrop';
import { USE_WORKSHOP_INTAKE_API, workshopIntakeService } from '../services/workshopIntakeService';
import { USE_WORKSHOP_TECH_API, workshopTechnicianService } from '../services/workshopTechnicianService';
import { identitySession, USE_IDENTITY_WORKSHOP, USE_MOCK_API, type MobileStaffRole } from '../services/axiosClient';
import {
  biometricAuth,
  roleDisplayNameVi,
  type BiometricCapability,
  type BiometricEnrollment,
} from '../services/biometricAuth';
import { hapticError, hapticSelection, hapticSuccess } from '../utils/haptics';

const WELCOME_FORTUNER_POSTER = require('../../assets/images/brand/welcome-fortuner-poster.jpg');
const WELCOME_FORTUNER_VIDEO = require('../../assets/videos/welcome-fortuner.mp4');
const EMBLEM_DARK = require('../../assets/images/brand/emblem-dark.webp');
const EMBLEM_LIGHT = require('../../assets/images/brand/emblem-light.webp');
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const CAN_USE_NATIVE_LIQUID_GLASS =
  Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

type Step = 'welcome' | 'login';
let hasVisitedAuth = false;

const subscribeToStartupPreference = () => () => {};
const serverMotionPreference = () => false;

const technicianUsername = USE_WORKSHOP_TECH_API ? 'technician' : 'tech';
const staffRoles = [
  {
    role: 'SERVICE_ADVISOR',
    user: 'advisor',
    label: 'Cố vấn',
    fullLabel: 'Cố vấn dịch vụ',
    icon: 'clipboard-outline',
    route: '/advisor/dashboard',
    mode: USE_IDENTITY_WORKSHOP ? 'identity' : USE_WORKSHOP_INTAKE_API ? 'workshop' : 'demo',
  },
  {
    role: 'TECHNICIAN',
    user: technicianUsername,
    label: 'Kỹ thuật',
    fullLabel: 'Kỹ thuật viên',
    icon: 'construct-outline',
    route: '/technician/dashboard',
    mode: USE_IDENTITY_WORKSHOP ? 'identity' : USE_WORKSHOP_TECH_API ? 'workshop' : 'demo',
  },
  {
    role: 'CAR_SALES_STAFF',
    user: 'sales',
    label: 'Bán hàng',
    fullLabel: 'Tư vấn bán hàng',
    icon: 'car-sport-outline',
    route: '/sales/dashboard',
    mode: USE_MOCK_API ? 'demo' : 'identity',
  },
] as const;
const identityRoles = staffRoles.filter(({ mode }) => mode === 'identity').map(({ role }) => role);

function roleForUsername(username: string) {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return undefined;
  return staffRoles.find(
    ({ user, role }) =>
      user.toLowerCase() === normalized ||
      (role === 'SERVICE_ADVISOR' && ['advisor', 'service.advisor'].includes(normalized)) ||
      (role === 'TECHNICIAN' && ['tech', 'tech.staff01', 'tech.staff02'].includes(normalized)) ||
      (role === 'CAR_SALES_STAFF' && ['sales', 'sales.staff01', 'sales.staff02'].includes(normalized)),
  );
}

/**
 * Diagonal metallic gloss shimmer beam sweeping smoothly across CTA pill buttons.
 */
function ButtonGlossSweep({
  tone,
  reducedMotion,
}: {
  tone: 'onDark' | 'onLight';
  reducedMotion: boolean;
}) {
  const sheenX = useSharedValue(-160);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(sheenX);
      return;
    }
    sheenX.set(-160);
    sheenX.set(
      withDelay(
        600,
        withRepeat(
          withSequence(
            withTiming(460, { duration: 1250, easing: Easing.inOut(Easing.quad) }),
            withDelay(2000, withTiming(-160, { duration: 0 })),
          ),
          -1,
          false,
        ),
      ),
    );
    return () => {
      cancelAnimation(sheenX);
    };
  }, [reducedMotion, sheenX]);

  const sweepStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sheenX.get() }, { skewX: '-22deg' }],
  }));

  if (reducedMotion) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.btnGlossTrack,
        tone === 'onDark' ? styles.btnGlossOnDark : styles.btnGlossOnLight,
        sweepStyle,
      ]}
    />
  );
}

const ROLE_TRAY_PADDING = 5;
const ROLE_ROW_HEIGHT = 52;
const ROLE_ROW_GAP = 4;
const ROLE_STEP = ROLE_ROW_HEIGHT + ROLE_ROW_GAP;

/**
 * Recessed Warm Porcelain tray with a single spring-gliding translucent Liquid Glass lens:
 * - Uses native iOS 26+ GlassView when available (respecting Reduce Transparency).
 * - Renders a floating multi-layer optical crystal lens (specular meniscus, caustic edge bounce,
 *   inset refractive bevel, fluid stretch & light sweep on slide) on Android, Web, and earlier iOS.
 * - High-contrast Obsidian check badge (21:1) & recessed inactive rows guarantee 0.1s outdoor glare legibility.
 */
function LiquidGlassRoleTray({
  selectedRole,
  disabled,
  reducedMotion,
  reduceTransparency,
  onSelectRole,
}: {
  selectedRole?: MobileStaffRole;
  disabled: boolean;
  reducedMotion: boolean;
  reduceTransparency: boolean;
  onSelectRole: (item: (typeof staffRoles)[number]) => void;
}) {
  const selectedIndex = staffRoles.findIndex((item) => item.role === selectedRole);
  const hasSelection = selectedIndex >= 0;
  const activeTheme = selectedRole ? ROLE_THEMES[selectedRole] : undefined;
  const prevIndexRef = useRef(selectedIndex);

  const lensY = useSharedValue(hasSelection ? selectedIndex * ROLE_STEP : 0);
  const lensOpacity = useSharedValue(hasSelection ? 1 : 0);
  const lensScaleX = useSharedValue(1);
  const lensScaleY = useSharedValue(1);
  const sheenX = useSharedValue(-120);
  const sheenOpacity = useSharedValue(0);

  useEffect(() => {
    const prevIdx = prevIndexRef.current;
    prevIndexRef.current = selectedIndex;

    if (selectedIndex < 0) {
      if (reducedMotion) {
        lensOpacity.set(0);
      } else {
        lensOpacity.set(withTiming(0, { duration: 160, easing: EASE_OUT }));
      }
      sheenOpacity.set(0);
      return;
    }

    const targetY = selectedIndex * ROLE_STEP;
    const isFirstAppearance = prevIdx < 0;

    if (reducedMotion) {
      lensY.set(targetY);
      lensOpacity.set(1);
      lensScaleX.set(1);
      lensScaleY.set(1);
      sheenOpacity.set(0);
      return;
    }

    if (isFirstAppearance) {
      lensY.set(targetY);
      lensScaleX.set(0.96);
      lensScaleY.set(0.94);
      lensOpacity.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
      lensScaleX.set(withSpring(1, { duration: 300, dampingRatio: 0.78 }));
      lensScaleY.set(withSpring(1, { duration: 300, dampingRatio: 0.78 }));
    } else if (prevIdx !== selectedIndex) {
      // Smooth liquid slide with subtle droplet surface-tension stretch
      lensY.set(withSpring(targetY, { duration: 360, dampingRatio: 0.78 }));
      lensOpacity.set(1);
      lensScaleX.set(
        withSequence(
          withTiming(1.016, { duration: 110, easing: EASE_OUT }),
          withSpring(1, { duration: 260, dampingRatio: 0.74 }),
        ),
      );
      lensScaleY.set(
        withSequence(
          withTiming(0.965, { duration: 95, easing: EASE_OUT }),
          withSpring(1, { duration: 280, dampingRatio: 0.72 }),
        ),
      );
    }

    // One-shot diagonal crystal refraction sheen when sliding to a new selection
    if (isFirstAppearance || prevIdx !== selectedIndex) {
      sheenX.set(-120);
      sheenOpacity.set(1);
      sheenX.set(withTiming(420, { duration: 540, easing: EASE_OUT }));
      sheenOpacity.set(withDelay(380, withTiming(0, { duration: 160 })));
    }
  }, [lensOpacity, lensScaleX, lensScaleY, lensY, reducedMotion, selectedIndex, sheenOpacity, sheenX]);

  const lensTransformStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: lensY.get() },
      { scaleX: lensScaleX.get() },
      { scaleY: lensScaleY.get() },
    ],
  }));

  const lensOpticalStyle = useAnimatedStyle(() => ({
    opacity: lensOpacity.get(),
    transform: [
      { translateY: lensY.get() },
      { scaleX: lensScaleX.get() },
      { scaleY: lensScaleY.get() },
    ],
  }));

  const sheenAnimStyle = useAnimatedStyle(() => ({
    opacity: sheenOpacity.get(),
    transform: [{ translateX: sheenX.get() }, { skewX: '-24deg' }],
  }));

  const useNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;

  return (
    <View
      style={[styles.roleTray, disabled && styles.roleRowDisabled]}
      accessibilityRole="radiogroup"
      accessibilityLabel="Chọn nhanh vai trò nhân viên"
    >
      {/* Subtle porcelain tray separators between adjacent unselected rows */}
      <View
        pointerEvents="none"
        style={[
          styles.roleTrayDivider,
          { top: ROLE_TRAY_PADDING + ROLE_ROW_HEIGHT + ROLE_ROW_GAP / 2 },
          (selectedIndex === 0 || selectedIndex === 1) && styles.roleTrayDividerHidden,
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.roleTrayDivider,
          { top: ROLE_TRAY_PADDING + ROLE_STEP + ROLE_ROW_HEIGHT + ROLE_ROW_GAP / 2 },
          (selectedIndex === 1 || selectedIndex === 2) && styles.roleTrayDividerHidden,
        ]}
      />

      {/* Single floating translucent Liquid Glass lens gliding across the recessed tray */}
      {useNativeGlass ? (
        hasSelection && (
          <Animated.View
            pointerEvents="none"
            style={[styles.roleLensAnchor, styles.roleLensElevation, lensTransformStyle]}
          >
            {/* Base tint underlay guarantees immediate role color on first tap & across iOS 26 GlassView remounts */}
            {activeTheme && (
              <View
                pointerEvents="none"
                style={[styles.roleLensTintUnderlay, { backgroundColor: activeTheme.soft }]}
              />
            )}
            <GlassView
              key={selectedRole ?? 'none'}
              isInteractive
              colorScheme="light"
              glassEffectStyle="regular"
              tintColor={activeTheme ? activeTheme.soft : 'rgba(255, 255, 255, 0.38)'}
              style={[
                styles.roleLensNativeGlass,
                activeTheme && { borderColor: activeTheme.border },
              ]}
            />
          </Animated.View>
        )
      ) : (
        <Animated.View
          pointerEvents="none"
          style={[styles.roleLensAnchor, styles.roleLensElevation, lensOpticalStyle]}
        >
          <View
            style={[
              styles.roleLensOpticalBody,
              activeTheme && !reduceTransparency && {
                borderColor: activeTheme.border,
                backgroundColor: activeTheme.soft,
              },
              reduceTransparency && styles.roleLensSolidFallback,
              reduceTransparency && activeTheme && {
                borderColor: activeTheme.primary,
                backgroundColor: activeTheme.soft,
              },
            ]}
          >
            {!reduceTransparency && Platform.OS !== 'android' && (
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <Svg width="100%" height="100%" viewBox="0 0 320 52" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id="lgTrayBody" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.58' : '0.96'} />
                      <Stop offset="28%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.24' : '0.62'} />
                      <Stop offset="58%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.06' : '0.34'} />
                      <Stop offset="84%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.18' : '0.56'} />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.46' : '0.94'} />
                    </LinearGradient>
                    <LinearGradient id="lgTrayMeniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.62' : '0.96'} />
                      <Stop offset="55%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.16' : '0.28'} />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </LinearGradient>
                    <RadialGradient id="lgTrayCausticL" cx="15%" cy="10%" rx="38%" ry="70%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.52' : '0.95'} />
                      <Stop offset="65%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.12' : '0.22'} />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </RadialGradient>
                    <RadialGradient id="lgTrayCausticR" cx="86%" cy="92%" rx="38%" ry="68%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={activeTheme ? '0.48' : '0.92'} />
                      <Stop offset="60%" stopColor="#F5F5F7" stopOpacity={activeTheme ? '0.14' : '0.24'} />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </RadialGradient>
                  </Defs>
                  <Rect x="0" y="0" width="320" height="52" fill="url(#lgTrayBody)" />
                  <Rect x="0" y="0" width="320" height="52" fill="url(#lgTrayCausticL)" />
                  <Rect x="0" y="0" width="320" height="52" fill="url(#lgTrayCausticR)" />
                  <Ellipse cx="160" cy="4" rx="148" ry="20" fill="url(#lgTrayMeniscus)" />
                </Svg>
              </View>
            )}
            {!reduceTransparency && !reducedMotion && (
              <Animated.View
                pointerEvents="none"
                style={[styles.roleGlassSheen, sheenAnimStyle]}
              />
            )}
          </View>
        </Animated.View>
      )}

      {/* Interactive role rows layered cleanly above the sliding glass lens */}
      {staffRoles.map((item) => {
        const isSelected = selectedRole === item.role;
        const itemTheme = isSelected ? ROLE_THEMES[item.role] : undefined;
        return (
          <Pressable
            key={item.role}
            disabled={disabled}
            onPress={() => {
              if (disabled) return;
              hapticSelection();
              onSelectRole(item);
            }}
            accessibilityRole="radio"
            accessibilityLabel={item.fullLabel}
            accessibilityState={{ selected: isSelected, checked: isSelected, disabled }}
            style={({ pressed }) => [
              styles.roleTrayRow,
              pressed && !isSelected && styles.roleTrayRowPressed,
            ]}
          >
            <View
              style={[
                styles.roleIconWrap,
                isSelected && styles.roleIconWrapGlass,
                itemTheme && {
                  backgroundColor: itemTheme.soft,
                  borderColor: itemTheme.border,
                },
              ]}
            >
              <Ionicons
                name={item.icon}
                size={18}
                color={itemTheme ? itemTheme.primaryDark : COLORS.muted}
                accessible={false}
              />
            </View>
            <Text
              style={[
                styles.roleRowLabel,
                isSelected && styles.roleRowLabelGlass,
                itemTheme && { color: itemTheme.primaryDark },
              ]}
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
            >
              {item.fullLabel}
            </Text>
            {isSelected ? (
              <View
                style={[
                  styles.roleCheckActiveBadge,
                  itemTheme && {
                    backgroundColor: itemTheme.primary,
                    boxShadow: `0 2px 6px ${itemTheme.dividerAlpha}`,
                  },
                ]}
              >
                <Ionicons name="checkmark" size={14} color={COLORS.white} accessible={false} />
              </View>
            ) : (
              <Ionicons
                name="chevron-forward"
                size={16}
                color="#5A7478"
                accessible={false}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Aura-style expanding Login logo reveal (Screen_Recording_2026-12-09_125452.mp4):
 * Emblem appears centered first, then smoothly glides left as "MekongAuto" slides
 * out cleanly from behind it.
 */
function AuraLoginBrandReveal({
  reducedMotion,
  compact,
  theme,
}: {
  reducedMotion: boolean;
  compact: boolean;
  theme?: RoleThemePalette;
}) {
  const targetWordWidth = compact ? 160 : 184;
  const targetWordGap = compact ? 10 : 11;

  const emblemOp = useSharedValue(reducedMotion ? 1 : 0);
  const emblemScale = useSharedValue(reducedMotion ? 1 : 0.86);
  const wordWidth = useSharedValue(reducedMotion ? targetWordWidth : 0);
  const wordGap = useSharedValue(reducedMotion ? targetWordGap : 0);
  const wordX = useSharedValue(reducedMotion ? 0 : -18);
  const wordOp = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      emblemOp.set(1);
      emblemScale.set(1);
      wordWidth.set(targetWordWidth);
      wordGap.set(targetWordGap);
      wordX.set(0);
      wordOp.set(1);
      return;
    }
    emblemOp.set(withTiming(1, { duration: 280, easing: EASE_OUT }));
    emblemScale.set(withSpring(1, { duration: 420, dampingRatio: 0.82 }));
    wordWidth.set(withDelay(240, withTiming(targetWordWidth, { duration: 540, easing: EASE_OUT })));
    wordGap.set(withDelay(240, withTiming(targetWordGap, { duration: 460, easing: EASE_OUT })));
    wordX.set(withDelay(260, withTiming(0, { duration: 520, easing: EASE_OUT })));
    wordOp.set(withDelay(280, withTiming(1, { duration: 420, easing: EASE_OUT })));
  }, [
    emblemOp,
    emblemScale,
    reducedMotion,
    targetWordGap,
    targetWordWidth,
    wordGap,
    wordOp,
    wordWidth,
    wordX,
  ]);

  const emblemStyle = useAnimatedStyle(() => ({
    opacity: emblemOp.get(),
    transform: [{ scale: emblemScale.get() }],
  }));

  const wordClipStyle = useAnimatedStyle(() => ({
    width: wordWidth.get(),
    marginLeft: wordGap.get(),
  }));

  const wordTextStyle = useAnimatedStyle(() => ({
    opacity: wordOp.get(),
    transform: [{ translateX: wordX.get() }],
  }));

  return (
    <View style={styles.auraBrandRow} accessible accessibilityLabel="Mekong Auto 3S">
      <Animated.View style={emblemStyle}>
        <Image
          source={theme ? EMBLEM_LIGHT : EMBLEM_DARK}
          style={[styles.auraEmblemImg, compact && styles.auraEmblemImgCompact]}
          contentFit="contain"
          accessible={false}
        />
      </Animated.View>
      <Animated.View style={[styles.auraWordClip, wordClipStyle]}>
        <Animated.View
          style={[
            styles.auraWordInner,
            { width: targetWordWidth },
            wordTextStyle,
          ]}
        >
          <Text
            style={[
              styles.auraWordWhite,
              compact && styles.auraWordCompact,
              theme && { color: theme.ink },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
          >
            Mekong
          </Text>
          <Text
            style={[
              styles.auraWordSeaGlass,
              compact && styles.auraWordCompact,
              theme && { color: theme.primary },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
          >
            Auto
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * Sleek side-profile sport coupe icon facing right (matches slide-to-start affordance).
 */
function SportCarSideIcon({ size = 25, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2.2 10.6 L4.9 11.4"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M4.9 16.5 L3.2 16.5 C2.5 16.5 2.1 16.0 2.2 15.2 L2.6 13.0 C2.8 12.1 3.6 11.6 4.9 11.4 C6.9 9.0 9.1 8.2 11.9 8.2 C14.3 8.2 15.8 9.2 17.2 11.1 C19.2 11.4 21.1 12.1 21.6 13.6 L21.8 15.2 C21.9 16.0 21.4 16.5 20.6 16.5 L19.1 16.5"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9.3 16.5 L14.7 16.5"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      <Circle cx={7.1} cy={16.5} r={2.2} stroke={color} strokeWidth={1.85} />
      <Circle cx={16.9} cy={16.5} r={2.2} stroke={color} strokeWidth={1.85} />
    </Svg>
  );
}

/**
 * Single staggered vector chevron (`›`) pulsing smoothly left-to-right along the slide track.
 */
function AnimatedSlideChevron({
  index,
  reducedMotion,
}: {
  index: 0 | 1 | 2;
  reducedMotion: boolean;
}) {
  const staticOpacity = index === 0 ? 0.34 : index === 1 ? 0.6 : 0.9;
  const pulse = useSharedValue(staticOpacity);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(pulse);
      pulse.set(staticOpacity);
      return;
    }
    pulse.set(0.22);
    pulse.set(
      withDelay(
        index * 170,
        withRepeat(
          withSequence(
            withTiming(0.95, { duration: 420, easing: Easing.out(Easing.quad) }),
            withTiming(0.22, { duration: 540, easing: Easing.inOut(Easing.quad) }),
            withDelay(360, withTiming(0.22, { duration: 0 })),
          ),
          -1,
          false,
        ),
      ),
    );
    return () => {
      cancelAnimation(pulse);
    };
  }, [index, pulse, reducedMotion, staticOpacity]);

  const chevronStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  return (
    <Animated.View style={chevronStyle}>
      <Svg width={9} height={14} viewBox="0 0 10 14" fill="none">
        <Path
          d="M2.2 2.2 L7.4 7 L2.2 11.8"
          stroke="#DDFBF8"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}

const SLIDE_TRACK_PAD = 5;
const SLIDE_KNOB_SIZE = 50;

/**
 * Tactile 120fps Liquid Glass "Trượt để bắt đầu" pill:
 * - Single luminous Ngọc Bích Pha Lê circular car knob on the left (zero second circle on the right)
 * - Three staggered shimmering vector chevrons (`›››`) guiding the swipe direction
 * - Supports real finger drag (distance or flick velocity) plus accessible tap-to-glide fallback
 */
function WelcomeSlideToStart({
  useNativeGlass,
  reduceTransparency,
  reducedMotion,
  onComplete,
}: {
  useNativeGlass: boolean;
  reduceTransparency: boolean;
  reducedMotion: boolean;
  onComplete: () => void;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const maxSlideX = Math.max(0, trackWidth - SLIDE_TRACK_PAD * 2 - SLIDE_KNOB_SIZE);

  const slideX = useSharedValue(0);
  const knobScale = useSharedValue(1);
  const crossedDetent = useSharedValue(0);
  const isCommitted = useSharedValue(0);

  const fireSelectionTick = useCallback(() => {
    hapticSelection();
  }, []);

  const handleComplete = useCallback(() => {
    hapticSuccess();
    onComplete();
  }, [onComplete]);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .activeOffsetX([-4, 4])
      .onBegin(() => {
        'worklet';
        if (isCommitted.get() === 1) return;
        knobScale.set(withSpring(0.95, { duration: 180, dampingRatio: 0.85 }));
        scheduleOnRN(fireSelectionTick);
      })
      .onUpdate((e) => {
        'worklet';
        if (isCommitted.get() === 1 || maxSlideX <= 0) return;
        const nextX = Math.min(Math.max(e.translationX, 0), maxSlideX);
        slideX.set(nextX);
        knobScale.set(1.03);
        if (nextX >= maxSlideX * 0.7 && crossedDetent.get() === 0) {
          crossedDetent.set(1);
          scheduleOnRN(fireSelectionTick);
        } else if (nextX < maxSlideX * 0.62 && crossedDetent.get() === 1) {
          crossedDetent.set(0);
        }
      })
      .onEnd((e) => {
        'worklet';
        if (isCommitted.get() === 1 || maxSlideX <= 0) return;
        const shouldUnlock =
          slideX.get() >= maxSlideX * 0.7 || (e.velocityX > 480 && slideX.get() > maxSlideX * 0.22);
        if (shouldUnlock) {
          isCommitted.set(1);
          knobScale.set(withSpring(1, { duration: 200, dampingRatio: 0.88 }));
          slideX.set(
            withTiming(maxSlideX, { duration: 130, easing: EASE_OUT }, (finished) => {
              'worklet';
              if (finished) scheduleOnRN(handleComplete);
            }),
          );
        } else {
          crossedDetent.set(0);
          knobScale.set(withSpring(1, { duration: 240, dampingRatio: 0.85 }));
          slideX.set(withSpring(0, { duration: 360, dampingRatio: 0.82, velocity: e.velocityX }));
        }
      })
      .onFinalize(() => {
        'worklet';
        if (isCommitted.get() === 1) return;
        crossedDetent.set(0);
        knobScale.set(withSpring(1, { duration: 220, dampingRatio: 0.85 }));
        slideX.set(withSpring(0, { duration: 340, dampingRatio: 0.84 }));
      });

    const tap = Gesture.Tap()
      .maxDistance(10)
      .onEnd(() => {
        'worklet';
        if (isCommitted.get() === 1) return;
        isCommitted.set(1);
        scheduleOnRN(fireSelectionTick);
        if (reducedMotion || maxSlideX <= 0) {
          scheduleOnRN(handleComplete);
          return;
        }
        slideX.set(
          withTiming(maxSlideX, { duration: 220, easing: EASE_OUT }, (finished) => {
            'worklet';
            if (finished) scheduleOnRN(handleComplete);
          }),
        );
      });

    return Gesture.Race(pan, tap);
  }, [
    crossedDetent,
    fireSelectionTick,
    handleComplete,
    isCommitted,
    knobScale,
    maxSlideX,
    reducedMotion,
    slideX,
  ]);

  const wakeSpan = Math.max(SLIDE_KNOB_SIZE, trackWidth - SLIDE_TRACK_PAD * 2);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.get() }, { scale: knobScale.get() }],
  }));

  const trailStyle = useAnimatedStyle(() => {
    const x = slideX.get();
    const opacity =
      maxSlideX > 0
        ? interpolate(x, [0, 12, maxSlideX], [0, 0.72, 1], Extrapolation.CLAMP)
        : 0;
    return {
      transform: [{ translateX: SLIDE_KNOB_SIZE - wakeSpan + x }],
      opacity,
    };
  }, [maxSlideX, slideX, wakeSpan]);

  const hintFadeStyle = useAnimatedStyle(() => {
    if (maxSlideX <= 0) return { opacity: 1 };
    const opacity = interpolate(slideX.get(), [0, maxSlideX * 0.52], [1, 0], Extrapolation.CLAMP);
    return { opacity };
  }, [maxSlideX, slideX]);

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Trượt để bắt đầu đăng nhập nhân viên Mekong Auto 3S"
        accessibilityHint="Vuốt núm xe sang phải hoặc chạm để tiếp tục"
        onLayout={(e) => setTrackWidth(Math.round(e.nativeEvent.layout.width))}
        style={[
          styles.slideTrack,
          !useNativeGlass && styles.slideTrackOptical,
          reduceTransparency && styles.slideTrackSolid,
        ]}
      >
        {useNativeGlass && (
          <GlassView
            pointerEvents="none"
            isInteractive
            colorScheme="light"
            glassEffectStyle="clear"
            tintColor="rgba(5, 58, 65, 0.24)"
            style={styles.slideTrackGlass}
          />
        )}

        {/* Luminous jade wake trail expanding softly behind the sliding car knob (GPU transform only) */}
        <View pointerEvents="none" style={[styles.slideWakeClip, { width: wakeSpan }]}>
          <Animated.View style={[styles.slideWakeTrail, { width: wakeSpan }, trailStyle]} />
        </View>

        {/* Centered prompt label (fades cleanly as the car slides across) */}
        <Animated.View pointerEvents="none" style={[styles.slideLabelWrap, hintFadeStyle]}>
          <Text style={styles.slidePromptText} maxFontSizeMultiplier={1.2} numberOfLines={1}>
            Trượt để bắt đầu
          </Text>
        </Animated.View>

        {/* Three staggered shimmering chevrons on the right (no competing circle) */}
        <Animated.View pointerEvents="none" style={[styles.slideChevronRow, hintFadeStyle]}>
          <AnimatedSlideChevron index={0} reducedMotion={reducedMotion} />
          <AnimatedSlideChevron index={1} reducedMotion={reducedMotion} />
          <AnimatedSlideChevron index={2} reducedMotion={reducedMotion} />
        </Animated.View>

        {/* Single glowing Ngọc Bích Pha Lê car knob on the left */}
        <Animated.View pointerEvents="none" style={[styles.slideKnob, knobStyle]}>
          <View style={styles.slideKnobFill}>
            <Svg width="100%" height="100%" viewBox="0 0 50 50" style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id="welcomeKnobGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#5BE0D7" />
                  <Stop offset="52%" stopColor="#008E89" />
                  <Stop offset="100%" stopColor="#005F69" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="50" height="50" rx="25" fill="url(#welcomeKnobGrad)" />
            </Svg>
            <SportCarSideIcon size={25} color="#FFFFFF" />
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/**
 * "Quét đèn" (Diagonal Showroom Light Sweep) across the Login header banner.
 * Runs 100% on the UI thread via Reanimated transform + opacity (0 KB asset cost),
 * adapts smoothly to the default Peacock backdrop and all 3 role color palettes,
 * and disables cleanly under system Reduce Motion.
 */
function LoginHeaderLightSweep({
  reducedMotion,
  isLightTheme,
  tintColor,
}: {
  reducedMotion: boolean;
  isLightTheme: boolean;
  tintColor?: string;
}) {
  const { width } = useWindowDimensions();
  const sweep = useSharedValue(0);
  const travelDistance = Math.max(width + 220, 560);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(sweep);
      sweep.set(0);
      return;
    }
    sweep.set(0);
    sweep.set(
      withRepeat(
        withSequence(
          withDelay(900, withTiming(1, { duration: 1650, easing: EASE_OUT })),
          withDelay(3400, withTiming(0, { duration: 0 })),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(sweep);
    };
  }, [reducedMotion, sweep]);

  const beamStyle = useAnimatedStyle(() => {
    const progress = sweep.get();
    const translateX = interpolate(progress, [0, 1], [-150, travelDistance]);
    const peakOpacity = isLightTheme ? 0.56 : 0.36;
    const opacity = interpolate(
      progress,
      [0, 0.16, 0.58, 0.92, 1],
      [0, peakOpacity, peakOpacity * 0.85, 0, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity,
      transform: [{ translateX }, { rotate: '18deg' }],
    };
  }, [isLightTheme, sweep, travelDistance]);

  if (reducedMotion) return null;

  const coreColor = tintColor ?? '#FFFFFF';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
      <Animated.View style={[styles.loginSweepBeam, beamStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 116 320" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="loginLightSweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={coreColor} stopOpacity="0" />
              <Stop offset="34%" stopColor={coreColor} stopOpacity="0.42" />
              <Stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <Stop offset="66%" stopColor={coreColor} stopOpacity="0.42" />
              <Stop offset="100%" stopColor={coreColor} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="116" height="320" fill="url(#loginLightSweepGrad)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Full-screen "Đang đăng nhập…" -> "Chào mừng trở lại" bright Porcelain Sea-Glass bridge
 * transitioning smoothly from Login directly into the bright Staff Dashboard.
 */
function SigningInOverlay({
  phase,
  reducedMotion,
}: {
  phase: 'signing' | 'welcome';
  reducedMotion: boolean;
}) {
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0.95);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      return;
    }
    spin.set(withRepeat(withTiming(360, { duration: 1800, easing: Easing.linear }), -1, false));
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1.04, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.96, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(spin);
      cancelAnimation(pulse);
    };
  }, [pulse, reducedMotion, spin]);

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.get()}deg` }],
  }));

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.get() }],
  }));

  return (
    <View style={styles.signingOverlay} accessibilityLiveRegion="polite">
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 400 844" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="signingPorcelainBg" cx="50%" cy="45%" rx="68%" ry="52%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <Stop offset="58%" stopColor="#EAF4F6" stopOpacity="1" />
              <Stop offset="100%" stopColor="#DCEEF1" stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="844" fill="url(#signingPorcelainBg)" />
        </Svg>
      </View>
      <View style={styles.signingCenter}>
        <Animated.View style={[styles.signingOrbit, orbitStyle]} pointerEvents="none">
          <View style={styles.signingSparkleTop} />
          <View style={styles.signingSparkleBottom} />
        </Animated.View>
        <Animated.View style={emblemStyle}>
          <Image source={EMBLEM_LIGHT} style={styles.signingEmblem} contentFit="contain" accessible={false} />
        </Animated.View>
      </View>
      <Text style={styles.signingLabel}>
        {phase === 'welcome' ? 'Chào mừng trở lại' : 'Đang đăng nhập…'}
      </Text>
    </View>
  );
}

export default function AuthRoute() {
  const params = useLocalSearchParams<{ step?: string }>();
  const initialStep = params.step === 'login' ? 'login' : 'welcome';
  return <StaffAuthScreen key={initialStep} initialStep={initialStep} />;
}

function StaffAuthScreen({ initialStep }: { initialStep: Step }) {
  const devicePrefersReducedMotion = useReducedMotion();
  const reducedMotion = useSyncExternalStore(
    subscribeToStartupPreference,
    () => devicePrefersReducedMotion,
    serverMotionPreference,
  );
  const [step, setStep] = useState<Step>(initialStep);
  const [showIntro, setShowIntro] = useState(
    () => initialStep === 'welcome' && !hasVisitedAuth && !reducedMotion,
  );
  const introVisible = showIntro && !reducedMotion;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<MobileStaffRole>();
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authOverlayPhase, setAuthOverlayPhase] = useState<'signing' | 'welcome' | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [enrolledBiometric, setEnrolledBiometric] = useState<
    (BiometricEnrollment & BiometricCapability) | null
  >(null);

  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 720;

  // UI-thread Reanimated values for Welcome CTA entrance, rising Login sheet & error shake
  const welcomeCtaY = useSharedValue(reducedMotion ? 0 : 20);
  const welcomeCtaOp = useSharedValue(reducedMotion ? 1 : 0);

  const sheetY = useSharedValue(reducedMotion ? 0 : 28);
  const sheetOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const shakeX = useSharedValue(0);

  const inferredRole = roleForUsername(username.trim().toLowerCase());
  const loginRole = staffRoles.find(({ role }) => role === selectedRole) ?? inferredRole;

  useEffect(() => {
    if (identityRoles.length === 0) return;
    let active = true;
    void (async () => {
      const profile = await biometricAuth.getEnrolledProfile();
      if (!active) return;
      if (profile && identityRoles.includes(profile.role)) {
        setEnrolledBiometric(profile);
        setSelectedRole((prev) => prev ?? profile.role);
        if (initialStep === 'welcome') {
          hasVisitedAuth = true;
          setShowIntro(false);
          setStep('login');
        }
        return;
      }
      setEnrolledBiometric(null);
      if (initialStep !== 'welcome') return;
      const restoredRole = await identitySession.restoreSession(identityRoles);
      if (!active || !restoredRole) return;
      const target = staffRoles.find(({ role }) => role === restoredRole);
      if (!target) return;
      hasVisitedAuth = true;
      router.replace(target.route as Href);
    })();
    return () => {
      active = false;
    };
  }, [initialStep, router]);

  useEffect(() => {
    hasVisitedAuth = true;
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      ?.then((enabled) => {
        if (active) setReduceTransparency(Boolean(enabled));
      })
      ?.catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (enabled) => {
      setReduceTransparency(Boolean(enabled));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (step !== 'welcome' || introVisible) return;
    if (reducedMotion) {
      welcomeCtaY.set(0);
      welcomeCtaOp.set(1);
      return;
    }
    welcomeCtaY.set(20);
    welcomeCtaOp.set(0);

    welcomeCtaOp.set(withDelay(90, withTiming(1, { duration: 420, easing: EASE_OUT })));
    welcomeCtaY.set(withDelay(90, withTiming(0, { duration: 480, easing: EASE_OUT })));
  }, [introVisible, reducedMotion, step, welcomeCtaOp, welcomeCtaY]);

  useEffect(() => {
    if (step !== 'login') return;
    if (reducedMotion) {
      sheetY.set(0);
      sheetOpacity.set(1);
      return;
    }
    sheetY.set(28);
    sheetOpacity.set(0);
    sheetY.set(withTiming(0, { duration: MOTION.sheetDuration, easing: EASE_OUT }));
    sheetOpacity.set(withTiming(1, { duration: 240, easing: EASE_OUT }));
  }, [reducedMotion, sheetOpacity, sheetY, step]);

  const finishIntro = useCallback(() => setShowIntro(false), []);

  const triggerShake = useCallback(() => {
    hapticError();
    if (reducedMotion) return;
    shakeX.set(
      withSequence(
        withTiming(-8, { duration: 55 }),
        withTiming(8, { duration: 55 }),
        withTiming(-6, { duration: 55 }),
        withTiming(6, { duration: 55 }),
        withTiming(0, { duration: 55 }),
      ),
    );
  }, [reducedMotion, shakeX]);

  const welcomeCtaStyle = useAnimatedStyle(() => ({
    opacity: welcomeCtaOp.get(),
    transform: [{ translateY: welcomeCtaY.get() }],
  }));

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.get(),
    transform: [{ translateY: sheetY.get() }],
  }));

  const formShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.get() }],
  }));

  const completeSignIn = useCallback(
    async (route: '/advisor/dashboard' | '/technician/dashboard' | '/sales/dashboard') => {
      setAuthOverlayPhase('welcome');
      hapticSuccess();
      await new Promise((resolve) => setTimeout(resolve, reducedMotion ? 80 : 460));
      router.replace(route);
    },
    [reducedMotion, router],
  );

  const visibleBiometric =
    enrolledBiometric && (!loginRole || loginRole.role === enrolledBiometric.role)
      ? enrolledBiometric
      : null;

  const otherRoleBiometric =
    enrolledBiometric && loginRole && loginRole.role !== enrolledBiometric.role
      ? enrolledBiometric
      : null;

  const handleBiometricUnlock = async (
    targetProfile: (BiometricEnrollment & BiometricCapability) | null = visibleBiometric,
  ) => {
    if (signingIn || !targetProfile) return;
    Keyboard.dismiss();
    setFieldErrors({});
    setSigningIn(true);
    let authenticated = false;
    try {
      const outcome = await biometricAuth.authenticateAndUnlock(targetProfile);
      if (!outcome.ok) {
        if (outcome.reason === 'cancelled') return;
        if (outcome.reason === 'expired') {
          setEnrolledBiometric(null);
        }
        triggerShake();
        showModal({
          type: 'error',
          title:
            outcome.reason === 'expired'
              ? `Phiên ${targetProfile.label} đã hết hạn`
              : outcome.reason === 'offline'
              ? 'Không thể xác thực lúc này'
              : `Chưa mở khóa được bằng ${targetProfile.label}`,
          message: outcome.message,
        });
        return;
      }
      authenticated = true;
      setAuthOverlayPhase('signing');
      if (outcome.role === 'SERVICE_ADVISOR') await workshopIntakeService.verifyIdentityAccess();
      if (outcome.role === 'TECHNICIAN') await workshopTechnicianService.verifyIdentityAccess();
      const destination = staffRoles.find((item) => item.role === outcome.role);
      if (destination) await completeSignIn(destination.route);
    } catch (error) {
      if (authenticated) identitySession.lockSession();
      setAuthOverlayPhase(null);
      triggerShake();
      showModal({
        type: 'error',
        title: 'Không thể vào phân hệ',
        message: error instanceof Error ? error.message : 'Vui lòng đăng nhập lại bằng mật khẩu.',
      });
    } finally {
      setSigningIn(false);
    }
  };

  const handleDisableBiometric = () => {
    if (!visibleBiometric || signingIn) return;
    const label = visibleBiometric.label;
    showModal({
      type: 'confirm',
      title: `Tắt ${label} trên máy này?`,
      message: `Tài khoản ${visibleBiometric.username} (${roleDisplayNameVi(visibleBiometric.role)}) sẽ được đăng xuất hẳn khỏi thiết bị và cần nhập lại mật khẩu cho lần đăng nhập tới.`,
      actions: [
        { label: 'Giữ lại', variant: 'secondary' },
        {
          label: `Tắt ${label}`,
          variant: 'danger',
          onPress: async () => {
            await biometricAuth.disableAndClear();
            setEnrolledBiometric(null);
          },
        },
      ],
    });
  };

  const handleLogin = async () => {
    if (signingIn) return;
    const cleanUser = username.trim().toLowerCase();
    const nextErrors: { username?: string; password?: string } = {};
    if (!cleanUser) nextErrors.username = 'Vui lòng nhập tài khoản nhân viên.';
    if (!password.trim()) nextErrors.password = 'Vui lòng nhập mật khẩu.';
    if (nextErrors.username || nextErrors.password) {
      setFieldErrors(nextErrors);
      triggerShake();
      return;
    }
    setFieldErrors({});
    Keyboard.dismiss();

    const allowedRoles = loginRole
      ? loginRole.mode === 'identity'
        ? [loginRole.role]
        : []
      : identityRoles;

    if (allowedRoles.length) {
      setSigningIn(true);
      setAuthOverlayPhase('signing');
      let authenticated = false;
      try {
        const role = await identitySession.signIn(username, password, allowedRoles);
        authenticated = true;
        if (role === 'SERVICE_ADVISOR') await workshopIntakeService.verifyIdentityAccess();
        if (role === 'TECHNICIAN') await workshopTechnicianService.verifyIdentityAccess();
        const destination = staffRoles.find((item) => item.role === role);
        if (!destination) return;

        // If a different account signed in on this device, clear any prior biometric binding.
        const currentUserId = identitySession.userId(role);
        if (
          enrolledBiometric &&
          (enrolledBiometric.role !== role || enrolledBiometric.userId !== currentUserId)
        ) {
          await biometricAuth.clearEnrollment();
          setEnrolledBiometric(null);
        }

        const capability = currentUserId
          ? await biometricAuth.canOfferEnrollment(role, currentUserId)
          : null;
        if (capability && currentUserId) {
          setAuthOverlayPhase(null);
          showModal({
            type: 'confirm',
            title: `Bật mở khóa nhanh bằng ${capability.label}?`,
            message: `Mở lại ${cleanUser} (${roleDisplayNameVi(role)}) không cần mật khẩu. Chỉ nên bật trên máy cá nhân.`,
            dismissable: false,
            actions: [
              {
                label: 'Để sau',
                variant: 'secondary',
                onPress: () => {
                  void completeSignIn(destination.route);
                },
              },
              {
                label: `Bật ${capability.label}`,
                variant: 'primary',
                onPress: async () => {
                  const res = await biometricAuth.enrollCurrentAccount({
                    role,
                    username: cleanUser,
                    userId: currentUserId,
                    label: capability.label,
                    afterModalClose: true,
                  });
                  if (res.ok) {
                    setEnrolledBiometric(res.profile);
                    await completeSignIn(destination.route);
                    return;
                  }
                  if (res.cancelled) {
                    await completeSignIn(destination.route);
                    return;
                  }
                  showModal({
                    type: 'error',
                    title: `Chưa bật được ${capability.label}`,
                    message: `${res.error ?? `Không thể kích hoạt ${capability.label} lúc này.`} Bạn vẫn có thể bật lại bất cứ lúc nào trong mục Cài đặt bảo mật ở góc trên màn hình.`,
                    dismissable: false,
                    actions: [
                      {
                        label: 'Tiếp tục vào ứng dụng',
                        variant: 'primary',
                        onPress: () => {
                          void completeSignIn(destination.route);
                        },
                      },
                    ],
                  });
                },
              },
            ],
          });
          return;
        }
        await completeSignIn(destination.route);
      } catch (error) {
        if (authenticated) await identitySession.signOut();
        setAuthOverlayPhase(null);
        triggerShake();
        showModal({
          type: 'error',
          title: authenticated ? 'Không thể vào Workshop' : 'Không thể đăng nhập nhân viên',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      } finally {
        setSigningIn(false);
      }
    } else if (loginRole?.mode === 'workshop' && inferredRole?.role === loginRole.role) {
      setSigningIn(true);
      setAuthOverlayPhase('signing');
      try {
        if (loginRole.role === 'SERVICE_ADVISOR') {
          await workshopIntakeService.signIn(cleanUser, password);
        } else {
          await workshopTechnicianService.signIn(
            cleanUser === 'tech' ? technicianUsername : cleanUser,
            password,
          );
        }
        await completeSignIn(loginRole.route);
      } catch (error) {
        setAuthOverlayPhase(null);
        triggerShake();
        showModal({
          type: 'error',
          title: 'Không thể đăng nhập Workshop',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      } finally {
        setSigningIn(false);
      }
    } else if (loginRole?.mode === 'demo' && cleanUser === loginRole.user && password === '123') {
      setSigningIn(true);
      setAuthOverlayPhase('signing');
      await new Promise((resolve) => setTimeout(resolve, reducedMotion ? 60 : 380));
      await completeSignIn(loginRole.route);
    } else {
      triggerShake();
      showModal({
        type: 'error',
        title: 'Xác thực không thành công',
        message: 'Kiểm tra lại tài khoản, mật khẩu và vai trò đã chọn.',
      });
    }
  };

  if (step === 'welcome') {
    // Render ONLY ONE screen at a time: while splash intro is active, do NOT mount Welcome underneath.
    if (introVisible) {
      return (
        <View style={styles.container}>
          <StatusBar barStyle="light-content" />
          <BrandIntro onFinish={finishIntro} />
        </View>
      );
    }

    const useWelcomeNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;

    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />

        {/* Mẫu B: Dark Cinematic Glass ("Kính tối") backdrop with Fortuner Forest ambient video */}
        <WelcomeVideoBackdrop
          posterSource={WELCOME_FORTUNER_POSTER}
          videoSource={WELCOME_FORTUNER_VIDEO}
          playbackRate={1.0}
          reducedMotion={reducedMotion}
        />

        <View style={styles.welcomeFrame}>
          <SafeAreaView style={styles.fill}>
            <View style={styles.welcomeContent}>
              {/* Top editorial brand bar + concise Showroom 3S headline */}
              <View>
                <View style={styles.welcomeTopBar}>
                  <View style={styles.welcomeBrandRow}>
                    <Image
                      source={EMBLEM_DARK}
                      style={styles.welcomeBrandEmblem}
                      contentFit="contain"
                      accessible={false}
                    />
                    <Text style={styles.welcomeBrandWord} maxFontSizeMultiplier={1.15}>
                      Mekong<Text style={styles.welcomeBrandAccent}>Auto</Text>
                    </Text>
                  </View>
                  <Text style={styles.welcomeInternalTag} maxFontSizeMultiplier={1.15}>
                    Nội bộ
                  </Text>
                </View>

                <View style={styles.welcomeHeadlineBlock}>
                  <Text
                    accessibilityRole="header"
                    style={[styles.welcomeHeadline, compact && styles.welcomeHeadlineCompact]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    Vận hành chuẩn{'\n'}
                    <Text style={styles.welcomeHeadlineAccent}>Showroom 3S</Text>
                  </Text>
                </View>
              </View>

              {/* Single Liquid Glass "Trượt để bắt đầu" interactive slider (no watermark, no duplicate line) */}
              <Animated.View style={welcomeCtaStyle}>
                <WelcomeSlideToStart
                  useNativeGlass={useWelcomeNativeGlass}
                  reduceTransparency={reduceTransparency}
                  reducedMotion={reducedMotion}
                  onComplete={() => setStep('login')}
                />
              </Animated.View>
            </View>
          </SafeAreaView>
        </View>
      </View>
    );
  }

  const activeLoginTheme = loginRole ? ROLE_THEMES[loginRole.role] : undefined;

  return (
    <View style={styles.loginContainer}>
      <StatusBar barStyle={authOverlayPhase || activeLoginTheme ? 'dark-content' : 'light-content'} />
      <View
        style={[
          styles.loginTopMeshWrap,
          activeLoginTheme && { backgroundColor: activeLoginTheme.bgMid },
        ]}
      >
        {/* Default Peacock Silk backdrop ("màu tổng" khi chưa chọn vai trò) */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 400 280" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="loginBase" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#062227" />
                <Stop offset="52%" stopColor="#005F69" />
                <Stop offset="100%" stopColor="#288390" />
              </LinearGradient>
              <RadialGradient id="loginOrbR" cx="88%" cy="88%" rx="62%" ry="68%">
                <Stop offset="0%" stopColor="#8FD4DF" stopOpacity="0.58" />
                <Stop offset="55%" stopColor="#53A4B3" stopOpacity="0.22" />
                <Stop offset="100%" stopColor="#005F69" stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="loginOrbL" cx="12%" cy="18%" rx="54%" ry="56%">
                <Stop offset="0%" stopColor="#051B1F" stopOpacity="0.65" />
                <Stop offset="100%" stopColor="#051B1F" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="280" fill="url(#loginBase)" />
            <Rect x="0" y="0" width="400" height="280" fill="url(#loginOrbR)" />
            <Rect x="0" y="0" width="400" height="280" fill="url(#loginOrbL)" />
          </Svg>
        </View>

        {/* Crossfading role backdrop synced 1:1 with inside dashboard AutomotiveBackdrop */}
        {activeLoginTheme && (
          <Animated.View
            key={activeLoginTheme.key}
            entering={reducedMotion ? undefined : FadeIn.duration(260)}
            exiting={reducedMotion ? undefined : FadeOut.duration(180)}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Svg width="100%" height="100%" viewBox="0 0 400 280" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id={`loginRoleBase-${activeLoginTheme.key}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor={activeLoginTheme.bgTop} />
                  <Stop offset="52%" stopColor={activeLoginTheme.bgMid} />
                  <Stop offset="100%" stopColor={activeLoginTheme.bgBottom} />
                </LinearGradient>
                <RadialGradient id={`loginRoleOrbR-${activeLoginTheme.key}`} cx="88%" cy="88%" rx="62%" ry="68%">
                  <Stop offset="0%" stopColor={activeLoginTheme.glowTop} stopOpacity="0.58" />
                  <Stop offset="55%" stopColor={activeLoginTheme.glowMid} stopOpacity="0.24" />
                  <Stop offset="100%" stopColor={activeLoginTheme.bgBottom} stopOpacity="0" />
                </RadialGradient>
                <RadialGradient id={`loginRoleOrbL-${activeLoginTheme.key}`} cx="12%" cy="18%" rx="54%" ry="56%">
                  <Stop offset="0%" stopColor={activeLoginTheme.glowBot} stopOpacity="0.48" />
                  <Stop offset="100%" stopColor={activeLoginTheme.bgTop} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="400" height="280" fill={`url(#loginRoleBase-${activeLoginTheme.key})`} />
              <Rect x="0" y="0" width="400" height="280" fill={`url(#loginRoleOrbR-${activeLoginTheme.key})`} />
              <Rect x="0" y="0" width="400" height="280" fill={`url(#loginRoleOrbL-${activeLoginTheme.key})`} />
            </Svg>
          </Animated.View>
        )}

        {/* Hiệu ứng Quét đèn (Showroom Light Sweep) — đồng bộ Màu tổng & 3 tông vai trò */}
        <LoginHeaderLightSweep
          reducedMotion={reducedMotion}
          isLightTheme={Boolean(activeLoginTheme)}
          tintColor={activeLoginTheme ? activeLoginTheme.glowTop : '#8FD4DF'}
        />

        <SafeAreaView
          edges={['top', 'left', 'right']}
          style={[
            styles.loginTopSafe,
            compact
              ? styles.loginTopSafeCompact
              : { paddingBottom: Math.max(60, Math.round(height * 0.072)) },
          ]}
        >
          <View style={styles.loginTopBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại màn chào"
              hitSlop={HIT_SLOP}
              style={({ pressed }) => [
                styles.backCircleBtn,
                activeLoginTheme && {
                  backgroundColor: 'rgba(255, 255, 255, 0.72)',
                  borderColor: activeLoginTheme.border,
                },
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => {
                Keyboard.dismiss();
                hapticSelection();
                setShowIntro(false);
                setStep('welcome');
              }}
            >
              <Ionicons
                name="arrow-back"
                size={20}
                color={activeLoginTheme ? activeLoginTheme.ink : COLORS.white}
                accessible={false}
              />
            </Pressable>
            <View style={styles.loginHeaderSpacer} />
          </View>
          <View
            style={[
              styles.loginBrandCenter,
              compact
                ? styles.loginBrandCenterCompact
                : { marginTop: Math.max(18, Math.round(height * 0.025)) },
            ]}
          >
            <AuraLoginBrandReveal
              reducedMotion={reducedMotion}
              compact={compact}
              theme={activeLoginTheme}
            />
          </View>
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View
          style={[
            styles.loginSheet,
            activeLoginTheme && { borderTopWidth: 1, borderTopColor: activeLoginTheme.border },
            sheetAnimatedStyle,
          ]}
        >
          <ScrollView
            contentContainerStyle={[
              styles.loginSheetScroll,
              { paddingBottom: Math.max(insets.bottom + 4, 16) },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text
              accessibilityRole="header"
              style={styles.sheetHeading}
              maxFontSizeMultiplier={MOTION.maxFontScale}
            >
              Chào mừng trở lại
            </Text>
            <Text style={styles.sheetSub}>
              Đăng nhập tài khoản nhân viên.
            </Text>

            <Animated.View style={[styles.formBlock, formShakeStyle]}>
              <View
                style={[
                  styles.inputShell,
                  focusedField === 'username' && [
                    styles.inputShellFocused,
                    activeLoginTheme && { borderColor: activeLoginTheme.primary },
                  ],
                  Boolean(fieldErrors.username) && styles.inputShellError,
                ]}
              >
                <Ionicons
                  accessible={false}
                  name="person-outline"
                  size={19}
                  color={
                    fieldErrors.username
                      ? COLORS.error
                      : focusedField === 'username'
                      ? (activeLoginTheme?.primary ?? COLORS.peacock)
                      : COLORS.muted
                  }
                />
                <TextInput
                  style={styles.sheetInput}
                  accessibilityLabel="Tài khoản nhân viên"
                  autoComplete="username"
                  placeholder="Mã nhân viên / Tài khoản"
                  autoCorrect={false}
                  autoCapitalize="none"
                  onFocus={() => setFocusedField('username')}
                  onBlur={() => setFocusedField(null)}
                  placeholderTextColor={COLORS.placeholder}
                  value={username}
                  onChangeText={(value) => {
                    setUsername(value);
                    if (fieldErrors.username) setFieldErrors((prev) => ({ ...prev, username: undefined }));
                  }}
                />
              </View>
              {!!fieldErrors.username && (
                <Text style={styles.fieldErrorText} accessibilityLiveRegion="polite">
                  {fieldErrors.username}
                </Text>
              )}

              <View
                style={[
                  styles.inputShell,
                  focusedField === 'password' && [
                    styles.inputShellFocused,
                    activeLoginTheme && { borderColor: activeLoginTheme.primary },
                  ],
                  Boolean(fieldErrors.password) && styles.inputShellError,
                ]}
              >
                <Ionicons
                  accessible={false}
                  name="lock-closed-outline"
                  size={19}
                  color={
                    fieldErrors.password
                      ? COLORS.error
                      : focusedField === 'password'
                      ? (activeLoginTheme?.primary ?? COLORS.peacock)
                      : COLORS.muted
                  }
                />
                <TextInput
                  style={styles.sheetInput}
                  accessibilityLabel="Mật khẩu"
                  autoComplete="password"
                  placeholder="Mật khẩu"
                  autoCorrect={false}
                  autoCapitalize="none"
                  spellCheck={false}
                  secureTextEntry={!showPassword}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  placeholderTextColor={COLORS.placeholder}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  onSubmitEditing={handleLogin}
                  returnKeyType="go"
                />
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  hitSlop={HIT_SLOP}
                  style={styles.eyeBtn}
                  onPress={() => setShowPassword((prev) => !prev)}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={COLORS.muted}
                  />
                </TouchableOpacity>
              </View>
              {!!fieldErrors.password && (
                <Text style={styles.fieldErrorText} accessibilityLiveRegion="polite">
                  {fieldErrors.password}
                </Text>
              )}

              <View style={styles.forgotRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.forgotBtn}
                  onPress={() =>
                    showModal({
                      type: 'confirm',
                      title: 'Khôi phục mật khẩu nhân viên',
                      message:
                        'Mật khẩu tài khoản nội bộ được đặt lại trực tiếp bởi Quản trị hệ thống.',
                      actions: [{ label: 'Đã hiểu', variant: 'primary' }],
                    })
                  }
                >
                  <Text style={[styles.forgotText, activeLoginTheme && { color: activeLoginTheme.primary }]}>Quên mật khẩu?</Text>
                </TouchableOpacity>
              </View>

              <MotionPressable
                haptic="medium"
                contentStyle={[
                  styles.signInPillBtn,
                  loginRole && {
                    backgroundColor: ROLE_THEMES[loginRole.role].primary,
                    boxShadow: `0 10px 22px ${ROLE_THEMES[loginRole.role].dividerAlpha}, 0 2px 6px rgba(11, 42, 47, 0.10)`,
                  },
                ]}
                disabled={signingIn}
                accessibilityRole="button"
                accessibilityLabel={signingIn ? 'Đang xác thực' : 'Đăng nhập'}
                accessibilityState={{ disabled: signingIn, busy: signingIn }}
                onPress={handleLogin}
              >
                <ButtonGlossSweep tone="onDark" reducedMotion={reducedMotion} />
                <Text style={styles.signInPillText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                  {signingIn ? 'Đang xác thực…' : 'Đăng nhập'}
                </Text>
              </MotionPressable>

              {visibleBiometric && (
                <View style={styles.biometricWrap}>
                  <MotionPressable
                    haptic="medium"
                    disabled={signingIn}
                    accessibilityRole="button"
                    accessibilityLabel={`Mở khóa bằng ${visibleBiometric.label} cho tài khoản ${visibleBiometric.username}, vai trò ${roleDisplayNameVi(visibleBiometric.role)}`}
                    contentStyle={[
                      styles.biometricBtn,
                      {
                        backgroundColor: ROLE_THEMES[visibleBiometric.role].soft,
                        borderColor: ROLE_THEMES[visibleBiometric.role].accent,
                      },
                    ]}
                    onPress={() => void handleBiometricUnlock()}
                  >
                    <View
                      style={[
                        styles.biometricIconWrap,
                        { backgroundColor: COLORS.white, borderColor: ROLE_THEMES[visibleBiometric.role].border },
                      ]}
                    >
                      <Ionicons
                        name={visibleBiometric.icon}
                        size={20}
                        color={ROLE_THEMES[visibleBiometric.role].primaryDark}
                        accessible={false}
                      />
                    </View>
                    <View style={styles.biometricCopy}>
                      <Text
                        style={[
                          styles.biometricTitle,
                          { color: ROLE_THEMES[visibleBiometric.role].primaryDark },
                        ]}
                        numberOfLines={1}
                      >
                        Mở khóa bằng {visibleBiometric.label}
                      </Text>
                      <Text
                        style={[
                          styles.biometricMeta,
                          { color: ROLE_THEMES[visibleBiometric.role].muted },
                        ]}
                        numberOfLines={1}
                      >
                        {visibleBiometric.username} · {roleDisplayNameVi(visibleBiometric.role)}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={ROLE_THEMES[visibleBiometric.role].primaryDark}
                      accessible={false}
                    />
                  </MotionPressable>
                  <TouchableOpacity
                    style={styles.biometricDisableBtn}
                    disabled={signingIn}
                    accessibilityRole="button"
                    onPress={handleDisableBiometric}
                  >
                    <Text style={styles.biometricDisableText}>
                      Tắt {visibleBiometric.label} / Đổi tài khoản
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {otherRoleBiometric && (
                <TouchableOpacity
                  style={[
                    styles.biometricOtherRoleBtn,
                    {
                      backgroundColor: ROLE_THEMES[otherRoleBiometric.role].soft,
                      borderColor: ROLE_THEMES[otherRoleBiometric.role].border,
                    },
                  ]}
                  disabled={signingIn}
                  accessibilityRole="button"
                  accessibilityLabel={`Chuyển sang ${roleDisplayNameVi(otherRoleBiometric.role)} để mở khóa bằng ${otherRoleBiometric.label}`}
                  onPress={() => {
                    hapticSelection();
                    setSelectedRole(otherRoleBiometric.role);
                    void handleBiometricUnlock(otherRoleBiometric);
                  }}
                >
                  <Ionicons
                    name={otherRoleBiometric.icon}
                    size={18}
                    color={ROLE_THEMES[otherRoleBiometric.role].primaryDark}
                    accessible={false}
                  />
                  <Text
                    style={[
                      styles.biometricOtherRoleText,
                      { color: ROLE_THEMES[otherRoleBiometric.role].primaryDark },
                    ]}
                  >
                    {otherRoleBiometric.label} đang gắn với {otherRoleBiometric.username} ({roleDisplayNameVi(otherRoleBiometric.role)}) · Chạm để mở khóa
                  </Text>
                </TouchableOpacity>
              )}
            </Animated.View>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>Chọn vai trò đăng nhập</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* 3 Role Selection Tray — recessed Warm Porcelain + spring-gliding Liquid Glass lens */}
            <LiquidGlassRoleTray
              selectedRole={loginRole?.role}
              disabled={signingIn}
              reducedMotion={reducedMotion}
              reduceTransparency={reduceTransparency}
              onSelectRole={(item) => {
                setFieldErrors({});
                setSelectedRole(item.role);
                setUsername(item.mode === 'identity' ? '' : item.user);
                setPassword(item.mode === 'demo' ? '123' : '');
              }}
            />

            <View style={styles.signUpRow}>
              <Text style={styles.signUpHint}>Chưa được cấp quyền nhân sự? </Text>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.contactBtn}
                onPress={() =>
                  showModal({
                    type: 'confirm',
                    title: 'Đăng ký tài khoản nhân sự 3S',
                    message:
                      'Tài khoản nhân viên được cấp phát tập trung bởi bộ phận Nhân sự.',
                    actions: [{ label: 'Đóng', variant: 'primary' }],
                  })
                }
              >
                <Text style={[styles.signUpLink, activeLoginTheme && { color: activeLoginTheme.primary }]}>Liên hệ Quản trị</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>

      {authOverlayPhase && (
        <SigningInOverlay phase={authOverlayPhase} reducedMotion={reducedMotion} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  container: { flex: 1, backgroundColor: AUTOMOTIVE.authBackground },
  loginContainer: { flex: 1, backgroundColor: COLORS.bg },
  welcomeFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  welcomeContent: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 22,
    justifyContent: 'space-between',
  },
  welcomeTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  welcomeBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  welcomeBrandEmblem: {
    width: 30,
    height: 21,
  },
  welcomeBrandWord: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    letterSpacing: -0.4,
    color: COLORS.white,
    textShadowColor: 'rgba(3, 25, 29, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  welcomeBrandAccent: {
    color: '#7DE5DC',
  },
  welcomeInternalTag: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    letterSpacing: 0.3,
    color: 'rgba(242, 253, 252, 0.78)',
  },
  welcomeHeadlineBlock: {
    marginTop: 22,
  },
  welcomeHeadline: {
    fontFamily: FONTS.extraBold,
    fontSize: 33,
    lineHeight: 40,
    letterSpacing: -0.5,
    color: COLORS.white,
    textShadowColor: 'rgba(3, 25, 29, 0.48)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  welcomeHeadlineCompact: {
    fontSize: 28,
    lineHeight: 33,
  },
  welcomeHeadlineAccent: {
    color: '#6EE7DE',
  },
  loginSweepBeam: {
    position: 'absolute',
    top: -48,
    bottom: -48,
    left: 0,
    width: 116,
  },
  btnGlossTrack: {
    position: 'absolute',
    top: -16,
    bottom: -16,
    width: 68,
  },
  btnGlossOnDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  btnGlossOnLight: {
    backgroundColor: 'rgba(0, 95, 105, 0.10)',
  },
  slideTrack: {
    position: 'relative',
    height: 60,
    borderRadius: 30,
    borderCurve: 'continuous',
    padding: SLIDE_TRACK_PAD,
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    boxShadow: '0 14px 30px rgba(4, 34, 40, 0.34), inset 0 1px 1px rgba(255, 255, 255, 0.48)',
  },
  slideTrackOptical: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  slideTrackSolid: {
    backgroundColor: COLORS.peacockDark,
    borderColor: 'rgba(255, 255, 255, 0.52)',
  },
  slideTrackGlass: {
    ...StyleSheet.absoluteFill,
    borderRadius: 30,
    borderCurve: 'continuous',
  },
  slideWakeClip: {
    position: 'absolute',
    left: SLIDE_TRACK_PAD,
    top: SLIDE_TRACK_PAD,
    height: SLIDE_KNOB_SIZE,
    borderRadius: SLIDE_KNOB_SIZE / 2,
    overflow: 'hidden',
  },
  slideWakeTrail: {
    height: SLIDE_KNOB_SIZE,
    borderRadius: SLIDE_KNOB_SIZE / 2,
    backgroundColor: 'rgba(72, 201, 192, 0.28)',
  },
  slideLabelWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 58,
    paddingRight: 48,
  },
  slidePromptText: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
    letterSpacing: -0.1,
    color: '#F2FDFC',
  },
  slideChevronRow: {
    position: 'absolute',
    right: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  slideKnob: {
    width: SLIDE_KNOB_SIZE,
    height: SLIDE_KNOB_SIZE,
    borderRadius: SLIDE_KNOB_SIZE / 2,
    boxShadow: '0 6px 18px rgba(72, 201, 192, 0.46), 0 2px 6px rgba(4, 34, 40, 0.28)',
  },
  slideKnobFill: {
    width: '100%',
    height: '100%',
    borderRadius: SLIDE_KNOB_SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(204, 249, 244, 0.60)',
  },

  // --- Bản 1 — Peacock Silk Login Header (Deep Peacock #062227 -> #005F69 -> Sea-Glass mist) ---
  loginTopMeshWrap: {
    position: 'relative',
    backgroundColor: '#062227',
    overflow: 'hidden',
  },
  loginTopSafe: {
    paddingBottom: 60,
  },
  loginTopSafeCompact: {
    paddingBottom: 42,
  },
  loginTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  backCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.30)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginHeaderSpacer: { width: 44 },
  loginBrandCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 4,
  },
  loginBrandCenterCompact: {
    marginTop: 10,
    marginBottom: 2,
  },
  auraBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraEmblemImg: {
    width: 56,
    height: 39,
  },
  auraEmblemImgCompact: {
    width: 48,
    height: 34,
  },
  auraWordClip: {
    overflow: 'hidden',
    justifyContent: 'center',
  },
  auraWordInner: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  auraWordWhite: {
    fontFamily: FONTS.extraBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: COLORS.white,
  },
  auraWordSeaGlass: {
    fontFamily: FONTS.extraBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: '#9BD9E3',
  },
  auraWordCompact: {
    fontSize: 26,
    lineHeight: 32,
  },
  loginSheet: {
    flex: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    marginTop: -24,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    ...SHADOWS.modal,
  },
  loginSheetScroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 16,
  },
  sheetHeading: {
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.4,
    color: COLORS.ink,
  },
  sheetSub: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 18,
  },
  formBlock: { gap: 12 },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: COLORS.mist,
    borderWidth: 1.5,
    borderColor: COLORS.line,
  },
  inputShellFocused: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.peacock,
  },
  inputShellError: {
    backgroundColor: COLORS.errorSoft,
    borderColor: COLORS.error,
  },
  sheetInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.semibold,
    fontSize: 15,
    color: COLORS.ink,
    paddingVertical: 10,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldErrorText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.error,
    marginTop: -4,
    marginLeft: 4,
  },
  forgotRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: -6,
    marginBottom: -4,
  },
  forgotBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  forgotText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.brand600,
  },
  signInPillBtn: {
    minHeight: 54,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    overflow: 'hidden',
    boxShadow: '0 10px 22px rgba(0, 95, 105, 0.24), 0 2px 6px rgba(11, 42, 47, 0.10)',
  },
  signInPillText: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    color: COLORS.white,
    letterSpacing: -0.2,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.line,
  },
  dividerText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.muted,
  },
  roleTray: {
    position: 'relative',
    padding: ROLE_TRAY_PADDING,
    gap: ROLE_ROW_GAP,
    borderRadius: 26,
    borderCurve: 'continuous',
    backgroundColor: COLORS.mist2,
    borderWidth: 1,
    borderColor: 'rgba(11, 42, 47, 0.08)',
    boxShadow:
      'inset 0 2px 5px rgba(11, 42, 47, 0.05), inset 0 -1px 0 rgba(255, 255, 255, 0.85)',
  },
  roleTrayDivider: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(11, 42, 47, 0.09)',
  },
  roleTrayDividerHidden: {
    opacity: 0,
  },
  roleLensAnchor: {
    position: 'absolute',
    top: ROLE_TRAY_PADDING,
    left: ROLE_TRAY_PADDING,
    right: ROLE_TRAY_PADDING,
    height: ROLE_ROW_HEIGHT,
    borderRadius: 21,
    borderCurve: 'continuous',
    zIndex: 1,
  },
  roleLensElevation: {
    boxShadow: '0 8px 20px rgba(11, 42, 47, 0.12), 0 2px 5px rgba(11, 42, 47, 0.06)',
  },
  roleLensTintUnderlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 21,
    borderCurve: 'continuous',
    opacity: 0.84,
  },
  roleLensNativeGlass: {
    ...StyleSheet.absoluteFill,
    borderRadius: 21,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.82)',
  },
  roleLensOpticalBody: {
    ...StyleSheet.absoluteFill,
    borderRadius: 21,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.56)',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    overflow: 'hidden',
    boxShadow:
      'inset 0 1.5px 1.5px rgba(255, 255, 255, 1), inset 0 -1.5px 2px rgba(11, 42, 47, 0.08), inset 0 0 0 1px rgba(11, 42, 47, 0.08)',
  },
  roleLensSolidFallback: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.peacock,
  },
  roleRowDisabled: {
    opacity: 0.55,
  },
  roleTrayRow: {
    height: ROLE_ROW_HEIGHT,
    borderRadius: 21,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
  },
  roleTrayRowPressed: {
    backgroundColor: 'rgba(28, 32, 34, 0.04)',
  },
  roleGlassSheen: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    width: 76,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
  },
  roleIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(82, 108, 112, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconWrapGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(119, 178, 189, 0.35)',
    boxShadow: '0 2px 6px rgba(11, 42, 47, 0.09), inset 0 1px 1px rgba(255, 255, 255, 1)',
  },
  roleRowLabel: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.muted,
  },
  roleRowLabelGlass: {
    fontFamily: FONTS.extraBold,
    color: COLORS.peacockDark,
  },
  roleCheckActiveBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 6px rgba(0, 95, 105, 0.28)',
  },
  signUpRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 'auto',
    paddingTop: 14,
  },
  signUpHint: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.muted,
  },
  contactBtn: {
    minHeight: 44,
    justifyContent: 'center',
  },
  signUpLink: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.brand600,
  },
  biometricWrap: {
    marginTop: 12,
    gap: 4,
  },
  biometricBtn: {
    minHeight: 58,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  biometricIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  biometricCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  biometricTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
  },
  biometricMeta: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  biometricDisableBtn: {
    minHeight: 44,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  biometricDisableText: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    color: COLORS.muted,
  },
  biometricOtherRoleBtn: {
    marginTop: 12,
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  biometricOtherRoleText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 18,
  },

  // --- Full-screen Signing-In Interstitial (Bright Porcelain Sea-Glass bridge into Dashboard) ---
  signingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    zIndex: 50,
  },
  signingCenter: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signingOrbit: {
    position: 'absolute',
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  signingSparkleTop: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.peacock,
  },
  signingSparkleBottom: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.seaGlass,
  },
  signingEmblem: {
    width: 64,
    height: 52,
  },
  signingLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 15,
    color: COLORS.ink,
    letterSpacing: 0.2,
  },
});
