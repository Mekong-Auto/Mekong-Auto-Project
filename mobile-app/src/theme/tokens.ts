// src/theme/tokens.ts
import { Platform, ViewStyle } from 'react-native';
import type { ThemeMode } from '../services/staffPreferences';

/**
 * Design Tokens Mekong Auto 3S — Showroom Luxury (Peacock #005F69 + Sea-Glass "N" #77B2BD + Porcelain Canopy)
 *
 *   60% Bright Porcelain Canvas : #F4F8F9 canvas · #FFFFFF cards · #E6F0F2 recessed trays · #DDE9EC hairlines
 *   22% Brand Cool Spectrum     : #005F69 Mekong Peacock (186°, AAA primary CTA) + #77B2BD Sea-Glass "N" (189°, gradient/tint/rim)
 *   12% Warm Brass Counterpoint : #9C6B3B Antique Brass · #F8F2EA wash · #DEC8B0 rim (Recall & Selected Lead)
 *    6% Functional Semantics    : #1C2022 Charcoal (Login & License Plate) · #157A5E Pine Emerald (Complete/Live) · #B53E28 Terracotta (Hot/Alert)
 *   0% AI Navy / 0% Generic SaaS Blue
 */

export const FONTS = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
} as const;

export const COLORS = {
  // --- Deep Architectural Mineral Ink & Charcoal Core ---
  ink: '#0B2A2F',
  ink2: '#1C2022',
  ink3: '#2B4549',
  charcoal: '#1C2022', // Reserved for Welcome/Login CTAs & Vietnamese License Plates

  // --- Brand Cool Spectrum: Mekong Peacock (186°) + Sea-Glass "N" (189°) ---
  peacock: '#005F69',       // Primary CTA surface (7.39:1 AAA vs white)
  peacockDark: '#00474F',   // Deep text on soft Sea-Glass surfaces (6.74:1+ AA+)
  peacockPressed: '#004C54',
  seaGlass: '#77B2BD',      // Exact lower-half "N" hue (189°, mid-tone gradient & active border)
  seaGlassDeep: '#5F9CA8',
  seaGlassSoft: '#EDF6F8',  // Soft tinted active chip, secondary action & KPI surface
  seaGlassBorder: '#C3DFE5',

  // --- Warm Antique Brass Counterpoint (Recall, Selected Lead, Warm Highlights) ---
  accent: '#9C6B3B',
  accentDark: '#7A4F26',
  accentLight: '#D4B083',
  accentSoft: '#F8F2EA',
  accentBorder: '#DEC8B0',

  // --- Backwards-compatible brand aliases mapped cleanly to Peacock & Sea-Glass ---
  brand50: '#EDF6F8',
  brand200: '#C3DFE5',
  brand300: '#77B2BD',
  brand600: '#005F69', // Primary links & interactive accents (7.39:1 AAA on white)
  brand700: '#005F69', // Primary Staff CTA surface (Mekong Peacock)
  mist: '#F4F8F9',     // Bright Porcelain daylight canvas
  mist2: '#E6F0F2',    // Recessed porcelain-mist tray / segment track
  muted: '#3F5B5F',    // High-contrast readable metadata ink (7.17:1 AAA on white, 6.62:1 AA+ on canvas)
  line: '#DDE9EC',     // Crisp architectural porcelain hairline

  // --- Backwards-compatible aliases across all screens ---
  text: '#0B2A2F',
  white: '#FFFFFF',
  blue: '#005F69',
  bg: '#F4F8F9',
  placeholder: '#506B70', // 5.44:1 AA+ on inputBg #F7FAFB for outdoor readability
  pillSurface: '#E6F0F2',

  surface: '#FFFFFF',
  surfaceGlass: 'rgba(255, 255, 255, 0.98)',       // Crisp sunlight-legible porcelain card over fixed emblem
  surfaceGlassSoft: 'rgba(255, 255, 255, 0.94)',   // High-clarity KPI strip & top pill controls
  surfaceGlassBorder: '#C5DCE1',                   // Crisp jade-porcelain hairline rim for outdoor contrast
  surfaceSubtle: '#F7FAFB',
  inputBg: '#F7FAFB',
  border: '#DDE9EC',
  borderInput: '#CFE0E4',
  brandBlue: '#005F69',
  brandBlueSoft: '#EDF6F8',
  brandBlueBorder: '#77B2BD',

  // --- Mẫu 1 Ngọc Bích Sương Mai (verified csstools.io jade / turquoise harmonies) ---
  jadeBgTop: '#E4F7F4',
  jadeBgMid: '#F2FAF9',
  jadeBgBottom: '#E8F6F5',
  jadeTiffany: '#81D8D0',  // csstools.io Tiffany Blue
  jadePersian: '#00A693',  // csstools.io Persian Green
  jadeLightSea: '#20B2AA', // csstools.io Light Sea Green
  jadePine: '#01796F',     // csstools.io Pine Green
  jadePaleTurq: '#AFEEEE', // csstools.io Pale Turquoise
  jadeAquaMist: '#80D0C7', // csstools.io Aqua Splash mist

  // --- Functional Semantic Status (Pine Emerald / Warm Brass / Terracotta) ---
  success: '#157A5E',
  successStrong: '#11644D',
  successBg: '#B7E4D5',
  successSoft: '#EAF9F4',

  error: '#B53E28',       // 5.12:1 AA+ on errorSoft #FDF0ED · 5.70:1 on white
  errorDark: '#A63622',   // 5.95:1 AA+ deep terracotta for compact alert badges
  errorBright: '#D6634B',
  errorBg: '#F0C5BC',
  errorSoft: '#FDF0ED',

  warning: '#C2410C',       // Burnt Terracotta Orange — 4.75:1 AA on #FFF3EB, 5.17:1 on white, separated from Technician Brass (#8E661A)
  warningBright: '#EA580C', // Vibrant burnt orange dot/border accent
  warningBg: '#F7C6A3',     // Apricot border clearly distinct from Brass #E1C99D
  warningSoft: '#FFF3EB',   // Soft warm apricot tint clearly distinct from Brass #F2E9D9

  info: '#526C70',
  infoBg: '#E6F0F2',

  backdrop: 'rgba(11, 42, 47, 0.56)',
  navy: '#0B2A2F',
  navyLine: '#2B4549',
  navyMuted: '#526C70',
} as const;

export const STAFF_CONTENT: ViewStyle = {
  width: '100%',
  maxWidth: 720,
  alignSelf: 'center',
};

export const AUTOMOTIVE = {
  midnight: '#0B2A2F',
  authBackground: '#007B77',
  steel: '#526C70',
  canvas: '#EDF8F7',
  border: '#DDE9EC',
  glass: 'rgba(255, 255, 255, 0.94)',
  cardGlass: 'rgba(255, 255, 255, 0.98)',
  headerFrosted: 'rgba(244, 251, 250, 0.90)',
  glassHighlight: '#FFFFFF',
  active: '#E6F0F2',
  blue: '#005F69',
  accent: '#9C6B3B',
  accentLight: '#D4B083',
  stage: '#ECF3F5',
  panelRadius: 22,
  surfaceGradient: 'linear-gradient(180deg, #F4F8F9 0%, #EDF4F6 100%)',
  stageGradient: 'linear-gradient(155deg, #F7FAFB 0%, #E6F0F2 100%)',
  darkStageGradient: 'linear-gradient(180deg, #06181D 0%, #0A282E 52%, #143B42 86%, #18424A 100%)',
  canopyGradient: 'linear-gradient(180deg, #FFFFFF 0%, #F4FAFB 100%)',
  canopyTop: '#FFFFFF',
  canopyBottom: '#F4FAFB',
  canopyBorder: '#D4E6EA',
  canopyGlass: '#EDF6F8',
  canopyGlassActive: '#E2F1F4',
  canopyLine: '#C3DFE5',
  canopyRim: '#D4E6EA',
  canopyMuted: '#526C70',
  canopyAccent: '#77B2BD',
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
    lineHeight: 40,
    letterSpacing: -0.45,
  },
  h1: {
    fontFamily: FONTS.extraBold,
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.35,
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
      shadowColor: '#0B2A2F',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: { elevation: 1 },
    default: {},
  }) as ViewStyle,
  modal: Platform.select({
    ios: {
      shadowColor: '#0B2A2F',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.16,
      shadowRadius: 28,
    },
    android: { elevation: 10 },
    default: {},
  }) as ViewStyle,
  floating: Platform.select({
    ios: {
      shadowColor: '#0B2A2F',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 18,
    },
    android: { elevation: 6 },
    default: {},
  }) as ViewStyle,
};

// ============================================================================
// PER-ROLE COLOR THEMES — Tokenized across 3 Appearance Modes (Day · Dusk · Night)
//   - Light (Day) : Ngọc Bích (#005F69) · Hổ Phách Đồng Thau (#8E661A) · Lam Thép (#2E5090)
//   - Dusk        : Chiều dịu (giảm chói cuối chiều 16h–18h, WCAG AA/AAA)
//   - Dark (Night): Ý tưởng 1 — Slate Peacock Studio (#0E1315 → #1A2225 → #2E3B40)
//                   Thẻ tên trầm (#0F4C55/#4E3712/#1E3866) · Trạng thái bật (#4FD69C)
//                   Màu nhấn bấm được (#5CD3E3/#E5B454/#7DA6E8) · Đăng xuất (#FF9C8C / #3A201E)
// ============================================================================
export type RoleThemeKey = 'SERVICE_ADVISOR' | 'TECHNICIAN' | 'CAR_SALES_STAFF';

export interface RoleThemePalette {
  key: RoleThemeKey;
  mode: ThemeMode;
  isDark: boolean;
  statusBarStyle: 'dark' | 'light';
  logoVariant: 'light' | 'dark';
  label: string;
  // Core ink & metadata text (every text/surface pair >= 4.5:1 WCAG AA)
  ink: string;
  ink3: string;
  muted: string;
  placeholder: string;
  // Primary CTA fill (always muted deep brand surface in dark/dusk) & on-primary ink
  primary: string;
  primaryDark: string; // High-contrast clickable accent text/icon on cards & soft pills
  primaryPressed: string;
  interactiveAccent: string;
  onPrimary: string;
  // Dedicated muted Staff Badge card surface (never bright neon cyan slab in dark mode)
  badgeBg: string;
  badgeBgEnd: string;
  badgeInk: string;
  // Mid-tone accents & active rims
  accent: string;
  accentDeep: string;
  // 3-tier Surface Hierarchy (Canvas -> Card/Surface -> Border/Line)
  canvas: string;
  surface: string;
  surfaceSubtle: string;
  inputBg: string;
  soft: string;
  softActive: string;
  border: string;
  line: string;
  borderInput: string;
  mist: string;
  mist2: string;
  stage: string;
  switchOffTrack: string;
  backdrop: string;
  // Semantic status tokens (dedicated dark/dusk tones >= 7:1 on dark cards)
  success: string;
  successStrong: string;
  successSoft: string;
  successBg: string;
  error: string;
  errorDark: string;
  errorSoft: string;
  errorBg: string;
  warning: string;
  warningBright: string;
  warningSoft: string;
  warningBg: string;
  // Translucent chrome & glass cards
  headerFrosted: string;
  cardGlass: string;
  glassSoft: string;
  glassBorder: string;
  canopyBorder: string;
  dividerAlpha: string;
  dividerHairline: string;
  // Fixed watermark backdrop
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  glowTop: string;
  glowMid: string;
  glowBot: string;
  fadeOut: string;
  logoA: string;
  logoB: string;
  logoC: string;
  roadA: string;
  // Liquid Glass droplet refraction & glow
  dockGlowCore: string;
  dockGlowMid: string;
  dockGlowEdge: string;
  dockPillEnd: string;
  dockRimShade: string;
  dockRimHighlight: string;
  dockRimBounce: string;
  dockSpecularTint: string;
  dockLensBorder: string;
  dockGlassBg: string;
  dockBubbleTop: string;
  dockBubbleBot: string;
  segmentTrackBg: string;
  shadowTint: string;
}

const LIGHT_SEMANTICS = {
  mode: 'day' as const,
  isDark: false,
  statusBarStyle: 'dark' as const,
  logoVariant: 'light' as const,
  surface: COLORS.surface,
  surfaceSubtle: COLORS.surfaceSubtle,
  inputBg: COLORS.inputBg,
  placeholder: COLORS.placeholder,
  onPrimary: COLORS.white,
  badgeInk: COLORS.white,
  switchOffTrack: '#CBD8DC',
  backdrop: COLORS.backdrop,
  success: COLORS.success,
  successStrong: COLORS.successStrong,
  successSoft: COLORS.successSoft,
  successBg: COLORS.successBg,
  error: COLORS.error,
  errorDark: COLORS.errorDark,
  errorSoft: COLORS.errorSoft,
  errorBg: COLORS.errorBg,
  warning: COLORS.warning,
  warningBright: COLORS.warningBright,
  warningSoft: COLORS.warningSoft,
  warningBg: COLORS.warningBg,
  dockGlassBg: 'rgba(255, 255, 255, 0.84)',
  dockBubbleTop: '#FFFFFF',
  dockBubbleBot: '#F2F9FA',
  segmentTrackBg: 'rgba(230, 240, 242, 0.88)',
};

export const ROLE_THEMES: Record<RoleThemeKey, RoleThemePalette> = {
  SERVICE_ADVISOR: {
    ...LIGHT_SEMANTICS,
    key: 'SERVICE_ADVISOR',
    label: 'Ngọc Bích',
    ink: COLORS.ink,
    ink3: COLORS.ink3,
    muted: COLORS.muted,
    primary: COLORS.peacock,
    primaryDark: COLORS.peacockDark,
    primaryPressed: COLORS.peacockPressed,
    interactiveAccent: COLORS.peacock,
    badgeBg: COLORS.peacock,
    badgeBgEnd: COLORS.peacockDark,
    accent: COLORS.seaGlass,
    accentDeep: COLORS.seaGlassDeep,
    soft: COLORS.seaGlassSoft,
    softActive: '#E2F1F4',
    border: COLORS.seaGlassBorder,
    line: COLORS.line,
    borderInput: COLORS.borderInput,
    mist: COLORS.mist,
    mist2: COLORS.mist2,
    canvas: AUTOMOTIVE.canvas,
    stage: AUTOMOTIVE.stage,
    headerFrosted: AUTOMOTIVE.headerFrosted,
    cardGlass: COLORS.surfaceGlass,
    glassSoft: COLORS.surfaceGlassSoft,
    glassBorder: COLORS.surfaceGlassBorder,
    canopyBorder: AUTOMOTIVE.canopyBorder,
    dividerAlpha: 'rgba(0, 95, 105, 0.14)',
    dividerHairline: 'rgba(0, 95, 105, 0.10)',
    bgTop: COLORS.jadeBgTop,
    bgMid: COLORS.jadeBgMid,
    bgBottom: COLORS.jadeBgBottom,
    glowTop: COLORS.jadeTiffany,
    glowMid: COLORS.jadePaleTurq,
    glowBot: COLORS.jadeAquaMist,
    fadeOut: '#EDF9F7',
    logoA: COLORS.jadePersian,
    logoB: COLORS.jadeLightSea,
    logoC: COLORS.jadeTiffany,
    roadA: COLORS.jadePine,
    dockGlowCore: '#5EE3F2',
    dockGlowMid: '#6FD8E5',
    dockGlowEdge: '#77B2BD',
    dockPillEnd: '#ECFAF9',
    dockRimShade: '#08404A',
    dockRimHighlight: '#073A44',
    dockRimBounce: '#7CEEF8',
    dockSpecularTint: '#C8F6FC',
    dockLensBorder: 'rgba(119, 178, 189, 0.35)',
    shadowTint: 'rgba(11, 42, 47, 0.05)',
  },
  TECHNICIAN: {
    ...LIGHT_SEMANTICS,
    key: 'TECHNICIAN',
    label: 'Hổ Phách Đồng Thau',
    ink: '#2A2213',
    ink3: '#4A3D26',
    muted: '#665A45',
    primary: '#8E661A',       // 5.17:1 AA vs white (csstools.io #6B4B0F scale)
    primaryDark: '#6B4B0F',   // 7.96:1 AAA vs white · 6.60:1 AA+ on #F2E9D9
    primaryPressed: '#765414',
    interactiveAccent: '#6B4B0F',
    badgeBg: '#6B4B0F',
    badgeBgEnd: '#543B0B',
    accent: '#C7A05C',
    accentDeep: '#A57E3B',
    soft: '#F2E9D9',
    softActive: '#EAE0CE',
    border: '#E1C99D',
    line: '#E8DAC2',
    borderInput: '#DFCCB0',
    mist: '#FBF7F0',
    mist2: '#F2E9D9',
    canvas: '#F8F3EA',
    stage: '#F2E9D9',
    headerFrosted: 'rgba(252, 249, 244, 0.92)',
    cardGlass: 'rgba(255, 255, 255, 0.98)',
    glassSoft: 'rgba(255, 255, 255, 0.94)',
    glassBorder: '#DECBAE',
    canopyBorder: '#E5D3B3',
    dividerAlpha: 'rgba(142, 102, 26, 0.16)',
    dividerHairline: 'rgba(142, 102, 26, 0.11)',
    bgTop: '#F8F3EA',
    bgMid: '#FCF9F4',
    bgBottom: '#F2E9D9',
    glowTop: '#E5CFA6',
    glowMid: '#F2E4C9',
    glowBot: '#DFC79C',
    fadeOut: '#FCF9F4',
    logoA: '#B5893C',
    logoB: '#C7A05C',
    logoC: '#E1C99D',
    roadA: '#8E661A',
    dockGlowCore: '#E8C582',
    dockGlowMid: '#DAB26C',
    dockGlowEdge: '#C7A05C',
    dockPillEnd: '#F8F3EA',
    dockRimShade: '#4A3309',
    dockRimHighlight: '#3D2A07',
    dockRimBounce: '#F0D5A0',
    dockSpecularTint: '#FBF1DC',
    dockLensBorder: 'rgba(199, 160, 92, 0.42)',
    dockBubbleBot: '#FAF4E8',
    segmentTrackBg: 'rgba(242, 233, 217, 0.88)',
    shadowTint: 'rgba(42, 34, 19, 0.06)',
  },
  CAR_SALES_STAFF: {
    ...LIGHT_SEMANTICS,
    key: 'CAR_SALES_STAFF',
    label: 'Xanh Lam Thép',
    ink: '#13203A',
    ink3: '#2E3F61',
    muted: '#4D5D78',
    primary: '#2E5090',       // 7.88:1 AAA vs white (csstools.io YInMn Blue)
    primaryDark: '#2D487B',   // 9.03:1 AAA vs white
    primaryPressed: '#233F74',
    interactiveAccent: '#2E5090',
    badgeBg: '#2D487B',
    badgeBgEnd: '#213863',
    accent: '#6F8EC6',
    accentDeep: '#4A6FB5',
    soft: '#E3E6EE',
    softActive: '#D8DDE9',
    border: '#C7D0E0',
    line: '#D6DCE8',
    borderInput: '#C5CEE0',
    mist: '#F4F6FA',
    mist2: '#E5E9F2',
    canvas: '#ECF0F8',
    stage: '#E5E9F2',
    headerFrosted: 'rgba(245, 247, 251, 0.92)',
    cardGlass: 'rgba(255, 255, 255, 0.98)',
    glassSoft: 'rgba(255, 255, 255, 0.94)',
    glassBorder: '#C3CEDF',
    canopyBorder: '#CDD5E4',
    dividerAlpha: 'rgba(46, 80, 144, 0.14)',
    dividerHairline: 'rgba(46, 80, 144, 0.10)',
    bgTop: '#ECF0F8',
    bgMid: '#F5F7FB',
    bgBottom: '#E3E8F2',
    glowTop: '#B6C2D8',
    glowMid: '#DCE3F0',
    glowBot: '#C7D0E0',
    fadeOut: '#F5F7FB',
    logoA: '#2E5090',
    logoB: '#4A6FB5',
    logoC: '#A5B8D9',
    roadA: '#2D487B',
    dockGlowCore: '#8BB2F0',
    dockGlowMid: '#7A9ED8',
    dockGlowEdge: '#6F8EC6',
    dockPillEnd: '#EEF2FA',
    dockRimShade: '#1B315A',
    dockRimHighlight: '#16284B',
    dockRimBounce: '#B8CEF5',
    dockSpecularTint: '#E1EAF9',
    dockLensBorder: 'rgba(111, 142, 198, 0.38)',
    dockBubbleBot: '#EEF2FA',
    segmentTrackBg: 'rgba(229, 233, 242, 0.88)',
    shadowTint: 'rgba(19, 32, 58, 0.06)',
  },
};

const DUSK_SEMANTICS = {
  mode: 'dusk' as const,
  isDark: true,
  statusBarStyle: 'light' as const,
  logoVariant: 'dark' as const,
  switchOffTrack: '#39464C',
  backdrop: 'rgba(6, 10, 12, 0.68)',
  success: '#5AE0A7',
  successStrong: '#5AE0A7',
  successSoft: '#1D3F35',
  successBg: '#2C6252',
  error: '#FFA899',
  errorDark: '#FFA899',
  errorSoft: '#472826',
  errorBg: '#663935',
  warning: '#FDBA74',
  warningBright: '#FB923C',
  warningSoft: '#442618',
  warningBg: '#7A4226',
};

const NIGHT_SEMANTICS = {
  mode: 'night' as const,
  isDark: true,
  statusBarStyle: 'light' as const,
  logoVariant: 'dark' as const,
  switchOffTrack: '#2B363B',
  backdrop: 'rgba(4, 7, 9, 0.76)',
  success: '#4FD69C',
  successStrong: '#4FD69C',
  successSoft: '#143329',
  successBg: '#245646',
  error: '#FF9C8C',
  errorDark: '#FF9C8C',
  errorSoft: '#3A201E',
  errorBg: '#5B322E',
  warning: '#FDBA74',
  warningBright: '#FB923C',
  warningSoft: '#381E12',
  warningBg: '#6B3820',
};

export const ROLE_THEMES_DUSK: Record<RoleThemeKey, RoleThemePalette> = {
  SERVICE_ADVISOR: {
    ...DUSK_SEMANTICS,
    key: 'SERVICE_ADVISOR',
    label: 'Ngọc Bích · Chiều dịu',
    ink: '#EEF4F6',
    ink3: '#CAD8DC',
    muted: '#ABBBC1',
    placeholder: '#99AAB0',
    primary: '#13535D',
    primaryDark: '#67DBE9',
    primaryPressed: '#0E424A',
    interactiveAccent: '#67DBE9',
    onPrimary: '#EEF4F6',
    badgeBg: '#13535D',
    badgeBgEnd: '#0E3F47',
    badgeInk: '#EEF4F6',
    accent: '#67DBE9',
    accentDeep: '#3296A4',
    canvas: '#1B2428',
    surface: '#263237',
    surfaceSubtle: '#212C31',
    inputBg: '#212C31',
    soft: '#1E3A40',
    softActive: '#24474F',
    border: '#3D4E55',
    line: '#3D4E55',
    borderInput: '#465A62',
    mist: '#212C31',
    mist2: '#1E282C',
    stage: '#212C31',
    headerFrosted: 'rgba(27, 36, 40, 0.92)',
    cardGlass: 'rgba(38, 50, 55, 0.94)',
    glassSoft: 'rgba(38, 50, 55, 0.88)',
    glassBorder: '#3D4E55',
    canopyBorder: '#3D4E55',
    dividerAlpha: 'rgba(103, 219, 233, 0.18)',
    dividerHairline: 'rgba(171, 187, 193, 0.16)',
    bgTop: '#1B2428',
    bgMid: '#1F2A2F',
    bgBottom: '#182024',
    glowTop: '#26535C',
    glowMid: '#1D3E45',
    glowBot: '#21474F',
    fadeOut: '#1B2428',
    logoA: '#357E89',
    logoB: '#4A9BA7',
    logoC: '#67DBE9',
    roadA: '#235E67',
    dockGlowCore: '#67DBE9',
    dockGlowMid: '#3CB8C7',
    dockGlowEdge: '#237A86',
    dockPillEnd: '#263237',
    dockRimShade: '#0C1417',
    dockRimHighlight: '#3D4E55',
    dockRimBounce: '#67DBE9',
    dockSpecularTint: '#48747D',
    dockLensBorder: 'rgba(103, 219, 233, 0.34)',
    dockGlassBg: 'rgba(33, 44, 49, 0.92)',
    dockBubbleTop: '#2C3D44',
    dockBubbleBot: '#223036',
    segmentTrackBg: 'rgba(27, 36, 40, 0.92)',
    shadowTint: 'rgba(0, 0, 0, 0.28)',
  },
  TECHNICIAN: {
    ...DUSK_SEMANTICS,
    key: 'TECHNICIAN',
    label: 'Đồng Thau · Chiều dịu',
    ink: '#F4EFE7',
    ink3: '#D8CEBF',
    muted: '#BDB3A3',
    placeholder: '#ADA292',
    primary: '#5B4015',
    primaryDark: '#F0C066',
    primaryPressed: '#473210',
    interactiveAccent: '#F0C066',
    onPrimary: '#F4EFE7',
    badgeBg: '#5B4015',
    badgeBgEnd: '#443010',
    badgeInk: '#F4EFE7',
    accent: '#F0C066',
    accentDeep: '#B5893C',
    canvas: '#221E19',
    surface: '#2F2A23',
    surfaceSubtle: '#29241E',
    inputBg: '#29241E',
    soft: '#3E3322',
    softActive: '#4B3E29',
    border: '#494136',
    line: '#494136',
    borderInput: '#564C3F',
    mist: '#29241E',
    mist2: '#25201A',
    stage: '#29241E',
    headerFrosted: 'rgba(34, 30, 25, 0.92)',
    cardGlass: 'rgba(47, 42, 35, 0.94)',
    glassSoft: 'rgba(47, 42, 35, 0.88)',
    glassBorder: '#494136',
    canopyBorder: '#494136',
    dividerAlpha: 'rgba(240, 192, 102, 0.18)',
    dividerHairline: 'rgba(189, 179, 163, 0.16)',
    bgTop: '#221E19',
    bgMid: '#27221C',
    bgBottom: '#1E1A16',
    glowTop: '#56411E',
    glowMid: '#403118',
    glowBot: '#4A381B',
    fadeOut: '#221E19',
    logoA: '#8E661A',
    logoB: '#B5893C',
    logoC: '#F0C066',
    roadA: '#6B4B0F',
    dockGlowCore: '#F0C066',
    dockGlowMid: '#C79A48',
    dockGlowEdge: '#8E661A',
    dockPillEnd: '#2F2A23',
    dockRimShade: '#14110D',
    dockRimHighlight: '#494136',
    dockRimBounce: '#F0C066',
    dockSpecularTint: '#7A6136',
    dockLensBorder: 'rgba(240, 192, 102, 0.34)',
    dockGlassBg: 'rgba(41, 36, 30, 0.92)',
    dockBubbleTop: '#3B342A',
    dockBubbleBot: '#2E2820',
    segmentTrackBg: 'rgba(34, 30, 25, 0.92)',
    shadowTint: 'rgba(0, 0, 0, 0.28)',
  },
  CAR_SALES_STAFF: {
    ...DUSK_SEMANTICS,
    key: 'CAR_SALES_STAFF',
    label: 'Lam Thép · Chiều dịu',
    ink: '#EFF3FA',
    ink3: '#CBD5E6',
    muted: '#AEBBD1',
    placeholder: '#9AA8BF',
    primary: '#233F72',
    primaryDark: '#8CB4F2',
    primaryPressed: '#1B3159',
    interactiveAccent: '#8CB4F2',
    onPrimary: '#EFF3FA',
    badgeBg: '#233F72',
    badgeBgEnd: '#1A3059',
    badgeInk: '#EFF3FA',
    accent: '#8CB4F2',
    accentDeep: '#567EC2',
    canvas: '#1B212E',
    surface: '#262F41',
    surfaceSubtle: '#212938',
    inputBg: '#212938',
    soft: '#22324D',
    softActive: '#2A3E5F',
    border: '#3C4A64',
    line: '#3C4A64',
    borderInput: '#465674',
    mist: '#212938',
    mist2: '#1E2533',
    stage: '#212938',
    headerFrosted: 'rgba(27, 33, 46, 0.92)',
    cardGlass: 'rgba(38, 47, 65, 0.94)',
    glassSoft: 'rgba(38, 47, 65, 0.88)',
    glassBorder: '#3C4A64',
    canopyBorder: '#3C4A64',
    dividerAlpha: 'rgba(140, 180, 242, 0.18)',
    dividerHairline: 'rgba(174, 187, 209, 0.16)',
    bgTop: '#1B212E',
    bgMid: '#202736',
    bgBottom: '#171D29',
    glowTop: '#2E4670',
    glowMid: '#243759',
    glowBot: '#293F66',
    fadeOut: '#1B212E',
    logoA: '#3D62A6',
    logoB: '#5E84C7',
    logoC: '#8CB4F2',
    roadA: '#2D487B',
    dockGlowCore: '#8CB4F2',
    dockGlowMid: '#648FD4',
    dockGlowEdge: '#3B60A3',
    dockPillEnd: '#262F41',
    dockRimShade: '#101520',
    dockRimHighlight: '#3C4A64',
    dockRimBounce: '#8CB4F2',
    dockSpecularTint: '#4F6A99',
    dockLensBorder: 'rgba(140, 180, 242, 0.34)',
    dockGlassBg: 'rgba(33, 41, 56, 0.92)',
    dockBubbleTop: '#303C54',
    dockBubbleBot: '#252F42',
    segmentTrackBg: 'rgba(27, 33, 46, 0.92)',
    shadowTint: 'rgba(0, 0, 0, 0.28)',
  },
};

export const ROLE_THEMES_NIGHT: Record<RoleThemeKey, RoleThemePalette> = {
  // Ý tưởng 1 · Slate Peacock Studio (EXACT approved user color table)
  SERVICE_ADVISOR: {
    ...NIGHT_SEMANTICS,
    key: 'SERVICE_ADVISOR',
    label: 'Ngọc Bích · Tối',
    ink: '#E8EEF0',
    ink3: '#C3D0D5',
    muted: '#9DACB2',
    placeholder: '#8C9BA1',
    primary: '#0F4C55',
    primaryDark: '#5CD3E3',
    primaryPressed: '#0B3B42',
    interactiveAccent: '#5CD3E3',
    onPrimary: '#E8EEF0',
    badgeBg: '#0F4C55',
    badgeBgEnd: '#0B3940',
    badgeInk: '#E8EEF0',
    accent: '#5CD3E3',
    accentDeep: '#2A8996',
    canvas: '#0E1315',
    surface: '#1A2225',
    surfaceSubtle: '#141B1E',
    inputBg: '#141B1E',
    soft: '#133138',
    softActive: '#183E47',
    border: '#2E3B40',
    line: '#2E3B40',
    borderInput: '#37474D',
    mist: '#141B1E',
    mist2: '#12181A',
    stage: '#141B1E',
    headerFrosted: 'rgba(14, 19, 21, 0.93)',
    cardGlass: 'rgba(26, 34, 37, 0.95)',
    glassSoft: 'rgba(26, 34, 37, 0.88)',
    glassBorder: '#2E3B40',
    canopyBorder: '#2E3B40',
    dividerAlpha: 'rgba(92, 211, 227, 0.18)',
    dividerHairline: 'rgba(157, 172, 178, 0.15)',
    bgTop: '#0E1315',
    bgMid: '#12181B',
    bgBottom: '#0B1012',
    glowTop: '#15444D',
    glowMid: '#103138',
    glowBot: '#133940',
    fadeOut: '#0E1315',
    logoA: '#226E78',
    logoB: '#358E9A',
    logoC: '#5CD3E3',
    roadA: '#0F4C55',
    dockGlowCore: '#5CD3E3',
    dockGlowMid: '#31A7B8',
    dockGlowEdge: '#1A6874',
    dockPillEnd: '#1A2225',
    dockRimShade: '#06090A',
    dockRimHighlight: '#2E3B40',
    dockRimBounce: '#5CD3E3',
    dockSpecularTint: '#365C64',
    dockLensBorder: 'rgba(92, 211, 227, 0.34)',
    dockGlassBg: 'rgba(22, 29, 32, 0.94)',
    dockBubbleTop: '#223136',
    dockBubbleBot: '#192428',
    segmentTrackBg: 'rgba(14, 19, 21, 0.92)',
    shadowTint: 'rgba(0, 0, 0, 0.36)',
  },
  TECHNICIAN: {
    ...NIGHT_SEMANTICS,
    key: 'TECHNICIAN',
    label: 'Đồng Thau · Tối',
    ink: '#F0ECE4',
    ink3: '#D3CBBF',
    muted: '#B0A798',
    placeholder: '#9E9586',
    primary: '#4E3712',
    primaryDark: '#E5B454',
    primaryPressed: '#3D2B0E',
    interactiveAccent: '#E5B454',
    onPrimary: '#F0ECE4',
    badgeBg: '#4E3712',
    badgeBgEnd: '#3A290D',
    badgeInk: '#F0ECE4',
    accent: '#E5B454',
    accentDeep: '#A67D32',
    canvas: '#12110E',
    surface: '#1F1D18',
    surfaceSubtle: '#181612',
    inputBg: '#181612',
    soft: '#332815',
    softActive: '#41331B',
    border: '#38342B',
    line: '#38342B',
    borderInput: '#464035',
    mist: '#181612',
    mist2: '#151310',
    stage: '#181612',
    headerFrosted: 'rgba(18, 17, 14, 0.93)',
    cardGlass: 'rgba(31, 29, 24, 0.95)',
    glassSoft: 'rgba(31, 29, 24, 0.88)',
    glassBorder: '#38342B',
    canopyBorder: '#38342B',
    dividerAlpha: 'rgba(229, 180, 84, 0.18)',
    dividerHairline: 'rgba(176, 167, 152, 0.15)',
    bgTop: '#12110E',
    bgMid: '#171512',
    bgBottom: '#0F0E0B',
    glowTop: '#473415',
    glowMid: '#332510',
    glowBot: '#3D2C12',
    fadeOut: '#12110E',
    logoA: '#7F5C1E',
    logoB: '#A67D32',
    logoC: '#E5B454',
    roadA: '#4E3712',
    dockGlowCore: '#E5B454',
    dockGlowMid: '#BA8F3C',
    dockGlowEdge: '#7A591B',
    dockPillEnd: '#1F1D18',
    dockRimShade: '#090806',
    dockRimHighlight: '#38342B',
    dockRimBounce: '#E5B454',
    dockSpecularTint: '#665028',
    dockLensBorder: 'rgba(229, 180, 84, 0.34)',
    dockGlassBg: 'rgba(27, 25, 21, 0.94)',
    dockBubbleTop: '#2E2920',
    dockBubbleBot: '#231F18',
    segmentTrackBg: 'rgba(18, 17, 14, 0.92)',
    shadowTint: 'rgba(0, 0, 0, 0.36)',
  },
  CAR_SALES_STAFF: {
    ...NIGHT_SEMANTICS,
    key: 'CAR_SALES_STAFF',
    label: 'Lam Thép · Tối',
    ink: '#EAEFF7',
    ink3: '#C5D0E2',
    muted: '#9DAAC0',
    placeholder: '#8D9AB0',
    primary: '#1E3866',
    primaryDark: '#7DA6E8',
    primaryPressed: '#162B4F',
    interactiveAccent: '#7DA6E8',
    onPrimary: '#EAEFF7',
    badgeBg: '#1E3866',
    badgeBgEnd: '#162B4F',
    badgeInk: '#EAEFF7',
    accent: '#7DA6E8',
    accentDeep: '#4B72B3',
    canvas: '#0E121A',
    surface: '#19202D',
    surfaceSubtle: '#131924',
    inputBg: '#131924',
    soft: '#1A2942',
    softActive: '#223554',
    border: '#2D394E',
    line: '#2D394E',
    borderInput: '#38465F',
    mist: '#131924',
    mist2: '#111620',
    stage: '#131924',
    headerFrosted: 'rgba(14, 18, 26, 0.93)',
    cardGlass: 'rgba(25, 32, 45, 0.95)',
    glassSoft: 'rgba(25, 32, 45, 0.88)',
    glassBorder: '#2D394E',
    canopyBorder: '#2D394E',
    dividerAlpha: 'rgba(125, 166, 232, 0.18)',
    dividerHairline: 'rgba(157, 170, 192, 0.15)',
    bgTop: '#0E121A',
    bgMid: '#121721',
    bgBottom: '#0B0F16',
    glowTop: '#21375E',
    glowMid: '#182845',
    glowBot: '#1D3052',
    fadeOut: '#0E121A',
    logoA: '#31528F',
    logoB: '#4B72B3',
    logoC: '#7DA6E8',
    roadA: '#1E3866',
    dockGlowCore: '#7DA6E8',
    dockGlowMid: '#5680C7',
    dockGlowEdge: '#2E5090',
    dockPillEnd: '#19202D',
    dockRimShade: '#070A0F',
    dockRimHighlight: '#2D394E',
    dockRimBounce: '#7DA6E8',
    dockSpecularTint: '#3D547C',
    dockLensBorder: 'rgba(125, 166, 232, 0.34)',
    dockGlassBg: 'rgba(21, 27, 39, 0.94)',
    dockBubbleTop: '#253147',
    dockBubbleBot: '#1B2436',
    segmentTrackBg: 'rgba(14, 18, 26, 0.92)',
    shadowTint: 'rgba(0, 0, 0, 0.36)',
  },
};

export const ROLE_THEMES_BY_MODE: Record<ThemeMode, Record<RoleThemeKey, RoleThemePalette>> = {
  day: ROLE_THEMES,
  dusk: ROLE_THEMES_DUSK,
  night: ROLE_THEMES_NIGHT,
};

export function getRoleThemePalette(
  role: RoleThemeKey,
  mode: ThemeMode = 'day',
): RoleThemePalette {
  return ROLE_THEMES_BY_MODE[mode]?.[role] ?? ROLE_THEMES[role];
}
