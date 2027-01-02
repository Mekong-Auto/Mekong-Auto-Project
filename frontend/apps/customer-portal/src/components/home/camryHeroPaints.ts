export interface CamryPaintPreset {
  code: string;
  name: string;
  hex: string;
  image: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export const CAMRY_HERO_PAINTS: CamryPaintPreset[] = [
  {
    code: '3U5',
    name: 'Đỏ cảm xúc',
    hex: '#b81622',
    image: '/images/vehicles/camry/colors/3u5-red.webp',
    metalness: 0.48,
    roughness: 0.05,
    clearcoat: 1.0,
  },
  {
    code: '089',
    name: 'Trắng ngọc trai',
    hex: '#eef0f4',
    image: '/images/vehicles/camry/colors/089-white.webp',
    metalness: 0.28,
    roughness: 0.05,
    clearcoat: 1.0,
  },
  {
    code: '218',
    name: 'Đen ánh kim',
    hex: '#161a22',
    image: '/images/vehicles/camry/colors/218-black.webp',
    metalness: 0.56,
    roughness: 0.045,
    clearcoat: 1.0,
  },
  {
    code: '1L5',
    name: 'Xám ánh kim',
    hex: '#525a64',
    image: '/images/vehicles/camry/colors/1l5-dark-gray.webp',
    metalness: 0.72,
    roughness: 0.09,
    clearcoat: 1.0,
  },
  {
    code: '1H5',
    name: 'Xám ánh bạc',
    hex: '#a4abb4',
    image: '/images/vehicles/camry/colors/1h5-silver-gray.webp',
    metalness: 0.76,
    roughness: 0.10,
    clearcoat: 1.0,
  },
];
