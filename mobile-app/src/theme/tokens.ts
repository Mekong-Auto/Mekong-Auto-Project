// src/theme/tokens.ts
import { Platform, ViewStyle } from 'react-native';

/**
 * Design Tokens Mekong Auto 3S — Graphite & Antique Brass (csstools.io · Leica / Polestar)
 *
 *   Eerie Graphite   #141416 / #18181A  (soft matte dark canopy, auth hero, primary CTA)
 *   White Smoke      #F5F5F3 / #FDFDFC  (glare-free neutral daylight canvas & cards)
 *   Mist Stone       #EAEAE6 / #DFDFDA  (recessed trays & crisp architectural hairlines)
 *   Charcoal Gray    #626266            (calm secondary readable text)
 *   Antique Brass    #A67C52 / #875F37 / #D4B083  (warm living brass accent — 0% AI blue / 0% navy)
 *   Sage & Earth     #2D6A4F (Success) · #B8860B (Warning) · #B83B3B (Alert) · #5E6461 (Moss Info)
 */

export const FONTS = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
} as const;

export const COLORS = {
  // --- Graphite & White Smoke Neutral Core ---
  ink: '#18181A',
  ink2: '#242428',
  ink3: '#343439',

  // --- Antique Brass & Bronze Umber Living Accent (0% AI blue / 0% navy) ---
  accent: '#A67C52',
  accentDark: '#875F37',
  accentLight: '#D4B083',
  accentSoft: '#F6F1EA',
  accentBorder: '#E2D4C3',

  // --- Backwards-compatible brand aliases mapped cleanly to Brass & Graphite ---
  brand50: '#F6F1EA',
  brand200: '#E2D4C3',
  brand300: '#D4B083',
  brand600: '#875F37', // Bronze Umber links & accents (5.4:1 AA+ on soft white)
  brand700: '#18181A', // Primary Graphite CTA surface
  mist: '#F5F5F3',     // White Smoke daylight canvas
  mist2: '#EAEAE6',    // Mist Stone recessed pill/tray
  muted: '#626266',    // Charcoal Gray muted text
  line: '#DFDFDA',     // Crisp stone hairline border

  // --- Backwards-compatible aliases across all screens ---
  text: '#18181A',
  white: '#FFFFFF',
  blue: '#875F37',
  bg: '#F5F5F3',
  placeholder: '#707075',
  pillSurface: '#EAEAE6',

  surface: '#FDFDFC',
  surfaceSubtle: '#F8F8F6',
  inputBg: '#FDFDFC',
  border: '#DFDFDA',
  borderInput: '#D6D6D0',
  brandBlue: '#875F37',
  brandBlueSoft: '#F6F1EA',
  brandBlueBorder: '#E2D4C3',

  // --- Natural Earthy Semantic Status (Sage Myrtle / Goldenrod / Brick Red / Moss Gray) ---
  success: '#2D6A4F',
  successStrong: '#1E4D38',
  successBg: '#DCEEE5',
  successSoft: '#EEF6F1',

  error: '#B83B3B',
  errorBright: '#CC4C4C',
  errorBg: '#F7DADA',
  errorSoft: '#FCEFEF',

  warning: '#9A6F08',
  warningBright: '#B8860B',
  warningBg: '#F7ECCB',
  warningSoft: '#FAF5E6',

  info: '#5E6461',
  infoBg: '#EFEFEA',

  backdrop: 'rgba(20, 20, 22, 0.62)',
  navy: '#18181A',
  navyLine: '#2E2E33',
  navyMuted: '#A1A1AA',
} as const;

export const STAFF_CONTENT: ViewStyle = {
  width: '100%',
  maxWidth: 720,
  alignSelf: 'center',
};

export const AUTOMOTIVE = {
  midnight: '#18181A',
  authBackground: '#141416',
  steel: '#626266',
  canvas: '#F5F5F3',
  border: '#DFDFDA',
  glass: 'rgba(253, 253, 252, 0.94)',
  glassHighlight: '#FFFFFF',
  active: '#EAEAE6',
  blue: '#875F37',
  accent: '#A67C52',
  accentLight: '#D4B083',
  stage: '#ECECE8',
  panelRadius: 22,
  surfaceGradient: 'linear-gradient(180deg, #F5F5F3 0%, #F0F0EC 100%)',
  stageGradient: 'linear-gradient(155deg, #F8F8F6 0%, #EAEAE6 100%)',
  darkStageGradient: 'linear-gradient(150deg, #222226 0%, #141416 100%)',
  canopyGradient: 'linear-gradient(180deg, #141416 0%, #1A1A1E 58%, #202024 100%)',
  canopyGlass: 'rgba(255, 255, 255, 0.07)',
  canopyGlassActive: 'rgba(255, 255, 255, 0.16)',
  canopyLine: 'rgba(255, 255, 255, 0.12)',
  canopyRim: 'rgba(255, 255, 255, 0.24)',
  canopyMuted: '#A1A1AA',
  canopyAccent: '#D4B083',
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
