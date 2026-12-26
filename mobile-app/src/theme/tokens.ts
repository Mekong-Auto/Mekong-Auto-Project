// src/theme/tokens.ts
import { Platform, ViewStyle } from 'react-native';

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
  muted: '#526C70',    // Calm readable metadata ink (5.7:1 AA+ on white)
  line: '#DDE9EC',     // Crisp architectural porcelain hairline

  // --- Backwards-compatible aliases across all screens ---
  text: '#0B2A2F',
  white: '#FFFFFF',
  blue: '#005F69',
  bg: '#F4F8F9',
  placeholder: '#506B70', // 5.44:1 AA+ on inputBg #F7FAFB for outdoor readability
  pillSurface: '#E6F0F2',

  surface: '#FFFFFF',
  surfaceGlass: 'rgba(255, 255, 255, 0.89)',       // ~90% crisp porcelain glass over fixed jade emblem
  surfaceGlassSoft: 'rgba(255, 255, 255, 0.80)',   // Translucent KPI strip & top pill controls
  surfaceGlassBorder: 'rgba(205, 229, 232, 0.92)', // Subtle jade-porcelain hairline rim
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

  warning: '#8A5A20',
  warningBright: '#B07B3C',
  warningBg: '#E6CFAF',
  warningSoft: '#F8F2EA',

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
  glass: 'rgba(255, 255, 255, 0.88)',
  cardGlass: 'rgba(255, 255, 255, 0.89)',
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
// PER-ROLE COLOR THEMES (Ý tưởng 1 — Đồng Thau & Lam Thép, verified csstools.io)
//   - SERVICE_ADVISOR : Ngọc Bích (Peacock Jade #005F69 — giữ nguyên gốc)
//   - TECHNICIAN      : Hổ Phách Đồng Thau (Warm Amber-Bronze #8E661A — Split-Complement của #0F5D6B)
//   - CAR_SALES_STAFF : Xanh Lam Thép (Steel Sapphire #2E5090 — YInMn Blue)
// ============================================================================
export type RoleThemeKey = 'SERVICE_ADVISOR' | 'TECHNICIAN' | 'CAR_SALES_STAFF';

export interface RoleThemePalette {
  key: RoleThemeKey;
  label: string;
  // Core ink & metadata text
  ink: string;
  ink3: string;
  muted: string;
  // Primary interactive actions (WCAG AA/AAA vs white)
  primary: string;
  primaryDark: string;
  primaryPressed: string;
  // Mid-tone accents & active rims
  accent: string;
  accentDeep: string;
  // Soft tinted surfaces & architectural hairlines
  soft: string;
  softActive: string;
  border: string;
  line: string;
  borderInput: string;
  mist: string;
  mist2: string;
  canvas: string;
  stage: string;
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
  shadowTint: string;
}

export const ROLE_THEMES: Record<RoleThemeKey, RoleThemePalette> = {
  SERVICE_ADVISOR: {
    key: 'SERVICE_ADVISOR',
    label: 'Ngọc Bích',
    ink: COLORS.ink,
    ink3: COLORS.ink3,
    muted: COLORS.muted,
    primary: COLORS.peacock,
    primaryDark: COLORS.peacockDark,
    primaryPressed: COLORS.peacockPressed,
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
    key: 'TECHNICIAN',
    label: 'Hổ Phách Đồng Thau',
    ink: '#2A2213',
    ink3: '#4A3D26',
    muted: '#665A45',
    primary: '#8E661A',       // 5.17:1 AA vs white (csstools.io #6B4B0F scale)
    primaryDark: '#6B4B0F',   // 7.96:1 AAA vs white
    primaryPressed: '#765414',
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
    headerFrosted: 'rgba(252, 249, 244, 0.91)',
    cardGlass: 'rgba(255, 255, 255, 0.90)',
    glassSoft: 'rgba(255, 255, 255, 0.82)',
    glassBorder: 'rgba(225, 201, 157, 0.78)',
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
    shadowTint: 'rgba(42, 34, 19, 0.06)',
  },
  CAR_SALES_STAFF: {
    key: 'CAR_SALES_STAFF',
    label: 'Xanh Lam Thép',
    ink: '#13203A',
    ink3: '#2E3F61',
    muted: '#4D5D78',
    primary: '#2E5090',       // 7.88:1 AAA vs white (csstools.io YInMn Blue)
    primaryDark: '#2D487B',   // 9.03:1 AAA vs white
    primaryPressed: '#233F74',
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
    headerFrosted: 'rgba(245, 247, 251, 0.91)',
    cardGlass: 'rgba(255, 255, 255, 0.90)',
    glassSoft: 'rgba(255, 255, 255, 0.82)',
    glassBorder: 'rgba(199, 208, 224, 0.88)',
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
    shadowTint: 'rgba(19, 32, 58, 0.06)',
  },
};
