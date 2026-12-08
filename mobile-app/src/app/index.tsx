// src/app/index.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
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
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, SPACING } from '../theme/tokens';
import { hapticMedium, hapticSelection, hapticSuccess } from '../utils/haptics';
import { BrandIntro } from '../components/BrandIntro';
import { MekongBrand } from '../components/StaffShell';
import { useLuxuryModal } from '../components/LuxuryModal';
import { USE_WORKSHOP_INTAKE_API, workshopIntakeService } from '../services/workshopIntakeService';
import { USE_WORKSHOP_TECH_API, workshopTechnicianService } from '../services/workshopTechnicianService';
import { identitySession, USE_IDENTITY_WORKSHOP, USE_MOCK_API, type MobileStaffRole } from '../services/axiosClient';

const HERO_IMAGE = require('../../assets/images/brand/hilux-midnight.webp');

type Step = 'welcome' | 'login';
let hasVisitedAuth = false;

const AUTH = {
  background: AUTOMOTIVE.authBackground,
  panel: 'rgba(23, 43, 70, 0.65)',
  input: 'rgba(4, 14, 30, 0.55)',
  line: 'rgba(172, 199, 240, 0.25)',
  rim: 'rgba(192, 212, 247, 0.48)',
  muted: '#bfcde2',
  accent: '#adceff',
  silver: '#d8e7f5',
  silverEdge: '#edf5ff',
  selected: '#244875',
};
const nativeGlass = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
const nativeMotion = Platform.OS !== 'web';
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(22px)' } as ViewStyle) : undefined;
const subscribeToStartupPreference = () => () => {};
const serverMotionPreference = () => false;

const THUMB_SIZE = 44;
const TRACK_PADDING = 5;
const SWIPE_MARKERS = [0, 1, 2, 3];
const SWIPE_THRESHOLD = 0.8;
const technicianUsername = USE_WORKSHOP_TECH_API ? 'technician' : 'tech';
const staffRoles = [
  { role: 'SERVICE_ADVISOR', user: 'advisor', label: 'Cố vấn', icon: 'clipboard-outline', route: '/advisor/dashboard',
    mode: USE_IDENTITY_WORKSHOP ? 'identity' : USE_WORKSHOP_INTAKE_API ? 'workshop' : 'demo' },
  { role: 'TECHNICIAN', user: technicianUsername, label: 'Kỹ thuật viên', icon: 'construct-outline', route: '/technician/dashboard',
    mode: USE_IDENTITY_WORKSHOP ? 'identity' : USE_WORKSHOP_TECH_API ? 'workshop' : 'demo' },
  { role: 'CAR_SALES_STAFF', user: 'sales', label: 'Bán hàng', icon: 'car-sport-outline', route: '/sales/dashboard',
    mode: USE_MOCK_API ? 'demo' : 'identity' },
] as const;
const identityRoles = staffRoles.filter(({ mode }) => mode === 'identity').map(({ role }) => role);

function roleForUsername(username: string) {
  return staffRoles.find(({ user, role }) => user === username ||
    (role === 'SERVICE_ADVISOR' && username === 'service.advisor') ||
    (role === 'TECHNICIAN' && ['tech', 'tech.staff01', 'tech.staff02'].includes(username)));
}

function StartControl({ onComplete, reducedMotion }: { onComplete: () => void; reducedMotion: boolean }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [translateX] = useState(() => new Animated.Value(0));
  const maxX = Math.max(trackWidth - THUMB_SIZE - TRACK_PADDING * 2, 0);

  const panResponder = useMemo(() => {
    const springBack = () => {
      if (reducedMotion) {
        translateX.setValue(0);
        return;
      }
      Animated.spring(translateX, {
        toValue: 0,
        useNativeDriver: nativeMotion,
        bounciness: 6,
      }).start();
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gesture) => {
        translateX.setValue(Math.min(Math.max(gesture.dx, 0), maxX));
      },
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dx) < 8 && Math.abs(gesture.dy) < 8) {
          hapticMedium();
          onComplete();
        } else if (maxX > 0 && gesture.dx >= maxX * SWIPE_THRESHOLD) {
          hapticMedium();
          if (reducedMotion) {
            onComplete();
            return;
          }
          Animated.timing(translateX, {
            toValue: maxX,
            duration: 120,
            useNativeDriver: nativeMotion,
          }).start(({ finished }) => {
            if (finished) onComplete();
          });
        } else {
          springBack();
        }
      },
      onPanResponderTerminate: springBack,
    });
  }, [maxX, onComplete, reducedMotion, translateX]);

  const cueOpacity = translateX.interpolate({
    inputRange: [0, maxX || 1],
    outputRange: [0.85, 0],
    extrapolate: 'clamp',
  });

  return (
    <View onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đăng nhập nhân viên"
        accessibilityHint="Chạm hoặc vuốt sang phải để mở màn hình đăng nhập"
        onPress={onComplete}
        style={({ pressed }) => [styles.swipeTrack, pressed && styles.swipePressed]}
      >
        <View pointerEvents="none" style={[styles.trackMaterial, webBlur]} />
        <Animated.View style={[styles.swipeCue, { opacity: cueOpacity }]} pointerEvents="none">
          {SWIPE_MARKERS.map((marker) => (
            <Ionicons key={marker} name="chevron-forward" size={12} color={AUTH.silver} />
          ))}
        </Animated.View>
        <View pointerEvents="none" style={styles.swipeTarget}>
          <Ionicons name="checkmark" size={18} color={AUTH.silverEdge} />
        </View>
      </Pressable>

      <View style={styles.swipeThumbPosition} pointerEvents="box-none">
        <Animated.View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[styles.swipeThumb, { transform: [{ translateX }] }]}
          {...panResponder.panHandlers}
        >
          <Ionicons name="car-sport-outline" size={22} color={AUTH.background} />
        </Animated.View>
      </View>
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
  // Use the same first render on the web server and during hydration.
  const reducedMotion = useSyncExternalStore(subscribeToStartupPreference, () => devicePrefersReducedMotion, serverMotionPreference);
  const [step, setStep] = useState<Step>(initialStep);
  const [showIntro, setShowIntro] = useState(() => initialStep === 'welcome' && !hasVisitedAuth && !reducedMotion);
  const introVisible = showIntro && !reducedMotion;
  const [sceneProgress] = useState(() => new Animated.Value(1));
  const departure = useRef<Animated.CompositeAnimation | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<MobileStaffRole>();
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const router = useRouter();
  const { showModal } = useLuxuryModal();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 700;

  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const inferredRole = roleForUsername(username.trim().toLowerCase());
  const loginRole = staffRoles.find(({ role }) => role === selectedRole) ?? inferredRole;
  const loginHint = loginRole?.mode === 'identity' ? 'Dùng tài khoản nhân viên do nhóm cấp.'
    : loginRole?.mode === 'workshop' ? 'Dùng mật khẩu Workshop của tài khoản này.'
    : loginRole?.mode === 'demo' ? 'Tài khoản demo dùng mật khẩu 123.' : 'Chọn vai trò hoặc nhập tài khoản của bạn.';

  useEffect(() => { hasVisitedAuth = true; }, []);
  const finishIntro = useCallback(() => setShowIntro(false), []);

  useEffect(() => {
    if (reducedMotion) return;
    const arrival = Animated.timing(sceneProgress, {
      toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: nativeMotion,
    });
    arrival.start();
    return () => arrival.stop();
  }, [reducedMotion, sceneProgress, step]);

  useEffect(() => () => departure.current?.stop(), []);

  const changeStep = useCallback((next: Step) => {
    if (next === step || departure.current) return;
    if (next === 'welcome') Keyboard.dismiss();
    if (reducedMotion) {
      setStep(next);
      return;
    }
    const animation = Animated.timing(sceneProgress, {
      toValue: 0, duration: 115, easing: Easing.in(Easing.quad), useNativeDriver: nativeMotion,
    });
    departure.current = animation;
    animation.start(({ finished }) => {
      departure.current = null;
      if (finished) setStep(next);
    });
  }, [reducedMotion, sceneProgress, step]);
  const openLogin = useCallback(() => changeStep('login'), [changeStep]);
  const sceneMotion = {
    opacity: sceneProgress,
    transform: [{ translateY: sceneProgress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
  };

  const handleLogin = async () => {
    if (signingIn) return;
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password.trim()) {
      showModal({
        type: 'error',
        title: 'Thiếu thông tin đăng nhập',
        message: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu để truy cập hệ thống Mekong Auto 3S.',
      });
      return;
    }

    const allowedRoles = loginRole ? (loginRole.mode === 'identity' ? [loginRole.role] : []) : identityRoles;
    if (allowedRoles.length) {
      setSigningIn(true);
      let authenticated = false;
      try {
        const role = await identitySession.signIn(username, password, allowedRoles);
        authenticated = true;
        if (role === 'SERVICE_ADVISOR') await workshopIntakeService.verifyIdentityAccess();
        if (role === 'TECHNICIAN') await workshopTechnicianService.verifyIdentityAccess();
        const destination = staffRoles.find((item) => item.role === role);
        if (destination) {
          hapticSuccess();
          router.replace(destination.route);
        }
      } catch (error) {
        if (authenticated) await identitySession.signOut();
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
      try {
        if (loginRole.role === 'SERVICE_ADVISOR') {
          await workshopIntakeService.signIn(cleanUser, password);
        } else {
          await workshopTechnicianService.signIn(cleanUser === 'tech' ? technicianUsername : cleanUser, password);
        }
        hapticSuccess();
        router.replace(loginRole.route);
      } catch (error) {
        showModal({
          type: 'error',
          title: 'Không thể đăng nhập Workshop',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      } finally {
        setSigningIn(false);
      }
    } else if (loginRole?.mode === 'demo' && cleanUser === loginRole.user && password === '123') {
      hapticSuccess();
      router.replace(loginRole.route);
    } else {
      showModal({
        type: 'error',
        title: 'Xác thực không thành công',
        message:
          'Kiểm tra lại tài khoản, mật khẩu và vai trò đã chọn.',
      });
    }
  };

  if (step === 'welcome') {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Animated.View style={[styles.welcomeFrame, sceneMotion]}
          accessibilityElementsHidden={introVisible}
          importantForAccessibility={introVisible ? 'no-hide-descendants' : 'auto'}
          pointerEvents={introVisible ? 'none' : 'auto'}>
          <Image source={HERO_IMAGE} style={styles.fullPhoto} contentFit="cover" accessible={false} />
          <View style={styles.heroShade} pointerEvents="none" />
          <SafeAreaView style={styles.fill}>
            <ScrollView style={styles.fill} contentContainerStyle={styles.welcomeScroll}
              showsVerticalScrollIndicator={false}>
              <View style={styles.welcomeBrand}><MekongBrand width={143} tintColor={COLORS.white} /></View>
              <View style={styles.heroContent}>
                <Text accessibilityRole="header" accessibilityLabel="Vận hành đại lý 3S"
                  style={[styles.heroTitle, compact && styles.heroTitleCompact]}>
                  {'Vận hành\n'}<Text style={styles.heroTitleAccent}>đại lý 3S</Text>
                </Text>
                <Text style={styles.heroSub}>Tiếp nhận xe, theo dõi công việc tại xưởng và tư vấn bán hàng.</Text>
              </View>
              <View style={styles.welcomeActions}>
                <StartControl onComplete={openLogin} reducedMotion={reducedMotion} />
              </View>
            </ScrollView>
          </SafeAreaView>
        </Animated.View>
        {introVisible && <BrandIntro onFinish={finishIntro} />}
      </View>
    );
  }

  return (
    <Animated.View style={[styles.container, sceneMotion]}>
      <StatusBar barStyle="light-content" />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.loginPhoto}>
          <Image source={HERO_IMAGE} style={styles.fullPhoto} contentFit="cover"
            contentPosition={{ top: '100%' }} blurRadius={nativeGlass ? 0 : 9} accessible={false} />
          <View style={styles.loginShade} />
        </View>
      </View>
      <SafeAreaView style={styles.fill}>
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.loginScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.loginNav}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Quay lại" style={styles.skipBtn}
                onPress={() => changeStep('welcome')}>
                <Ionicons name="arrow-back" size={21} color={COLORS.white} />
              </TouchableOpacity>
              <MekongBrand width={126} tintColor={COLORS.white} />
            </View>

            <Text accessibilityRole="header" accessibilityLabel="Đăng nhập nhân viên"
              style={[styles.loginHeading, compact && styles.loginHeadingCompact]}>
              {'Đăng nhập\n'}<Text style={styles.heroTitleAccent}>nhân viên</Text>
            </Text>
            <View style={styles.loginCard}>
              {nativeGlass && (
                <GlassView style={styles.glassMaterial} glassEffectStyle="regular" colorScheme="dark"
                  pointerEvents="none" />
              )}
              <View style={[styles.glassMaterial, styles.glassTint, webBlur]} pointerEvents="none" />
              <Text style={styles.subtitle}>Chọn vai trò</Text>
              <View style={styles.quickRoleRow}>
                {staffRoles.map((item) => {
                  const isSelected = loginRole?.role === item.role;
                  return (
                    <TouchableOpacity
                      key={item.user}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      disabled={signingIn}
                      accessibilityState={{ selected: isSelected }}
                      style={[
                        styles.quickRoleChip,
                        isSelected && styles.quickRoleChipActive,
                      ]}
                      onPress={() => {
                        hapticSelection();
                        setSelectedRole(item.role);
                        setUsername(item.mode === 'identity' ? '' : item.user);
                        setPassword(item.mode === 'demo' ? '123' : '');
                      }}
                    >
                      <Ionicons
                        name={item.icon}
                        size={19}
                        color={isSelected ? AUTH.accent : AUTH.muted}
                        accessible={false}
                      />
                      <Text
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                        style={[
                          styles.quickRoleChipText,
                          isSelected && styles.quickRoleChipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.fieldGroup}>
                <View style={[styles.inputBox, focusedField === 'username' && styles.inputFocused]}>
                  <Ionicons accessible={false} name="person-outline" size={20} color={AUTH.accent} />
                  <View style={styles.fieldText}>
                    <Text style={styles.label}>Mã nhân viên / Tài khoản</Text>
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="Tài khoản"
                      autoComplete="username"
                      placeholder="Nhập tên tài khoản"
                      autoCorrect={false}
                      onFocus={() => setFocusedField('username')}
                      onBlur={() => setFocusedField(null)}
                      placeholderTextColor={AUTH.muted}
                      value={username}
                      onChangeText={setUsername}
                      autoCapitalize="none"
                    />
                  </View>
                </View>

                <View style={styles.inputDivider} />
                <View style={[styles.inputBox, focusedField === 'password' && styles.inputFocused]}>
                  <Ionicons accessible={false} name="lock-closed-outline" size={20} color={AUTH.accent} />
                  <View style={styles.fieldText}>
                    <Text style={styles.label}>Mật khẩu</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Nhập mật khẩu"
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField(null)}
                      returnKeyType="go"
                      placeholderTextColor={AUTH.muted}
                      accessibilityLabel="Mật khẩu"
                      autoComplete="current-password"
                      onSubmitEditing={handleLogin}
                      secureTextEntry={!showPassword}
                      value={password}
                      onChangeText={setPassword}
                      autoCapitalize="none"
                    />
                  </View>
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.passwordToggle}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                      size={18}
                      color={AUTH.muted}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.formHelp}>
                <Text style={styles.loginHint} accessibilityLiveRegion="polite">{loginHint}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.forgotBtn}
                  onPress={() =>
                    showModal({
                      type: 'confirm',
                      title: 'Cấp lại mật khẩu nội bộ',
                      message: loginRole?.mode === 'workshop'
                        ? 'Liên hệ người phụ trách Workshop để cấp lại mật khẩu.'
                        : loginRole?.mode === 'demo' ? 'Tài khoản demo dùng mật khẩu 123.'
                        : 'Liên hệ Quản trị hệ thống của Mekong Auto 3S để cấp lại mật khẩu nhân viên.',
                      actions: [{ label: 'Đã hiểu', variant: 'primary' }],
                    })
                  }
                >
                  <Text style={styles.forgotText}>Quên mật khẩu?</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.signInBtn, signingIn && styles.signInBusy]}
                activeOpacity={0.85}
                onPress={handleLogin}
                accessibilityRole="button"
                accessibilityLabel={signingIn ? 'Đang xác thực' : 'Đăng nhập'}
                accessibilityState={{ disabled: signingIn, busy: signingIn }}
                disabled={signingIn}
              >
                <Text style={styles.signInText}>{signingIn ? 'Đang xác thực…' : 'Đăng nhập'}</Text>
                <Ionicons name="arrow-forward" size={20} color={AUTH.background} />
              </TouchableOpacity>
            </View>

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
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  container: { flex: 1, backgroundColor: AUTH.background },
  welcomeFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  fullPhoto: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  heroShade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: 'linear-gradient(to bottom, rgba(5,12,27,0.12) 0%, rgba(8,18,38,0.1) 40%, transparent 58%, rgba(8,15,32,0.12) 74%, #080f20 100%)',
  },
  welcomeScroll: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 24,
    paddingBottom: 23,
  },
  welcomeBrand: { alignSelf: 'flex-start', paddingVertical: 4 },
  heroContent: { marginTop: 43, maxWidth: 460 },
  heroTitle: {
    fontSize: 57,
    lineHeight: 61,
    letterSpacing: -2.8,
    fontFamily: FONTS.semibold,
    color: COLORS.white,
  },
  heroTitleCompact: { fontSize: 47, lineHeight: 51, letterSpacing: -2 },
  heroTitleAccent: { color: AUTH.accent },
  heroSub: {
    marginTop: SPACING.lg,
    maxWidth: 305,
    fontSize: 15,
    lineHeight: 23,
    fontFamily: FONTS.medium,
    color: '#d2def0',
  },
  welcomeActions: { marginTop: 'auto', paddingTop: 120, width: 166, alignSelf: 'center' },
  swipeTrack: {
    minHeight: THUMB_SIZE + TRACK_PADDING * 2 + 2,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: AUTH.line,
    borderTopColor: AUTH.rim,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  trackMaterial: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(141, 164, 192, 0.25)' },
  swipePressed: { borderColor: AUTH.silverEdge, opacity: 0.86 },
  swipeCue: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeTarget: {
    position: 'absolute',
    right: TRACK_PADDING - 1,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 1,
    borderColor: AUTH.rim,
    backgroundColor: 'rgba(189, 205, 223, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeThumbPosition: {
    position: 'absolute',
    left: TRACK_PADDING,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  swipeThumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: AUTH.silver,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: AUTH.silverEdge,
  },
  loginPhoto: {
    height: '67%',
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  loginShade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: 'linear-gradient(to bottom, #080f20 0%, rgba(8,15,32,0.43) 33%, rgba(8,15,32,0.55) 62%, #080f20 100%)',
  },
  loginScroll: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
  },
  loginNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginBottom: 25,
  },
  skipBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: AUTH.line,
    backgroundColor: 'rgba(20, 39, 66, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginHeading: {
    fontFamily: FONTS.semibold,
    fontSize: 47,
    lineHeight: 50,
    letterSpacing: -1.9,
    color: COLORS.white,
    marginHorizontal: 4,
    marginBottom: 21,
  },
  loginHeadingCompact: { fontSize: 39, lineHeight: 43, marginBottom: 16 },
  loginCard: {
    borderRadius: 26,
    borderWidth: 1,
    borderColor: AUTH.line,
    borderTopColor: AUTH.rim,
    padding: 15,
    overflow: 'hidden',
  },
  glassMaterial: { ...StyleSheet.absoluteFill, borderRadius: 25 },
  glassTint: { backgroundColor: AUTH.panel },
  subtitle: {
    marginBottom: 8,
    marginLeft: 3,
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.white,
  },
  quickRoleRow: {
    flexDirection: 'row',
    gap: 3,
    marginBottom: 17,
    padding: 3,
    backgroundColor: AUTH.input,
    borderWidth: 1,
    borderColor: AUTH.line,
    borderRadius: 17,
  },
  quickRoleChip: {
    flex: 1,
    minHeight: 59,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 3,
    paddingVertical: 5,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  quickRoleChipActive: { backgroundColor: AUTH.selected, borderColor: '#6396e1' },
  quickRoleChipText: { fontFamily: FONTS.bold, fontSize: 12, textAlign: 'center', color: AUTH.muted },
  quickRoleChipTextActive: { color: COLORS.white },
  fieldGroup: {
    backgroundColor: AUTH.input,
    borderWidth: 1,
    borderColor: AUTH.line,
    borderRadius: 17,
    overflow: 'hidden',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 65,
    paddingLeft: 12,
    paddingRight: 4,
    gap: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 14,
  },
  inputFocused: { borderColor: AUTH.accent, backgroundColor: 'rgba(41, 87, 158, 0.35)' },
  inputDivider: { height: 1, backgroundColor: AUTH.line, marginHorizontal: 12 },
  fieldText: { flex: 1, minWidth: 0, paddingVertical: 6 },
  label: { fontFamily: FONTS.semibold, fontSize: 12, color: '#e2ebfb' },
  input: {
    fontFamily: FONTS.medium,
    fontSize: 16,
    lineHeight: 22,
    minHeight: 29,
    paddingVertical: 1,
    color: COLORS.white,
  },
  passwordToggle: { width: 44, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  formHelp: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingLeft: 3,
    paddingTop: 4,
  },
  loginHint: { flexGrow: 1, flexBasis: 117, fontFamily: FONTS.medium, color: AUTH.muted, fontSize: 12, lineHeight: 17 },
  forgotBtn: { minHeight: 44, justifyContent: 'center', marginLeft: 'auto' },
  forgotText: { fontFamily: FONTS.bold, fontSize: 12, color: AUTH.accent },
  signInBtn: {
    minHeight: 55,
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: SPACING.sm,
    borderRadius: 15,
    backgroundColor: AUTH.silver,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: AUTH.silverEdge,
  },
  signInBusy: { opacity: 0.72 },
  signInText: { flexShrink: 1, fontFamily: FONTS.extraBold, color: AUTH.background, fontSize: 15 },
  signUpRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    columnGap: 4,
    marginTop: 10,
  },
  signUpHint: { fontFamily: FONTS.medium, fontSize: 12, color: AUTH.muted, textAlign: 'center' },
  contactBtn: { minHeight: 44, justifyContent: 'center' },
  signUpLink: { fontFamily: FONTS.bold, fontSize: 12, color: AUTH.accent },
});
