/**
 * Catalogue Customer Portal — 8 dòng xe Toyota chính hãng tại Mekong Auto.
 * Áp dụng trọn bộ ảnh studio mới trong `public/images/vehicles/` (showcase ngang thân xe,
 * bảng màu nền trong suốt 1600×800, ngoại thất 6 góc, nội thất 5 góc và chi tiết tính năng).
 */

export type Segment = 'Sedan' | 'SUV' | 'MPV' | 'Bán tải';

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

export interface ShowcaseMetric {
  value: string;
  unit?: string;
  label: string;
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
  /** Tên ngắn in hoa dùng cho dải chọn mẫu xe trên trang chủ. */
  shortName: string;
  segment: Segment;
  /** Phân khúc chi tiết hiển thị ở khu trưng bày trang chủ. */
  showcaseSegment: string;
  /** Số chỗ ngồi ngắn gọn (VD: "5", "7", "7–8"). */
  seats: string;
  /** Chỉ số nổi bật (tiêu hao nhiên liệu hoặc động cơ) cho khu trưng bày trang chủ. */
  showcaseMetric: ShowcaseMetric;
  /** Ảnh ngang thân xe 1810×960 nền trong suốt, đồng bộ chuẩn đáy lốp 76%. */
  showcaseImage: string;
  /** Mã màu mặc định hiển thị đồng bộ với ảnh ngang thân xe trên trang chủ. */
  showcaseColorCode: string;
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

const vehicleImg = (slug: string, file: string) => `/images/vehicles/${slug}/${file}`;
const showcaseImg = (slug: string) => `/images/vehicles/showcase/${slug}.webp`;

const vg = (slug: string, file: string, alt: string, group: GalleryGroup): GalleryItem => ({
  src: vehicleImg(slug, file),
  alt,
  group,
});

/* ------------------------------------------------------------------ màu xe */

const vehicleColor = (
  slug: string,
  code: string,
  name: string,
  hex: string,
  file: string,
  priceDelta?: number,
): ColorOption => ({
  code,
  name,
  hex,
  image: vehicleImg(slug, `colors/${file}`),
  priceDelta,
});

// 1. Vios 2026 — 5 màu mới
const viosColors: ColorOption[] = [
  vehicleColor('vios', '3R3', 'Đỏ', '#a5121b', '3r3-red.webp'),
  vehicleColor('vios', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('vios', '1D6', 'Bạc', '#c4c8cc', '1d6-silver.webp'),
  vehicleColor('vios', '4R0', 'Nâu vàng', '#b8a994', '4r0-beige.webp'),
  vehicleColor('vios', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

// 2. Corolla Altis 2025-2026 — 5 màu mới
const altisColors: ColorOption[] = [
  vehicleColor('corolla-altis', '1K3', 'Xám', '#5c6670', '1k3-gray.webp'),
  vehicleColor('corolla-altis', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('corolla-altis', '3R3', 'Đỏ', '#a5121b', '3r3-red.webp'),
  vehicleColor('corolla-altis', '1D4', 'Bạc', '#c6cacf', '1d4-silver.webp'),
  vehicleColor('corolla-altis', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

// 3. Camry XV80 2025-2026 — 5 màu studio mới
const camryColors: ColorOption[] = [
  vehicleColor('camry', '1L5', 'Xám ánh kim', '#565d65', '1l5-dark-gray.webp', 12_000_000),
  vehicleColor('camry', '3U5', 'Đỏ', '#b0161f', '3u5-red.webp', 12_000_000),
  vehicleColor('camry', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('camry', '1H5', 'Xám ánh bạc', '#a9aeb4', '1h5-silver-gray.webp'),
  vehicleColor('camry', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 12_000_000),
];

// 4. Corolla Cross 2026 — 6 màu studio mới
const corollaCrossColors: ColorOption[] = [
  vehicleColor('corolla-cross', '1H5', 'Xám ánh bạc', '#8f969e', 'corolla-cross-1h5-cement-gray.webp'),
  vehicleColor('corolla-cross', '3U5', 'Đỏ', '#b0161f', 'corolla-cross-3u5-emotional-red.webp', 8_000_000),
  vehicleColor('corolla-cross', '218', 'Đen', '#15171b', 'corolla-cross-218-black.webp'),
  vehicleColor('corolla-cross', '1K3', 'Xám xanh', '#5c6670', 'corolla-cross-1k3-celestite-gray.webp'),
  vehicleColor('corolla-cross', '1K0', 'Bạc', '#c3c7cb', 'corolla-cross-1k0-silver.webp'),
  vehicleColor('corolla-cross', '089', 'Trắng ngọc trai', '#eef0f2', 'corolla-cross-089-white.webp', 8_000_000),
];

// 5. Veloz Cross 2026 — 5 màu studio mới
const velozColors: ColorOption[] = [
  vehicleColor('veloz-cross', 'P20', 'Bạc ánh tím', '#b8b3c4', 'p20-purplish-silver.webp'),
  vehicleColor('veloz-cross', 'X12', 'Đen', '#15171b', 'x12-black.webp'),
  vehicleColor('veloz-cross', 'S28', 'Bạc', '#c6cacf', 's28-silver.webp'),
  vehicleColor('veloz-cross', '3Q3', 'Đỏ đậm', '#7a1922', '3q3-dark-red.webp'),
  vehicleColor('veloz-cross', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

// 6. Innova Cross 2026 — 5 màu studio mới
const innovaColors: ColorOption[] = [
  vehicleColor('innova-cross', '1H2', 'Xanh ánh đen', '#1f2c3d', '1h2-dark-blue.webp'),
  vehicleColor('innova-cross', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('innova-cross', '1D6', 'Bạc', '#c0c4c8', '1d6-silver.webp'),
  vehicleColor('innova-cross', '4V8', 'Nâu đồng', '#6b5849', '4v8-bronze.webp'),
  vehicleColor('innova-cross', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

// 7. Fortuner 2026 — 7 màu studio mới
const fortunerStandardColors: ColorOption[] = [
  vehicleColor('fortuner', '4V8', 'Đồng', '#6b5849', '4v8-bronze.webp'),
  vehicleColor('fortuner', '1G3', 'Xám ánh kim', '#3c4147', '1g3-gray.webp'),
  vehicleColor('fortuner', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('fortuner', '1D6', 'Bạc', '#bfc3c8', '1d6-silver.webp'),
  vehicleColor('fortuner', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

const fortunerLegenderColors: ColorOption[] = [
  vehicleColor('fortuner', '2VN', 'Đồng nóc đen', '#6b5849', '2vn-bronze-black-roof.webp', 12_000_000),
  vehicleColor('fortuner', '2PS', 'Trắng ngọc trai nóc đen', '#eef0f2', '2ps-white-black-roof.webp', 12_000_000),
  vehicleColor('fortuner', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('fortuner', '1D6', 'Bạc', '#bfc3c8', '1d6-silver.webp'),
  vehicleColor('fortuner', '4V8', 'Đồng', '#6b5849', '4v8-bronze.webp'),
  vehicleColor('fortuner', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

// 8. Hilux 2026 Cyber Sumo — 6 màu studio mới
const hiluxColors: ColorOption[] = [
  vehicleColor('hilux', '5C7', 'Vàng cát', '#b6822e', '5c7-gold.webp'),
  vehicleColor('hilux', '3U5', 'Đỏ', '#b0161f', '3u5-red.webp'),
  vehicleColor('hilux', '218', 'Đen', '#15171b', '218-black.webp'),
  vehicleColor('hilux', '1M2', 'Xám', '#5f656b', '1m2-gray.webp'),
  vehicleColor('hilux', '1L0', 'Bạc', '#b9bdc2', '1l0-silver.webp'),
  vehicleColor('hilux', '089', 'Trắng ngọc trai', '#eef0f2', '089-white.webp', 8_000_000),
];

/* ----------------------------------------------- gallery trọn bộ ảnh mới */

const viosGallery: GalleryItem[] = [
  vg('vios', 'exterior/ext-01.webp', 'Toyota Vios góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('vios', 'exterior/ext-02.webp', 'Chính diện đầu xe Toyota Vios với lưới tản nhiệt 3D', 'Ngoại thất'),
  vg('vios', 'exterior/ext-03.webp', 'Ngang thân xe sedan Toyota Vios 4.425 mm', 'Ngoại thất'),
  vg('vios', 'exterior/ext-04.webp', 'Góc 3/4 sau phải Toyota Vios và cụm đèn hậu LED', 'Ngoại thất'),
  vg('vios', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Vios 1.5G', 'Ngoại thất'),
  vg('vios', 'exterior/ext-06.webp', 'Góc cao 45° toàn cảnh thân xe Toyota Vios', 'Ngoại thất'),
  vg('vios', 'interior/int-01.webp', 'Khoang lái và táp-lô Toyota Vios', 'Nội thất'),
  vg('vios', 'interior/int-02.webp', 'Vô-lăng bọc da, lẫy chuyển số và đồng hồ Optitron', 'Nội thất'),
  vg('vios', 'interior/int-03.webp', 'Màn hình giải trí nổi 9 inch và điều hòa tự động', 'Nội thất'),
  vg('vios', 'interior/int-04.webp', 'Hàng ghế sau bọc da đục lỗ và cổng sạc USB-C', 'Nội thất'),
  vg('vios', 'interior/int-05.webp', 'Khoang hành lý 506 L rộng rãi trên Toyota Vios', 'Nội thất'),
  vg('vios', 'details/feat-01.webp', 'Đèn Bi-LED chữ L và lưới tản nhiệt 3D', 'Tính năng'),
  vg('vios', 'details/feat-02.webp', 'Mâm hợp kim 15 inch 6 chấu phay 2 tông màu', 'Tính năng'),
  vg('vios', 'details/feat-03.webp', 'Khoang động cơ xăng 1.5L Dual VVT-i', 'Tính năng'),
];

const altisGallery: GalleryItem[] = [
  vg('corolla-altis', 'exterior/ext-01.webp', 'Toyota Corolla Altis góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('corolla-altis', 'exterior/ext-02.webp', 'Chính diện đầu xe Toyota Corolla Altis', 'Ngoại thất'),
  vg('corolla-altis', 'exterior/ext-03.webp', 'Ngang thân xe sedan hạng C Corolla Altis', 'Ngoại thất'),
  vg('corolla-altis', 'exterior/ext-04.webp', 'Góc 3/4 sau phải Toyota Corolla Altis', 'Ngoại thất'),
  vg('corolla-altis', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Corolla Altis', 'Ngoại thất'),
  vg('corolla-altis', 'exterior/ext-06.webp', 'Góc cao 45° tổng thể Toyota Corolla Altis', 'Ngoại thất'),
  vg('corolla-altis', 'interior/int-01.webp', 'Khoang lái da đen Toyota Corolla Altis', 'Nội thất'),
  vg('corolla-altis', 'interior/int-02.webp', 'Đồng hồ kỹ thuật số 12,3 inch và HUD', 'Nội thất'),
  vg('corolla-altis', 'interior/int-03.webp', 'Màn hình 9 inch camera 360° và phanh tay điện tử EPB', 'Nội thất'),
  vg('corolla-altis', 'interior/int-04.webp', 'Hàng ghế sau rộng rãi trên Corolla Altis', 'Nội thất'),
  vg('corolla-altis', 'interior/int-05.webp', 'Khoang hành lý 470 L mở cốp', 'Nội thất'),
  vg('corolla-altis', 'details/feat-01.webp', 'Đèn Bi-LED hình chữ J và mặt ca-lăng tổ ong', 'Tính năng'),
  vg('corolla-altis', 'details/feat-02.webp', 'Mâm hợp kim 17 inch đa chấu 2 tông màu', 'Tính năng'),
  vg('corolla-altis', 'details/feat-03.webp', 'Khoang động cơ Hybrid 1.8L 2ZR-FXE', 'Tính năng'),
];

const camryGallery: GalleryItem[] = [
  vg('camry', 'exterior/ext-01.webp', 'Toyota Camry HEV góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('camry', 'exterior/ext-02.webp', 'Chính diện đầu xe Hammerhead Toyota Camry 2026', 'Ngoại thất'),
  vg('camry', 'exterior/ext-03.webp', 'Ngang thân xe sedan hạng D Toyota Camry 4.920 mm', 'Ngoại thất'),
  vg('camry', 'exterior/ext-04.webp', 'Góc 3/4 sau phải Toyota Camry thế hệ mới', 'Ngoại thất'),
  vg('camry', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Camry HEV', 'Ngoại thất'),
  vg('camry', 'exterior/ext-06.webp', 'Góc cao 45° tổng thể cùng cửa sổ trời toàn cảnh', 'Ngoại thất'),
  vg('camry', 'interior/int-01.webp', 'Toàn cảnh khoang lái da đen Toyota Camry', 'Nội thất'),
  vg('camry', 'interior/int-02.webp', 'Đồng hồ kỹ thuật số 12,3 inch và HUD kính lái', 'Nội thất'),
  vg('camry', 'interior/int-03.webp', 'Màn hình giải trí 12,3 inch và điều hòa 3 vùng Nanoe X', 'Nội thất'),
  vg('camry', 'interior/int-04.webp', 'Hàng ghế sau thương gia ngả điện & bảng điều khiển bệ tỳ tay', 'Nội thất'),
  vg('camry', 'interior/int-05.webp', 'Khoang hành lý 524 L trên Toyota Camry', 'Nội thất'),
  vg('camry', 'details/feat-01.webp', 'Đèn Bi-LED chữ C Hammerhead & lưới tản nhiệt kim cương', 'Tính năng'),
  vg('camry', 'details/feat-02.webp', 'Mâm hợp kim 18 inch đa chấu phay 2 tông màu', 'Tính năng'),
  vg('camry', 'details/feat-03.webp', 'Khoang động cơ Hybrid thế hệ 5 dung tích 2.5L', 'Tính năng'),
];

const corollaCrossGallery: GalleryItem[] = [
  vg('corolla-cross', 'exterior/ext-01.webp', 'Toyota Corolla Cross 2026 góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('corolla-cross', 'exterior/ext-02.webp', 'Chính diện đầu xe lưới tản nhiệt tổ ong mới', 'Ngoại thất'),
  vg('corolla-cross', 'exterior/ext-03.webp', 'Ngang thân xe C-SUV Toyota Corolla Cross', 'Ngoại thất'),
  vg('corolla-cross', 'exterior/ext-04.webp', 'Góc 3/4 sau phải Toyota Corolla Cross 1.8HEV', 'Ngoại thất'),
  vg('corolla-cross', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Corolla Cross', 'Ngoại thất'),
  vg('corolla-cross', 'exterior/ext-06.webp', 'Góc cao 45° toàn cảnh kính trần toàn cảnh', 'Ngoại thất'),
  vg('corolla-cross', 'interior/int-01.webp', 'Toàn cảnh khoang lái Toyota Corolla Cross 2026', 'Nội thất'),
  vg('corolla-cross', 'interior/int-02.webp', 'Góc nhìn người lái và cụm đồng hồ kỹ thuật số 12,3 inch', 'Nội thất'),
  vg('corolla-cross', 'interior/int-03.webp', 'Màn hình nổi 10,1 inch, phanh tay điện tử EPB và sạc không dây', 'Nội thất'),
  vg('corolla-cross', 'interior/int-04.webp', 'Hàng ghế sau rộng rãi kèm cửa gió điều hòa sau', 'Nội thất'),
  vg('corolla-cross', 'interior/int-05.webp', 'Khoang hành lý rộng rãi gập ghế linh hoạt 60:40', 'Nội thất'),
  vg('corolla-cross', 'features/feat-01.webp', 'Cụm đèn LED tinh thể và lưới tản nhiệt tổ ong liền mạch', 'Tính năng'),
  vg('corolla-cross', 'features/feat-02.webp', 'Mâm hợp kim 18 inch phay 2 tông màu thể thao', 'Tính năng'),
  vg('corolla-cross', 'features/feat-03.webp', 'Khoang động cơ Hybrid 1.8L tiết kiệm nhiên liệu', 'Tính năng'),
];

const velozGallery: GalleryItem[] = [
  vg('veloz-cross', 'exterior/ext-01.webp', 'Toyota Veloz Cross góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('veloz-cross', 'exterior/ext-02.webp', 'Đầu xe Toyota Veloz Cross lưới tản nhiệt lục giác kim cương', 'Ngoại thất'),
  vg('veloz-cross', 'exterior/ext-03.webp', 'Ngang thân xe 7 chỗ Toyota Veloz Cross 4.475 mm', 'Ngoại thất'),
  vg('veloz-cross', 'exterior/ext-04.webp', 'Góc 3/4 sau với dải đèn hậu LED nối liền', 'Ngoại thất'),
  vg('veloz-cross', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Veloz Cross', 'Ngoại thất'),
  vg('veloz-cross', 'exterior/ext-06.webp', 'Góc cao 45° tổng thể thân xe và giá nóc bạc', 'Ngoại thất'),
  vg('veloz-cross', 'interior/int-01.webp', 'Khoang lái 2 tông màu Xám Kem – Đen trên Veloz Cross', 'Nội thất'),
  vg('veloz-cross', 'interior/int-02.webp', 'Góc nhìn người lái với cụm đồng hồ 7 inch TFT', 'Nội thất'),
  vg('veloz-cross', 'interior/int-03.webp', 'Màn hình nổi 9 inch camera 360°, EPB và sạc không dây', 'Nội thất'),
  vg('veloz-cross', 'interior/int-04.webp', 'Hàng ghế 2 và 3 linh hoạt chế độ Long Sofa Mode', 'Nội thất'),
  vg('veloz-cross', 'interior/int-05.webp', 'Cốp sau mở rộng với hàng ghế thứ 3 gập phẳng 50:50', 'Nội thất'),
  vg('veloz-cross', 'details/feat-01.webp', 'Dải đèn hậu LED chạy ngang và logo VELOZ', 'Tính năng'),
  vg('veloz-cross', 'details/feat-02.webp', 'Mâm hợp kim phay 17 inch 2 tông màu', 'Tính năng'),
  vg('veloz-cross', 'details/feat-03.webp', 'Lưới tản nhiệt lục giác kim cương và đèn Full-LED mảnh', 'Tính năng'),
];

const innovaGallery: GalleryItem[] = [
  vg('innova-cross', 'exterior/ext-01.webp', 'Toyota Innova Cross góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('innova-cross', 'exterior/ext-02.webp', 'Chính diện đầu xe Toyota Innova Cross Hybrid', 'Ngoại thất'),
  vg('innova-cross', 'exterior/ext-03.webp', 'Ngang thân xe MPV phong cách SUV Innova Cross', 'Ngoại thất'),
  vg('innova-cross', 'exterior/ext-04.webp', 'Góc 3/4 sau phải Toyota Innova Cross 2.0HEV', 'Ngoại thất'),
  vg('innova-cross', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Innova Cross', 'Ngoại thất'),
  vg('innova-cross', 'exterior/ext-06.webp', 'Góc cao 45° toàn cảnh cùng cửa sổ trời Panoramic', 'Ngoại thất'),
  vg('innova-cross', 'interior/int-01.webp', 'Khoang 7 chỗ da Nâu Hạt Dẻ sang trọng', 'Nội thất'),
  vg('innova-cross', 'interior/int-02.webp', 'Góc nhìn người lái và đồng hồ kỹ thuật số 7 inch', 'Nội thất'),
  vg('innova-cross', 'interior/int-03.webp', 'Bệ cần số cầu nối e-CVT và màn hình 10,1 inch', 'Nội thất'),
  vg('innova-cross', 'interior/int-04.webp', 'Hàng ghế thứ 2 thương gia Captain Chairs kèm Ottoman', 'Nội thất'),
  vg('innova-cross', 'interior/int-05.webp', 'Cốp mở điện và khoang hành lý linh hoạt 3 hàng ghế', 'Nội thất'),
  vg('innova-cross', 'details/feat-01.webp', 'Lưới tản nhiệt lục giác và đèn Full-LED mỏng', 'Tính năng'),
  vg('innova-cross', 'details/feat-02.webp', 'Mâm hợp kim bạc đa chấu 18 inch và ốp vòm bánh SUV', 'Tính năng'),
  vg('innova-cross', 'details/feat-03.webp', 'Cửa sổ trời toàn cảnh Panoramic và đèn viền LED xanh', 'Tính năng'),
];

const fortunerGallery: GalleryItem[] = [
  vg('fortuner', 'exterior/ext-01.webp', 'Toyota Fortuner Legender góc 3/4 trước trái', 'Ngoại thất'),
  vg('fortuner', 'exterior/ext-02.webp', 'Chính diện đầu xe Fortuner Legender 2 tầng', 'Ngoại thất'),
  vg('fortuner', 'exterior/ext-03.webp', 'Ngang thân xe SUV 7 chỗ khung gầm rời 4.795 mm', 'Ngoại thất'),
  vg('fortuner', 'exterior/ext-04.webp', 'Góc 3/4 sau phải Toyota Fortuner Legender', 'Ngoại thất'),
  vg('fortuner', 'exterior/ext-05.webp', 'Chính diện đuôi xe Toyota Fortuner Legender', 'Ngoại thất'),
  vg('fortuner', 'exterior/ext-06.webp', 'Góc cao 45° tổng thể Toyota Fortuner Legender', 'Ngoại thất'),
  vg('fortuner', 'interior/int-01.webp', 'Khoang lái 2 tông màu đen – đỏ Legender', 'Nội thất'),
  vg('fortuner', 'interior/int-02.webp', 'Góc nhìn người lái, vô-lăng ốp gỗ và đồng hồ Optitron', 'Nội thất'),
  vg('fortuner', 'interior/int-03.webp', 'Màn hình 9 inch camera 360° và núm gài cầu 4WD', 'Nội thất'),
  vg('fortuner', 'interior/int-04.webp', 'Không gian 7 chỗ rộng rãi trên Fortuner', 'Nội thất'),
  vg('fortuner', 'interior/int-05.webp', 'Cốp điện đá cốp và khoang hành lý gập ghế linh hoạt', 'Nội thất'),
  vg('fortuner', 'details/feat-01.webp', 'Cụm đèn Bi-LED đôi và mặt ca-lăng Legender', 'Tính năng'),
  vg('fortuner', 'details/feat-02.webp', 'Mâm hợp kim 18 inch phay 2 tông màu Legender', 'Tính năng'),
  vg('fortuner', 'details/feat-03.webp', 'Khoang động cơ 2.8L 1GD-FTV Euro 5 Turbo Diesel', 'Tính năng'),
];

const hiluxGallery: GalleryItem[] = [
  vg('hilux', 'exterior/ext-01.webp', 'Toyota Hilux 2026 góc 3/4 trước trái trong showroom', 'Ngoại thất'),
  vg('hilux', 'exterior/ext-02.webp', 'Chính diện đầu xe Cyber Sumo với thanh chữ TOYOTA', 'Ngoại thất'),
  vg('hilux', 'exterior/ext-03.webp', 'Ngang thân xe bán tải cabin kép Toyota Hilux 5.320 mm', 'Ngoại thất'),
  vg('hilux', 'exterior/ext-04.webp', 'Góc 3/4 sau phải với đèn hậu LED chữ C', 'Ngoại thất'),
  vg('hilux', 'exterior/ext-05.webp', 'Chính diện đuôi xe với chữ TOYOTA dập nổi trên nắp thùng', 'Ngoại thất'),
  vg('hilux', 'exterior/ext-06.webp', 'Góc cao 45° toàn cảnh thân xe và thùng hàng', 'Ngoại thất'),
  vg('hilux', 'interior/int-01.webp', 'Toàn cảnh khoang lái phong cách Prado với táp-lô vuông vức trên Hilux 2026', 'Nội thất'),
  vg('hilux', 'interior/int-02.webp', 'Góc nhìn người lái với vô-lăng EPS chữ TOYOTA và đồng hồ số 12 inch', 'Nội thất'),
  vg('hilux', 'interior/int-03.webp', 'Màn hình 12,3 inch camera 360°, cần số thẳng, EPB và núm xoay MTS 4WD', 'Nội thất'),
  vg('hilux', 'interior/int-04.webp', 'Hàng ghế sau bọc da đen kèm cửa gió điều hòa sau và cổng USB-C', 'Nội thất'),
  vg('hilux', 'interior/int-05.webp', 'Thùng hàng mở nắp phẳng lót thùng chịu lực và bậc bước góc cản sau', 'Nội thất'),
  vg('hilux', 'details/feat-01.webp', 'Cận cảnh đầu xe Cyber Sumo với đèn Bi-LED siêu mảnh và lưới tổ ong đồng màu', 'Tính năng'),
  vg('hilux', 'details/feat-02.webp', 'Mâm hợp kim phay 18 inch 6 chấu kép và khoảng sáng gầm 312 mm', 'Tính năng'),
  vg('hilux', 'details/feat-03.webp', 'Khoang động cơ dầu tăng áp 2.8L 1GD-FTV Euro 5 công suất 204 mã lực', 'Tính năng'),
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
      modelCode: 'vios',
      name: 'Toyota Vios',
      shortName: 'VIOS',
      segment: 'Sedan',
      showcaseSegment: 'B-Sedan',
      seats: '5',
      showcaseMetric: {
        value: '5,7',
        unit: 'L/100 km',
        label: 'Tiêu hao hỗn hợp (1.5L)',
      },
      showcaseImage: showcaseImg('vios'),
      showcaseColorCode: '3R3',
      tagline: 'Bền bỉ, tiết kiệm và an toàn chuẩn mực',
      description:
        'Toyota Vios 2026 là lựa chọn sedan hạng B quen thuộc cho gia đình Việt với chi phí vận hành tối ưu, khoang cabin rộng rãi, gói an toàn Toyota Safety Sense trên bản 1.5G và hệ thống 7 túi khí.',
      badge: 'Phổ thông',
      cardImage: vehicleImg('vios', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'vios-1-5e-mt',
          name: '1.5E MT',
          year: 2026,
          price: 458_000_000,
          highlights: ['Động cơ 1.5L Dual VVT-i', 'Số sàn 5 cấp', '3 túi khí'],
          colors: viosColors,
          gallery: viosGallery,
        },
        {
          id: 'vios-1-5e-cvt',
          name: '1.5E CVT',
          year: 2026,
          price: 488_000_000,
          highlights: ['Hộp số vô cấp CVT', 'Màn hình cảm ứng', 'Camera lùi'],
          colors: viosColors,
          gallery: viosGallery,
        },
        {
          id: 'vios-1-5g-cvt',
          name: '1.5G CVT',
          year: 2026,
          price: 545_000_000,
          highlights: ['Toyota Safety Sense', '7 túi khí', 'Màn hình nổi 9 inch'],
          colors: viosColors,
          gallery: viosGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.425 × 1.730 × 1.475 mm' },
        { label: 'Chiều dài cơ sở', value: '2.550 mm' },
        { label: 'Động cơ', value: '2NR-FE 1.5L Dual VVT-i' },
        { label: 'Công suất tối đa', value: '79 kW (107 hp)' },
        { label: 'Hộp số', value: '5MT / CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '5,7 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Khoang hành lý', value: '506 L' },
      ],
      features: [
        {
          title: 'Đèn Bi-LED sắc nét',
          description:
            'Cụm đèn chiếu sáng Bi-LED cùng dải định vị chữ L và mặt ca-lăng 3D tạo diện mạo trẻ trung và tầm chiếu xa rõ ràng ban đêm.',
          image: vehicleImg('vios', 'details/feat-01.webp'),
        },
        {
          title: 'Động cơ 1.5L bền bỉ',
          description:
            'Động cơ 2NR-FE 1.5L Dual VVT-i kết hợp hộp số CVT mượt mà, chi phí bảo dưỡng thấp và độ tin cậy cao qua nhiều năm sử dụng.',
          image: vehicleImg('vios', 'details/feat-03.webp'),
        },
        {
          title: 'Cabin thực dụng 506 L',
          description:
            'Màn hình nổi 9 inch, điều hòa tự động, hàng ghế sau rộng cùng khoang hành lý 506 lít đáp ứng trọn vẹn nhu cầu di chuyển gia đình.',
          image: vehicleImg('vios', 'interior/int-03.webp'),
        },
      ],
    },
    1,
  ),
  model(
    {
      modelCode: 'corolla-altis',
      name: 'Toyota Corolla Altis',
      shortName: 'COROLLA ALTIS',
      segment: 'Sedan',
      showcaseSegment: 'C-Sedan',
      seats: '5',
      showcaseMetric: {
        value: '4,3',
        unit: 'L/100 km',
        label: 'Tiêu hao Hybrid (1.8HEV)',
      },
      showcaseImage: showcaseImg('corolla-altis'),
      showcaseColorCode: '1K3',
      tagline: 'Đĩnh đạc chuẩn mực trên nền tảng TNGA',
      description:
        'Corolla Altis kết hợp khung gầm TNGA đầm chắc, hệ truyền động Hybrid 1.8L tiết kiệm cùng gói an toàn chủ động Toyota Safety Sense và màn hình hiển thị trên kính lái HUD.',
      badge: 'Hybrid',
      cardImage: vehicleImg('corolla-altis', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'altis-1-8g',
          name: '1.8G CVT',
          year: 2025,
          price: 725_000_000,
          highlights: ['Động cơ 1.8L', 'Khung gầm TNGA', 'Phanh tay điện tử EPB'],
          colors: altisColors,
          gallery: altisGallery,
        },
        {
          id: 'altis-1-8v',
          name: '1.8V CVT',
          year: 2025,
          price: 780_000_000,
          highlights: ['Toyota Safety Sense', 'Đồng hồ số 12,3 inch', 'Ghế lái chỉnh điện'],
          colors: altisColors,
          gallery: altisGallery,
        },
        {
          id: 'altis-1-8hev',
          name: '1.8HEV Hybrid',
          year: 2025,
          price: 870_000_000,
          highlights: ['Hybrid 1.8L (4,3 L/100 km)', 'HUD kính lái', 'Camera 360°'],
          colors: altisColors,
          gallery: altisGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.630 × 1.780 × 1.435 mm' },
        { label: 'Chiều dài cơ sở', value: '2.700 mm' },
        { label: 'Động cơ', value: '1.8L / 1.8L Hybrid' },
        { label: 'Công suất tối đa', value: '110 kW (150 hp)' },
        { label: 'Hộp số', value: 'CVT / e-CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '4,3 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Khoang hành lý', value: '470 L' },
      ],
      features: [
        {
          title: 'Diện mạo thanh lịch, sắc sảo',
          description:
            'Cụm đèn Bi-LED chữ J kết hợp lưới tản nhiệt tổ ong đen bóng và mâm phay 17 inch mang lại tỷ lệ cân đối chuẩn sedan hạng C.',
          image: vehicleImg('corolla-altis', 'details/feat-01.webp'),
        },
        {
          title: 'Hệ truyền động Hybrid tự sạc',
          description:
            'Khởi hành êm ái bằng mô-tơ điện, chuyển đổi mượt mà sang động cơ xăng 1.8L với mức tiêu hao chỉ 4,3 L/100 km.',
          image: vehicleImg('corolla-altis', 'details/feat-03.webp'),
        },
        {
          title: 'Khoang lái kỹ thuật số 12,3 inch',
          description:
            'Cụm đồng hồ toàn màn hình 12,3 inch, màn hình HUD và camera 360° hỗ trợ người lái quan sát trực quan trên mọi tuyến phố.',
          image: vehicleImg('corolla-altis', 'interior/int-02.webp'),
        },
      ],
    },
    2,
  ),
  model(
    {
      modelCode: 'camry',
      name: 'Toyota Camry',
      shortName: 'CAMRY',
      segment: 'Sedan',
      showcaseSegment: 'D-Sedan',
      seats: '5',
      showcaseMetric: {
        value: '4,2',
        unit: 'L/100 km',
        label: 'Tiêu hao Hybrid (225 hp)',
      },
      showcaseImage: showcaseImg('camry'),
      showcaseColorCode: '1L5',
      tagline: 'Chuẩn mực của sự tĩnh lặng',
      description:
        'Camry thế hệ mới kết hợp hệ truyền động hybrid thế hệ 5 tiết kiệm với khoang nội thất cách âm vượt trội. Bốn phiên bản trải từ 2.0Q đến HEV Luxury 2026, dành cho những hành trình dài nơi sự êm ái và an toàn đặt lên hàng đầu.',
      badge: 'Hybrid',
      cardImage: vehicleImg('camry', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'camry-2-0q',
          name: '2.0Q',
          year: 2025,
          price: 1_220_000_000,
          highlights: ['Động cơ 2.0L', 'Toyota Safety Sense', 'Màn hình 12,3 inch'],
          colors: camryColors,
          gallery: camryGallery,
        },
        {
          id: 'camry-2-5hv',
          name: '2.5HV',
          year: 2024,
          price: 1_495_000_000,
          highlights: ['Hybrid 2.5L', 'Cửa sổ trời', 'Ghế da thông hơi'],
          colors: camryColors,
          gallery: camryGallery,
        },
        {
          id: 'camry-hev-premium',
          name: 'HEV Premium',
          year: 2026,
          price: 1_460_000_000,
          highlights: ['HUD 10 inch', 'Âm thanh 9 loa JBL', 'Cửa sổ trời toàn cảnh'],
          colors: camryColors,
          gallery: camryGallery,
        },
        {
          id: 'camry-hev-luxury',
          name: 'HEV Luxury',
          year: 2026,
          price: 1_530_000_000,
          highlights: ['Hybrid thế hệ 5', 'Camera 360°', 'Ghế sau ngả điện'],
          colors: camryColors,
          gallery: camryGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.920 × 1.840 × 1.445 mm' },
        { label: 'Chiều dài cơ sở', value: '2.825 mm' },
        { label: 'Động cơ', value: '2.0L / 2.5L Hybrid' },
        { label: 'Công suất tối đa', value: '165 kW (225 hp)' },
        { label: 'Hộp số', value: 'CVT / e-CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '4,2 – 4,4 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Khoang hành lý', value: '524 L' },
      ],
      features: [
        {
          title: 'Thiết kế Hammerhead sắc sảo',
          description:
            'Cụm đèn Bi-LED chữ C kết hợp lưới tản nhiệt họa tiết kim cương đen bóng và mâm phay 18 inch đậm khí chất sedan hạng D.',
          image: vehicleImg('camry', 'details/feat-01.webp'),
        },
        {
          title: 'Hybrid thế hệ 5 tiết kiệm',
          description:
            'Hệ truyền động hybrid tự sạc 2.5L giúp Camry vận hành êm ái trong phố mà không cần cắm sạc, tiêu hao chỉ từ 4,2 L/100 km.',
          image: vehicleImg('camry', 'details/feat-03.webp'),
        },
        {
          title: 'Hàng ghế sau thương gia',
          description:
            'Kính hai lớp cách âm cùng ghế sau chỉnh điện tích hợp bảng điều khiển cảm ứng điều hòa 3 vùng Nanoe X trên bệ tỳ tay.',
          image: vehicleImg('camry', 'interior/int-04.webp'),
        },
      ],
    },
    3,
  ),
  model(
    {
      modelCode: 'corolla-cross',
      name: 'Toyota Corolla Cross',
      shortName: 'COROLLA CROSS',
      segment: 'SUV',
      showcaseSegment: 'C-SUV',
      seats: '5',
      showcaseMetric: {
        value: '3,67',
        unit: 'L/100 km',
        label: 'Tiêu hao Hybrid (1.8HEV)',
      },
      showcaseImage: showcaseImg('corolla-cross'),
      showcaseColorCode: '1H5',
      tagline: 'Linh hoạt mỗi ngày, sẵn sàng mọi nẻo',
      description:
        'Corolla Cross 2026 mang tầm nhìn cao của một chiếc SUV, lưới tản nhiệt tổ ong mới hiện đại cùng khả năng tiết kiệm 3,67 L/100 km của hệ truyền động hybrid cho gia đình trẻ tại Đồng Nai.',
      badge: 'Bán chạy',
      cardImage: vehicleImg('corolla-cross', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'cross-1-8g-2023',
          name: '1.8G',
          year: 2023,
          price: 755_000_000,
          highlights: ['Động cơ 1.8L', '7 túi khí', 'Camera lùi'],
          colors: corollaCrossColors,
          gallery: corollaCrossGallery,
        },
        {
          id: 'cross-1-8v-2023',
          name: '1.8V',
          year: 2023,
          price: 860_000_000,
          highlights: ['Động cơ 1.8L', 'Toyota Safety Sense', 'Màn hình 9 inch'],
          colors: corollaCrossColors,
          gallery: corollaCrossGallery,
        },
        {
          id: 'cross-1-8v-2026',
          name: '1.8V (Xăng)',
          year: 2026,
          price: 820_000_000,
          highlights: ['Lưới tản nhiệt mới', 'Toyota Safety Sense', 'Phanh tay điện tử EPB'],
          colors: corollaCrossColors,
          gallery: corollaCrossGallery,
        },
        {
          id: 'cross-1-8hev-2026',
          name: '1.8 HEV',
          year: 2026,
          price: 865_000_000,
          highlights: ['Hybrid 1.8L (3,67 L/100 km)', 'Kính trần toàn cảnh', 'Màn hình 10,1 inch'],
          colors: corollaCrossColors,
          gallery: corollaCrossGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.460 × 1.825 × 1.620 mm' },
        { label: 'Chiều dài cơ sở', value: '2.640 mm' },
        { label: 'Động cơ', value: '1.8L / 1.8L Hybrid' },
        { label: 'Công suất tối đa', value: '110 kW (150 hp)' },
        { label: 'Hộp số', value: 'CVT / e-CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '3,67 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Khoảng sáng gầm', value: '161 mm' },
      ],
      features: [
        {
          title: 'Lưới tản nhiệt tổ ong & đèn LED tinh thể',
          description:
            'Thiết kế đầu xe bán liền mạch mới cùng đèn xi-nhan tuần tự mang phong thái SUV đô thị sắc nét và hiện đại.',
          image: vehicleImg('corolla-cross', 'features/feat-01.webp'),
        },
        {
          title: 'Mâm phay 18 inch & vận hành linh hoạt',
          description:
            'Vị trí ngồi cao giúp quan sát tốt hơn trong khi bán kính quay đầu 5,2 m giữ việc di chuyển trong phố trở nên nhẹ nhàng.',
          image: vehicleImg('corolla-cross', 'features/feat-02.webp'),
        },
        {
          title: 'Hệ truyền động Hybrid 1.8L siêu tiết kiệm',
          description:
            'Tiêu hao chỉ 3,67 L/100 km trên đường hỗn hợp, kết hợp gói an toàn Toyota Safety Sense tiêu chuẩn trên bản 1.8V và 1.8HEV.',
          image: vehicleImg('corolla-cross', 'features/feat-03.webp'),
        },
      ],
    },
    4,
  ),
  model(
    {
      modelCode: 'veloz-cross',
      name: 'Toyota Veloz Cross',
      shortName: 'VELOZ CROSS',
      segment: 'MPV',
      showcaseSegment: 'B-MPV',
      seats: '7',
      showcaseMetric: {
        value: '6,3',
        unit: 'L/100 km',
        label: 'Tiêu hao hỗn hợp (CVT)',
      },
      showcaseImage: showcaseImg('veloz-cross'),
      showcaseColorCode: 'P20',
      tagline: 'Rộng rãi 7 chỗ, tiện nghi cho cả gia đình',
      description:
        'Veloz Cross sở hữu khoảng sáng gầm 205 mm chuẩn crossover, chế độ gập ghế Long Sofa Mode độc đáo, sạc không dây, phanh tay điện tử EPB và gói an toàn Toyota Safety Sense trên bản CVT Top.',
      badge: '7 chỗ',
      cardImage: vehicleImg('veloz-cross', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'veloz-cvt',
          name: 'CVT',
          year: 2026,
          price: 638_000_000,
          highlights: ['7 chỗ Long Sofa Mode', 'Phanh tay điện tử EPB', 'Sạc không dây'],
          colors: velozColors,
          gallery: velozGallery,
        },
        {
          id: 'veloz-cvt-top',
          name: 'CVT Top',
          year: 2026,
          price: 660_000_000,
          highlights: ['Toyota Safety Sense', 'Camera 360°', 'Mâm phay 17 inch'],
          colors: velozColors,
          gallery: velozGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.475 × 1.750 × 1.700 mm' },
        { label: 'Chiều dài cơ sở', value: '2.750 mm' },
        { label: 'Động cơ', value: '2NR-VE 1.5L Dual VVT-i' },
        { label: 'Công suất tối đa', value: '78 kW (105 hp)' },
        { label: 'Hộp số', value: 'CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '6,3 L/100 km' },
        { label: 'Số chỗ ngồi', value: '7 chỗ' },
        { label: 'Khoảng sáng gầm', value: '205 mm' },
      ],
      features: [
        {
          title: 'Dải đèn hậu LED nối liền nổi bật',
          description:
            'Thiết kế đuôi xe bề thế với dải đèn LED đỏ chạy ngang liền mạch và mâm hợp kim phay 17 inch khỏe khoắn.',
          image: vehicleImg('veloz-cross', 'details/feat-01.webp'),
        },
        {
          title: 'Chế độ ghế Long Sofa Mode',
          description:
            'Ba hàng ghế tùy biến linh hoạt có thể ngả phẳng thành không gian nghỉ ngơi rộng rãi trong các chuyến đi đường dài.',
          image: vehicleImg('veloz-cross', 'interior/int-04.webp'),
        },
        {
          title: 'Tiện nghi vượt phân khúc',
          description:
            'Màn hình giải trí 9 inch tích hợp camera 360°, phanh tay điện tử kèm giữ phanh tự động Auto Hold và sạc không dây chuẩn Qi.',
          image: vehicleImg('veloz-cross', 'interior/int-03.webp'),
        },
      ],
    },
    5,
  ),
  model(
    {
      modelCode: 'innova-cross',
      name: 'Toyota Innova Cross',
      shortName: 'INNOVA CROSS',
      segment: 'MPV',
      showcaseSegment: 'C-MPV',
      seats: '7–8',
      showcaseMetric: {
        value: '4,9',
        unit: 'L/100 km',
        label: 'Tiêu hao Hybrid (183 hp)',
      },
      showcaseImage: showcaseImg('innova-cross'),
      showcaseColorCode: '1H2',
      tagline: 'Đa dụng phong cách SUV, khoang thương gia',
      description:
        'Phát triển trên khung gầm TNGA hoàn toàn mới, Innova Cross đem lại cảm giác lái êm ái như SUV, hàng ghế thứ 2 thương gia Captain Chairs chỉnh điện kèm đệm chân Ottoman và tùy chọn động cơ 2.0L Hybrid.',
      badge: 'Hybrid',
      cardImage: vehicleImg('innova-cross', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'innova-2-0g',
          name: '2.0G',
          year: 2026,
          price: 730_000_000,
          highlights: ['8 chỗ rộng rãi', 'Động cơ 2.0L TNGA', 'Phanh tay điện tử EPB'],
          colors: innovaColors,
          gallery: innovaGallery,
        },
        {
          id: 'innova-2-0v',
          name: '2.0V',
          year: 2026,
          price: 825_000_000,
          highlights: ['8 chỗ da cao cấp', 'Cốp mở điện', 'Màn hình 10,1 inch'],
          colors: innovaColors,
          gallery: innovaGallery,
        },
        {
          id: 'innova-2-0hev',
          name: '2.0HEV Hybrid',
          year: 2026,
          price: 960_000_000,
          highlights: ['Ghế thương gia Ottoman', 'Cửa sổ trời Panoramic', 'Toyota Safety Sense'],
          colors: innovaColors,
          gallery: innovaGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.755 × 1.850 × 1.790 mm' },
        { label: 'Chiều dài cơ sở', value: '2.850 mm' },
        { label: 'Động cơ', value: '2.0L / 2.0L Hybrid' },
        { label: 'Công suất tối đa', value: '136 kW (183 hp)' },
        { label: 'Hộp số', value: 'CVT / e-CVT' },
        { label: 'Tiêu hao nhiên liệu', value: '4,9 L/100 km' },
        { label: 'Số chỗ ngồi', value: '7 – 8 chỗ' },
        { label: 'Khoảng sáng gầm', value: '170 mm' },
      ],
      features: [
        {
          title: 'Hàng ghế thứ 2 thương gia',
          description:
            'Cặp ghế độc lập Captain Chairs bọc da Nâu Hạt Dẻ đi kèm đệm đỡ bắp chân chỉnh điện Ottoman trên phiên bản 2.0HEV.',
          image: vehicleImg('innova-cross', 'interior/int-04.webp'),
        },
        {
          title: 'Cửa sổ trời toàn cảnh Panoramic',
          description:
            'Tăng độ thoáng sáng cho cả 3 hàng ghế, kết hợp dải đèn viền nội thất LED ánh xanh tạo không gian thư thái về đêm.',
          image: vehicleImg('innova-cross', 'details/feat-03.webp'),
        },
        {
          title: 'Ngoại hình bề thế chuẩn SUV',
          description:
            'Lưới tản nhiệt lục giác khỏe khoắn, đèn Full-LED mỏng sắc nét và mâm hợp kim 18 inch đa chấu sáng bóng.',
          image: vehicleImg('innova-cross', 'details/feat-01.webp'),
        },
      ],
    },
    6,
  ),
  model(
    {
      modelCode: 'fortuner',
      name: 'Toyota Fortuner',
      shortName: 'FORTUNER',
      segment: 'SUV',
      showcaseSegment: 'D-SUV',
      seats: '7',
      showcaseMetric: {
        value: '201',
        unit: 'hp · 500 Nm',
        label: 'Động cơ dầu 2.8L 4x4',
      },
      showcaseImage: showcaseImg('fortuner'),
      showcaseColorCode: '2VN',
      tagline: 'Uy lực khung gầm rời, vững vàng mọi cung đường',
      description:
        'Toyota Fortuner Euro 5 chinh phục cả phố thị lẫn địa hình khó với kết cấu khung gầm rời vững chắc, khoảng sáng gầm 279 mm, tùy chọn 2 cầu bán thời gian cùng phiên bản Legender thể thao và hệ thống 11 loa JBL.',
      badge: 'Legender',
      cardImage: vehicleImg('fortuner', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'fortuner-2-4-4x2',
          name: '2.4 AT 4x2',
          year: 2026,
          price: 1_055_000_000,
          highlights: ['Máy dầu 2.4L Euro 5', 'Số tự động 6 cấp', '7 chỗ rộng rãi'],
          colors: fortunerStandardColors,
          gallery: fortunerGallery,
        },
        {
          id: 'fortuner-legender-2-4',
          name: 'Legender 2.4 AT 4x2',
          year: 2026,
          price: 1_185_000_000,
          highlights: ['Gói ngoại thất Legender', 'Màn hình 9 inch không dây', 'Camera 360°'],
          colors: fortunerLegenderColors,
          gallery: fortunerGallery,
        },
        {
          id: 'fortuner-2-7-4x4',
          name: '2.7 AT 4x4',
          year: 2026,
          price: 1_250_000_000,
          highlights: ['Động cơ xăng 2.7L', 'Dẫn động 2 cầu 4WD', 'Nhập khẩu Indonesia'],
          colors: fortunerStandardColors,
          gallery: fortunerGallery,
        },
        {
          id: 'fortuner-legender-2-8',
          name: 'Legender 2.8 AT 4x4',
          year: 2026,
          price: 1_350_000_000,
          highlights: ['2.8L 201 hp · 500 Nm', 'Toyota Safety Sense', '11 loa JBL cao cấp'],
          colors: fortunerLegenderColors,
          gallery: fortunerGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '4.795 × 1.855 × 1.835 mm' },
        { label: 'Chiều dài cơ sở', value: '2.745 mm' },
        { label: 'Động cơ', value: '2.4L / 2.8L Turbo Diesel Euro 5' },
        { label: 'Công suất / Mô-men', value: '201 hp / 500 Nm' },
        { label: 'Hộp số', value: 'Tự động 6 cấp' },
        { label: 'Tiêu hao nhiên liệu', value: '7,6 L/100 km' },
        { label: 'Số chỗ ngồi', value: '7 chỗ' },
        { label: 'Khoảng sáng gầm', value: '279 mm' },
      ],
      features: [
        {
          title: 'Diện mạo Legender đầy uy lực',
          description:
            'Mặt ca-lăng 2 tầng đen bóng kết hợp cụm đèn Bi-LED đôi sắc sảo và tùy chọn sơn 2 tông nóc đen cá tính.',
          image: vehicleImg('fortuner', 'details/feat-01.webp'),
        },
        {
          title: 'Động cơ 2.8L 1GD-FTV mạnh mẽ',
          description:
            'Sản sinh 201 mã lực và mô-men xoắn 500 Nm, gài cầu điện 4WD linh hoạt giúp vượt đèo dốc và đường trường tự tin.',
          image: vehicleImg('fortuner', 'details/feat-03.webp'),
        },
        {
          title: 'Khoang lái 2 tông đen – đỏ',
          description:
            'Nội thất da đục lỗ tương phản đậm chất thể thao, kết hợp màn hình 9 inch kết nối không dây, camera 360° và 11 loa JBL.',
          image: vehicleImg('fortuner', 'interior/int-01.webp'),
        },
      ],
    },
    7,
  ),
  model(
    {
      modelCode: 'hilux',
      name: 'Toyota Hilux',
      shortName: 'HILUX',
      segment: 'Bán tải',
      showcaseSegment: 'Bán tải',
      seats: '5',
      showcaseMetric: {
        value: '204',
        unit: 'hp · 500 Nm',
        label: 'Động cơ dầu 2.8L (Tải 1 tấn)',
      },
      showcaseImage: showcaseImg('hilux'),
      showcaseColorCode: '5C7',
      tagline: 'Vạn dặm bứt phá',
      description:
        'Hilux thế hệ mới 2026 giữ nguyên cá tính bền bỉ vốn có, nay lột xác với diện mạo Cyber Sumo mạnh mẽ, công nghệ an toàn và khoang lái kỹ thuật số hiện đại cho cả công việc lẫn những chuyến đi xa.',
      badge: 'Mới 2026',
      cardImage: vehicleImg('hilux', 'exterior/ext-01.webp'),
      trims: [
        {
          id: 'hilux-standard-2026',
          name: 'Standard 2.8 4x2 MT',
          year: 2026,
          price: 632_000_000,
          highlights: ['Số sàn 6 cấp', 'Tải 1 tấn', 'Máy dầu 2.8L'],
          colors: hiluxColors,
          gallery: hiluxGallery,
        },
        {
          id: 'hilux-pro-2026',
          name: 'Pro 2.8 4x2 AT',
          year: 2026,
          price: 706_000_000,
          highlights: ['Máy dầu 2.8L', 'Số tự động 6 cấp', 'Tải 1 tấn'],
          colors: hiluxColors,
          gallery: hiluxGallery,
        },
        {
          id: 'hilux-trailhunter-2026',
          name: 'Trailhunter 2.8 4x4',
          year: 2026,
          price: 903_000_000,
          highlights: ['Gói off-road', 'Khóa vi sai sau', 'Camera 360°'],
          colors: hiluxColors,
          gallery: hiluxGallery,
        },
        {
          id: 'hilux-adventure-2024',
          name: 'Adventure 2.8 4x4',
          year: 2024,
          price: 999_000_000,
          highlights: ['Dẫn động 4 bánh', 'Phuộc nâng cấp', 'Lốp địa hình'],
          colors: hiluxColors,
          gallery: hiluxGallery,
        },
      ],
      specs: [
        { label: 'Kích thước (DxRxC)', value: '5.325 × 1.900 × 1.815 mm' },
        { label: 'Chiều dài cơ sở', value: '3.085 mm' },
        { label: 'Động cơ', value: '2.8L Turbo Diesel' },
        { label: 'Công suất / Mô-men', value: '150 kW (204 hp) / 500 Nm' },
        { label: 'Hộp số', value: 'Số sàn 6 cấp / Tự động 6 cấp' },
        { label: 'Tiêu hao nhiên liệu', value: '7,8 L/100 km' },
        { label: 'Số chỗ ngồi', value: '5 chỗ' },
        { label: 'Tải trọng', value: '1.000 kg' },
      ],
      features: [
        {
          title: 'Diện mạo Cyber Sumo mạnh mẽ',
          description:
            'Đầu xe thiết kế mới với thanh chữ TOYOTA nổi bật, lưới tổ ong đồng màu thân xe, cụm đèn Bi-LED sắc mảnh và khoảng sáng gầm 312 mm.',
          image: vehicleImg('hilux', 'details/feat-01.webp'),
        },
        {
          title: 'Khoang lái kỹ thuật số mới',
          description:
            'Vô-lăng 3 chấu trợ lực điện EPS, cụm đồng hồ số 12 inch, màn hình trung tâm 12,3 inch camera 360°, phanh tay điện tử EPB và núm xoay đa địa hình MTS.',
          image: vehicleImg('hilux', 'interior/int-03.webp'),
        },
        {
          title: 'Động cơ dầu 2.8L & khả năng vượt địa hình',
          description:
            'Động cơ Turbo Diesel 2.8L 1GD-FTV 204 mã lực kết hợp hệ khung gầm rời chịu tải 1 tấn và mâm 18 inch bền bỉ trên mọi công trường lẫn cung đường đèo.',
          image: vehicleImg('hilux', 'details/feat-03.webp'),
        },
      ],
    },
    8,
  ),
];

export function findModel(modelCode: string | undefined): VehicleModelDetail | undefined {
  if (!modelCode) return undefined;
  return vehicleModels.find((model) => model.modelCode === modelCode);
}

/** Màu duy nhất của cả dòng xe (gộp mọi phiên bản) — dùng cho thẻ danh mục & cấu hình nhanh. */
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

export const segments: Array<Segment | 'Tất cả'> = ['Tất cả', 'Sedan', 'SUV', 'MPV', 'Bán tải'];
