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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { hapticError, hapticSelection, hapticSuccess } from '../utils/haptics';

const WELCOME_SCENIC_PHOTO = require('../../assets/images/brand/welcome-scenic-road.jpg');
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
                color={isSelected ? COLORS.peacockDark : COLORS.muted}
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
                color={COLORS.seaGlassDeep}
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
}: {
  reducedMotion: boolean;
  compact: boolean;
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
          source={EMBLEM_DARK}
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
            style={[styles.auraWordWhite, compact && styles.auraWordCompact]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
          >
            Mekong
          </Text>
          <Text
            style={[styles.auraWordSeaGlass, compact && styles.auraWordCompact]}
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
 * Full-bleed real wide-angle vertical scenic photograph (Unsplash — Gidon Wessner, Sony A7 III):
 * - Native 2:3 vertical framing keeps the Peacock car & sweeping S-curve road at wide natural scale.
 * - Gentle 14s UI-thread road drift (disabled when Reduce Motion is active) + progressive bottom scrim
 *   leaving the misty cloud sky crisp and bright at the top.
 */
function WelcomeScenicBackdrop({ reducedMotion }: { reducedMotion: boolean }) {
  const stageOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const driftScale = useSharedValue(1);
  const driftY = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      stageOpacity.set(1);
      driftScale.set(1);
      driftY.set(0);
      return;
    }
    stageOpacity.set(0);
    stageOpacity.set(withTiming(1, { duration: 480, easing: EASE_OUT }));
    driftScale.set(
      withRepeat(
        withSequence(
          withTiming(1.045, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
    driftY.set(
      withRepeat(
        withSequence(
          withTiming(-5, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
  }, [driftScale, driftY, reducedMotion, stageOpacity]);

  const photoMotionStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.get(),
    transform: [{ scale: driftScale.get() }, { translateY: driftY.get() }],
  }));

  return (
    <View style={styles.scenicBackdropWrap} pointerEvents="none">
      <Animated.View style={[styles.scenicPhotoLayer, photoMotionStyle]}>
        <Image
          source={WELCOME_SCENIC_PHOTO}
          style={styles.scenicHeroImg}
          contentFit="cover"
          contentPosition="center"
          priority="high"
          accessible={false}
        />
      </Animated.View>
      {/* Progressive bottom dark mineral scrim over the asphalt road (zero dimming on misty sky) */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="scenicBottomScrim" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#06181D" stopOpacity="0" />
              <Stop offset="34%" stopColor="#06181D" stopOpacity="0.24" />
              <Stop offset="72%" stopColor="#06181D" stopOpacity="0.72" />
              <Stop offset="100%" stopColor="#06181D" stopOpacity="0.90" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="454" width="390" height="390" fill="url(#scenicBottomScrim)" />
        </Svg>
      </View>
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

  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const insets = useSafeAreaInsets();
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

    const useWelcomeNativeGlass = CAN_USE_NATIVE_LIQUID_GLASS && !reduceTransparency;

    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />

        {/* Full-bleed real wide-angle vertical scenic road backdrop (Sony A7 III, zero AI) */}
        <WelcomeScenicBackdrop reducedMotion={reducedMotion} />

        <View style={styles.welcomeFrame}>
          <SafeAreaView style={styles.fill}>
            <View style={styles.welcomeContent}>
              {/* Top-left Liquid Glass brand pill floating cleanly over misty sky */}
              <Animated.View style={[styles.welcomeBrandRow, welcomeBrandStyle]}>
                <View
                  style={[
                    styles.welcomeLogoPill,
                    !useWelcomeNativeGlass && styles.welcomeLogoPillOptical,
                    reduceTransparency && styles.welcomeLogoPillSolid,
                  ]}
                >
                  {useWelcomeNativeGlass && (
                    <GlassView
                      pointerEvents="none"
                      colorScheme="light"
                      glassEffectStyle="regular"
                      tintColor="rgba(255, 255, 255, 0.54)"
                      style={styles.welcomeLogoGlassBg}
                    />
                  )}
                  <MekongBrand width={118} variant="light" />
                </View>
              </Animated.View>

              <View style={styles.welcomeStageSpacer} />

              {/* Bottom-anchored left-aligned editorial headline + single iOS 26 Liquid Glass CTA */}
              <View style={styles.welcomeBottomStack}>
                <Animated.View style={welcomeTitleStyle}>
                  <Text
                    accessibilityRole="header"
                    accessibilityLabel="Mekong Auto — Vận hành chuẩn 3S"
                    style={[styles.heroTitle, compact && styles.heroTitleCompact]}
                  >
                    {'Vận hành\nchuẩn 3S.'}
                  </Text>
                </Animated.View>

                <Animated.View style={welcomeCtaStyle}>
                  <MotionPressable
                    haptic="medium"
                    contentStyle={[
                      styles.welcomeGlassCta,
                      !useWelcomeNativeGlass && styles.welcomeGlassCtaOptical,
                      reduceTransparency && styles.welcomeGlassCtaSolid,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Bắt đầu đăng nhập nhân viên"
                    onPress={() => setStep('login')}
                  >
                    {useWelcomeNativeGlass && (
                      <GlassView
                        pointerEvents="none"
                        isInteractive
                        colorScheme="light"
                        glassEffectStyle="regular"
                        tintColor="rgba(255, 255, 255, 0.72)"
                        style={styles.welcomeCtaGlassBg}
                      />
                    )}
                    <Text style={styles.getStartedText} maxFontSizeMultiplier={MOTION.maxFontScale}>
                      Bắt đầu
                    </Text>
                    <View style={styles.welcomeCtaArrowBadge}>
                      <Animated.View style={arrowNudgeStyle}>
                        <Ionicons name="arrow-forward" size={18} color={COLORS.white} accessible={false} />
                      </Animated.View>
                    </View>
                  </MotionPressable>
                </Animated.View>
              </View>
            </View>
          </SafeAreaView>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.loginContainer}>
      <StatusBar barStyle={authOverlayPhase ? 'dark-content' : 'light-content'} />
      <View style={styles.loginTopMeshWrap}>
        {/* Bản 1 — Peacock Silk: Deep Peacock #062227 -> Login CTA #005F69 -> Sea-Glass mist */}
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
                : { marginTop: Math.max(18, Math.round(height * 0.025)) },
            ]}
          >
            <AuraLoginBrandReveal reducedMotion={reducedMotion} compact={compact} />
          </View>
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.loginSheet, sheetAnimatedStyle]}>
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
                      ? COLORS.peacock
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
                      ? COLORS.peacock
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
    paddingTop: 14,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  welcomeBrandRow: {
    alignItems: 'flex-start',
  },
  welcomeLogoPill: {
    position: 'relative',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderCurve: 'continuous',
    boxShadow: '0 6px 18px rgba(6, 28, 33, 0.14)',
  },
  welcomeLogoPillOptical: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  welcomeLogoPillSolid: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  welcomeLogoGlassBg: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.72)',
  },
  scenicBackdropWrap: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0B171A',
    overflow: 'hidden',
  },
  scenicPhotoLayer: {
    ...StyleSheet.absoluteFill,
  },
  scenicHeroImg: {
    width: '100%',
    height: '100%',
  },
  welcomeStageSpacer: {
    flex: 1,
  },
  welcomeBottomStack: {
    gap: 20,
  },
  heroTitle: {
    fontSize: 38,
    lineHeight: 43,
    letterSpacing: -1.1,
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
    textAlign: 'left',
    textShadowColor: 'rgba(4, 16, 20, 0.36)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  heroTitleCompact: {
    fontSize: 33,
    lineHeight: 38,
    letterSpacing: -0.9,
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
  welcomeGlassCta: {
    position: 'relative',
    minHeight: 58,
    borderRadius: 18,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 22,
    paddingRight: 10,
    boxShadow: '0 14px 30px rgba(6, 24, 29, 0.30), 0 2px 6px rgba(6, 24, 29, 0.14)',
  },
  welcomeGlassCtaOptical: {
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
  },
  welcomeGlassCtaSolid: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  welcomeCtaGlassBg: {
    ...StyleSheet.absoluteFill,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.78)',
  },
  getStartedText: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    color: '#062126',
    letterSpacing: -0.2,
  },
  welcomeCtaArrowBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.peacock,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 10px rgba(0, 95, 105, 0.28)',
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
    backgroundColor: 'rgba(0, 95, 105, 0.04)',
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
    backgroundColor: 'rgba(0, 95, 105, 0.07)',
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
