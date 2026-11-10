// src/theme/tokens.ts
import { Platform, ViewStyle } from 'react-native';

/**
 * Design Tokens Mekong Auto 3S — đồng bộ 1:1 với bộ nhận diện của Customer Portal
 * (frontend/apps/customer-portal/src/styles.css):
 *
 *   ink    #0a0c10  (text chính)        brand-600 #2455eb  (accent)
 *   mist   #f5f6f8  (nền)               line      #e5e7eb  (viền)
 *   muted  #626a76  (text phụ)          success   #059669 · warning #d97706 · error #dc2626
 *
 * Bo góc theo portal: thẻ = 24 (rounded-3xl), modal = 32 (rounded-4xl), nút/chip = pill (999).
 * Font: Avenir Next (iOS) / Roboto (Android) — gần nhất với Manrope của portal mà không cần
 * cài thêm dependency. Muốn dùng Manrope thật: `npx expo install @expo-google-fonts/manrope`
 * rồi đổi giá trị trong FONTS.
 */

const pickFont = (ios: string, android: string): string | undefined =>
  Platform.select({ ios, android, default: undefined });

export const FONTS = {
  regular: pickFont('AvenirNext-Regular', 'sans-serif'),
  medium: pickFont('AvenirNext-Medium', 'sans-serif-medium'),
  semibold: pickFont('AvenirNext-DemiBold', 'sans-serif-medium'),
  bold: pickFont('AvenirNext-Bold', 'sans-serif'),
} as const;

export const COLORS = {
  // --- Bảng màu gốc Customer Portal ---
  ink: '#0a0c10',
  ink2: '#14171d',
  ink3: '#1f242c',
  brand50: '#eef4ff',
  brand200: '#bfd5fe',
  brand300: '#93b7fd',
  brand600: '#2455eb',
  brand700: '#1c43d8',
  mist: '#f5f6f8',
  mist2: '#eceef2',
  muted: '#626a76',
  line: '#e5e7eb',

  // --- Alias tương thích 100% với các màn hình & component hiện tại ---
  text: '#0a0c10',
  white: '#ffffff',
  blue: '#2455eb',
  bg: '#f5f6f8',
  placeholder: '#9aa1ab',
  pillSurface: '#eceef2',

  surface: '#ffffff',
  surfaceSubtle: '#f8fafc',
  inputBg: '#ffffff',
  border: '#e5e7eb',
  borderInput: '#e5e7eb',
  brandBlue: '#2455eb',
  brandBlueSoft: '#eef4ff',
  brandBlueBorder: '#bfd5fe',

  success: '#059669',
  successBg: '#d1fae5',
  successSoft: '#ecfdf5',

  error: '#dc2626',
  errorBright: '#ef4444',
  errorBg: '#fee2e2',
  errorSoft: '#fef2f2',

  warning: '#b45309',
  warningBright: '#d97706',
  warningBg: '#fef3c7',
  warningSoft: '#fffbeb',

  info: '#0284c7',
  infoBg: '#e0f2fe',

  backdrop: 'rgba(10, 12, 16, 0.58)',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 16,
  xl: 20,
  card: 24,
  modal: 32,
  pill: 999,
  round: 999,
} as const;

export const TYPOGRAPHY = {
  hero: {
    fontFamily: FONTS.bold,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800' as const,
    letterSpacing: -0.6,
  },
  h1: {
    fontFamily: FONTS.bold,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800' as const,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: FONTS.bold,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800' as const,
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: FONTS.semibold,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700' as const,
  },
  body: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500' as const,
  },
  bodyBold: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700' as const,
  },
  caption: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500' as const,
  },
  badge: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '800' as const,
    letterSpacing: 0.4,
  },
  eyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800' as const,
    letterSpacing: 1.4,
  },
} as const;

export const SHADOWS: Record<'card' | 'modal' | 'floating', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#0a0c10',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: { elevation: 2 },
    default: {},
  }) as ViewStyle,
  modal: Platform.select({
    ios: {
      shadowColor: '#0a0c10',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.18,
      shadowRadius: 28,
    },
    android: { elevation: 12 },
    default: {},
  }) as ViewStyle,
  floating: Platform.select({
    ios: {
      shadowColor: '#2455eb',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.24,
      shadowRadius: 14,
    },
    android: { elevation: 6 },
    default: {},
  }) as ViewStyle,
};