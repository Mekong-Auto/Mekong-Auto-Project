// src/theme/tokens.ts
import { Platform, ViewStyle } from 'react-native';

/**
 * Design Tokens trích xuất nguyên bản từ màn hình LuxuryAuthScreen (src/app/index.tsx)
 * và hệ thống màu trạng thái nghiệp vụ của Mekong Auto 3S.
 */
export const COLORS = {
  // Bảng màu gốc từ màn hình đăng nhập Luxury Minimalist
  bg: '#F1F1F1',
  text: '#111111',
  muted: '#6B6B6B',
  blue: '#1F4BFF',
  white: '#FFFFFF',
  line: '#DADADA',
  placeholder: '#B5B5B5',
  pillSurface: '#EDEDED',

  // Bảng màu bề mặt & đường viền trên các Dashboard
  surface: '#F5F6FA',
  surfaceSubtle: '#F8FAFC',
  inputBg: '#F7F8FA',
  border: '#ECEEF2',
  borderInput: '#E2E5EC',
  brandBlue: '#1A56DB',
  brandBlueSoft: '#EFF6FF',
  brandBlueBorder: '#BFDBFE',

  // Màu ngữ nghĩa (Thành công / Lỗi / Cảnh báo / Thông tin)
  success: '#15803D',
  successBg: '#DCFCE7',
  successSoft: '#F0FDF4',

  error: '#B91C1C',
  errorBright: '#EF4444',
  errorBg: '#FEE2E2',
  errorSoft: '#FEF2F2',

  warning: '#B45309',
  warningBright: '#D97706',
  warningBg: '#FEF3C7',
  warningSoft: '#FFFBEB',

  info: '#0284C7',
  infoBg: '#E0F2FE',

  backdrop: 'rgba(17, 17, 17, 0.58)',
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
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  card: 16,
  modal: 24,
  pill: 26,
  round: 40,
} as const;

export const TYPOGRAPHY = {
  hero: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800' as const,
  },
  h1: {
    fontSize: 28,
    fontWeight: '800' as const,
  },
  h2: {
    fontSize: 20,
    fontWeight: '800' as const,
  },
  h3: {
    fontSize: 16,
    fontWeight: '700' as const,
  },
  body: {
    fontSize: 14,
    fontWeight: '500' as const,
  },
  bodyBold: {
    fontSize: 14,
    fontWeight: '700' as const,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500' as const,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800' as const,
  },
} as const;

export const SHADOWS: Record<'card' | 'modal' | 'floating', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#111111',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 12,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }) as ViewStyle,
  modal: Platform.select({
    ios: {
      shadowColor: '#111111',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.18,
      shadowRadius: 28,
    },
    android: {
      elevation: 12,
    },
    default: {},
  }) as ViewStyle,
  floating: Platform.select({
    ios: {
      shadowColor: '#1F4BFF',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.24,
      shadowRadius: 14,
    },
    android: {
      elevation: 6,
    },
    default: {},
  }) as ViewStyle,
};