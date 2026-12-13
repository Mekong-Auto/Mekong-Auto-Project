// src/app/index.tsx
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AUTOMOTIVE, COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SHADOWS } from '../theme/tokens';
import { BrandIntro } from '../components/BrandIntro';
import { MekongBrand } from '../components/StaffShell';
import { MotionPressable } from '../components/MotionPrimitives';
import { useLuxuryModal } from '../components/LuxuryModal';
import { USE_WORKSHOP_INTAKE_API, workshopIntakeService } from '../services/workshopIntakeService';
import { USE_WORKSHOP_TECH_API, workshopTechnicianService } from '../services/workshopTechnicianService';
import { identitySession, USE_IDENTITY_WORKSHOP, USE_MOCK_API, type MobileStaffRole } from '../services/axiosClient';
import { hapticError, hapticMedium, hapticSelection, hapticSuccess } from '../utils/haptics';

const SHOWROOM_MODELS = [
  {
    id: 'hilux',
    label: 'Hilux',
    caption: 'HILUX ADVENTURE 4x4 · SHOWROOM 3S',
    image: require('../../assets/images/catalog/cutout-hiluxadv-3u5.webp'),
  },
  {
    id: 'cross',
    label: 'Corolla Cross',
    caption: 'COROLLA CROSS 1.8 HEV · SHOWROOM 3S',
    image: require('../../assets/images/catalog/cutout-cross2026-218.webp'),
  },
  {
    id: 'camry',
    label: 'Camry HEV',
    caption: 'CAMRY 2.5 HEV · SHOWROOM 3S',
    image: require('../../assets/images/catalog/cutout-camry2026-089.webp'),
  },
] as const;

const SHOWROOM_HORIZON_BLUR = require('../../assets/images/brand/showroom-horizon-blur.webp');
const EMBLEM_DARK = require('../../assets/images/brand/emblem-dark.webp');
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
  return staffRoles.find(
    ({ user, role }) =>
      user === username ||
      (role === 'SERVICE_ADVISOR' && username === 'service.advisor') ||
      (role === 'TECHNICIAN' && ['tech', 'tech.staff01', 'tech.staff02'].includes(username)),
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
    if (reducedMotion) return;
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
            <GlassView
              isInteractive
              colorScheme="light"
              glassEffectStyle={{ style: 'regular', animate: !reducedMotion, animationDuration: 0.24 }}
              tintColor="rgba(255, 255, 255, 0.38)"
              style={styles.roleLensNativeGlass}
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
              reduceTransparency && styles.roleLensSolidFallback,
            ]}
          >
            {!reduceTransparency && (
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <Svg width="100%" height="100%" viewBox="0 0 320 52" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id="lgTrayBody" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <Stop offset="26%" stopColor="#FFFFFF" stopOpacity="0.62" />
                      <Stop offset="58%" stopColor="#FFFFFF" stopOpacity="0.34" />
                      <Stop offset="84%" stopColor="#FFFFFF" stopOpacity="0.56" />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.94" />
                    </LinearGradient>
                    <LinearGradient id="lgTrayMeniscus" x1="0%" y1="0%" x2="0%" y2="100%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <Stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.28" />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </LinearGradient>
                    <RadialGradient id="lgTrayCausticL" cx="15%" cy="10%" rx="38%" ry="70%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.22" />
                      <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </RadialGradient>
                    <RadialGradient id="lgTrayCausticR" cx="86%" cy="92%" rx="38%" ry="68%">
                      <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                      <Stop offset="60%" stopColor="#F5F5F7" stopOpacity="0.24" />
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
            <View style={[styles.roleIconWrap, isSelected && styles.roleIconWrapGlass]}>
              <Ionicons
                name={item.icon}
                size={18}
                color={isSelected ? COLORS.ink : COLORS.muted}
                accessible={false}
              />
            </View>
            <Text
              style={[styles.roleRowLabel, isSelected && styles.roleRowLabelGlass]}
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
            >
              {item.fullLabel}
            </Text>
            {isSelected ? (
              <View style={styles.roleCheckActiveBadge}>
                <Ionicons name="checkmark" size={14} color={COLORS.white} accessible={false} />
              </View>
            ) : (
              <Ionicons
                name="chevron-forward"
                size={16}
                color="#9C9A94"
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
function AuraLoginBrandReveal({ reducedMotion }: { reducedMotion: boolean }) {
  const emblemOp = useSharedValue(reducedMotion ? 1 : 0);
  const emblemScale = useSharedValue(reducedMotion ? 1 : 0.86);
  const wordWidth = useSharedValue(reducedMotion ? 168 : 0);
  const wordGap = useSharedValue(reducedMotion ? 10 : 0);
  const wordX = useSharedValue(reducedMotion ? 0 : -18);
  const wordOp = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      emblemOp.set(1);
      emblemScale.set(1);
      wordWidth.set(168);
      wordGap.set(10);
      wordX.set(0);
      wordOp.set(1);
      return;
    }
    emblemOp.set(withTiming(1, { duration: 280, easing: EASE_OUT }));
    emblemScale.set(withSpring(1, { duration: 420, dampingRatio: 0.82 }));
    wordWidth.set(withDelay(240, withTiming(168, { duration: 540, easing: EASE_OUT })));
    wordGap.set(withDelay(240, withTiming(10, { duration: 460, easing: EASE_OUT })));
    wordX.set(withDelay(260, withTiming(0, { duration: 520, easing: EASE_OUT })));
    wordOp.set(withDelay(280, withTiming(1, { duration: 420, easing: EASE_OUT })));
  }, [emblemOp, emblemScale, reducedMotion, wordGap, wordOp, wordWidth, wordX]);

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
          source={EMBLEM_DARK}
          style={styles.auraEmblemImg}
          contentFit="contain"
          accessible={false}
        />
      </Animated.View>
      <Animated.View style={[styles.auraWordClip, wordClipStyle]}>
        <Animated.View style={[styles.auraWordInner, wordTextStyle]}>
          <Text style={styles.auraWordWhite} numberOfLines={1} maxFontSizeMultiplier={1.15}>
            Mekong
          </Text>
          <Text style={styles.auraWordCobalt} numberOfLines={1} maxFontSizeMultiplier={1.15}>
            Auto
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * Real Automotive Showroom Depth Stage (Hilux / Corolla Cross / Camry HEV).
 * Strictly limited to 2 background depth layers behind the sharp foreground vehicle:
 *   1. Distant 24px Gaussian-blurred architectural horizon backdrop (opacity 0.22) with delayed parallax.
 *   2. Soft same-tone monochrome radial glow centered behind the car (diameter <= 50% viewport width, ~8% brighter than #0A0B0E).
 */
function ShowroomTurntableStage({ reducedMotion }: { reducedMotion: boolean }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = SHOWROOM_MODELS[activeIdx];

  const carX = useSharedValue(reducedMotion ? 0 : 34);
  const carOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const breathScale = useSharedValue(1);
  const depthOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const horizonParallaxX = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      depthOpacity.set(1);
      return;
    }
    depthOpacity.set(withDelay(120, withTiming(1, { duration: 520, easing: EASE_OUT })));
    breathScale.set(
      withRepeat(
        withSequence(
          withTiming(1.02, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
  }, [breathScale, depthOpacity, reducedMotion]);

  useEffect(() => {
    const targetHorizonX = (1 - activeIdx) * 14; // +14px (Hilux), 0px (Cross), -14px (Camry)
    if (reducedMotion) {
      carX.set(0);
      carOpacity.set(1);
      horizonParallaxX.set(targetHorizonX);
      return;
    }
    carX.set(34);
    carOpacity.set(0);
    carX.set(withSpring(0, { duration: 540, dampingRatio: 0.85 }));
    carOpacity.set(withTiming(1, { duration: 400, easing: EASE_OUT }));

    // Distant blurred horizon shifts subtly and ~1 beat slower than the vehicle for true depth parallax
    horizonParallaxX.set(
      withDelay(
        120,
        withTiming(targetHorizonX, {
          duration: 960,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        }),
      ),
    );
  }, [activeIdx, carOpacity, carX, horizonParallaxX, reducedMotion]);

  const carStyle = useAnimatedStyle(() => ({
    opacity: carOpacity.get(),
    transform: [{ translateX: carX.get() }, { scale: breathScale.get() }],
  }));

  const horizonStyle = useAnimatedStyle(() => ({
    opacity: depthOpacity.get() * 0.22,
    transform: [{ translateX: horizonParallaxX.get() }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: depthOpacity.get(),
  }));

  return (
    <View style={styles.turntableSection}>
      <View style={styles.turntableVisual}>
        {/* Layer 1: Distant heavily blurred (24px Gaussian) minimal horizon silhouette (opacity 22%) with slow parallax */}
        <Animated.View style={[styles.horizonLayerWrap, horizonStyle]} pointerEvents="none">
          <Image
            source={SHOWROOM_HORIZON_BLUR}
            style={styles.horizonLayerImg}
            contentFit="cover"
            accessible={false}
          />
        </Animated.View>

        {/* Layer 2: Same-tone soft radial glow (<= 50% width, ~8% brighter) + sleek showroom turntable rings */}
        <Animated.View style={[StyleSheet.absoluteFill, glowStyle]} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 360 240" preserveAspectRatio="xMidYMid meet">
            <Defs>
              <RadialGradient id="sameToneHalo" cx="50%" cy="46%" rx="24%" ry="36%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.09" />
                <Stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.035" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="floorPool" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.11" />
                <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.03" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </RadialGradient>
              <LinearGradient id="arcStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.02" />
                <Stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.34" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="360" height="240" fill="url(#sameToneHalo)" />
            <Ellipse cx="180" cy="196" rx="160" ry="28" fill="url(#floorPool)" />
            <Ellipse
              cx="180"
              cy="196"
              rx="162"
              ry="28"
              fill="none"
              stroke="url(#arcStroke)"
              strokeWidth="1.2"
            />
            <Ellipse
              cx="180"
              cy="196"
              rx="126"
              ry="17"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          </Svg>
        </Animated.View>

        {/* Foreground: Crisp sharp studio vehicle photograph */}
        <Animated.View style={[styles.turntableCarWrap, carStyle]}>
          <Image
            source={current.image}
            style={styles.turntableCarImg}
            contentFit="contain"
            accessibilityLabel={current.caption}
            accessible
          />
        </Animated.View>
      </View>

      <Text style={styles.turntableCaption} maxFontSizeMultiplier={1.15}>
        {current.caption}
      </Text>

      {/* Interactive model switcher */}
      <View style={styles.modelPillRow} accessibilityRole="tablist">
        {SHOWROOM_MODELS.map((model, idx) => {
          const selected = idx === activeIdx;
          return (
            <Pressable
              key={model.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                hapticSelection();
                setActiveIdx(idx);
              }}
              style={[styles.modelPill, selected && styles.modelPillActive]}
            >
              <Text
                style={[styles.modelPillText, selected && styles.modelPillTextActive]}
                maxFontSizeMultiplier={1.15}
              >
                {model.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Full-screen "Đang đăng nhập…" -> "Chào mừng trở lại" orbital emblem interstitial (video_2.mp4).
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
    if (reducedMotion) return;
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
  }, [pulse, reducedMotion, spin]);

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.get()}deg` }],
  }));

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.get() }],
  }));

  return (
    <View style={styles.signingOverlay} accessibilityLiveRegion="polite">
      <View style={styles.signingCenter}>
        <Animated.View style={[styles.signingOrbit, orbitStyle]} pointerEvents="none">
          <View style={styles.signingSparkleTop} />
          <View style={styles.signingSparkleBottom} />
        </Animated.View>
        <Animated.View style={emblemStyle}>
          <Image source={EMBLEM_DARK} style={styles.signingEmblem} contentFit="contain" accessible={false} />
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

  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 720;

  // UI-thread Reanimated values for staggered Welcome choreography, rising Login sheet & error shake
  const welcomeBrandOp = useSharedValue(reducedMotion ? 1 : 0);
  const welcomeTitleY = useSharedValue(reducedMotion ? 0 : 22);
  const welcomeTitleOp = useSharedValue(reducedMotion ? 1 : 0);
  const welcomeCtaY = useSharedValue(reducedMotion ? 0 : 22);
  const welcomeCtaOp = useSharedValue(reducedMotion ? 1 : 0);
  const arrowNudge = useSharedValue(0);

  const sheetY = useSharedValue(reducedMotion ? 0 : 28);
  const sheetOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const shakeX = useSharedValue(0);

  const inferredRole = roleForUsername(username.trim().toLowerCase());
  const loginRole = staffRoles.find(({ role }) => role === selectedRole) ?? inferredRole;

  useEffect(() => {
    hasVisitedAuth = true;
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (active) setReduceTransparency(Boolean(enabled));
      })
      .catch(() => {});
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
      welcomeBrandOp.set(1);
      welcomeTitleY.set(0);
      welcomeTitleOp.set(1);
      welcomeCtaY.set(0);
      welcomeCtaOp.set(1);
      arrowNudge.set(0);
      return;
    }
    welcomeBrandOp.set(0);
    welcomeTitleY.set(22);
    welcomeTitleOp.set(0);
    welcomeCtaY.set(22);
    welcomeCtaOp.set(0);

    welcomeBrandOp.set(withTiming(1, { duration: 420, easing: EASE_OUT }));
    welcomeTitleOp.set(withDelay(80, withTiming(1, { duration: 460, easing: EASE_OUT })));
    welcomeTitleY.set(withDelay(80, withTiming(0, { duration: 520, easing: EASE_OUT })));
    welcomeCtaOp.set(withDelay(260, withTiming(1, { duration: 460, easing: EASE_OUT })));
    welcomeCtaY.set(withDelay(260, withTiming(0, { duration: 520, easing: EASE_OUT })));
    arrowNudge.set(
      withDelay(
        800,
        withRepeat(
          withSequence(
            withTiming(4, { duration: 750, easing: Easing.inOut(Easing.sin) }),
            withTiming(0, { duration: 750, easing: Easing.inOut(Easing.sin) }),
          ),
          -1,
          false,
        ),
      ),
    );
  }, [
    arrowNudge,
    introVisible,
    reducedMotion,
    step,
    welcomeBrandOp,
    welcomeCtaOp,
    welcomeCtaY,
    welcomeTitleOp,
    welcomeTitleY,
  ]);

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

  const welcomeBrandStyle = useAnimatedStyle(() => ({
    opacity: welcomeBrandOp.get(),
  }));

  const welcomeTitleStyle = useAnimatedStyle(() => ({
    opacity: welcomeTitleOp.get(),
    transform: [{ translateY: welcomeTitleY.get() }],
  }));

  const welcomeCtaStyle = useAnimatedStyle(() => ({
    opacity: welcomeCtaOp.get(),
    transform: [{ translateY: welcomeCtaY.get() }],
  }));

  const arrowNudgeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: arrowNudge.get() }],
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
        if (destination) await completeSignIn(destination.route);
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

    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />

        <View style={styles.welcomeFrame}>
          <SafeAreaView style={styles.fill}>
            <ScrollView
              style={styles.fill}
              contentContainerStyle={styles.welcomeScroll}
              showsVerticalScrollIndicator={false}
            >
              <Animated.View style={[styles.welcomeBrand, welcomeBrandStyle]}>
                <MekongBrand width={144} variant="dark" />
              </Animated.View>

              <Animated.View style={[styles.heroContent, welcomeTitleStyle]}>
                <Text
                  accessibilityRole="header"
                  accessibilityLabel="Mekong Auto — Vận hành chuẩn 3S"
                  style={[styles.heroTitle, compact && styles.heroTitleCompact]}
                >
                  {'Mekong Auto\n'}
                  <Text style={styles.heroTitleMuted}>Vận hành chuẩn 3S</Text>
                </Text>
              </Animated.View>

              <ShowroomTurntableStage reducedMotion={reducedMotion} />

              <Animated.View style={[styles.welcomeBottom, welcomeCtaStyle]}>
                <View style={styles.getStartedRow}>
                  <MotionPressable
                    haptic="medium"
                    style={styles.getStartedMainFlex}
                    contentStyle={styles.getStartedBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Bắt đầu đăng nhập nhân viên"
                    onPress={() => {
                      hapticMedium();
                      setStep('login');
                    }}
                  >
                    <ButtonGlossSweep tone="onLight" reducedMotion={reducedMotion} />
                    <Text style={styles.getStartedText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                      Bắt đầu ngay
                    </Text>
                  </MotionPressable>

                  <MotionPressable
                    haptic="medium"
                    contentStyle={styles.getStartedCircle}
                    accessibilityRole="button"
                    accessibilityLabel="Mở màn hình đăng nhập"
                    onPress={() => {
                      hapticMedium();
                      setStep('login');
                    }}
                  >
                    <Animated.View style={arrowNudgeStyle}>
                      <Ionicons name="arrow-forward" size={20} color={COLORS.white} accessible={false} />
                    </Animated.View>
                  </MotionPressable>
                </View>
              </Animated.View>
            </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.loginTopMeshWrap}>
        {/* Eerie Graphite to Soft Champagne-Platinum Mist SVG mesh gradient (zero blue/navy tint) */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 400 280" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="loginBase" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#141416" />
                <Stop offset="54%" stopColor="#1D1D20" />
                <Stop offset="100%" stopColor="#353432" />
              </LinearGradient>
              <RadialGradient id="loginOrbL" cx="18%" cy="94%" rx="60%" ry="58%">
                <Stop offset="0%" stopColor="#F6F1EA" stopOpacity="0.22" />
                <Stop offset="60%" stopColor="#D4B083" stopOpacity="0.06" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="loginOrbR" cx="84%" cy="82%" rx="50%" ry="52%">
                <Stop offset="0%" stopColor="#F5F5F3" stopOpacity="0.18" />
                <Stop offset="100%" stopColor="#F5F5F3" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="280" fill="url(#loginBase)" />
            <Rect x="0" y="0" width="400" height="280" fill="url(#loginOrbL)" />
            <Rect x="0" y="0" width="400" height="280" fill="url(#loginOrbR)" />
          </Svg>
        </View>

        <SafeAreaView
          edges={['top', 'left', 'right']}
          style={[
            styles.loginTopSafe,
            compact
              ? styles.loginTopSafeCompact
              : { paddingBottom: Math.max(88, Math.round(height * 0.115)) },
          ]}
        >
          <View style={styles.loginTopBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại màn chào"
              hitSlop={HIT_SLOP}
              style={({ pressed }) => [styles.backCircleBtn, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Keyboard.dismiss();
                hapticSelection();
                setStep('welcome');
              }}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.white} accessible={false} />
            </Pressable>
            <View style={styles.loginHeaderSpacer} />
          </View>
          <View
            style={[
              styles.loginBrandCenter,
              compact
                ? styles.loginBrandCenterCompact
                : { marginTop: Math.max(54, Math.round(height * 0.072)) },
            ]}
          >
            <AuraLoginBrandReveal reducedMotion={reducedMotion} />
          </View>
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.loginSheet, sheetAnimatedStyle]}>
          <ScrollView
            contentContainerStyle={styles.loginSheetScroll}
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
              Đăng nhập để tiếp tục vận hành đại lý Mekong Auto 3S.
            </Text>

            <Animated.View style={[styles.formBlock, formShakeStyle]}>
              <View
                style={[
                  styles.inputShell,
                  focusedField === 'username' && styles.inputShellFocused,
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
                      ? COLORS.ink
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
                  focusedField === 'password' && styles.inputShellFocused,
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
                      ? COLORS.ink
                      : COLORS.muted
                  }
                />
                <TextInput
                  style={styles.sheetInput}
                  accessibilityLabel="Mật khẩu"
                  autoComplete="password"
                  placeholder="Mật khẩu"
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
                        'Mật khẩu tài khoản nội bộ được đặt lại trực tiếp bởi Quản trị hệ thống trên Admin Portal.',
                      actions: [{ label: 'Đã hiểu', variant: 'primary' }],
                    })
                  }
                >
                  <Text style={styles.forgotText}>Quên mật khẩu?</Text>
                </TouchableOpacity>
              </View>

              <MotionPressable
                haptic="medium"
                contentStyle={styles.signInPillBtn}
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
            </Animated.View>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>hoặc chọn nhanh vai trò</Text>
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
                      'Tài khoản nhân viên được cấp phát tập trung bởi bộ phận Quản trị Nhân sự (HR) trên cổng Web Portal.',
                    actions: [{ label: 'Đóng', variant: 'primary' }],
                  })
                }
              >
                <Text style={styles.signUpLink}>Liên hệ Quản trị</Text>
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
  welcomeFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  welcomeScroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 28,
  },
  welcomeBrand: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  heroContent: {
    marginTop: 34,
    alignItems: 'center',
  },
  heroTitle: {
    fontSize: 35,
    lineHeight: 42,
    letterSpacing: -1.2,
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
    textAlign: 'center',
  },
  heroTitleCompact: {
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.9,
  },
  heroTitleMuted: {
    color: '#A1A1AA',
  },
  turntableSection: {
    flex: 1,
    minHeight: 310,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
  },
  turntableVisual: {
    width: '100%',
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  horizonLayerWrap: {
    position: 'absolute',
    left: -52,
    right: -52,
    top: 10,
    bottom: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  horizonLayerImg: {
    width: '100%',
    height: '100%',
  },
  turntableCarWrap: {
    width: '100%',
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  turntableCarImg: {
    width: '100%',
    height: '100%',
  },
  turntableCaption: {
    marginTop: 6,
    fontFamily: FONTS.bold,
    fontSize: 12,
    letterSpacing: 1.1,
    color: '#A1A1AA',
    textAlign: 'center',
  },
  modelPillRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modelPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  modelPillActive: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.white,
  },
  modelPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: '#D4D4D8',
  },
  modelPillTextActive: {
    color: COLORS.charcoal,
  },
  welcomeBottom: {
    marginTop: 'auto',
    paddingTop: 18,
  },
  getStartedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  getStartedMainFlex: { flex: 1 },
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
    backgroundColor: 'rgba(17, 17, 19, 0.085)',
  },
  getStartedBtn: {
    minHeight: 56,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  getStartedText: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    color: COLORS.charcoal,
    letterSpacing: -0.2,
  },
  getStartedCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // --- Video 2 Login Screen (Obsidian-to-Cobalt Mesh Top + Rising White Rounded Sheet) ---
  loginTopMeshWrap: {
    position: 'relative',
    backgroundColor: AUTOMOTIVE.authBackground,
    overflow: 'hidden',
  },
  loginTopSafe: {
    paddingBottom: 68,
  },
  loginTopSafeCompact: {
    paddingBottom: 46,
  },
  loginTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  backCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginHeaderSpacer: { width: 44 },
  loginBrandCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 44,
    marginBottom: 8,
  },
  loginBrandCenterCompact: {
    marginTop: 22,
    marginBottom: 4,
  },
  auraBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraEmblemImg: {
    width: 44,
    height: 31,
  },
  auraWordClip: {
    overflow: 'hidden',
    justifyContent: 'center',
  },
  auraWordInner: {
    flexDirection: 'row',
    alignItems: 'baseline',
    width: 168,
  },
  auraWordWhite: {
    fontFamily: FONTS.extraBold,
    fontSize: 27,
    lineHeight: 32,
    letterSpacing: -0.8,
    color: COLORS.white,
  },
  auraWordCobalt: {
    fontFamily: FONTS.extraBold,
    fontSize: 27,
    lineHeight: 32,
    letterSpacing: -0.8,
    color: COLORS.accentLight,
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
    paddingBottom: 22,
  },
  sheetHeading: {
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.6,
    color: COLORS.ink,
  },
  sheetSub: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 20,
  },
  formBlock: { gap: 10 },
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
    borderColor: COLORS.charcoal,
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
    marginTop: -2,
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
    backgroundColor: COLORS.charcoal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    overflow: 'hidden',
    ...SHADOWS.floating,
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
    borderColor: 'rgba(24, 24, 26, 0.08)',
    boxShadow:
      'inset 0 2px 5px rgba(24, 24, 26, 0.06), inset 0 -1px 0 rgba(255, 255, 255, 0.85)',
  },
  roleTrayDivider: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(17, 17, 19, 0.09)',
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
    boxShadow: '0 8px 20px rgba(17, 17, 19, 0.14), 0 2px 5px rgba(17, 17, 19, 0.08)',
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
      'inset 0 1.5px 1.5px rgba(255, 255, 255, 1), inset 0 -1.5px 2px rgba(17, 17, 19, 0.09), inset 0 0 0 1px rgba(17, 17, 19, 0.09)',
  },
  roleLensSolidFallback: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.ink,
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
    backgroundColor: 'rgba(17, 17, 19, 0.035)',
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
    backgroundColor: 'rgba(17, 17, 19, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconWrapGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(17, 17, 19, 0.10)',
    boxShadow: '0 2px 6px rgba(17, 17, 19, 0.10), inset 0 1px 1px rgba(255, 255, 255, 1)',
  },
  roleRowLabel: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.muted,
  },
  roleRowLabelGlass: {
    fontFamily: FONTS.extraBold,
    color: COLORS.ink,
  },
  roleCheckActiveBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.charcoal,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 6px rgba(17, 17, 19, 0.22)',
  },
  signUpRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 'auto',
    paddingTop: 18,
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

  // --- Full-screen Signing-In Interstitial (video_2.mp4) ---
  signingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: AUTOMOTIVE.authBackground,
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
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.white,
  },
  signingSparkleBottom: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.brand300,
  },
  signingEmblem: {
    width: 64,
    height: 52,
  },
  signingLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 15,
    color: '#E4E4E7',
    letterSpacing: 0.2,
  },
});
