// src/theme/tokens.ts
import { Platform, ViewStyle } from 'react-native';

/**
 * Design Tokens Mekong Auto 3S — Obsidian Carbon & Warm Porcelain (Porsche / Polestar Editorial)
 *
 *   Obsidian Carbon  #0E0F11 / #18191D  (dark matte canopy, auth hero, primary CTA)
 *   Warm Porcelain   #F6F5F2 / #FFFFFF  (daylight field workspace — zero blue-slate tint)
 *   Stone Hairline   #E5E3DD            (crisp architectural borders)
 *   Charcoal Muted   #63625E            (secondary readable text)
 *   Brand Cobalt     #1D4ED8            (surgical 5–8% Mekong Auto logo accent)
 */

export const FONTS = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
} as const;

export const COLORS = {
  // --- Obsidian Carbon & Warm Porcelain Core ---
  ink: '#111113',
  ink2: '#1C1D21',
  ink3: '#2A2B30',
  brand50: '#EFF4FF',
  brand200: '#C7D8FE',
  brand300: '#93B4FD',
  brand600: '#1D4ED8', // Surgical Mekong brand accent (links, active dots, logo)
  brand700: '#111113', // Primary Obsidian CTA surface (editorial, zero AI blue wash)
  mist: '#F6F5F2',     // Warm Porcelain canvas
  mist2: '#ECEAE4',    // Warm Stone subtle pill
  muted: '#63625E',    // Warm Charcoal muted text
  line: '#E5E3DD',     // Warm Stone hairline border

  // --- Backwards-compatible aliases across all screens ---
  text: '#111113',
  white: '#FFFFFF',
  blue: '#1D4ED8',
  bg: '#F6F5F2',
  placeholder: '#686660',
  pillSurface: '#ECEAE4',

  surface: '#FFFFFF',
  surfaceSubtle: '#FAF9F6',
  inputBg: '#FFFFFF',
  border: '#E5E3DD',
  borderInput: '#DFDDD6',
  brandBlue: '#1D4ED8',
  brandBlueSoft: '#EFF4FF',
  brandBlueBorder: '#C7D8FE',

  success: '#047857',
  successStrong: '#065F46',
  successBg: '#D1FAE5',
  successSoft: '#ECFDF5',

  error: '#DC2626',
  errorBright: '#EF4444',
  errorBg: '#FEE2E2',
  errorSoft: '#FEF2F2',

  warning: '#B45309',
  warningBright: '#D97706',
  warningBg: '#FEF3C7',
  warningSoft: '#FFFBEB',

  info: '#0369A1',
  infoBg: '#E0F2FE',

  backdrop: 'rgba(14, 15, 17, 0.62)',
  navy: '#18191D',
  navyLine: '#2E3036',
  navyMuted: '#A1A1AA',
} as const;

export const STAFF_CONTENT: ViewStyle = {
  width: '100%',
  maxWidth: 720,
  alignSelf: 'center',
};

export const AUTOMOTIVE = {
  midnight: '#111113',
  authBackground: '#0E0F11',
  steel: '#63625E',
  canvas: '#F6F5F2',
  border: '#E5E3DD',
  glass: 'rgba(255, 255, 255, 0.94)',
  glassHighlight: '#FFFFFF',
  active: '#ECEAE4',
  blue: '#1D4ED8',
  stage: '#EFECE6',
  panelRadius: 22,
  surfaceGradient: 'linear-gradient(180deg, #F6F5F2 0%, #F2F0EB 100%)',
  stageGradient: 'linear-gradient(155deg, #FAF9F6 0%, #ECEAE4 100%)',
  darkStageGradient: 'linear-gradient(150deg, #1E2026 0%, #0E0F11 100%)',
  canopyGradient: 'linear-gradient(180deg, #0E0F11 0%, #15161A 58%, #1C1E23 100%)',
  canopyGlass: 'rgba(255, 255, 255, 0.07)',
  canopyGlassActive: 'rgba(255, 255, 255, 0.16)',
  canopyLine: 'rgba(255, 255, 255, 0.12)',
  canopyRim: 'rgba(255, 255, 255, 0.24)',
  canopyMuted: '#A1A1AA',
  canopyAccent: '#E4E4E7',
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
  card: 18,
  modal: 24,
  pill: 999,
  round: 999,
} as const;

export const TYPOGRAPHY = {
  hero: {
    fontFamily: FONTS.extraBold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.7,
  },
  h1: {
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  h2: {
    fontFamily: FONTS.extraBold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.25,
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
      shadowColor: '#0E0F11',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.04,
      shadowRadius: 8,
    },
    android: { elevation: 1 },
    default: {},
  }) as ViewStyle,
  modal: Platform.select({
    ios: {
      shadowColor: '#0E0F11',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.16,
      shadowRadius: 28,
    },
    android: { elevation: 10 },
    default: {},
  }) as ViewStyle,
  floating: Platform.select({
    ios: {
      shadowColor: '#0E0F11',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 18,
    },
    android: { elevation: 6 },
    default: {},
  }) as ViewStyle,
};
