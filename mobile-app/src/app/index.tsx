// src/app/index.tsx
import React, { useCallback, useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Href, useLocalSearchParams, useRouter } from 'expo-router';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { MekongBrand } from '../components/StaffShell';
import { useLuxuryModal } from '../components/LuxuryModal';
import { USE_WORKSHOP_INTAKE_API, workshopIntakeService } from '../services/workshopIntakeService';
import { USE_WORKSHOP_TECH_API, workshopTechnicianService } from '../services/workshopTechnicianService';

const HERO_IMAGE = require('../../assets/images/catalog/hero-hilux-sunset.webp');

type Step = 'splash' | 'onboarding' | 'login';

const THUMB_SIZE = 44;
const TRACK_PADDING = 6;
const SWIPE_THRESHOLD = 0.8;
const technicianUsername = USE_WORKSHOP_TECH_API ? 'technician' : 'tech';

function workshopRole(username: string) {
  if (USE_WORKSHOP_INTAKE_API && username === 'advisor') return 'advisor';
  if (USE_WORKSHOP_TECH_API && (username === 'technician' || username === 'tech')) return 'technician';
  return undefined;
}

function SwipeToStart({ label, onComplete }: { label: string; onComplete: () => void }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [translateX] = useState(() => new Animated.Value(0));
  const maxX = Math.max(trackWidth - THUMB_SIZE - TRACK_PADDING * 2, 0);

  const panResponder = useMemo(() => {
    const springBack = () =>
      Animated.spring(translateX, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 6,
      }).start();

    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dx > 4 && Math.abs(gesture.dy) < gesture.dx,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gesture) => {
        translateX.setValue(Math.min(Math.max(gesture.dx, 0), maxX));
      },
      onPanResponderRelease: (_, gesture) => {
        if (maxX > 0 && gesture.dx >= maxX * SWIPE_THRESHOLD) {
          Animated.timing(translateX, {
            toValue: maxX,
            duration: 120,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) onComplete();
          });
        } else {
          springBack();
        }
      },
      onPanResponderTerminate: springBack,
    });
  }, [maxX, onComplete, translateX]);

  const labelOpacity = translateX.interpolate({
    inputRange: [0, maxX || 1],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.swipeTrack} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
      <Animated.Text style={[styles.swipeLabel, { opacity: labelOpacity }]} pointerEvents="none">
        {label}
      </Animated.Text>

      <View style={styles.swipeCheck} pointerEvents="none">
        <Ionicons name="checkmark" size={18} color={COLORS.text} />
      </View>

      <Animated.View
        style={[styles.swipeThumb, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        <Ionicons name="car-sport-outline" size={20} color={COLORS.white} />
      </Animated.View>
    </View>
  );
}

export default function AuthRoute() {
  const params = useLocalSearchParams<{ step?: string }>();
  const initialStep = params.step === 'login' ? 'login' : 'splash';
  return <LuxuryAuthScreen key={initialStep} initialStep={initialStep} />;
}

function LuxuryAuthScreen({ initialStep }: { initialStep: Step }) {
  const [step, setStep] = useState<Step>(initialStep);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const router = useRouter();
  const { showModal } = useLuxuryModal();

  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const cleanUsername = username.trim().toLowerCase();
  const knownUser = ['advisor', 'tech', technicianUsername, 'sales'].includes(cleanUsername);
  const loginHint = !knownUser ? 'Chọn vai trò hoặc nhập tài khoản của bạn.'
    : workshopRole(cleanUsername) ? 'Dùng mật khẩu Workshop của tài khoản này.' : 'Tài khoản demo dùng mật khẩu 123.';
  const openLogin = useCallback(() => setStep('login'), []);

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

    const role = workshopRole(cleanUser);
    if (role) {
      setSigningIn(true);
      try {
        if (role === 'advisor') {
          await workshopIntakeService.signIn(cleanUser, password);
          router.replace('/advisor/dashboard');
        } else {
          await workshopTechnicianService.signIn(technicianUsername, password);
          router.replace('/technician/dashboard');
        }
      } catch (error) {
        showModal({
          type: 'error',
          title: 'Không thể đăng nhập Workshop',
          message: error instanceof Error ? error.message : 'Vui lòng thử lại.',
        });
      } finally {
        setSigningIn(false);
      }
    } else if (cleanUser === 'advisor' && password === '123') {
      router.replace('/advisor/dashboard' as Href);
    } else if (cleanUser === 'tech' && password === '123') {
      router.replace('/technician/dashboard' as Href);
    } else if (cleanUser === 'sales' && password === '123') {
      router.replace('/sales/dashboard' as Href);
    } else {
      showModal({
        type: 'error',
        title: 'Xác thực không thành công',
        message:
          `Kiểm tra lại tài khoản và mật khẩu.\n• Cố vấn: advisor (${USE_WORKSHOP_INTAKE_API ? 'mật khẩu Workshop' : 'demo 123'})\n• Kỹ thuật viên: ${technicianUsername} (${USE_WORKSHOP_TECH_API ? 'mật khẩu Workshop' : 'demo 123'})\n• Bán hàng: sales (demo 123)`,
      });
    }
  };

  if (step === 'splash') {
    return (
      <SafeAreaView style={styles.splashContainer}>
        <StatusBar barStyle="dark-content" />
        <TouchableOpacity
          style={styles.splashContent}
          activeOpacity={0.8}
          onPress={() => setStep('onboarding')}
          accessibilityRole="button"
          accessibilityLabel="Tiếp tục"
        >
          <MekongBrand width={220} />
          <Text style={styles.splashSub}>Đại lý ô tô 3S · Đồng Nai</Text>
          <View style={styles.splashAction}>
            <Text style={styles.signInText}>Tiếp tục</Text>
            <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
          </View>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (step === 'onboarding') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <ScrollView contentContainerStyle={styles.onboarding}>
          <View style={styles.welcomeBrand}><MekongBrand width={155} /></View>
          <View style={styles.welcomePanel}>
            <Image source={HERO_IMAGE} style={styles.carImage} contentFit="cover" contentPosition="center" accessible={false} />
            <View style={styles.heroCopy}>
              <Text accessibilityRole="header" style={styles.heroTitle}>
                Vận hành đại lý 3S
              </Text>
              <Text style={styles.heroSub}>
                Tra cứu VIN, tiếp nhận xe, theo dõi công việc tại xưởng và tư vấn bán hàng.
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.onboardingLogin} onPress={openLogin} accessibilityRole="button">
            <Text style={styles.signInText}>Đăng nhập nhân viên</Text>
            <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
          </TouchableOpacity>
          <SwipeToStart label="Hoặc vuốt để bắt đầu" onComplete={openLogin} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // --- MÀN HÌNH 3: LOGIN ---
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.loginScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity accessibilityRole="button" style={styles.skipBtn} onPress={() => setStep('onboarding')}>
            <Ionicons name="chevron-back" size={16} color={COLORS.muted} />
            <Text style={styles.skipText}>Quay lại</Text>
          </TouchableOpacity>

          <View style={styles.loginCard}>
            <MekongBrand width={168} />

            <Text accessibilityRole="header" style={styles.welcome}>Đăng nhập nhân viên</Text>
            <Text style={styles.subtitle}>Chọn vai trò</Text>
            <View style={styles.quickRoleRow}>
              {[
                { user: 'advisor', label: 'Cố vấn', icon: 'clipboard-outline' as const },
                { user: technicianUsername, label: 'Kỹ thuật viên', icon: 'construct-outline' as const },
                { user: 'sales', label: 'Bán hàng', icon: 'car-sport-outline' as const },
              ].map((item) => {
                const isSelected = username === item.user;
                return (
                  <TouchableOpacity
                    key={item.user}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={[
                      styles.quickRoleChip,
                      isSelected && styles.quickRoleChipActive,
                    ]}
                    onPress={() => {
                      setUsername(item.user);
                      setPassword(workshopRole(item.user) ? '' : '123');
                    }}
                  >
                    <Ionicons
                      name={item.icon}
                      size={19}
                      color={isSelected ? COLORS.brand700 : COLORS.muted}
                    />
                    <Text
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

            <Text style={styles.label}>Mã nhân viên / Tài khoản</Text>
            <View style={[styles.inputBox, focusedField === 'username' && styles.inputFocused]}>
              <TextInput
                style={styles.input}
                accessibilityLabel="Tài khoản"
                autoComplete="username"
                placeholder="Nhập tên tài khoản"
                autoCorrect={false}
                onFocus={() => setFocusedField('username')}
                onBlur={() => setFocusedField(null)}
                placeholderTextColor={COLORS.placeholder}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            </View>

            <Text style={[styles.label, { marginTop: 18 }]}>Mật khẩu</Text>
            <View style={[styles.inputBox, focusedField === 'password' && styles.inputFocused]}>
              <TextInput
                style={styles.input}
                placeholder="Nhập mật khẩu"
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                returnKeyType="go"
                placeholderTextColor={COLORS.placeholder}
                accessibilityLabel="Mật khẩu"
                autoComplete="current-password"
                onSubmitEditing={handleLogin}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={COLORS.muted}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.loginHint} accessibilityLiveRegion="polite">{loginHint}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.forgotBtn}
              onPress={() =>
                showModal({
                  type: 'confirm',
                  title: 'Cấp lại mật khẩu nội bộ',
                  message:
                      USE_WORKSHOP_INTAKE_API || USE_WORKSHOP_TECH_API
                        ? 'Liên hệ người phụ trách Workshop để lấy mật khẩu tài khoản Workshop. Tài khoản demo dùng mật khẩu 123.'
                        : 'Vui lòng liên hệ Quản trị hệ thống (IT Admin) của đại lý Mekong Auto 3S hoặc dùng tài khoản demo: advisor / tech / sales (Mật khẩu: 123).',
                  actions: [{ label: 'Đã hiểu', variant: 'primary' }],
                })
              }
            >
              <Text style={styles.forgotText}>Quên mật khẩu?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInBtn}
              activeOpacity={0.85}
              onPress={handleLogin}
              accessibilityRole="button"
              accessibilityLabel={signingIn ? 'Đang xác thực' : 'Đăng nhập'}
              accessibilityState={{ disabled: signingIn, busy: signingIn }}
              disabled={signingIn}
            >
              <Text style={styles.signInText}>{signingIn ? 'Đang xác thực…' : 'Đăng nhập'}</Text>
              <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
            </TouchableOpacity>

            <View style={styles.signUpRow}>
              <Text style={styles.signUpHint}>Chưa được cấp quyền nhân sự? </Text>
              <TouchableOpacity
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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashContent: {
    alignItems: 'center',
    maxWidth: '100%',
    padding: SPACING.xxl,
    gap: SPACING.md,
  },
  splashSub: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    textAlign: 'center',
    color: COLORS.muted,
  },
  splashAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 48,
    marginTop: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
  },
  onboarding: {
    flexGrow: 1,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 560,
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  welcomeBrand: { marginBottom: SPACING.md },
  welcomePanel: {
    backgroundColor: COLORS.navy,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
  },
  carImage: {
    width: '100%',
    aspectRatio: 1.55,
  },
  heroCopy: { padding: SPACING.xl, paddingBottom: SPACING.xxl },
  heroTitle: {
    fontSize: 29,
    lineHeight: 37,
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
  },
  heroSub: {
    marginTop: SPACING.sm,
    fontSize: 14,
    lineHeight: 21,
    fontFamily: FONTS.medium,
    color: COLORS.navyMuted,
  },
  onboardingLogin: { minHeight: 52, backgroundColor: COLORS.brand700, borderRadius: RADIUS.md,
    flexDirection: 'row', gap: SPACING.sm, alignItems: 'center', justifyContent: 'center' },
  swipeTrack: {
    minHeight: THUMB_SIZE + TRACK_PADDING * 2,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.round,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
    ...SHADOWS.card,
  },
  swipeLabel: {
    textAlign: 'center',
    marginHorizontal: THUMB_SIZE + TRACK_PADDING,
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.text,
  },
  swipeThumb: {
    position: 'absolute',
    left: TRACK_PADDING,
    top: TRACK_PADDING,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: COLORS.brand600,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.floating,
  },
  swipeCheck: {
    position: 'absolute',
    right: TRACK_PADDING,
    top: TRACK_PADDING,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: COLORS.pillSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginScroll: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  skipBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: SPACING.md,
    minHeight: 44,
    paddingVertical: 4,
  },
  skipText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    color: COLORS.muted,
  },
  loginCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: SPACING.xxl,
    ...SHADOWS.card,
  },
  welcome: {
    marginTop: 18,
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 6,
    marginBottom: SPACING.sm,
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.muted,
  },
  label: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.text,
    marginBottom: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: SPACING.lg,
    minHeight: 52,
  },
  inputFocused: { borderColor: COLORS.brand600, backgroundColor: COLORS.white },
  loginHint: { fontFamily: FONTS.medium, color: COLORS.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  input: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 16,
    minHeight: 48,
    color: COLORS.text,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
  },
  forgotText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
  },
  signInBtn: {
    minHeight: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  signInText: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
    fontSize: 14,
  },
  quickRoleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: SPACING.lg,
  },
  quickRoleChip: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.mist,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  quickRoleChipActive: {
    backgroundColor: COLORS.brand50,
    borderColor: COLORS.brand600,
  },
  quickRoleChipText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    textAlign: 'center',
    color: COLORS.text,
  },
  quickRoleChipTextActive: {
    color: COLORS.brand700,
  },
  signUpRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.xl,
    paddingTop: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  signUpHint: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.muted,
  },
  signUpLink: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.brand600,
  },
});
