import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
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
import { useRouter } from 'expo-router';

// Ảnh xe đã tách nền: đặt file car.png vào mobile-app/assets/images/
const CAR_IMAGE = require('../../assets/images/car.png');

const COLORS = {
  bg: '#F1F1F1',
  text: '#111111',
  muted: '#6B6B6B',
  blue: '#1F4BFF',
  white: '#FFFFFF',
  line: '#DADADA',
};

type Step = 'splash' | 'onboarding' | 'login';

export default function LuxuryAuthScreen() {
  const [step, setStep] = useState<Step>('splash');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();

  // Xử lý đăng nhập giả lập cho SV08
  const handleLogin = () => {
    const cleanUser = username.trim().toLowerCase();
    if (cleanUser === 'advisor' && password === '123') {
      router.replace('/advisor/dashboard' as any);
    } else if (cleanUser === 'tech' && password === '123') {
      router.replace('/technician/dashboard' as any);
    } else if (cleanUser === 'sales' && password === '123') {
      router.replace('/sales/dashboard' as any);
    } else {
      Alert.alert(
        'Lỗi',
        'Sai tài khoản hoặc mật khẩu! (Gợi ý: advisor/123, sales/123 hoặc tech/123)'
      );
    }
  };
  
  // --- MÀN HÌNH 1: SPLASH SCREEN ---
  if (step === 'splash') {
    return (
      <SafeAreaView style={styles.containerCenter}>
        <StatusBar barStyle="dark-content" />
        <TouchableOpacity
          style={styles.splashContent}
          activeOpacity={0.8}
          onPress={() => setStep('onboarding')}
        >
          <MaterialCommunityIcons name="steering" size={64} color={COLORS.text} />
          <Text style={styles.splashText}>MekongAuto</Text>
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
            <MaterialCommunityIcons name="steering" size={22} color={COLORS.text} />
            <Text style={styles.brandText}>MekongAuto</Text>
          </View>
          <Text style={styles.heroTitle}>Discover the Art{'\n'}of Luxury Car</Text>
        </View>

        <View style={styles.carWrap}>
          <Image source={CAR_IMAGE} style={styles.carImage} resizeMode="contain" />
        </View>

        <TouchableOpacity
          style={styles.getStarted}
          activeOpacity={0.85}
          onPress={() => setStep('login')}
        >
          <View style={styles.getStartedLeft}>
            <Ionicons name="car-sport-outline" size={20} color={COLORS.white} />
          </View>
          <Text style={styles.getStartedText}>Get Started</Text>
          <View style={styles.getStartedRight}>
            <Ionicons name="checkmark" size={18} color={COLORS.text} />
          </View>
        </TouchableOpacity>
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
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>

          <View style={styles.brandRow}>
            <MaterialCommunityIcons name="steering" size={22} color={COLORS.text} />
            <Text style={styles.brandText}>MekongAuto</Text>
          </View>

          <Text style={styles.welcome}>Welcome Back!</Text>
          <Text style={styles.subtitle}>Sign in to continue your journey.</Text>

          <Text style={styles.label}>Phone/Email</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.input}
              placeholder="Phone/Email"
              placeholderTextColor="#B5B5B5"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
            />
          </View>

          <Text style={[styles.label, { marginTop: 18 }]}>Password</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#B5B5B5"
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

          <TouchableOpacity style={styles.forgotBtn}>
            <Text style={styles.forgotText}>Forgotten Password?</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.signInBtn} activeOpacity={0.85} onPress={handleLogin}>
            <Text style={styles.signInText}>Sign In</Text>
          </TouchableOpacity>

          <View style={styles.orRow}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>or</Text>
            <View style={styles.orLine} />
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
            <Text style={styles.signUpHint}>Don't have an account? </Text>
            <TouchableOpacity>
              <Text style={styles.signUpLink}>Sign Up</Text>
            </TouchableOpacity>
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
  containerCenter: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Splash
  splashContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  splashText: {
    fontSize: 34,
    fontWeight: '400',
    color: COLORS.text,
    letterSpacing: 0.3,
  },

  // Shared brand row
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandText: {
    fontSize: 14,
    color: COLORS.text,
  },

  // Onboarding
  onboardingTop: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  heroTitle: {
    marginTop: 14,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    color: COLORS.text,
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
  getStarted: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: 40,
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 6,
  },
  getStartedLeft: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  getStartedRight: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EDEDED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  getStartedText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },

  // Login
  loginScroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
  },
  skipBtn: {
    alignSelf: 'flex-end',
    marginBottom: 20,
  },
  skipText: {
    fontSize: 13,
    color: COLORS.text,
  },
  welcome: {
    marginTop: 14,
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 28,
    fontSize: 12,
    color: COLORS.muted,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.text,
    marginBottom: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 52,
  },
  input: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: 10,
    marginBottom: 20,
  },
  forgotText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  signInBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.line,
  },
  orText: {
    marginHorizontal: 10,
    fontSize: 12,
    color: COLORS.muted,
  },
  socialRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
  },
  socialBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signUpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 'auto',
    paddingTop: 40,
  },
  signUpHint: {
    fontSize: 12,
    color: COLORS.muted,
  },
  signUpLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
});