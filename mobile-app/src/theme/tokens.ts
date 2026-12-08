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
 * Surfaces are compact for staff workflows on phones.
 * Manrope dùng một font family riêng cho mỗi độ đậm để hiển thị đồng nhất trên iOS và Android.
 */

export const FONTS = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
} as const;

export const COLORS = {
  // --- Bảng màu gốc Customer Portal ---
  ink: '#0a0c10',
  ink2: '#14171d',
  ink3: '#1f242c',
  brand50: '#eef4ff',
  brand200: '#bfd5fe',
  brand300: '#93b7fd',
  brand600: '#1e4fd6',
  brand700: '#122d5e',
  mist: '#f5f6f8',
  mist2: '#eceef2',
  muted: '#626a76',
  line: '#e5e7eb',

  // --- Alias tương thích 100% với các màn hình & component hiện tại ---
  text: '#0a0c10',
  white: '#ffffff',
  blue: '#2455eb',
  bg: '#f5f6f8',
  placeholder: '#687386',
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
  successStrong: '#047857',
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
  navy: '#142343',
  navyLine: '#314465',
  navyMuted: '#c7d5ef',
} as const;

export const STAFF_CONTENT: ViewStyle = {
  width: '100%',
  maxWidth: 720,
  alignSelf: 'center',
};

export const AUTOMOTIVE = {
  midnight: '#0b1930',
  authBackground: '#080f20',
  steel: '#41566f',
  canvas: '#edf2f8',
  border: '#d7e2ef',
  glass: 'rgba(250, 253, 255, 0.92)',
  glassHighlight: '#ffffff',
  active: '#e5efff',
  blue: '#174abe',
  stage: '#e4edf8',
  panelRadius: 22,
  surfaceGradient: 'linear-gradient(165deg, #e1eefa 0%, #f5f8fb 43%, #edf2f8 100%)',
  stageGradient: 'linear-gradient(150deg, #f9fcff 0%, #d8e6f6 100%)',
  darkStageGradient: 'linear-gradient(147deg, #17365e 0%, #0b1930 100%)',
  canopyGradient: 'linear-gradient(180deg, #080f20 0%, #0d203d 55%, #153158 100%)',
  canopyGlass: 'rgba(23, 43, 70, 0.74)',
  canopyGlassActive: 'rgba(36, 72, 117, 0.92)',
  canopyLine: 'rgba(172, 199, 240, 0.22)',
  canopyRim: 'rgba(216, 231, 245, 0.44)',
  canopyMuted: '#bfcde2',
  canopyAccent: '#adceff',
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
  card: 16,
  modal: 20,
  pill: 999,
  round: 999,
} as const;

export const TYPOGRAPHY = {
  hero: {
    fontFamily: FONTS.extraBold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  h1: {
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    lineHeight: 22,
  },
  body: {
    fontFamily: FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  bodyBold: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    lineHeight: 20,
  },
  caption: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  badge: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  eyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
  },
} as const;

export const ICON_SIZES = {
  sm: 16,
  md: 20,
  lg: 24,
} as const;

export const MOTION = {
  pressDuration: 110,
  stateDuration: 180,
  entranceDuration: 220,
  sheetDuration: 300,
  pressScale: 0.97,
  touchMinSize: 44,
  maxFontScale: 1.35,
} as const;

export const HIT_SLOP = {
  top: 8,
  bottom: 8,
  left: 8,
  right: 8,
} as const;

export const SHADOWS: Record<'card' | 'modal' | 'floating', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#0a0c10',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
    },
    android: { elevation: 1 },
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
