export type ExteriorCameraPresetId = '3/4' | 'front' | 'side' | 'rear' | 'top';
export type DetailCameraPresetId = 'interior' | 'wheel' | 'engine' | 'lights';
export type CameraPresetId = ExteriorCameraPresetId | DetailCameraPresetId;
export type PaintFinishId = 'gloss' | 'metallic' | 'satin' | 'matte';

export interface PaintFinishOption {
  id: PaintFinishId;
  name: string;
  subtitle: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

export interface Model3DProfile {
  url: string;
  label: string;
  /** Tên material thân xe chính để đổi màu sơn thực tế theo bảng màu Toyota. */
  paint: string[];
}

export interface DetailViewOption {
  id: DetailCameraPresetId;
  label: string;
  subtitle: string;
  stageHint: string;
}

export const PAINT_FINISHES: PaintFinishOption[] = [
  {
    id: 'gloss',
    name: 'Sơn bóng',
    subtitle: 'Lớp sơn bóng gương tiêu chuẩn',
    metalness: 0.42,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  },
  {
    id: 'metallic',
    name: 'Ánh kim',
    subtitle: 'Hạt nhũ ánh kim sâu dưới lớp phủ',
    metalness: 0.74,
    roughness: 0.14,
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

export const EXTERIOR_CAMERA_PRESETS: Array<{
  id: ExteriorCameraPresetId;
  label: string;
}> = [
  { id: '3/4', label: '3/4' },
  { id: 'front', label: 'Đầu xe' },
  { id: 'side', label: 'Thân xe' },
  { id: 'rear', label: 'Đuôi xe' },
  { id: 'top', label: 'Trên cao' },
];

export const DETAIL_CAMERA_PRESETS: DetailViewOption[] = [
  {
    id: 'interior',
    label: 'Nội thất',
    subtitle: 'Khoang lái & taplo',
    stageHint: 'Trong khoang lái · Kéo để quan sát 360°',
  },
  {
    id: 'wheel',
    label: 'Mâm xe',
    subtitle: 'La-zăng & phanh',
    stageHint: 'Cận cảnh mâm hợp kim & cụm phanh',
  },
  {
    id: 'engine',
    label: 'Khoang máy',
    subtitle: 'Mở nắp ca-pô',
    stageHint: 'Nắp ca-pô đang mở · Kéo để xem động cơ',
  },
  {
    id: 'lights',
    label: 'Đèn & Ca-lăng',
    subtitle: 'Cụm đèn trước',
    stageHint: 'Cận cảnh đèn chiếu sáng & lưới tản nhiệt',
  },
];

/** Ánh xạ chính xác 8 dòng xe Toyota -> 8 file GLB mới nhất có sẵn trong `public/models/`. */
export const MODEL_3D_PROFILES: Record<string, Model3DProfile> = {
  vios: {
    url: '/models/vios-2018.glb',
    label: 'Toyota Vios 3D',
    paint: ['V18_PaintPearlWhite'],
  },
  'corolla-altis': {
    url: '/models/corolla-altis-2018.glb',
    label: 'Toyota Corolla Altis 3D',
    paint: ['body'],
  },
  camry: {
    url: '/models/camry-2025.glb',
    label: 'Toyota Camry 2025 3D',
    paint: ['CarPaint'],
  },
  'corolla-cross': {
    url: '/models/corolla-cross-2026.glb',
    label: 'Toyota Corolla Cross 2026 3D',
    paint: ['M_Paint_089_TrangNgocTrai'],
  },
  'veloz-cross': {
    url: '/models/veloz-2022.glb',
    label: 'Toyota Veloz Cross 3D',
    paint: ['Veloz_Body_PlatinumWhitePearl'],
  },
  'innova-cross': {
    url: '/models/innova-zenix-2023.glb',
    label: 'Toyota Innova Cross 3D',
    paint: ['Attitude_Black_pbr_shader53'],
  },
  fortuner: {
    url: '/models/fortuner-2025.glb',
    label: 'Toyota Fortuner 2025 3D',
    paint: ['Ext_CarPaint', 'Ext_RoofPaint'],
  },
  hilux: {
    url: '/models/hilux-2026.glb',
    label: 'Toyota Hilux 2026 3D',
    paint: [
      'PAINT_089_WhitePearl',
      'PAINT_218_Black',
      'PAINT_1L0_Silver',
      'PAINT_5C7_Yellow',
      'PAINT_1M2_Grey',
    ],
  },
};
