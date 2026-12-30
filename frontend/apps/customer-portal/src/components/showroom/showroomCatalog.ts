import { findModel, modelColors } from '../../data/catalog';
import type { PaintFinishId } from '../vehicle/configurator3dOptions';

export type ShowroomEnvId = 'bright' | 'dark' | 'sunset' | 'night';

export type ShowroomCameraPresetId =
  | 'hero'
  | 'front'
  | 'side'
  | 'rear'
  | 'top'
  | 'cockpit'
  | 'rearCabin'
  | 'engine'
  | 'trunk'
  | 'wheel';

export type ShowroomPanelKey =
  | 'hood'
  | 'trunk'
  | 'doorFL'
  | 'doorFR'
  | 'doorRL'
  | 'doorRR'
  | 'sunroof';

export type ShowroomTurnMode = 'off' | 'left' | 'right' | 'hazard';

export type ShowroomTourId = 'reveal' | 'interiorTour' | 'nightCruise' | 'explodedReel';

export interface ShowroomCarSpec {
  id: string;
  modelCode: string;
  name: string;
  shortName: string;
  badge: string;
  segment: string;
  shortSegment: string;
  powertrain: string;
  priceLabel: string;
  glb: string;
  paintMats: string[];
  roofMats: string[];
  defaultColor: string;
}

export interface ShowroomPaintOption {
  code: string;
  name: string;
  hex: string;
  /** Màu 2 tông nóc đen chính hãng (VD: Fortuner Legender 2PS / 2VN). */
  twoToneRoof?: boolean;
}

export interface ShowroomFinishPreset {
  id: PaintFinishId;
  name: string;
  tag?: string;
  subtitle: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

export interface ShowroomEnvPreset {
  id: ShowroomEnvId;
  label: string;
  subtitle: string;
  hudTheme: 'light' | 'dark';
  bg: number;
  fog: number;
  floor: number;
  floorRough: number;
  ringColor: number;
  ringOpacity: number;
  roadDashColor: number;
  envInt: number;
  keyColor: number;
  keyInt: number;
  fillColor: number;
  fillInt: number;
  rimColor: number;
  rimInt: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  exposure: number;
  beamScale: number;
  allowBloom: boolean;
}

export interface ShowroomTourMeta {
  id: ShowroomTourId;
  title: string;
  subtitle: string;
  durationSec: number;
}

/** 8 dòng xe Toyota chính hãng dùng thẳng các file `.glb` đã chuẩn hoá nội thất trong `public/models/`. */
export const SHOWROOM_FLEET: ShowroomCarSpec[] = [
  {
    id: 'camry_2025',
    modelCode: 'camry',
    name: 'Toyota Camry',
    shortName: 'Camry',
    badge: 'Hybrid',
    segment: 'D-Sedan',
    shortSegment: 'D-Sedan',
    powertrain: '2.5L Dynamic Force Hybrid',
    priceLabel: '1,22 tỷ',
    glb: '/models/camry-2025.glb',
    paintMats: ['CarPaint'],
    roofMats: [],
    defaultColor: '3U5',
  },
  {
    id: 'fortuner_2025',
    modelCode: 'fortuner',
    name: 'Toyota Fortuner',
    shortName: 'Fortuner',
    badge: 'Legender',
    segment: 'D-SUV 7 chỗ',
    shortSegment: 'D-SUV',
    powertrain: '2.8L GD Turbo Diesel · 4×4',
    priceLabel: '1,055 tỷ',
    glb: '/models/fortuner-2025.glb',
    paintMats: ['Ext_CarPaint'],
    roofMats: ['Ext_RoofPaint'],
    defaultColor: '2PS',
  },
  {
    id: 'corolla_cross_2026',
    modelCode: 'corolla-cross',
    name: 'Toyota Corolla Cross',
    shortName: 'Corolla Cross',
    badge: 'Bán chạy',
    segment: 'C-SUV Hybrid',
    shortSegment: 'C-SUV',
    powertrain: '1.8L Hybrid Electric · e-CVT',
    priceLabel: '755 triệu',
    glb: '/models/corolla-cross-2026.glb',
    paintMats: ['M_Paint_089_TrangNgocTrai'],
    roofMats: [],
    defaultColor: '089',
  },
  {
    id: 'innova_zenix_2023',
    modelCode: 'innova-cross',
    name: 'Toyota Innova Cross',
    shortName: 'Innova Cross',
    badge: 'Hybrid',
    segment: 'C-MPV 7 chỗ',
    shortSegment: 'C-MPV',
    powertrain: '2.0L Hybrid TNGA-C',
    priceLabel: '730 triệu',
    glb: '/models/innova-zenix-2023.glb',
    paintMats: ['Attitude_Black_pbr_shader53'],
    roofMats: [],
    defaultColor: '218',
  },
  {
    id: 'altis_2018',
    modelCode: 'corolla-altis',
    name: 'Toyota Corolla Altis',
    shortName: 'Corolla Altis',
    badge: 'Hybrid',
    segment: 'C-Sedan',
    shortSegment: 'C-Sedan',
    powertrain: '1.8L Dual VVT-i / Hybrid',
    priceLabel: '725 triệu',
    glb: '/models/corolla-altis-2018.glb',
    paintMats: ['body'],
    roofMats: [],
    defaultColor: '089',
  },
  {
    id: 'veloz_2022',
    modelCode: 'veloz-cross',
    name: 'Toyota Veloz Cross',
    shortName: 'Veloz Cross',
    badge: '7 chỗ',
    segment: 'B-MPV 7 chỗ',
    shortSegment: 'B-MPV',
    powertrain: '1.5L Dual VVT-i · D-CVT',
    priceLabel: '638 triệu',
    glb: '/models/veloz-2022.glb',
    paintMats: ['Veloz_Body_PlatinumWhitePearl'],
    roofMats: [],
    defaultColor: '089',
  },
  {
    id: 'hilux_2026',
    modelCode: 'hilux',
    name: 'Toyota Hilux',
    shortName: 'Hilux',
    badge: '4×4',
    segment: 'Bán tải 4×4',
    shortSegment: 'Bán tải',
    powertrain: '2.8L GD Turbo Diesel',
    priceLabel: '632 triệu',
    glb: '/models/hilux-2026.glb',
    paintMats: [
      'PAINT_089_WhitePearl',
      'PAINT_218_Black',
      'PAINT_1L0_Silver',
      'PAINT_5C7_Yellow',
      'PAINT_1M2_Grey',
    ],
    roofMats: [],
    defaultColor: '089',
  },
  {
    id: 'vios_2018',
    modelCode: 'vios',
    name: 'Toyota Vios',
    shortName: 'Vios',
    badge: 'Phổ thông',
    segment: 'B-Sedan',
    shortSegment: 'B-Sedan',
    powertrain: '1.5L Dual VVT-i · CVT',
    priceLabel: '458 triệu',
    glb: '/models/vios-2018.glb',
    paintMats: ['V18_PaintPearlWhite'],
    roofMats: [],
    defaultColor: '089',
  },
];

/** 10 màu sơn ngoại thất chính hãng Toyota Việt Nam. */
export const SHOWROOM_PAINTS: ShowroomPaintOption[] = [
  { code: '089', name: 'Trắng Ngọc Trai', hex: '#eceff4' },
  { code: '040', name: 'Trắng Sứ', hex: '#f7f8fa' },
  { code: '218', name: 'Đen Ánh Kim', hex: '#13161c' },
  { code: '1D6', name: 'Bạc Ánh Kim', hex: '#aeb5bf' },
  { code: '1G3', name: 'Xám Đô Thị', hex: '#49505a' },
  { code: '3U5', name: 'Đỏ Ánh Kim', hex: '#b3121f' },
  { code: '3T3', name: 'Đỏ Đô', hex: '#6e101b' },
  { code: '8W7', name: 'Xanh Đen', hex: '#162a47' },
  { code: '8X8', name: 'Xanh Ánh Bạc', hex: '#5a7084' },
  { code: '4X7', name: 'Nâu Đồng', hex: '#4c382e' },
];

export const SHOWROOM_FINISHES: ShowroomFinishPreset[] = [
  {
    id: 'gloss',
    name: 'Sơn bóng',
    tag: 'Mặc định',
    subtitle: 'Lớp sơn bóng gương tiêu chuẩn',
    metalness: 0.42,
    roughness: 0.075,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  },
  {
    id: 'metallic',
    name: 'Ánh kim',
    subtitle: 'Hạt nhũ ánh kim sâu dưới lớp phủ',
    metalness: 0.74,
    roughness: 0.13,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  },
  {
    id: 'satin',
    name: 'Bán mờ',
    subtitle: 'Lớp phủ lụa ánh mịn sang trọng',
    metalness: 0.45,
    roughness: 0.36,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  },
  {
    id: 'matte',
    name: 'Nhám mờ',
    subtitle: 'Bề mặt nhám thể thao không chói',
    metalness: 0.18,
    roughness: 0.68,
    clearcoat: 0.0,
    clearcoatRoughness: 0.65,
  },
];

export const SHOWROOM_ENVS: Record<ShowroomEnvId, ShowroomEnvPreset> = {
  bright: {
    id: 'bright',
    label: 'Showroom sáng',
    subtitle: 'Chuẩn studio Mekong',
    hudTheme: 'light',
    bg: 0xf1f4f8,
    fog: 0xf1f4f8,
    floor: 0xf7f9fc,
    floorRough: 0.46,
    ringColor: 0x0a0c10,
    ringOpacity: 0.08,
    roadDashColor: 0x94a3b8,
    envInt: 1.1,
    keyColor: 0xffffff,
    keyInt: 2.35,
    fillColor: 0xedf4ff,
    fillInt: 1.1,
    rimColor: 0xffffff,
    rimInt: 0.95,
    hemiSky: 0xffffff,
    hemiGround: 0xcbd5e1,
    hemiInt: 0.95,
    exposure: 1.04,
    beamScale: 0.14,
    allowBloom: false,
  },
  dark: {
    id: 'dark',
    label: 'Showroom tối',
    subtitle: 'Nổi bật độ bóng sơn',
    hudTheme: 'dark',
    bg: 0x0c0f16,
    fog: 0x0c0f16,
    floor: 0x131822,
    floorRough: 0.32,
    ringColor: 0xffffff,
    ringOpacity: 0.12,
    roadDashColor: 0x475569,
    envInt: 0.95,
    keyColor: 0xfff8f0,
    keyInt: 2.55,
    fillColor: 0x8bb8ff,
    fillInt: 0.9,
    rimColor: 0xdce8ff,
    rimInt: 1.55,
    hemiSky: 0xdce6f5,
    hemiGround: 0x161922,
    hemiInt: 0.55,
    exposure: 1.1,
    beamScale: 0.95,
    allowBloom: true,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    subtitle: 'Ánh chiều ấm áp',
    hudTheme: 'dark',
    bg: 0x1b141a,
    fog: 0x1b141a,
    floor: 0x211920,
    floorRough: 0.28,
    ringColor: 0xffd2a6,
    ringOpacity: 0.14,
    roadDashColor: 0x785964,
    envInt: 0.85,
    keyColor: 0xffa85c,
    keyInt: 3.25,
    fillColor: 0x6f8ec9,
    fillInt: 0.95,
    rimColor: 0xffc68f,
    rimInt: 1.9,
    hemiSky: 0xffcda3,
    hemiGround: 0x1d1724,
    hemiInt: 0.65,
    exposure: 1.14,
    beamScale: 0.88,
    allowBloom: true,
  },
  night: {
    id: 'night',
    label: 'Đêm đô thị',
    subtitle: 'Ngắm đèn pha LED',
    hudTheme: 'dark',
    bg: 0x06080e,
    fog: 0x06080e,
    floor: 0x0b0f18,
    floorRough: 0.16,
    ringColor: 0x93c5fd,
    ringOpacity: 0.16,
    roadDashColor: 0x3b82f6,
    envInt: 0.42,
    keyColor: 0x8cc2ff,
    keyInt: 1.15,
    fillColor: 0x3b6df6,
    fillInt: 0.42,
    rimColor: 0x99d1ff,
    rimInt: 1.85,
    hemiSky: 0x3b5882,
    hemiGround: 0x080a0f,
    hemiInt: 0.3,
    exposure: 1.08,
    beamScale: 1.35,
    allowBloom: true,
  },
};

export const SHOWROOM_TOURS: ShowroomTourMeta[] = [
  {
    id: 'reveal',
    title: 'Giới thiệu tổng thể',
    subtitle: 'Bật đèn chào mừng, mở cửa, ca-pô & cốp xe',
    durationSec: 18,
  },
  {
    id: 'interiorTour',
    title: 'Nội thất & Khoang máy',
    subtitle: 'Vào khoang lái xoay vô-lăng, xem động cơ & cốp',
    durationSec: 18,
  },
  {
    id: 'nightCruise',
    title: 'Chạy thử ban đêm',
    subtitle: 'Bật đèn pha trên phố đêm & lăn bánh 60 km/h',
    durationSec: 16,
  },
  {
    id: 'explodedReel',
    title: 'Khám phá kết cấu 3D',
    subtitle: 'Tách cụm cấu tạo thân vỏ, cabin & động cơ 360°',
    durationSec: 15,
  },
];

export const SHOWROOM_EXTERIOR_CAMERAS: Array<{ id: ShowroomCameraPresetId; label: string }> = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Đầu xe' },
  { id: 'side', label: 'Thân xe' },
  { id: 'rear', label: 'Đuôi xe' },
  { id: 'top', label: 'Trên cao' },
];

export const SHOWROOM_DETAIL_CAMERAS: Array<{ id: ShowroomCameraPresetId; label: string }> = [
  { id: 'cockpit', label: 'Khoang lái' },
  { id: 'rearCabin', label: 'Ghế sau' },
  { id: 'engine', label: 'Khoang máy' },
  { id: 'trunk', label: 'Cốp xe' },
  { id: 'wheel', label: 'Mâm & Phanh' },
];

/**
 * Lấy đúng bảng màu sơn ngoại thất chính hãng của từng dòng xe từ `src/data/catalog.ts`,
 * đảm bảo khách chỉnh màu trong Showroom 3D khớp 100% với màu thực tế trên trang chi tiết xe.
 */
export function getShowroomPaintsForModel(modelCode: string): ShowroomPaintOption[] {
  const model = findModel(modelCode);
  if (!model) return SHOWROOM_PAINTS;
  const cols = modelColors(model);
  if (cols.length === 0) return SHOWROOM_PAINTS;
  return cols.map((c) => ({
    code: c.code,
    name: c.name,
    hex: c.hex,
    twoToneRoof: /nóc đen/i.test(c.name),
  }));
}

export function isLightPaintHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 180;
}

export function findShowroomCarIndex(modelCode?: string | null): number {
  if (!modelCode) return 0;
  const normalized = modelCode.trim().toLowerCase();
  const idx = SHOWROOM_FLEET.findIndex(
    (c) => c.modelCode === normalized || c.id === normalized,
  );
  return idx >= 0 ? idx : 0;
}
