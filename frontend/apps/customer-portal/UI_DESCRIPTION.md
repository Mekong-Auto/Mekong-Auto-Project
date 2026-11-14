# 🎨 Mô tả Giao diện — Customer Portal
## Dự án: **Mekong Auto** — `apps/customer-portal`

> Tài liệu này mô tả chi tiết giao diện từng màn hình của **Cổng khách hàng Mekong Auto**
> dựa theo thiết kế mẫu, dùng làm tham chiếu khi viết code UI.

---

## 📌 MỤC LỤC

| # | Màn hình | Route | File |
|---|---|---|---|
| 1 | [Trang chủ công khai](#1-trang-chủ-công-khai--homepage) | `/customer` | `HomePage.tsx` |
| 2 | [Navbar + Footer (PublicLayout)](#2-publiclayout--navbar--footer) | `/customer/*` | `PublicLayout.tsx` |
| 3 | [Sidebar cá nhân (CustomerLayout)](#3-customerlayout--sidebar-cá-nhân) | `/customer/*` (auth) | `CustomerLayout.tsx` |
| 4 | [Danh mục xe](#4-danh-mục-xe--vehiclecatalogpage) | `/customer/vehicles` | `VehicleCatalogPage.tsx` |
| 5 | [Chi tiết xe](#5-chi-tiết-xe--vehicledetailpage) | `/customer/vehicles/:modelCode` | `VehicleDetailPage.tsx` |
| 6 | [Đăng ký lái thử](#6-đăng-ký-lái-thử--testdrivepage) | `/customer/test-drives` | `TestDrivePage.tsx` |
| 7 | [Đặt lịch dịch vụ](#7-đặt-lịch-dịch-vụ--servicebookingpage) | `/customer/service-bookings` | `ServiceBookingPage.tsx` |
| 8 | [Theo dõi sửa chữa](#8-theo-dõi-sửa-chữa--repairtrackingpage) | `/customer/repair-tracking` | `RepairTrackingPage.tsx` |
| 9 | [Tra cứu VIN](#9-tra-cứu-vin--vinlookuppage) | `/customer/vin-lookup` | `VinLookupPage.tsx` |
| 10 | [Sổ bảo hành](#10-sổ-bảo-hành--warrantypage) | `/customer/warranty` | `WarrantyPage.tsx` |
| 11 | [Đánh giá dịch vụ](#11-đánh-giá-dịch-vụ--reviewpage) | `/customer/reviews` | `ReviewPage.tsx` |

---

## 🎨 HỆ THỐNG THIẾT KẾ CHUNG

### Màu sắc chủ đạo

| Token | Giá trị | Dùng cho |
|---|---|---|
| `primary` | `#C8102E` (đỏ Mekong Auto) | Nút CTA, logo, active state, accent |
| `primary-dark` | `#9B0D23` | Hover trên nút đỏ |
| `primary-light` | `#FEE2E2` | Background badge, hover menu |
| `surface` | `#FFFFFF` | Card, navbar, nội dung chính |
| `background` | `#F5F5F5` | Nền trang |
| `text-primary` | `#111827` | Tiêu đề, nội dung chính |
| `text-secondary` | `#6B7280` | Mô tả phụ, placeholder |
| `border` | `#E5E7EB` | Viền card, separator |
| `footer-bg` | `#111827` | Nền footer |

### Typography

| Vai trò | Class Tailwind |
|---|---|
| Tên thương hiệu / Logo | `font-bold text-xl text-[#C8102E]` |
| Tiêu đề section lớn | `text-3xl font-bold text-gray-900` |
| Tiêu đề card / sub-section | `text-lg font-semibold text-gray-800` |
| Nội dung chính | `text-sm text-gray-700` |
| Label / mô tả phụ | `text-xs text-gray-500` |
| Giá xe (nổi bật) | `text-2xl font-bold text-[#C8102E]` |

### Nút bấm (Button variants)

| Variant | Class Tailwind | Dùng khi |
|---|---|---|
| **Primary** (CTA chính) | `bg-[#C8102E] hover:bg-[#9B0D23] text-white rounded-lg px-6 py-2.5 font-medium` | Hành động chính |
| **Outline** | `border border-[#C8102E] text-[#C8102E] hover:bg-red-50 rounded-lg px-6 py-2.5` | Hành động thứ cấp |
| **Ghost** | `text-gray-600 hover:bg-gray-100 rounded-lg px-4 py-2` | Menu, link phụ |
| **Disabled** | `opacity-50 cursor-not-allowed` | Loading / chưa đủ điều kiện |

---

## 1. Trang chủ công khai — `HomePage`

> **Mô tả:** Trang landing page công khai, hiển thị khi khách hàng truy cập lần đầu.
> Không yêu cầu đăng nhập.

### Section 1 — Hero Banner

```
┌─────────────────────────────────────────────────────┐
│  [Gradient: đỏ đậm #C8102E → đen #111827]           │
│                                                     │
│  "Trải nghiệm đẳng cấp Toyota"          (text-5xl) │
│  "Khám phá dòng xe Toyota chính hãng               │
│   tại Mekong Auto"                      (text-xl)  │
│                                                     │
│  [Xem danh sách xe] ←nút trắng                     │
│  [Đặt lái thử ngay] ←nút outline trắng             │
│                                                     │
│  min-h-[70vh] | text căn giữa                       │
│                                                     │
│    [Hình ảnh Toyota Corolla Cross phối cảnh]        │
└─────────────────────────────────────────────────────┘
```

**Chi tiết:**
- Background: `bg-gradient-to-r from-[#C8102E] via-[#8B1A1A] to-[#111827]`
- Hình xe: position absolute bên phải, `object-contain`, hiện từ tablet trở lên
- Tiêu đề: `text-5xl font-extrabold text-white leading-tight`
- Mô tả: `text-xl text-red-100 mt-4 max-w-xl`
- 2 nút đặt cạnh nhau (`flex gap-4`), nút đầu `bg-white text-[#C8102E]`, nút sau `border-2 border-white text-white`
- Dải badge dưới hero: 3 ô ngang `🛡️ Bảo hành chính hãng | 🔧 Dịch vụ 3S | ⭐ Hài lòng 100%`, nền `bg-white/10 backdrop-blur`, text trắng

### Section 2 — Dòng xe nổi bật

```
┌─────────────────────────────────────────────────────┐
│  Dòng xe nổi bật          [Xem tất cả →]           │
│                                                     │
│  ┌────────┐  ┌────────┐  ┌────────┐                 │
│  │  [Ảnh] │  │  [Ảnh] │  │  [Ảnh] │                 │
│  │        │  │        │  │        │                 │
│  │Camry   │  │Corolla │  │Fortuner│                 │
│  │        │  │Cross   │  │        │                 │
│  │[Xem CT]│  │[Xem CT]│  │[Xem CT]│                 │
│  └────────┘  └────────┘  └────────┘                 │
└─────────────────────────────────────────────────────┘
```

**Chi tiết mỗi VehicleCard:**
- Container: `bg-white rounded-2xl shadow-md overflow-hidden hover:shadow-xl hover:scale-[1.02] transition-all duration-300`
- Ảnh xe: `h-48 w-full object-cover` (nếu không có `imageUrl`: placeholder gradient `from-gray-100 to-gray-200` + icon `Car` ở giữa)
- Badge brand: `bg-red-50 text-[#C8102E] text-xs font-medium px-2 py-1 rounded-full` — hiện "Toyota"
- Tên xe: `text-lg font-bold text-gray-900 mt-2`
- Giá từ: `text-sm text-gray-500` — hiện "Từ 820.000.000 đ" (nếu có variant)
- Nút "Xem chi tiết": `w-full bg-[#C8102E] text-white rounded-lg py-2 mt-3 hover:bg-[#9B0D23]`

**Loading state:** 3 skeleton card với `animate-pulse bg-gray-200 rounded-2xl h-72`

### Section 3 — 3 lý do chọn Mekong Auto

```
┌──────────────────────────────────────────────────┐
│                                                  │
│    🛡️               🔧              ⭐           │
│  Bảo hành       Dịch vụ 3S      Hài lòng        │
│  Chính hãng     Chuyên nghiệp   100%             │
│                                                  │
│  3 năm hoặc    Đội ngũ KTV      Cam kết hoàn    │
│  100,000 km    được đào tạo     tiền nếu        │
│                Toyota chính     không hài lòng  │
│                hãng                             │
└──────────────────────────────────────────────────┘
```

- Layout: `grid grid-cols-1 md:grid-cols-3 gap-8`
- Mỗi ô: `text-center p-8 bg-white rounded-2xl border border-gray-100 shadow-sm`
- Icon: `w-16 h-16 mx-auto text-[#C8102E] mb-4` (Shield / Wrench / Star)
- Tiêu đề: `text-xl font-bold text-gray-900`
- Mô tả: `text-sm text-gray-500 mt-2 leading-relaxed`

### Section 4 — CTA cuối trang

```
┌──────────────────────────────────────────────────┐
│          bg-gray-50 | py-20                      │
│                                                  │
│    "Sẵn sàng trải nghiệm?"         (text-3xl)   │
│    "Ghé showroom Mekong Auto hôm nay"            │
│                                                  │
│    [📞 Liên hệ ngay: 1800-6789]                 │
└──────────────────────────────────────────────────┘
```

---

## 2. `PublicLayout` — Navbar + Footer

> Layout bọc ngoài cho tất cả trang **công khai** (`/customer`, `/customer/vehicles`, `/customer/test-drives`, `/customer/vin-lookup`).

### A. Navbar

```
┌──────────────────────────────────────────────────────────────────┐
│ [🚗 Mekong Auto]  Xe Toyota | Lái thử | Dịch vụ | Liên hệ  [Đăng nhập] [Đăng ký] │
└──────────────────────────────────────────────────────────────────┘
  ↑Logo đỏ trái      ↑Menu giữa (NavLink)                   ↑Phần phải
```

**Chi tiết:**
- Container: `sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm`
- Chiều cao: `h-16`
- Logo: `font-bold text-xl text-[#C8102E]` + icon xe nhỏ trước text
- Menu items (NavLink): `text-sm font-medium text-gray-700 hover:text-[#C8102E] transition-colors`
  - Active: `text-[#C8102E] border-b-2 border-[#C8102E]`
- **Chưa đăng nhập**: nút `Đăng nhập` (outline đỏ nhỏ) + nút `Đăng ký` (đỏ filled)
- **Đã đăng nhập**: Avatar tròn `w-9 h-9 bg-red-100 text-[#C8102E] rounded-full font-bold` hiện 2 chữ cái đầu tên + dropdown (Hồ sơ cá nhân | Lịch dịch vụ | Đăng xuất)
- **Mobile (<md)**: Hamburger icon `Menu`, click mở menu dọc overlay, nút `X` để đóng

### B. Footer

```
┌──────────────────────────────────────────────────────┐
│  bg-gray-900 | text-white                            │
│                                                      │
│  🚗 Mekong Auto          Dịch vụ         Liên hệ    │
│  "Đồng hành cùng bạn    • Lái thử xe    📞 1800-6789│
│  trên mọi hành trình"   • Bảo dưỡng    📍 TP.HCM    │
│                         • Tra cứu VIN  📧 info@...  │
│                         • Sổ bảo hành               │
│                                                      │
│  ─────────────────────────────────────────────────  │
│  © 2026 Mekong Auto. All rights reserved.           │
└──────────────────────────────────────────────────────┘
```

- 3 cột: `grid grid-cols-1 md:grid-cols-3 gap-8 py-12 px-6`
- Màu footer: `bg-gray-900 text-white`
- Dòng copyright: `border-t border-gray-700 pt-6 text-center text-sm text-gray-400`

---

## 3. `CustomerLayout` — Sidebar cá nhân

> Layout cho trang **đã đăng nhập** (`/customer/service-bookings`, `/customer/repair-tracking`, `/customer/warranty`, `/customer/reviews`).
> Bọc bằng `<Protected>` — nếu chưa đăng nhập sẽ redirect `/login`.

### Layout tổng quan

```
┌──────────────────────────────────────────────────────────────────┐
│ NAVBAR (giống PublicLayout, dùng lại)                           │
├──────────────────────────────────────────────────────────────────┤
│ ┌─────────────────┐  ┌────────────────────────────────────────┐  │
│ │   SIDEBAR       │  │  MAIN CONTENT                          │  │
│ │   w-64 fixed    │  │  flex-1                                │  │
│ │                 │  │  ┌──────────────────────────────────┐  │  │
│ │ [Avatar + Tên]  │  │  │ Breadcrumb / Tiêu đề trang       │  │  │
│ │ ─────────────   │  │  └──────────────────────────────────┘  │  │
│ │ 🚗 Xe của tôi   │  │                                        │  │
│ │ 📅 Đặt lịch     │  │  <Outlet /> — nội dung từng page      │  │
│ │ 🔧 Sửa chữa     │  │                                        │  │
│ │ 🛡️ Bảo hành     │  │                                        │  │
│ │ ⭐ Đánh giá     │  │                                        │  │
│ │                 │  │                                        │  │
│ │ [Đăng xuất]     │  │                                        │  │
│ └─────────────────┘  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### Chi tiết Sidebar

- Container: `w-64 min-h-screen bg-white border-r border-gray-200 flex flex-col`
- **Avatar block** (trên cùng):
  - Avatar tròn `w-12 h-12 bg-red-100 text-[#C8102E] rounded-full font-bold text-lg` chứa 2 chữ cái đầu
  - Tên user: `text-sm font-semibold text-gray-900`
  - Email: `text-xs text-gray-500`
- **Menu NavLink** (mỗi item):
  - Default: `flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-red-50 hover:text-[#C8102E] rounded-lg mx-2 transition-colors`
  - Active: `bg-red-50 text-[#C8102E] font-medium`
  - Icon: 20×20px, màu kế thừa từ text
- **Nút Đăng xuất** (bottom):
  - `flex items-center gap-2 px-4 py-3 text-sm text-red-600 hover:bg-red-50 rounded-lg mx-2 mt-auto`
  - Icon `LogOut`

### Mobile Sidebar (<md)

- Sidebar ẩn, thay bằng bottom navigation bar 5 icon
- `fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around py-2`

---

## 4. Danh mục xe — `VehicleCatalogPage`

> Route: `/customer/vehicles` | Không cần đăng nhập.

### Layout tổng

```
┌──────────────────────────────────────────────────────────┐
│  Tiêu đề: "Danh mục xe Toyota"                          │
│  Tìm thấy 12 dòng xe | [🔍 Tìm kiếm...        ]        │
├──────────────────────────────────────────────────────────┤
│  ┌────────┐  ┌────────┐  ┌────────┐                     │
│  │ Card xe │  │ Card xe │  │ Card xe │  ← 3 cột desktop │
│  └────────┘  └────────┘  └────────┘                     │
│  ┌────────┐  ┌────────┐  ┌────────┐                     │
│  │ Card xe │  │ Card xe │  │ Card xe │                   │
│  └────────┘  └────────┘  └────────┘                     │
├──────────────────────────────────────────────────────────┤
│  [← Trước]   Trang 1 / 3 (25 kết quả)   [Tiếp theo →]  │
└──────────────────────────────────────────────────────────┘
```

**Search bar:**
- Input: `border border-gray-300 rounded-xl px-4 py-2.5 pl-10 w-full max-w-md focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E]`
- Icon `Search` absolute trái, `text-gray-400`
- Debounce 400ms với `useEffect + setTimeout`

**VehicleCard (chi tiết):**
```
┌─────────────────────────────────┐
│  [ảnh xe h-48 object-cover]    │
│                                 │
│  🏷️ Toyota         [badge đỏ]  │
│  Toyota Camry                   │  ← font-bold text-lg
│  Từ 1.100.000.000 đ             │  ← text-sm text-gray-500
│                                 │
│  [Xem chi tiết]                 │  ← nút đỏ full-width
│  [Đăng ký lái thử]             │  ← nút outline full-width
└─────────────────────────────────┘
```

**Hover effect:** `hover:scale-[1.02] hover:shadow-xl transition-all duration-300`

**Empty state:**
```
        🚗
  Không tìm thấy xe phù hợp
  [Xóa tìm kiếm]
```
- Icon `Car` màu `text-gray-300 w-16 h-16`
- Text: `text-gray-500 text-lg mt-4`

---

## 5. Chi tiết xe — `VehicleDetailPage`

> Route: `/customer/vehicles/:modelCode` | Không cần đăng nhập.

### Layout 2 cột (desktop)

```
┌──────────────────────────────────────────────────────────────────┐
│  ← Quay lại danh mục xe                                        │
├──────────────────────────────────────────────────────────────────┤
│  CỘT TRÁI (60%)                │  CỘT PHẢI (40%)                │
│                                │                                 │
│  [Ảnh xe lớn]                 │  🏷️ Toyota (badge)             │
│   object-contain h-96          │  Toyota Corolla Cross (text-3xl│
│                                │  font-extrabold)               │
│  [thumb] [thumb] [thumb]       │                                 │
│  ← thumbnails gallery          │  CHỌN PHIÊN BẢN:               │
│                                │  ┌────────┐  ┌──────────────┐  │
│                                │  │1.8G AT │  │ 2.0V Premium │  │
│                                │  │ Viền đỏ│  │              │  │
│                                │  └────────┘  └──────────────┘  │
│                                │                                 │
│                                │  Từ 820.000.000 đ  (đỏ text-2xl│
│                                │                                 │
│                                │  [🚗 Đặt lái thử] ← đỏ full   │
│                                │  [📋 Nhận báo giá] ← outline  │
│                                │  📞 1800-6789 | T2-T7          │
└──────────────────────────────────────────────────────────────────┘
│  BẢNG THÔNG SỐ KỸ THUẬT                                        │
│  ┌────────────────┬────────────────────────────────────────────┐│
│  │ Thông số       │ Giá trị                                    ││
│  ├────────────────┼────────────────────────────────────────────┤│
│  │ Động cơ        │ 2.0L Dynamic Force 4-cylinder              ││
│  │ Hộp số         │ CVT tự động                                ││
│  │ Dẫn động       │ Cầu trước (FWD)                            ││
│  │ Nhiên liệu     │ Xăng                                       ││
│  │ Công suất      │ 171 mã lực / 6.600 rpm                     ││
│  └────────────────┴────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

**Tab phiên bản:**
- Mỗi tab: `border-2 rounded-xl px-4 py-3 cursor-pointer transition-all`
- Chọn: `border-[#C8102E] bg-red-50`
- Chưa chọn: `border-gray-200 hover:border-gray-300`

---

## 6. Đăng ký lái thử — `TestDrivePage`

> Route: `/customer/test-drives` | Không cần đăng nhập.

### Layout

```
┌─────────────────────────────────────────────────┐
│  🚗 Đăng ký lái thử xe                         │  ← tiêu đề
│  "Trải nghiệm cảm giác lái thực tế tại         │
│   showroom Mekong Auto"                         │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │  FORM (max-w-2xl mx-auto)               │   │
│  │                                         │   │
│  │  [Họ và tên *]       [Số điện thoại *]  │   │
│  │  [Email (không bắt buộc)             ]  │   │
│  │  [Dòng xe *                      ▼  ]  │   │
│  │  [Ngày mong muốn *   ]                  │   │
│  │  [Khung giờ *                    ▼  ]  │   │
│  │  [Ghi chú thêm (textarea)           ]  │   │
│  │                                         │   │
│  │  [   Đăng ký lái thử   ] ← nút đỏ     │   │
│  └─────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

**Style form:**
- Label: `text-sm font-medium text-gray-700 mb-1`
- Input: `w-full border border-gray-300 rounded-lg px-4 py-2.5 focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E] outline-none`
- Input lỗi: `border-red-500 focus:border-red-500 focus:ring-red-500`
- Error text: `text-sm text-red-500 mt-1`

**Success state (thay toàn bộ form):**
```
        ✅
  Đăng ký thành công!
  Mã xác nhận: LT-2026-XXXX
  "Chúng tôi sẽ liên hệ xác nhận trong vòng 2 giờ"
  [Xem thêm xe →]
```
- Icon `CheckCircle2` màu `text-green-500 w-20 h-20`
- Background card: `bg-green-50 border border-green-200`

---

## 7. Đặt lịch dịch vụ — `ServiceBookingPage`

> Route: `/customer/service-bookings` | 🔒 **Cần đăng nhập**.

### Layout 2 cột desktop

```
┌──────────────────────────────────────────────────────────────────┐
│  CỘT TRÁI (60%)                   │  CỘT PHẢI (40%)             │
│                                   │                              │
│  📅 Đặt lịch bảo dưỡng           │  ┌──────────────────────┐   │
│     / sửa chữa                    │  │ 💡 Lưu ý khi đến     │   │
│                                   │  │   xưởng              │   │
│  Số khung VIN *                   │  │ • Giờ tiếp nhận:     │   │
│  [__________________] [Tra cứu]   │  │   7:30 - 17:00       │   │
│  → Khi tra xong: "Toyota Camry"  │  │ • Mang theo: ĐKXM,   │   │
│    hiện xanh lá (readonly)        │  │   bảo hiểm, giấy tờ │   │
│                                   │  │ • Thời gian chờ:     │   │
│  Loại dịch vụ *                   │  │   2-4 giờ            │   │
│  [Bảo dưỡng định kỳ        ▼]    │  └──────────────────────┘   │
│                                   │                              │
│  Ngày hẹn *                       │  ┌──────────────────────┐   │
│  [15/06/2026        📅]           │  │ 📞 Liên hệ hỗ trợ   │   │
│                                   │  │ Hotline: 1800-6789   │   │
│  Ghi chú thêm (tùy chọn)         │  │ 📍 123 Đường Toyota, │   │
│  [Mô tả triệu chứng xe nếu có]   │  │   TP.HCM             │   │
│                                   │  └──────────────────────┘   │
│  [  Xác nhận đặt lịch  ]         │                              │
└──────────────────────────────────────────────────────────────────┘
```

**VIN lookup inline:**
- Khi nhập đủ 17 ký tự → gọi API tự động, hiện loading spinner nhỏ trong input
- Thành công: `bg-green-50 border-green-500` + tên xe bên dưới màu `text-green-700`
- Thất bại: `border-red-500` + thông báo "VIN không hợp lệ hoặc không có trong hệ thống"

**Success state:**

```
        📅✅
  Đặt lịch thành công!
  ┌────────────────────────────────┐
  │ Ngày hẹn:    15/06/2026       │
  │ Dịch vụ:     Bảo dưỡng định kỳ│
  │ Số xác nhận: SV-2026-00123    │
  └────────────────────────────────┘
  "Chúng tôi sẽ gọi xác nhận trước 1 ngày"
  [Xem lịch sử đặt lịch →]
```

---

## 8. Theo dõi sửa chữa — `RepairTrackingPage`

> Route: `/customer/repair-tracking` | 🔒 **Cần đăng nhập**.

### A. Danh sách Job Card

```
┌────────────────────────────────────────────────────────────┐
│  🔧 Lịch sử sửa chữa xe                                   │
├────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐  │
│  │  RD-2508-001                    [🟡 Đang sửa chữa]  │  │
│  │  Số khung: 1HGBH41JXMN109186                        │  │
│  │  Toyota Corolla Cross           Tiếp nhận: 15/08    │  │
│  │  Odometer: 25.000 km                     [Xem chi tiết →] │  │
│  └──────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  RD-2508-002                    [🟢 Hoàn tất]       │  │
│  │  ...                                                 │  │
│  └──────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────┘
```

**Badge màu theo trạng thái:**

| Status | Màu badge | Label tiếng Việt |
|---|---|---|
| `INTAKE` | `bg-gray-100 text-gray-700` | Đang tiếp nhận |
| `QUOTED` | `bg-blue-100 text-blue-700` | Đã báo giá |
| `CUSTOMER_APPROVED` | `bg-purple-100 text-purple-700` | Đã duyệt báo giá |
| `IN_PROGRESS` | `bg-yellow-100 text-yellow-800` | 🔄 Đang sửa chữa |
| `QC_PENDING` | `bg-orange-100 text-orange-700` | Đang kiểm tra QC |
| `QC_PASSED` | `bg-green-100 text-green-700` | Đạt chất lượng |
| `PAYMENT_PENDING` | `bg-red-100 text-red-700` | Chờ thanh toán |
| `COMPLETED` | `bg-green-700 text-white` | ✅ Hoàn tất — Sẵn sàng nhận xe |
| `CLOSED` | `bg-gray-500 text-white` | Đã đóng |

### B. Drawer chi tiết (slide từ phải vào)

```
┌─────────────────────────────────────────────────┐
│  ← Đóng   │  RD-2508-001  [🟡 Đang sửa chữa]  │
├─────────────────────────────────────────────────┤
│  TIMELINE TRẠNG THÁI (stepper dọc):             │
│                                                 │
│  ✅ Tiếp nhận xe       14/08/2026 09:00         │
│  │                                              │
│  ✅ Báo giá           14/08/2026 14:30          │
│  │                                              │
│  ✅ Duyệt báo giá     15/08/2026 10:00          │
│  │                                              │
│  🔄 Đang sửa chữa     ← ĐANG XỬ LÝ (đỏ)       │
│  │                                              │
│  ⬜ Kiểm tra QC       — chưa đến               │
│  │                                              │
│  ⬜ Chờ thanh toán    — chưa đến               │
│  │                                              │
│  ⬜ Hoàn tất          — chưa đến               │
│                                                 │
│  DANH SÁCH CÔNG VIỆC:                           │
│  ✅ Thay dầu động cơ         Hoàn thành         │
│  ✅ Thay lọc dầu             Hoàn thành         │
│  🔄 Kiểm tra phanh           Đang thực hiện     │
│  ⬜ Vệ sinh xe               Chưa bắt đầu      │
│                                                 │
│  ───────────────────────────────────────────    │
│  📞 Có thắc mắc? Gọi 1800-6789                 │
└─────────────────────────────────────────────────┘
```

**Stepper styles:**
- Bước đã qua: icon `CheckCircle2` màu `text-green-500`, đường nối `border-l-2 border-green-300`
- Bước hiện tại: icon `Loader2 animate-spin` màu `text-[#C8102E]`, text `font-bold text-[#C8102E]`
- Bước chưa tới: icon `Circle` màu `text-gray-300`, đường nối `border-l-2 border-gray-200`

---

## 9. Tra cứu VIN — `VinLookupPage`

> Route: `/customer/vin-lookup` | Không cần đăng nhập.

```
┌─────────────────────────────────────────────────┐
│  bg-gray-50 | min-h-screen                      │
│                                                 │
│  [Card trắng max-w-xl mx-auto shadow-lg p-8]   │
│                                                 │
│  🔍 Tra cứu thông tin xe theo số khung         │
│  "Nhập số VIN 17 ký tự để xem thông tin xe     │
│   và lịch sử dịch vụ"                          │
│                                                 │
│  [1HGBH41JXMN109186_______] 17/17             │
│                                                 │
│  [   Tra cứu   ] ← disabled nếu ≠ 17 ký tự    │
│                                                 │
│  ─── KẾT QUẢ ──────────────────────────────    │
│                                                 │
│  [Nếu tìm thấy - card xanh lá]                 │
│  ✅ Xe hợp lệ — Chính hãng Toyota              │
│  VIN: 1HGBH41JXMN109186                        │
│  Trạng thái: Đã bán                            │
│  PDI: Đã kiểm tra                              │
│  [Đặt lịch dịch vụ →]                          │
│                                                 │
│  [Nếu không tìm thấy - card đỏ nhạt]           │
│  ❌ Không tìm thấy xe với VIN này              │
│  Kiểm tra lại hoặc gọi 1800-6789              │
│                                                 │
│  ▼ Số VIN ở đâu trên xe? (collapsible)        │
│    • Cột chắn gió trước                        │
│    • Cánh cửa tài xế                           │
│    • Giấy tờ xe / đăng ký                      │
└─────────────────────────────────────────────────┘
```

**Input VIN styles:**
- `font-mono tracking-widest text-lg uppercase` — tự chuyển uppercase khi nhập
- Bộ đếm ký tự: `absolute right-3 text-xs text-gray-400`
- 17 ký tự đúng: `border-green-500`
- Chưa đủ / sai: `border-gray-300`

---

## 10. Sổ bảo hành — `WarrantyPage`

> Route: `/customer/warranty` | 🔒 **Cần đăng nhập**.

```
┌────────────────────────────────────────────────────┐
│  🛡️ Sổ bảo hành điện tử                          │
├────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────┐  │
│  │  Toyota Corolla Cross                        │  │
│  │  VIN: 1HGBH41JXMN109186                     │  │
│  │  Ngày mua: 15/01/2024   [🟢 Còn hiệu lực]  │  │
│  │                                              │  │
│  │  Tiến trình: ████████░░ 68%                 │  │
│  │  Hết hạn: 15/01/2027 (còn 423 ngày)        │  │
│  │                                              │  │
│  │  [▼ Xem lịch sử dịch vụ]                   │  │
│  │  ┌──────────────────────────────────────┐   │  │
│  │  │ Ngày    │ Km    │ Dịch vụ    │ Nơi  │   │  │
│  │  │15/06/26 │25.000 │ Bảo dưỡng  │MekAu │   │  │
│  │  └──────────────────────────────────────┘   │  │
│  └──────────────────────────────────────────────┘  │
├────────────────────────────────────────────────────┤
│  📋 Thông tin bảo hành chung                      │
│  • Bảo hành nhà máy: 3 năm hoặc 100.000 km       │
│  • Điều kiện: bảo dưỡng tại đại lý chính hãng    │
│  • Hotline bảo hành: 1800-6789                    │
└────────────────────────────────────────────────────┘
```

**Progress bar bảo hành:**
- Container: `w-full bg-gray-200 rounded-full h-2`
- Fill: `bg-[#C8102E] h-2 rounded-full` với `style={{ width: '68%' }}`
- Màu theo trạng thái: `ACTIVE` → đỏ, `EXPIRING_SOON` → vàng cam, `EXPIRED` → xám

**Badge trạng thái:**

| Status | Class | Label |
|---|---|---|
| `ACTIVE` | `bg-green-100 text-green-700` | 🟢 Còn hiệu lực |
| `EXPIRING_SOON` | `bg-orange-100 text-orange-700` | 🟠 Sắp hết hạn |
| `EXPIRED` | `bg-red-100 text-red-700` | 🔴 Đã hết hạn |

---

## 11. Đánh giá dịch vụ — `ReviewPage`

> Route: `/customer/reviews` | 🔒 **Cần đăng nhập**.

```
┌────────────────────────────────────────────────────┐
│  ⭐ Đánh giá dịch vụ của chúng tôi               │
├────────────────────────────────────────────────────┤
│  BƯỚC 1: Chọn lần sửa chữa                       │
│  [#RD-2508-001 — Tiếp nhận 15/08/2026     ▼]     │
│                                                    │
│  BƯỚC 2: Đánh giá                                │
│                                                    │
│  Đánh giá tổng thể:    ★ ★ ★ ★ ☆  (4/5)          │
│  Kỹ thuật viên:        ★ ★ ★ ★ ★  (5/5)          │
│  Cố vấn dịch vụ:       ★ ★ ★ ☆ ☆  (3/5)          │
│                                                    │
│  Nhận xét:                                        │
│  [Chia sẻ trải nghiệm của bạn...               ]  │
│  [                                              ]  │
│                                                    │
│  Bạn có giới thiệu Mekong Auto cho người thân?    │
│  ( ● ) Có      (   ) Không                        │
│                                                    │
│  [        Gửi đánh giá        ]                   │
└────────────────────────────────────────────────────┘
```

**StarRating component:**
- 5 icon `Star` ngang hàng
- Chọn: `fill-yellow-400 text-yellow-400`
- Chưa chọn: `text-gray-300`
- Hover: highlight từ sao 1 đến sao đang hover
- `cursor-pointer`, kích thước `w-8 h-8`

**Success state:**
```
         ⭐⭐⭐⭐⭐
   Cảm ơn bạn đã đánh giá!
   "Phản hồi của bạn giúp chúng tôi
    cải thiện dịch vụ mỗi ngày"
   [Về trang chủ →]
```

---

## 📱 Responsive — Mobile App View

> Dựa theo thiết kế mobile screens trong ảnh mẫu.

### Bottom Navigation Bar (Mobile < md)

```
┌────────────────────────────────────────────────┐
│  🏠        🔍        📅        👤              │
│ Trang chủ  Xe    Đặt lịch   Tài khoản          │
└────────────────────────────────────────────────┘
```

- `fixed bottom-0 left-0 right-0 z-50`
- `bg-white border-t border-gray-200`
- Mỗi tab: `flex flex-col items-center py-2 flex-1`
- Active: icon + text màu `text-[#C8102E]`
- Inactive: `text-gray-400`

### Trang chủ Mobile

```
┌─────────────────┐
│ ≡  Mekong Auto  │  ← header mobile
├─────────────────┤
│ "Khám phá hành  │
│  trình cùng     │  ← Hero thu nhỏ
│  Toyota"        │
│ [Xem khuyến mãi]│
├─────────────────┤
│ 🚗 🎁 🔧 ⚙️    │  ← 4 icon shortcut
│ Xe  KM  DV  PhuTung│
├─────────────────┤
│ Dòng xe nổi bật │
│ [Corolla Cross] │  ← carousel scroll ngang
│ [Fortuner    →] │
├─────────────────┤
│ Ưu đãi tháng này│  ← Banner quảng cáo
│ Giảm 50 triệu  │
└─────────────────┘
```

### Màn hình Đặt lịch bảo dưỡng (Mobile)

Dạng stepper 3 bước:
```
  1. Chọn xe  ──── 2. Chọn dịch vụ ──── 3. Xác nhận
     (active)         (inactive)           (inactive)
```
- Progress bar `bg-[#C8102E]` fill theo bước hiện tại
- Mỗi bước là một "screen" với slide transition

---

## 🎨 Các component tái sử dụng

### `StatusBadge`
```tsx
// Props: status: JobCardStatus | WarrantyStatus
// Trả về <span> với class màu tương ứng + label tiếng Việt
<StatusBadge status="IN_PROGRESS" />
// → <span class="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-xs font-medium">🔄 Đang sửa chữa</span>
```

### `StarRating`
```tsx
// Props: value: number, onChange: (n: number) => void, readonly?: boolean
// 5 sao click được, hover highlight
<StarRating value={4} onChange={setRating} />
```

### `VehicleCard`
```tsx
// Props: model: VehicleModel, onViewDetail, onTestDrive
// Card xe tái sử dụng ở HomePage và VehicleCatalogPage
```

### `SkeletonCard`
```tsx
// Loading placeholder, dùng animate-pulse
// Dùng thay thế VehicleCard khi isLoading = true
```

### `EmptyState`
```tsx
// Props: icon: LucideIcon, title: string, description?: string, action?: { label, onClick }
// Hiện khi không có dữ liệu
```

---

> [!NOTE]
> Tài liệu này mô tả UI/UX theo thiết kế mẫu cho **Mekong Auto Customer Portal**.
> Mọi màu sắc sử dụng `#C8102E` làm màu chủ đạo thay thế cho màu đỏ Toyota chính hãng.

> [!TIP]
> Khi implement, luôn đọc **Khối Context** trong `promt.md` để đảm bảo đúng tech stack và quy tắc code của dự án Mekong Auto.

> [!IMPORTANT]
> Logo và tên thương hiệu phải luôn là **"Mekong Auto"** — không dùng tên khác.
> Màu chủ đạo: `#C8102E` (đỏ Mekong Auto).
