/**
 * Catalogue Customer Portal — 3 dòng xe / 12 phiên bản.
 * Mỗi phiên bản có bảng màu và bộ ảnh gallery riêng (kể cả khi dùng chung ngoại hình),
 * tất cả lấy từ đúng kho ảnh của bộ xe đó.
 */

export type Segment = 'Sedan' | 'SUV' | 'Bán tải';

export interface ColorOption {
  code: string;
  name: string;
  hex: string;
  image: string;
  /** Phụ phí màu đặc biệt so với giá niêm yết của phiên bản (VND). */
  priceDelta?: number;
}

export interface Spec {
  label: string;
  value: string;
}

export interface Feature {
  title: string;
  description: string;
  image: string;
}

export type GalleryGroup = 'Ngoại thất' | 'Nội thất' | 'Tính năng';

export interface GalleryItem {
  src: string;
  alt: string;
  group: GalleryGroup;
}

export interface Trim {
  id: string;
  name: string;
  year: number;
  price: number;
  highlights: string[];
  colors: ColorOption[];
  gallery: GalleryItem[];
}

export interface VehicleModelDetail {
  id: number;
  modelCode: string;
  name: string;
  segment: Segment;
  tagline: string;
  description: string;
  badge?: string;
  priceFrom: number;
  priceTo: number;
  cardImage: string;
  trims: Trim[];
  specs: Spec[];
  features: Feature[];
}

const img = (name: string) => `/images/catalog/${name}`;
const g = (file: string, alt: string, group: GalleryGroup): GalleryItem => ({
  src: img(file),
  alt,
  group,
});

/* ------------------------------------------------------------------ màu xe */

/**
 * Màu xe theo bảng giá niêm yết của hãng: mã màu chính hãng nằm trong `code`,
 * phụ phí màu đặc biệt (Trắng ngọc trai 089, Đỏ 3U5, Xám 1L5) nằm trong `priceDelta`.
 */
const color = (
  code: string,
  name: string,
  hex: string,
  file: string,
  priceDelta?: number,
): ColorOption => ({
  code,
  name,
  hex,
  image: img(`cutout-${file}.webp`),
  priceDelta,
});

// 2.5HV 2024: 4 màu — ảnh cắt tương ứng 2022101016842-1..4
const camry2024Colors = [
  color('089', 'Trắng ngọc trai', '#eef0f2', 'camry2024-089', 8_000_000),
  color('218', 'Đen 218', '#15171b', 'camry2024-218'),
  color('222', 'Đen 222', '#0c0e11', 'camry2024-222'),
  color('3T3', 'Đỏ', '#9e1119', 'camry2024-3t3'),
];

// 2.0Q 2025
const camry2025Colors = [
  color('089', 'Trắng ngọc trai', '#eef0f2', 'camry2025-089', 12_000_000),
  color('218', 'Đen', '#15171b', 'camry2025-218'),
  color('1L5', 'Xám ánh kim', '#565d65', 'camry2025-1l5', 12_000_000),
  color('1H5', 'Xám ánh bạc', '#a9aeb4', 'camry2025-1h5'),
  color('3U5', 'Đỏ', '#b0161f', 'camry2025-3u5', 12_000_000),
];

// HEV Luxury / HEV Premium 2026
const camry2026Colors = [
  color('089', 'Trắng ngọc trai', '#eef0f2', 'camry2026-089', 12_000_000),
  color('218', 'Đen', '#15171b', 'camry2026-218'),
  color('1L5', 'Xám ánh kim', '#565d65', 'camry2026-1l5', 12_000_000),
  color('1H5', 'Xám ánh bạc', '#a9aeb4', 'camry2026-1h5'),
  color('3U5', 'Đỏ', '#b0161f', 'camry2026-3u5', 12_000_000),
];

// Corolla Cross 2023 (1.8G / 1.8V)
const cross2023Colors = [
  color('1K3', 'Xám', '#9aa6b2', 'cross2023-1k3'),
  color('218', 'Đen', '#15171b', 'cross2023-218'),
  color('4X7', 'Nâu', '#5a4034', 'cross2023-4x7'),
  color('8X2', 'Xanh', '#1e4fd8', 'cross2023-8x2'),
  color('1K0', 'Bạc', '#c3c7cb', 'cross2023-1k0'),
  color('3R3', 'Đỏ', '#a5121b', 'cross2023-3r3'),
  color('089', 'Trắng ngọc trai', '#eef0f2', 'cross2023-089', 8_000_000),
];

// Corolla Cross 2026 (1.8V xăng / 1.8HEV)
const cross2026Colors = [
  color('1H5', 'Xám ánh bạc', '#8d9298', 'cross2026-1h5'),
  color('3U5', 'Đỏ', '#b0161f', 'cross2026-3u5', 8_000_000),
  color('218', 'Đen', '#15171b', 'cross2026-218'),
  color('089', 'Trắng ngọc trai', '#eef0f2', 'cross2026-089', 8_000_000),
  color('1K3', 'Xám', '#4b5560', 'cross2026-1k3'),
];

// Hilux Adventure 2024
const hiluxAdvColors = [
  color('089', 'Trắng ngọc trai', '#eef0f2', 'hiluxadv-089', 8_000_000),
  color('1L0', 'Bạc', '#b9bdc2', 'hiluxadv-1l0'),
  color('218', 'Đen', '#15171b', 'hiluxadv-218'),
  color('1G3', 'Xám', '#3c4147', 'hiluxadv-1g3'),
  color('8X2', 'Xanh', '#1e4fd8', 'hiluxadv-8x2'),
  color('4R8', 'Cam ánh kim', '#c0561f', 'hiluxadv-4r8'),
  color('3U5', 'Đỏ', '#b0161f', 'hiluxadv-3u5'),
];

// Hilux 2026 (Standard / Pro / Trailhunter)
const hilux2026Colors = [
  color('089', 'Trắng ngọc trai', '#eef0f2', 'hilux2026-089', 8_000_000),
  color('218', 'Đen', '#15171b', 'hilux2026-218'),
  color('1L0', 'Bạc', '#b9bdc2', 'hilux2026-1l0'),
  color('5C7', 'Vàng', '#c79a3b', 'hilux2026-5c7'),
  color('1M2', 'Xám', '#5f656b', 'hilux2026-1m2'),
];

/* ----------------------------------------------- gallery theo từng phiên bản */

const camry2024Gallery: GalleryItem[] = [
  g('camry2024-g1.webp', 'Camry 2.5HV trong hầm', 'Ngoại thất'),
  g('camry2024-g2.webp', 'Camry 2.5HV bên thảm cỏ', 'Ngoại thất'),
  g('camry2024-g3.webp', 'Camry 2.5HV trong sân', 'Ngoại thất'),
  g('camry2024-g4.webp', 'Camry 2.5HV trên phố đêm', 'Ngoại thất'),
  g('camry2024-int-1.webp', 'Khoang lái Camry 2.5HV', 'Nội thất'),
  g('camry2024-int-2.webp', 'Hàng ghế sau Camry 2.5HV', 'Nội thất'),
  g('camry2024-feat-1.webp', 'Cấu trúc khung gầm Camry', 'Tính năng'),
];

const camry2025Gallery: GalleryItem[] = [
  g('camry2025-g1.webp', 'Camry 2.0Q trên phố', 'Ngoại thất'),
  g('camry2025-g2.webp', 'Camry 2.0Q trên đường', 'Ngoại thất'),
  g('camry2025-g3.webp', 'Camry 2.0Q trong công viên', 'Ngoại thất'),
  g('camry2025-g4.webp', 'Camry 2.0Q ven hàng cọ', 'Ngoại thất'),
  g('camry2025-int-1.webp', 'Khoang lái Camry 2.0Q', 'Nội thất'),
  g('camry2025-int-2.webp', 'Bảng táp-lô Camry 2.0Q', 'Nội thất'),
  g('camry2025-feat-1.webp', 'Cụm đèn hậu Camry 2.0Q', 'Tính năng'),
];

const camryLuxuryGallery: GalleryItem[] = [
  g('camry2026-g1.webp', 'Camry HEV Luxury trên phố', 'Ngoại thất'),
  g('camry2026-g2.webp', 'Camry HEV Luxury bên hồ', 'Ngoại thất'),
  g('camry2026-g3.webp', 'Camry HEV Luxury góc sau', 'Ngoại thất'),
  g('camry2026-int-1.webp', 'Khoang lái Camry HEV Luxury', 'Nội thất'),
  g('camry2026-int-3.webp', 'Màn hình trung tâm Camry HEV Luxury', 'Nội thất'),
  g('camry-engine.webp', 'Động cơ hybrid Camry', 'Tính năng'),
];

const camryPremiumGallery: GalleryItem[] = [
  g('camry2026-g4.webp', 'Camry HEV Premium bên đường', 'Ngoại thất'),
  g('camry2026-g5.webp', 'Camry HEV Premium trước dinh thự', 'Ngoại thất'),
  g('camry2026-g7.webp', 'Camry HEV Premium góc sau', 'Ngoại thất'),
  g('camry2026-int-2.webp', 'Hàng ghế sau Camry HEV Premium', 'Nội thất'),
  g('camry2026-int-4.webp', 'Bảng táp-lô Camry HEV Premium', 'Nội thất'),
  g('feature-camry.webp', 'Cảnh báo điểm mù Camry HEV', 'Tính năng'),
];

const cross2023GGallery: GalleryItem[] = [
  g('cross2023-g1.webp', 'Corolla Cross 1.8G trên đường', 'Ngoại thất'),
  g('cross2023-g2.webp', 'Corolla Cross 1.8G trên đường đất', 'Ngoại thất'),
  g('cross2023-g3.webp', 'Corolla Cross 1.8G lúc hoàng hôn', 'Ngoại thất'),
  g('cross2023-int-1.webp', 'Khoang lái Corolla Cross 1.8G', 'Nội thất'),
  g('cross2023-int-2.webp', 'Hàng ghế sau Corolla Cross 1.8G', 'Nội thất'),
  g('cross2023-feat-1.webp', 'Cụm đèn trước Corolla Cross 1.8G', 'Tính năng'),
];

const cross2023VGallery: GalleryItem[] = [
  g('cross2023-g4.webp', 'Corolla Cross 1.8V trên phố đêm', 'Ngoại thất'),
  g('cross2023-g5.webp', 'Corolla Cross 1.8V trên đường núi', 'Ngoại thất'),
  g('cross2023-g6.webp', 'Corolla Cross 1.8V góc nghiêng', 'Ngoại thất'),
  g('cross2023-int-3.webp', 'Bảng táp-lô Corolla Cross 1.8V', 'Nội thất'),
  g('cross2023-int-4.webp', 'Khoang hành lý Corolla Cross 1.8V', 'Nội thất'),
  g('cross2023-feat-2.webp', 'Mâm xe Corolla Cross 1.8V', 'Tính năng'),
];

const cross2026VGallery: GalleryItem[] = [
  g('cross2026-g1.webp', 'Corolla Cross 1.8V lúc hoàng hôn', 'Ngoại thất'),
  g('cross2026-g2.webp', 'Corolla Cross 1.8V trên đường núi', 'Ngoại thất'),
  g('cross2026-g6.webp', 'Corolla Cross 1.8V trên đường đất', 'Ngoại thất'),
  g('cross2026-int-1.webp', 'Khoang lái Corolla Cross 1.8V', 'Nội thất'),
  g('cross2026-int-2.webp', 'Hàng ghế sau Corolla Cross 1.8V', 'Nội thất'),
  g('cross2026-feat-1.webp', 'Hỗ trợ phanh khẩn cấp Corolla Cross 1.8V', 'Tính năng'),
];

const cross2026HevGallery: GalleryItem[] = [
  g('cross2026-g3.webp', 'Corolla Cross 1.8HEV màu đỏ', 'Ngoại thất'),
  g('cross2026-g4.webp', 'Corolla Cross 1.8HEV ven biển', 'Ngoại thất'),
  g('cross2026-g5.webp', 'Corolla Cross 1.8HEV góc sau', 'Ngoại thất'),
  g('cross2026-int-3.webp', 'Khoang lái Corolla Cross 1.8HEV', 'Nội thất'),
  g('cross2026-int-4.webp', 'Màn hình giải trí Corolla Cross 1.8HEV', 'Nội thất'),
  g('cross2026-feat-2.webp', 'Mâm xe Corolla Cross 1.8HEV', 'Tính năng'),
];

const hilux2024Gallery: GalleryItem[] = [
  g('hilux2024-g1.webp', 'Hilux Adventure lúc hoàng hôn', 'Ngoại thất'),
  g('hilux2024-g2.webp', 'Hilux Adventure ven biển', 'Ngoại thất'),
  g('hilux2024-g3.webp', 'Hilux Adventure trên đường đất', 'Ngoại thất'),
  g('hilux2024-int-1.webp', 'Khoang lái Hilux Adventure', 'Nội thất'),
  g('hilux2024-int-2.webp', 'Hàng ghế sau Hilux Adventure', 'Nội thất'),
  g('hilux2024-feat-1.webp', 'Khoang tải Hilux Adventure', 'Tính năng'),
];

const hiluxStandardGallery: GalleryItem[] = [
  g('hilux2026-g1.webp', 'Hilux 2.8 Standard trên bãi đá', 'Ngoại thất'),
  g('hilux2026-g2.webp', 'Hilux 2.8 Standard góc nghiêng', 'Ngoại thất'),
  g('hilux2026-g3.webp', 'Hilux 2.8 Standard góc sau', 'Ngoại thất'),
  g('hilux2026-int-1.webp', 'Khoang lái Hilux 2.8 Standard', 'Nội thất'),
  g('hilux2026-int-2.webp', 'Hàng ghế sau Hilux 2.8 Standard', 'Nội thất'),
];

const hiluxProGallery: GalleryItem[] = [
  g('hilux2026-g5.webp', 'Hilux 2.8 Pro trên đường', 'Ngoại thất'),
  g('hilux2026-g6.webp', 'Hilux 2.8 Pro trước dinh thự', 'Ngoại thất'),
  g('hilux2026-g7.webp', 'Hilux 2.8 Pro trên đường núi', 'Ngoại thất'),
  g('hilux2026-int-3.webp', 'Màn hình trung tâm Hilux 2.8 Pro', 'Nội thất'),
  g('hilux2026-int-4.webp', 'Cửa gió hàng ghế sau Hilux 2.8 Pro', 'Nội thất'),
];

const hiluxTrailhunterGallery: GalleryItem[] = [
  g('hilux2026-g8.webp', 'Hilux Trailhunter trên bãi đá', 'Ngoại thất'),
  g('hilux2026-g9.webp', 'Hilux Trailhunter bên sông', 'Ngoại thất'),
  g('hilux2026-g4.webp', 'Hilux Trailhunter ven biển', 'Ngoại thất'),
  g('hilux2026-int-1.webp', 'Khoang lái Hilux Trailhunter', 'Nội thất'),
  g('hilux-chassis.webp', 'Kết cấu khung gầm Hilux Trailhunter', 'Tính năng'),
];

/* --------------------------------------------------------------- dòng xe */

type ModelInput = Omit<VehicleModelDetail, 'priceFrom' | 'priceTo' | 'id'>;

function model(input: ModelInput, id: number): VehicleModelDetail {
  const prices = input.trims.map((trim) => trim.price);
  return { ...input, id, priceFrom: Math.min(...prices), priceTo: Math.max(...prices) };
}

export const vehicleModels: VehicleModelDetail[] = [
  model(
    {
      modelCode: 'camry',
      name: 'Toyota Camry',
      segment: 'Sedan',
      tagline: 'Chuẩn mực của sự tĩnh lặng',
      description:
        'Camry kết hợp hệ truyền động hybrid tiết kiệm với khoang nội thất cách âm vượt trội. Bốn phiên bản trải từ 2.0Q đến HEV Premium 2026, tất cả đều dành cho những hành trình dài nơi sự êm ái và an toàn quan trọng hơn mọi thứ khác.',
      badge: 'Hybrid',
      cardImage: img('camry2025-g1.webp'),
      trims: [
        {
          id: 'camry-2-0q',
          name: '2.0Q',
          year: 2025,
          price: 1_220_000_000,
          highlights: ['Động cơ 2.0L', 'Toyota Safety Sense', 'Màn hình 12,3 inch'],
          colors: camry2025Colors,
          gallery: camry2025Gallery,
        },
        {
          id: 'camry-2-5hv',
          name: '2.5HV',
          year: 2024,
          price: 1_495_000_000,
          highlights: ['Hybrid 2.5L', 'Cửa sổ trời', 'Ghế da thông hơi'],
          colors: camry2024Colors,
          gallery: camry2024Gallery,
        },
        {
          id: 'camry-hev-luxury',
          name: 'HEV Luxury',
          year: 2026,
          price: 1_530_000_000,
          highlights: ['Hybrid thế hệ 5', 'Camera 360', 'Ghế da thông hơi'],
          colors: camry2026Colors,
          gallery: camryLuxuryGallery,
        },
        {
          id: 'camry-hev-premium',
          name: 'HEV Premium',
          year: 2026,
          price: 1_460_000_000,
          highlights: ['HUD 10 inch', 'Âm thanh 9 loa JBL', 'Cửa sổ trời toàn cảnh'],
          colors: camry2026Colors,
          gallery: camryPremiumGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.920 × 1.840 × 1.445 mm' },
        { label: 'Chiều dài cơ sở', value: '2.825 mm' },
        { label: 'Động cơ', value: '2.0L / 2.5L Hybrid' },
        { label: 'Công suất tối đa', value: '169 kW (230 hp)' },
        { label: 'Hộp số', value: 'CVT / e-CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '4,2 – 4,4 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Khoang hành lý', value: '524 L' },
      ],
      features: [
        {
          title: 'Toyota Safety Sense 3.0',
          description:
            'Gói an toàn chủ động gồm cảnh báo tiền va chạm, giữ làn và cảnh báo điểm mù — hoạt động như một lớp bảo vệ thứ hai.',
          image: img('feature-camry.webp'),
        },
        {
          title: 'Hybrid tiết kiệm',
          description:
            'Hệ truyền động hybrid tự sạc giúp Camry vận hành êm ái trong phố mà không cần cắm sạc, tiết kiệm tới 30% nhiên liệu.',
          image: img('camry-engine.webp'),
        },
        {
          title: 'Khoang nội thất cách âm',
          description:
            'Vật liệu cách âm bổ sung và kính hai lớp giữ cabin yên tĩnh ở tốc độ cao — nơi cuộc trò chuyện không cần tăng âm lượng.',
          image: img('camry2026-int-2.webp'),
        },
      ],
    },
    1,
  ),
  model(
    {
      modelCode: 'corolla-cross',
      name: 'Toyota Corolla Cross',
      segment: 'SUV',
      tagline: 'Linh hoạt mỗi ngày, sẵn sàng mọi nẻo',
      description:
        'Corolla Cross mang tầm nhìn cao của một chiếc SUV, sự linh hoạt của đô thị và khả năng tiết kiệm của hệ truyền động hybrid. Bốn phiên bản 2023 và 2026 cho gia đình trẻ tại Đồng Nai.',
      badge: 'Bán chạy',
      cardImage: img('cross2023-g1.webp'),
      trims: [
        {
          id: 'cross-1-8g-2023',
          name: '1.8G',
          year: 2023,
          price: 755_000_000,
          highlights: ['Động cơ 1.8L', '7 túi khí', 'Camera lùi'],
          colors: cross2023Colors,
          gallery: cross2023GGallery,
        },
        {
          id: 'cross-1-8v-2023',
          name: '1.8V',
          year: 2023,
          price: 860_000_000,
          highlights: ['Động cơ 1.8L', 'Toyota Safety Sense', 'Màn hình 9 inch'],
          colors: cross2023Colors,
          gallery: cross2023VGallery,
        },
        {
          id: 'cross-1-8v-2026',
          name: '1.8V (Xăng)',
          year: 2026,
          price: 820_000_000,
          highlights: ['Động cơ 1.8L', 'Toyota Safety Sense', 'Đèn LED tự động'],
          colors: cross2026Colors,
          gallery: cross2026VGallery,
        },
        {
          id: 'cross-1-8hev-2026',
          name: '1.8 HEV',
          year: 2026,
          price: 865_000_000,
          highlights: ['Hybrid 1.8L', 'Cửa sổ trời', 'Ghế da thông hơi'],
          colors: cross2026Colors,
          gallery: cross2026HevGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.460 × 1.825 × 1.620 mm' },
        { label: 'Chiều dài cơ sở', value: '2.640 mm' },
        { label: 'Động cơ', value: '1.8L / 1.8L Hybrid' },
        { label: 'Công suất tối đa', value: '103 kW (140 hp)' },
        { label: 'Hộp số', value: 'CVT / e-CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '4,3 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Khoảng sáng gầm', value: '161 mm' },
      ],
      features: [
        {
          title: 'Tầm nhìn SUV, vận hành đô thị',
          description:
            'Vị trí ngồi cao giúp quan sát tốt hơn trong khi bán kính quay đầu 5,2 m giữ việc đi lại trong phố trở nên nhẹ nhàng.',
          image: img('feature-cross.webp'),
        },
        {
          title: 'Toyota Safety Sense',
          description:
            'Cảnh báo tiền va chạm, hỗ trợ giữ làn và kiểm soát hành trình thích ứng — nay là trang bị tiêu chuẩn trên bản 1.8V trở lên.',
          image: img('cross2026-feat-1.webp'),
        },
        {
          title: 'Không gian linh hoạt',
          description:
            'Hàng ghế sau gập 60:40 và khoang hành lý rộng giúp chở vừa mọi kế hoạch cuối tuần của gia đình.',
          image: img('cross-trunk.webp'),
        },
      ],
    },
    2,
  ),
  model(
    {
      modelCode: 'hilux',
      name: 'Toyota Hilux',
      segment: 'Bán tải',
      tagline: 'Vạn dặm bứt phá',
      description:
        'Hilux giữ nguyên cá tính bền bỉ vốn có, nay được bổ sung công nghệ an toàn và tiện nghi hiện đại. Bốn phiên bản từ Standard đến Trailhunter 2026, dành cho công việc và cả những chuyến đi xa.',
      badge: 'Mới 2026',
      cardImage: img('hilux2026-g1.webp'),
      trims: [
        {
          id: 'hilux-standard-2026',
          name: 'Standard 2.8 4x2 MT',
          year: 2026,
          price: 632_000_000,
          highlights: ['Số sàn 6 cấp', 'Tải 1 tấn', 'Đèn halogen'],
          colors: hilux2026Colors,
          gallery: hiluxStandardGallery,
        },
        {
          id: 'hilux-pro-2026',
          name: 'Pro 2.8 4x2 AT',
          year: 2026,
          price: 706_000_000,
          highlights: ['Máy dầu 2.8L', 'Số tự động 6 cấp', 'Tải 1 tấn'],
          colors: hilux2026Colors,
          gallery: hiluxProGallery,
        },
        {
          id: 'hilux-adventure-2024',
          name: 'Adventure 2.8 4x4',
          year: 2024,
          price: 999_000_000,
          highlights: ['Dẫn động 4 bánh', 'Phuộc nâng cấp', 'Lốp địa hình'],
          colors: hiluxAdvColors,
          gallery: hilux2024Gallery,
        },
        {
          id: 'hilux-trailhunter-2026',
          name: 'Trailhunter 2.8 4x4',
          year: 2026,
          price: 903_000_000,
          highlights: ['Gói off-road', 'Khóa vi sai sau', 'Camera 360'],
          colors: hilux2026Colors,
          gallery: hiluxTrailhunterGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '5.325 × 1.900 × 1.815 mm' },
        { label: 'Chiều dài cơ sở', value: '3.085 mm' },
        { label: 'Động cơ', value: '2.8L Turbo Diesel' },
        { label: 'Công suất / Mô-men', value: '150 kW / 500 Nm' },
        { label: 'Hộp số', value: 'Số sàn 6 cấp / Tự động 6 cấp' },
        { label: 'Tiêu hao nhiên liệu', value: '7,8 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Tải trọng', value: '1.000 kg' },
      ],
      features: [
        {
          title: 'Khung gầm rời bền bỉ',
          description:
            'Kết cấu khung gầm rời cùng hệ thống treo chắc chắn giúp Hilux chịu tải tốt và giữ được độ ổn định trên đường xấu.',
          image: img('hilux-chassis.webp'),
        },
        {
          title: 'An toàn chủ động',
          description:
            'Cảnh báo tiền va chạm, giữ làn, cảnh báo điểm mù và hỗ trợ khởi hành ngang dốc giúp tài xế tự tin ở mọi địa hình.',
          image: img('feature-hilux.webp'),
        },
        {
          title: 'Nội thất tiện nghi',
          description:
            'Ghế da, màn hình giải trí và điều hòa tự động mang lại sự thoải mái cho cả ngày dài trên công trường lẫn chuyến đi gia đình.',
          image: img('hilux2026-int-1.webp'),
        },
      ],
    },
    3,
  ),
];

export function findModel(modelCode: string | undefined): VehicleModelDetail | undefined {
  if (!modelCode) return undefined;
  return vehicleModels.find((model) => model.modelCode === modelCode);
}

/** Màu duy nhất của cả dòng xe (gộp mọi phiên bản) — dùng cho thẻ danh mục. */
export function modelColors(model: VehicleModelDetail): ColorOption[] {
  const seen = new Map<string, ColorOption>();
  for (const trim of model.trims) {
    for (const color of trim.colors) {
      if (!seen.has(color.code)) seen.set(color.code, color);
    }
  }
  return [...seen.values()];
}

export function totalTrims(): number {
  return vehicleModels.reduce((total, model) => total + model.trims.length, 0);
}

export const segments: Array<Segment | 'Tất cả'> = ['Tất cả', 'Sedan', 'SUV', 'Bán tải'];
