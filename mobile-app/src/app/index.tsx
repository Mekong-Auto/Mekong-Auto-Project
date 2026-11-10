// src/app/index.tsx
import React, { useRef, useState } from 'react';
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { Href, useRouter } from 'expo-router';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { useLuxuryModal } from '../components/LuxuryModal';

// Ảnh xe đã tách nền: đặt file car.png vào mobile-app/assets/images/
const CAR_IMAGE = require('../../assets/images/car.png');

type Step = 'splash' | 'onboarding' | 'login';

// --- NÚT VUỐT ĐỂ BẮT ĐẦU: kéo chấm xanh sang dấu tích để chuyển màn hình ---
const THUMB_SIZE = 44;
const TRACK_PADDING = 6;
const SWIPE_THRESHOLD = 0.8; // kéo qua 80% quãng đường là hoàn thành

function SwipeToStart({ label, onComplete }: { label: string; onComplete: () => void }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const completedRef = useRef(false);

  // PanResponder chỉ được tạo 1 lần nên dùng ref để luôn đọc được giá trị mới nhất
  const maxX = Math.max(trackWidth - THUMB_SIZE - TRACK_PADDING * 2, 0);
  const maxXRef = useRef(0);
  maxXRef.current = maxX;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const springBack = () =>
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 6,
    }).start();

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (completedRef.current) return;
        translateX.setValue(Math.min(Math.max(g.dx, 0), maxXRef.current));
      },
      onPanResponderRelease: (_, g) => {
        if (completedRef.current) return;
        const max = maxXRef.current;
        if (max > 0 && g.dx >= max * SWIPE_THRESHOLD) {
          completedRef.current = true;
          Animated.timing(translateX, {
            toValue: max,
            duration: 120,
            useNativeDriver: true,
          }).start(() => onCompleteRef.current());
        } else {
          springBack();
        }
      },
      onPanResponderTerminate: () => {
        if (!completedRef.current) springBack();
      },
    })
  ).current;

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

export default function LuxuryAuthScreen() {
  const [step, setStep] = useState<Step>('splash');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const { showModal } = useLuxuryModal();

  // Xử lý đăng nhập phân quyền cho 3 vai trò SV08
  const handleLogin = () => {
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password.trim()) {
      showModal({
        type: 'error',
        title: 'Thiếu thông tin đăng nhập',
        message: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu để truy cập hệ thống Mekong Auto 3S.',
      });
      return;
    }

    if (cleanUser === 'advisor' && password === '123') {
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
          'Sai tài khoản hoặc mật khẩu! Gợi ý tài khoản chạy thử:\n• Cố vấn dịch vụ: advisor / 123\n• Kỹ thuật viên: tech / 123\n• Tư vấn bán hàng: sales / 123',
      });
    }
  };

  // --- MÀN HÌNH 1: SPLASH SCREEN ---
  if (step === 'splash') {
    return (
      <SafeAreaView style={styles.splashContainer}>
        <StatusBar barStyle="light-content" />
        <TouchableOpacity
          style={styles.splashContent}
          activeOpacity={0.8}
          onPress={() => setStep('onboarding')}
        >
          <View style={styles.splashIconWrap}>
            <MaterialCommunityIcons name="steering" size={40} color={COLORS.white} />
          </View>
          <Text style={styles.splashText}>MekongAuto</Text>
          <Text style={styles.splashSub}>Đại lý ô tô 3S · Đồng Nai</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // --- MÀN HÌNH 2: ONBOARDING ---
  if (step === 'onboarding') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.onboardingTop}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <MaterialCommunityIcons name="steering" size={15} color={COLORS.white} />
            </View>
            <Text style={styles.brandText}>MekongAuto 3S</Text>
          </View>
          <Text style={styles.heroTitle}>
            Khám phá chuẩn mực{'\n'}Dịch vụ Xe Sang 3S
          </Text>
          <Text style={styles.heroSub}>
            Một quy trình 3S trọn vẹn — từ tiếp nhận, khoang sửa chữa đến bàn giao, tất cả được
            ghi nhận liền mạch theo số VIN.
          </Text>
        </View>

        <View style={styles.carWrap}>
          <Image source={CAR_IMAGE} style={styles.carImage} resizeMode="contain" />
        </View>

        <SwipeToStart label="Vuốt để bắt đầu" onComplete={() => setStep('login')} />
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
          <TouchableOpacity style={styles.skipBtn} onPress={() => setStep('onboarding')}>
            <Ionicons name="chevron-back" size={16} color={COLORS.muted} />
            <Text style={styles.skipText}>Quay lại</Text>
          </TouchableOpacity>

          <View style={styles.loginCard}>
            <View style={styles.brandRow}>
              <View style={styles.brandMark}>
                <MaterialCommunityIcons name="steering" size={15} color={COLORS.white} />
              </View>
              <Text style={styles.brandText}>MekongAuto 3S</Text>
            </View>

            <Text style={styles.welcome}>Chào mừng trở lại!</Text>
            <Text style={styles.subtitle}>
              Đăng nhập bằng tài khoản nội bộ để điều phối công việc đại lý 3S.
            </Text>

            <Text style={styles.label}>Mã nhân viên / Tài khoản</Text>
            <View style={styles.inputBox}>
              <TextInput
                style={styles.input}
                placeholder="Nhập advisor, tech hoặc sales"
                placeholderTextColor={COLORS.placeholder}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            </View>

            <Text style={[styles.label, { marginTop: 18 }]}>Mật khẩu</Text>
            <View style={styles.inputBox}>
              <TextInput
                style={styles.input}
                placeholder="Mật khẩu (mặc định: 123)"
                placeholderTextColor={COLORS.placeholder}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={10}>
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={COLORS.muted}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.forgotBtn}
              onPress={() =>
                showModal({
                  type: 'confirm',
                  title: 'Cấp lại mật khẩu nội bộ',
                  message:
                    'Vui lòng liên hệ Quản trị hệ thống (IT Admin) của đại lý Mekong Auto 3S hoặc dùng tài khoản demo: advisor / tech / sales (Mật khẩu: 123).',
                  actions: [{ label: 'Đã hiểu', variant: 'primary' }],
                })
              }
            >
              <Text style={styles.forgotText}>Quên mật khẩu?</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.signInBtn} activeOpacity={0.85} onPress={handleLogin}>
              <Text style={styles.signInText}>Đăng nhập</Text>
              <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
            </TouchableOpacity>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>hoặc chọn nhanh tài khoản demo</Text>
              <View style={styles.orLine} />
            </View>

            <View style={styles.quickRoleRow}>
              {[
                { user: 'advisor', label: 'Cố vấn DV' },
                { user: 'tech', label: 'Kỹ thuật viên' },
                { user: 'sales', label: 'Tư vấn Sales' },
              ].map((item) => (
                <TouchableOpacity
                  key={item.user}
                  style={styles.quickRoleChip}
                  onPress={() => {
                    setUsername(item.user);
                    setPassword('123');
                  }}
                >
                  <Text style={styles.quickRoleChipText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.socialRow}>
              <TouchableOpacity style={styles.socialBtn}>
                <Ionicons name="logo-apple" size={18} color={COLORS.text} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.socialBtn}>
                <Ionicons name="logo-google" size={17} color={COLORS.text} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.socialBtn}>
                <FontAwesome5 name="facebook-f" size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>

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

  // Splash
  splashContainer: {
    flex: 1,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashContent: {
    alignItems: 'center',
    gap: 12,
  },
  splashIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: COLORS.brand600,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  splashText: {
    fontFamily: FONTS.bold,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: COLORS.white,
  },
  splashSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.55)',
  },

  // Shared brand row
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandMark: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: COLORS.ink,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: COLORS.text,
  },

  // Onboarding
  onboardingTop: {
    paddingHorizontal: SPACING.xxl,
    paddingTop: SPACING.xxl,
  },
  heroTitle: {
    marginTop: 18,
    fontSize: 33,
    lineHeight: 41,
    fontFamily: FONTS.bold,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: COLORS.text,
  },
  heroSub: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: FONTS.regular,
    color: COLORS.muted,
    maxWidth: 320,
  },
  carWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-end',
    overflow: 'hidden',
  },
  carImage: {
    width: '118%',
    aspectRatio: 436 / 232,
    marginRight: -48,
  },
  swipeTrack: {
    height: THUMB_SIZE + TRACK_PADDING * 2 + 20,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.round,
    marginHorizontal: SPACING.xl,
    marginBottom: SPACING.xl,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
    ...SHADOWS.card,
  },
  swipeLabel: {
    textAlign: 'center',
    fontFamily: FONTS.semibold,
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '700',
  },
  swipeThumb: {
    position: 'absolute',
    left: TRACK_PADDING,
    top: TRACK_PADDING + 10,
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
    top: TRACK_PADDING + 10,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: COLORS.pillSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Login
  loginScroll: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  skipBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginBottom: SPACING.lg,
  },
  skipText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    fontWeight: '600',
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
    marginTop: 20,
    fontFamily: FONTS.bold,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 26,
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.muted,
  },
  label: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.mist,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: SPACING.lg,
    height: 52,
  },
  input: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.text,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: 10,
    marginBottom: SPACING.xl,
  },
  forgotText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
  },
  signInBtn: {
    height: 54,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  signInText: {
    fontFamily: FONTS.semibold,
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SPACING.xl,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.line,
  },
  orText: {
    marginHorizontal: 10,
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.muted,
  },
  quickRoleRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: SPACING.lg,
  },
  quickRoleChip: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  quickRoleChipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  socialRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
  },
  socialBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signUpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.xxl,
    paddingTop: SPACING.xl,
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
    fontWeight: '700',
    color: COLORS.brand600,
  },
});