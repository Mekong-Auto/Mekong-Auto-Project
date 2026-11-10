# 🏠 Tài liệu AI Prompt — Customer Portal
## Dự án: Mekong Auto — `apps/customer-portal`

> Tài liệu này dành riêng để nhờ AI viết giao diện cho **Cổng khách hàng** của Mekong Auto.
> Mỗi section bên dưới là một prompt hoàn chỉnh, copy-paste trực tiếp vào AI là dùng được.

---

## 📌 MỤC LỤC

| # | Màn hình | Route | File cần tạo |
|---|---|---|---|
| 1 | [Khởi động App](#1-khởi-động-app--setup-providers) | — | `App.tsx`, `app/providers.tsx` |
| 2 | [Layout công khai](#2-publiclayout--navbar--footer) | `/customer/*` | `PublicLayout.tsx` |
| 3 | [Layout đã đăng nhập](#3-customerlayout--sidebar-cá-nhân) | `/customer/*` | `CustomerLayout.tsx` |
| 4 | [Trang chủ](#4-homepage--trang-chủ-public) | `/customer` | `HomePage.tsx` |
| 5 | [Danh mục xe](#5-vehiclecatalogpage--danh-sách-xe) | `/customer/vehicles` | `VehicleCatalogPage.tsx` |
| 6 | [Chi tiết xe](#6-vehicledetailpage--chi-tiết-một-dòng-xe) | `/customer/vehicles/:modelCode` | `VehicleDetailPage.tsx` |
| 7 | [Đăng ký lái thử](#7-testdrivepage--đăng-ký-lái-thử) | `/customer/test-drives` | `TestDrivePage.tsx` |
| 8 | [Đặt lịch dịch vụ](#8-servicebookingpage--đặt-lịch-bảo-dưỡng) | `/customer/service-bookings` | `ServiceBookingPage.tsx` |
| 9 | [Theo dõi sửa chữa](#9-repairtrackingpage--theo-dõi-tiến-độ-sửa-chữa) | `/customer/repair-tracking` | `RepairTrackingPage.tsx` |
| 10 | [Tra cứu VIN](#10-vinlookuppage--tra-cứu-số-khung) | `/customer/vin-lookup` | `VinLookupPage.tsx` |
| 11 | [Sổ bảo hành](#11-warrantypage--sổ-bảo-hành-điện-tử) | `/customer/warranty` | `WarrantyPage.tsx` |
| 12 | [Đánh giá dịch vụ](#12-reviewpage--đánh-giá-chất-lượng) | `/customer/reviews` | `ReviewPage.tsx` |
| 13 | [Cấu hình Router](#13-cấu-hình-router-tổng) | — | `customer-routes.tsx`, `App.tsx` |

---

## 🔴 KHỐI CONTEXT — DÁN VÀO ĐẦU MỌI PROMPT

> [!IMPORTANT]
> Luôn dán đoạn này vào **đầu tiên** trước khi mô tả yêu cầu cụ thể.

```
=== BỐI CẢNH DỰ ÁN: MEKONG AUTO — CUSTOMER PORTAL ===

ỨNG DỤNG: apps/customer-portal (Cổng khách hàng Toyota)
KIẾN TRÚC: React 19 + TypeScript + Vite 6, Monorepo npm workspaces
ENTRY POINT: apps/customer-portal/src/main.tsx → App.tsx

TECH STACK BẮT BUỘC:
- UI: Tailwind CSS v4 + shadcn/ui (KHÔNG dùng Ant Design, MUI, Bootstrap)
- Icon: lucide-react
- Routing: react-router-dom v7 (dùng BrowserRouter + Routes + Route)
- Server state: @tanstack/react-query v5 (useQuery, useMutation)
- Form: react-hook-form v7 + zod v4 (zodResolver)
- HTTP: axios qua @mekong/api-client — KHÔNG tự gọi fetch/axios trong component
- Date: date-fns v4 (format, parseISO) — Timezone Việt Nam
- Language: TypeScript strict mode — tất cả field dùng camelCase

PACKAGES ĐÃ CÀI SẴN (import từ đây, không tự tạo lại):
  @mekong/types      → tất cả DTO: VehicleModel, VehicleVariant, ServiceAppointment,
                        JobCard, JobTask, Customer, ApiResponse, PaginationMeta,
                        ApiErrorResponse, CurrentUser, AuthSession
  @mekong/auth       → AuthProvider, useAuth(), Protected, RoleGuard, PermissionGuard
                        (import từ '@mekong/auth')
  @mekong/api-client → httpClientConfig, httpClient instance
                        (import từ '@mekong/api-client')
  @mekong/ui         → component dùng chung (Button, Input, Badge, Modal...)
                        (import từ '@mekong/ui')

TYPES ĐÃ CÓ TRONG @mekong/types (KHÔNG khai báo lại):
  interface VehicleModel    { id, modelCode, name, brand, imageUrl? }
  interface VehicleVariant  { id, modelId, name, price, imageUrl? }
  interface VehicleInventory { vin, variantId, status, pdiStatus? }
  interface ServiceAppointment { id, vin, customerId, appointmentDate, serviceType, status }
  interface JobCard         { id, jobCardNumber, vin, customerId, status, intakeOdometer }
  interface JobTask         { id, jobCardId, taskName, status, technicianId? }
  interface Customer        { id, fullName, phone, email? }
  type JobCardStatus = 'INTAKE'|'QUOTED'|'CUSTOMER_APPROVED'|'IN_PROGRESS'|
                       'QC_PENDING'|'QC_PASSED'|'PAYMENT_PENDING'|'COMPLETED'|'CLOSED'
  interface ApiResponse<T>  { data: T; message?: string; meta?: PaginationMeta }
  interface PaginationMeta  { page, pageSize, total, totalPages }
  interface ApiErrorResponse { status, code, message, path?, details? }
  interface CurrentUser     { id, username, displayName, roles: string[], permissions: string[] }
  interface AuthSession     { accessToken, refreshToken?, user: CurrentUser }

AUTH ĐÃ CÓ TRONG @mekong/auth:
  - AuthProvider: bọc toàn app, cung cấp session
  - useAuth(): trả { session, user, isAuthenticated, signIn, signOut }
  - Protected: chỉ render children nếu isAuthenticated, ngược lại hiện "Vui lòng đăng nhập"
  - RoleGuard: props { roles: Role[], children }
  - PermissionGuard: props { permission: Permission, children }
  - Role type: 'CUSTOMER'|'CAR_SALES_STAFF'|'SERVICE_ADVISOR'|...

CONFIG — URL BACKEND (dùng @mekong/config):
  import { env } from '@mekong/config';
  env.vehicleApiUrl  → http://localhost:8083  (Vehicle & Catalog Service)
  env.workshopApiUrl → http://localhost:8084  (Workshop Service)
  env.salesApiUrl    → http://localhost:8082  (Sales Service - đặt lịch lái thử)
  env.authApiUrl     → http://localhost:8080  (Auth - đăng nhập khách hàng)

QUY TẮC CODE BẮT BUỘC:
1. Component: PascalCase (.tsx), Hook: camelCase bắt đầu use (.ts)
2. KHÔNG import trực tiếp axios hay fetch trong component/page
3. KHÔNG tự tạo lại interface/type đã có trong @mekong/types
4. Tiền VND gửi API là số (2612500), KHÔNG phải chuỗi "2.612.500 đ"
5. Hiển thị tiền: dùng Intl.NumberFormat('vi-VN', {style:'currency',currency:'VND'})
6. Ngày giờ: nhận/gửi ISO-8601, hiển thị dùng date-fns format(parseISO(date),'dd/MM/yyyy')
7. KHÔNG hard-code URL API — dùng env từ @mekong/config
8. Loading state: dùng skeleton Tailwind, KHÔNG dùng spinner quay
9. Error state: hiện message từ err.response?.data?.message
10. Empty state: icon + text mô tả + nút CTA nếu có

LAYOUTS HIỆN TẠI (scaffold chưa có nội dung):
  CustomerLayout.tsx → dùng cho trang đã đăng nhập (/customer/*)
  PublicLayout.tsx   → dùng cho trang công khai (trang chủ, danh sách xe...)

FILE ROUTE: apps/customer-portal/src/routes/customer-routes.tsx
  Hiện tại: export const customerRoutes = []; (TRỐNG, cần điền)

KHÔNG ĐƯỢC:
❌ Dùng Ant Design, Material UI, Bootstrap, Chakra UI
❌ Tự gọi axios.get() hay fetch() trong component JSX
❌ Khai báo lại interface đã có trong @mekong/types
❌ Dùng Next.js, App Router, Server Components
❌ Dùng Redux (chỉ dùng TanStack Query + Zustand nếu cần)
❌ Hard-code URL "http://localhost:8083" trong file
❌ Dùng snake_case cho tên field (phải là camelCase)
❌ Tạo file ngoài thư mục customer-portal
=== KẾT THÚC BỐI CẢNH ===
```

---

## 1. Khởi động App — Setup Providers

### 📁 Files cần tạo
- `apps/customer-portal/src/app/providers.tsx`
- `apps/customer-portal/src/App.tsx` *(cập nhật)*

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết file providers.tsx và cập nhật App.tsx cho Customer Portal.

FILE 1: apps/customer-portal/src/app/providers.tsx
Nhiệm vụ: Bọc toàn bộ app bằng các Provider cần thiết.
Yêu cầu:
- Import AuthProvider từ @mekong/auth
- Import QueryClient, QueryClientProvider từ @tanstack/react-query
- Import BrowserRouter từ react-router-dom
- Tạo một QueryClient với defaultOptions: staleTime 5 phút, retry 1 lần
- Export function AppProviders({ children: ReactNode })
- Thứ tự bọc: BrowserRouter > QueryClientProvider > AuthProvider > children

FILE 2: apps/customer-portal/src/App.tsx (thay thế scaffold hiện tại)
Nhiệm vụ: Root component nạp AppProviders và router.
Yêu cầu:
- Import AppProviders từ ./app/providers
- Import customerRoutes từ ./routes/customer-routes (sẽ tạo sau)
- Dùng useRoutes(customerRoutes) để render routes
- Export function App()

Lưu ý: Chưa cần điền customerRoutes thực tế, để mảng rỗng là được.
```

---

## 2. PublicLayout — Navbar + Footer

### 📁 File cần cập nhật
- `apps/customer-portal/src/layouts/PublicLayout.tsx`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết PublicLayout.tsx — layout dùng cho trang công khai của Customer Portal.

FILE: apps/customer-portal/src/layouts/PublicLayout.tsx

MÔ TẢ GIAO DIỆN:

A. NAVBAR (cố định trên cùng, sticky top):
  - Logo trái: chữ "Mekong Auto" màu đỏ đậm (font-bold text-xl)
  - Menu giữa: Xe Toyota | Lái thử | Dịch vụ | Liên hệ
    (mỗi item là NavLink đến route tương ứng)
  - Phần phải:
    + Nếu isAuthenticated = false: nút "Đăng nhập" (outline) + nút "Đăng ký" (filled đỏ)
    + Nếu isAuthenticated = true: avatar/tên user + dropdown (Hồ sơ, Đăng xuất)
  - Mobile (<md): hamburger menu thu gọn
  - Background: trắng, border-bottom, shadow-sm

B. MAIN CONTENT:
  - <Outlet /> (react-router-dom) render nội dung page

C. FOOTER:
  - 3 cột: Giới thiệu | Dịch vụ | Liên hệ
  - Dòng cuối: copyright "© 2026 Mekong Auto. All rights reserved."
  - Background: gray-900, text trắng

IMPORT CẦN DÙNG:
- useAuth từ @mekong/auth
- NavLink, Outlet từ react-router-dom
- ChevronDown, Menu, X, User, LogOut từ lucide-react

Dùng Tailwind CSS thuần, không dùng thư viện UI nào khác.
State mở/đóng menu mobile: useState.
```

---

## 3. CustomerLayout — Sidebar cá nhân

### 📁 File cần cập nhật
- `apps/customer-portal/src/layouts/CustomerLayout.tsx`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết CustomerLayout.tsx — layout dùng khi khách hàng đã đăng nhập.

FILE: apps/customer-portal/src/layouts/CustomerLayout.tsx

MÔ TẢ GIAO DIỆN:
- Dùng Protected từ @mekong/auth để bọc — nếu chưa đăng nhập, redirect về /login
- Layout: 2 cột: sidebar trái (w-64) + nội dung phải (flex-1)

A. SIDEBAR TRÁI:
  - Header sidebar: avatar + tên user (user.displayName từ useAuth())
  - Menu items (NavLink):
    • Xe của tôi / Lịch sử
    • Đặt lịch bảo dưỡng → /customer/service-bookings
    • Theo dõi sửa chữa → /customer/repair-tracking
    • Sổ bảo hành → /customer/warranty
    • Đánh giá dịch vụ → /customer/reviews
  - NavLink active: background đỏ nhạt, text đỏ đậm
  - Bottom sidebar: nút Đăng xuất (gọi signOut() từ useAuth)

B. NỘI DUNG CHÍNH:
  - Header nhỏ: breadcrumb + tên trang
  - <Outlet /> render page

IMPORT:
- Protected, useAuth từ @mekong/auth
- NavLink, Outlet, Navigate từ react-router-dom
- Car, Calendar, Wrench, Shield, Star, LogOut từ lucide-react

Nếu !isAuthenticated → render <Navigate to="/login" replace />
```

---

## 4. HomePage — Trang chủ Public

### 📁 File cần tạo
- `apps/customer-portal/src/pages/HomePage.tsx`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết HomePage.tsx — trang chủ công khai của Customer Portal.

FILE: apps/customer-portal/src/pages/HomePage.tsx

MÔ TẢ GIAO DIỆN (từ trên xuống dưới):

SECTION 1 — HERO BANNER:
- Background gradient: đỏ đậm → đỏ trung → đen
- Tiêu đề lớn: "Trải nghiệm đẳng cấp Toyota"
- Mô tả ngắn: "Khám phá dòng xe Toyota chính hãng tại Mekong Auto"
- 2 nút CTA:
  + "Xem danh sách xe" → navigate /customer/vehicles (màu trắng)
  + "Đặt lái thử ngay" → navigate /customer/test-drives (outline trắng)
- Chiều cao: min-h-[60vh], text căn giữa

SECTION 2 — DANH MỤC XE NỔI BẬT (3 card ngang):
- Tiêu đề section: "Dòng xe nổi bật"
- Gọi API: GET {vehicleApiUrl}/api/v1/vehicles/models?limit=3
- Response: ApiResponse<VehicleModel[]>
- Mỗi VehicleCard:
  + Ảnh xe (imageUrl hoặc placeholder gradient xám)
  + Tên xe (font-bold)
  + Nút "Xem chi tiết" → navigate /customer/vehicles/:modelCode
- Loading: 3 skeleton card
- Error: hiện "Không thể tải danh sách xe"

SECTION 3 — 3 LÝ DO CHỌN MEKONG AUTO (icon + text):
- Icon: Shield (Bảo hành chính hãng) | Wrench (Dịch vụ 3S) | Star (Hài lòng 100%)
- Layout: 3 cột, text căn giữa, icon màu đỏ

SECTION 4 — CTA CUỐI TRANG:
- Background xám nhạt
- Text: "Sẵn sàng trải nghiệm?"
- Nút: "Liên hệ ngay" → tel:1800-xxxx

HOOK CẦN VIẾT INLINE (vì đơn giản):
  const { data, isLoading, isError } = useQuery({
    queryKey: ['vehicle-models-featured'],
    queryFn: async () => { /* gọi axios qua httpClient */ },
    staleTime: 10 * 60 * 1000
  })

IMPORT:
- useQuery từ @tanstack/react-query
- useNavigate từ react-router-dom
- Shield, Wrench, Star, ChevronRight từ lucide-react
- VehicleModel từ @mekong/types
- env từ @mekong/config
- axios từ axios (tạm thời — sau sẽ chuyển sang api-client)
```

---

## 5. VehicleCatalogPage — Danh sách xe

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/VehicleCatalogPage.tsx`
- `apps/customer-portal/src/features/vehicles/hooks/useVehicleModels.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Danh mục xe và hook tương ứng.

━━━ FILE 1: hook ━━━
PATH: apps/customer-portal/src/features/vehicles/hooks/useVehicleModels.ts

Nhiệm vụ: Lấy danh sách tất cả dòng xe từ API.

API:
  GET {vehicleApiUrl}/api/v1/vehicles/models
  Query params: page (number), pageSize (number), search? (string)
  Response: ApiResponse<VehicleModel[]> với meta PaginationMeta

Code hook:
  export function useVehicleModels(params: { page?: number; pageSize?: number; search?: string })
  - Dùng useQuery từ @tanstack/react-query
  - queryKey: ['vehicle-models', params]
  - staleTime: 5 phút
  - Return: { models, pagination, isLoading, isError, error }

━━━ FILE 2: page ━━━
PATH: apps/customer-portal/src/pages/VehicleCatalogPage.tsx

GIAO DIỆN:
A. HEADER TRANG:
  - Tiêu đề: "Danh mục xe Toyota"
  - Ô tìm kiếm (search input) có debounce 400ms
  - Hiển thị tổng số xe: "Tìm thấy 12 dòng xe"

B. LƯỚI XE (grid 3 cột desktop, 2 cột tablet, 1 cột mobile):
  Mỗi VehicleCard:
  - Ảnh xe (nếu không có imageUrl: hiển thị placeholder gradient xám + icon Car)
  - Badge brand: "Toyota" (màu đỏ nhạt)
  - Tên dòng xe (font-bold text-lg)
  - Nút "Xem chi tiết" → navigate('/customer/vehicles/' + modelCode)
  - Nút "Đăng ký lái thử" → navigate('/customer/test-drives?model=' + modelCode)
  - Hiệu ứng: hover scale-105, shadow-lg

C. PAGINATION:
  - Hiện "Trang 1 / 3 (25 kết quả)"
  - Nút Trước / Tiếp theo
  - Dùng useState cho page, pageSize=9

D. TRẠNG THÁI:
  - Loading: hiện 9 skeleton card (rounded-lg, animate-pulse)
  - Empty: icon Car + "Không tìm thấy xe phù hợp" + nút "Xóa tìm kiếm"
  - Error: icon AlertCircle + message lỗi từ API

IMPORT:
- useVehicleModels (hook vừa tạo)
- useNavigate từ react-router-dom
- useState, useCallback từ react
- Car, AlertCircle, Search từ lucide-react
- VehicleModel từ @mekong/types

Debounce search: dùng useEffect + setTimeout 400ms, clearTimeout khi unmount.
```

---

## 6. VehicleDetailPage — Chi tiết một dòng xe

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/VehicleDetailPage.tsx`
- `apps/customer-portal/src/features/vehicles/hooks/useVehicleDetail.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Chi tiết xe và hook lấy chi tiết + các phiên bản.

━━━ FILE 1: hook ━━━
PATH: apps/customer-portal/src/features/vehicles/hooks/useVehicleDetail.ts

Hai query cần viết:
1. useVehicleModel(modelCode: string)
   - GET {vehicleApiUrl}/api/v1/vehicles/models/{modelCode}
   - Response: ApiResponse<VehicleModel>
   - queryKey: ['vehicle-model', modelCode]
   - enabled: !!modelCode

2. useVehicleVariants(modelId: number | undefined)
   - GET {vehicleApiUrl}/api/v1/vehicles/models/{modelId}/variants
   - Response: ApiResponse<VehicleVariant[]>
   - queryKey: ['vehicle-variants', modelId]
   - enabled: !!modelId

━━━ FILE 2: page ━━━
PATH: apps/customer-portal/src/pages/VehicleDetailPage.tsx

Lấy modelCode từ: const { modelCode } = useParams()

GIAO DIỆN (layout 2 cột desktop):

CỘT TRÁI (ảnh xe):
  - Ảnh lớn chính (imageUrl từ VehicleModel)
  - Gallery thumbnail nhỏ bên dưới (nếu có nhiều ảnh)
  - Nếu không có ảnh: placeholder gradient với icon Car to

CỘT PHẢI (thông tin):
  - Badge: brand (Toyota)
  - Tên xe (font-bold text-3xl)
  - Tab chọn PHIÊN BẢN (Tabs component):
    Mỗi tab = một VehicleVariant
    Mỗi tab hiện: Tên phiên bản + Giá (Intl.NumberFormat VND) + nút "Chọn phiên bản này"
  - Phiên bản đang chọn được highlight viền đỏ
  - Giá hiển thị to: "Từ 1.100.000.000 đ" (format VND)

SECTION BẢNG THÔNG SỐ KỸ THUẬT (mock data):
  - 2 cột: Thông số | Giá trị
  - Các dòng: Động cơ, Hộp số, Dẫn động, Nhiên liệu, Sức mạnh
  - Dữ liệu này là static mock (backend chưa có)

STICKY CTA BÊN PHẢI (desktop):
  - Giá phiên bản đang chọn (font-bold text-2xl màu đỏ)
  - Nút "Đặt lái thử" (đỏ, full-width) → navigate('/customer/test-drives?modelCode='+modelCode)
  - Nút "Nhận báo giá" (outline, full-width) → mở modal form liên hệ đơn giản
  - Text nhỏ: "Liên hệ: 1800-xxxx | Thứ 2 - Thứ 7"

TRẠNG THÁI:
  - Loading: skeleton 2 cột
  - Error: "Không tìm thấy xe. Xe có thể đã ngừng bán." + nút Quay lại

IMPORT:
- useParams, useNavigate từ react-router-dom
- useVehicleDetail hook
- VehicleModel, VehicleVariant từ @mekong/types
- Car, Phone, Calendar từ lucide-react
- useState cho tab phiên bản đang chọn
```

---

## 7. TestDrivePage — Đăng ký lái thử

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/TestDrivePage.tsx`
- `apps/customer-portal/src/features/test-drive/hooks/useTestDriveForm.ts`
- Schema Zod thêm vào: `packages/validation/src/sales-schemas.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Đăng ký lái thử xe.

━━━ BƯỚC 1: Thêm schema Zod ━━━
FILE: packages/validation/src/sales-schemas.ts (THÊM VÀO, không xóa code cũ)

Thêm schema mới:
  export const testDriveSchema = z.object({
    fullName: z.string().min(2, 'Họ tên ít nhất 2 ký tự'),
    phone: z.string().regex(/^(0|\+84)[0-9]{8,9}$/, 'Số điện thoại không hợp lệ'),
    email: z.string().email('Email không hợp lệ').optional().or(z.literal('')),
    modelCode: z.string().min(1, 'Vui lòng chọn dòng xe'),
    preferredDate: z.string().min(1, 'Vui lòng chọn ngày'),
    preferredTime: z.enum(['08:00','09:00','10:00','11:00','14:00','15:00','16:00']),
    notes: z.string().max(500).optional(),
  });
  export type TestDriveInput = z.infer<typeof testDriveSchema>;

━━━ BƯỚC 2: Hook mutation ━━━
FILE: apps/customer-portal/src/features/test-drive/hooks/useTestDriveForm.ts

  export function useTestDriveForm()
  - Dùng useMutation từ @tanstack/react-query
  - API: POST {salesApiUrl}/api/v1/test-drives
  - Request body: TestDriveInput
  - Response: ApiResponse<{ id: string; confirmationCode: string }>
  - onSuccess: hiển thị toast thành công + reset form
  - onError: hiển thị toast lỗi từ err.response?.data?.message
  - Return: { mutate, isPending, isSuccess, isError }

━━━ BƯỚC 3: Page ━━━
FILE: apps/customer-portal/src/pages/TestDrivePage.tsx

Lấy query param: const [searchParams] = useSearchParams()
const prefilledModel = searchParams.get('modelCode') ?? ''

GIAO DIỆN (card form giữa trang, max-w-2xl):
- Tiêu đề: "Đăng ký lái thử xe"
- Mô tả: "Trải nghiệm cảm giác lái thực tế tại showroom Mekong Auto"

FORM (react-hook-form + zodResolver(testDriveSchema)):
  Hàng 1: Họ và tên (*) | Số điện thoại (*)
  Hàng 2: Email (không bắt buộc)
  Hàng 3: Dòng xe (*) — select, lấy từ useVehicleModels (preselect nếu có param)
  Hàng 4: Ngày mong muốn (*) — date input, min = ngày mai
  Hàng 5: Khung giờ (*) — select: 08:00 | 09:00 | 10:00 | 11:00 | 14:00 | 15:00 | 16:00
  Hàng 6: Ghi chú (không bắt buộc) — textarea

  Lỗi validation: hiện inline bên dưới mỗi field (text-sm text-red-500)
  Nút submit: "Đăng ký lái thử" (đỏ, full-width)
    + disabled + hiện spinner khi isPending = true

TRẠNG THÁI SAU SUBMIT THÀNH CÔNG:
  Thay form bằng card "Đăng ký thành công":
  - Icon CheckCircle màu xanh lá
  - "Mã xác nhận: LT-2026-XXXX"
  - "Chúng tôi sẽ liên hệ xác nhận trong vòng 2 giờ"
  - Nút "Xem thêm xe" → /customer/vehicles

IMPORT:
- useForm, Controller từ react-hook-form
- zodResolver từ @hookform/resolvers/zod
- testDriveSchema, TestDriveInput từ @mekong/validation
- useTestDriveForm hook vừa tạo
- useSearchParams từ react-router-dom
- CheckCircle, CalendarCheck từ lucide-react
```

---

## 8. ServiceBookingPage — Đặt lịch bảo dưỡng

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/ServiceBookingPage.tsx`
- `apps/customer-portal/src/features/service-booking/hooks/useServiceBooking.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Đặt lịch bảo dưỡng định kỳ (cần đăng nhập).

Trang này CHỈ dành cho khách hàng đã đăng nhập.
Bọc component bằng <Protected> từ @mekong/auth.

━━━ Schema Zod (thêm vào packages/validation/src/service-schemas.ts) ━━━
export const serviceBookingSchema = z.object({
  vin: z.string().length(17, 'Số khung VIN phải đúng 17 ký tự'),
  appointmentDate: z.string().min(1, 'Vui lòng chọn ngày'),
  serviceType: z.enum([
    'PERIODIC_MAINTENANCE',   // Bảo dưỡng định kỳ
    'REPAIR',                 // Sửa chữa
    'WARRANTY_CLAIM',         // Bảo hành
    'GENERAL_CHECK',          // Kiểm tra tổng quát
  ], { errorMap: () => ({ message: 'Vui lòng chọn loại dịch vụ' }) }),
  customerNote: z.string().max(500).optional(),
});
export type ServiceBookingInput = z.infer<typeof serviceBookingSchema>;

━━━ Hook ━━━
FILE: apps/customer-portal/src/features/service-booking/hooks/useServiceBooking.ts

export function useServiceBooking():
  - useMutation: POST {workshopApiUrl}/api/v1/appointments
  - Request body: ServiceBookingInput + customerId (lấy từ user.id qua useAuth)
  - Response: ApiResponse<ServiceAppointment>
  - onSuccess: hiện toast + hiện màn xác nhận

━━━ Page ━━━
FILE: apps/customer-portal/src/pages/ServiceBookingPage.tsx

Bọc toàn bộ return bằng <Protected>.

GIAO DIỆN (2 cột desktop):

CỘT TRÁI — FORM ĐẶT LỊCH:
  Tiêu đề: "Đặt lịch bảo dưỡng / sửa chữa"
  Form fields:
    - Số khung VIN (*): input text, maxLength=17, helper "17 ký tự, in hoa"
      Khi nhập đủ 17 ký tự → tự động gọi API tra cứu VIN để hiện tên xe
      (GET {vehicleApiUrl}/api/v1/vehicles/inventory/{vin})
    - Tên xe (readonly): tự điền sau khi tra VIN thành công
    - Loại dịch vụ (*): select dropdown
      + Bảo dưỡng định kỳ (PERIODIC_MAINTENANCE)
      + Sửa chữa (REPAIR)
      + Kiểm tra bảo hành (WARRANTY_CLAIM)
      + Kiểm tra tổng quát (GENERAL_CHECK)
    - Ngày hẹn (*): date input, min = ngày mai, max = 30 ngày tới
    - Ghi chú thêm: textarea (placeholder: mô tả triệu chứng xe nếu có)
  Nút: "Xác nhận đặt lịch" (đỏ, full-width, disabled khi isPending)

CỘT PHẢI — THÔNG TIN:
  Card: "Lưu ý khi đến xưởng"
  - Danh sách bullet: giờ tiếp nhận, giấy tờ cần mang, thời gian chờ dự kiến
  Card: "Liên hệ hỗ trợ"
  - Hotline: 1800-xxxx
  - Địa chỉ: 123 Đường Toyota, TP.HCM

TRẠNG THÁI SUCCESS (thay toàn bộ nội dung):
  - Icon CalendarCheck màu xanh
  - Tiêu đề: "Đặt lịch thành công!"
  - Thông tin: Ngày hẹn, Loại dịch vụ, Số xác nhận
  - "Chúng tôi sẽ gọi xác nhận trước 1 ngày"
  - Nút "Xem lịch sử đặt lịch" → /customer/repair-tracking
```

---

## 9. RepairTrackingPage — Theo dõi tiến độ sửa chữa

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/RepairTrackingPage.tsx`
- `apps/customer-portal/src/features/repair-tracking/hooks/useMyJobCards.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Theo dõi tiến độ sửa chữa xe — cần đăng nhập.

Bọc bằng <Protected> từ @mekong/auth.

━━━ Hook ━━━
FILE: apps/customer-portal/src/features/repair-tracking/hooks/useMyJobCards.ts

export function useMyJobCards():
  - Lấy user từ useAuth()
  - API: GET {workshopApiUrl}/api/v1/job-cards?customerId={user.id}&page=1&pageSize=20
  - Response: ApiResponse<JobCard[]> với meta
  - queryKey: ['my-job-cards', user?.id]
  - enabled: !!user?.id
  - staleTime: 1 phút (refetch thường hơn vì cần realtime)

━━━ Page ━━━
FILE: apps/customer-portal/src/pages/RepairTrackingPage.tsx

GIAO DIỆN:
A. DANH SÁCH JOB CARD (mỗi card = một lần đưa xe vào xưởng):

  Mỗi JobCard hiển thị:
  - Số lệnh sửa chữa: jobCardNumber (font-mono)
  - Số VIN xe: vin
  - Trạng thái: badge màu theo JobCardStatus:
    INTAKE             → badge xám     "Đang tiếp nhận"
    QUOTED             → badge xanh dương "Đã báo giá"
    CUSTOMER_APPROVED  → badge tím     "Đã duyệt báo giá"
    IN_PROGRESS        → badge vàng    "Đang sửa chữa" + icon spinner
    QC_PENDING         → badge cam     "Đang kiểm tra"
    QC_PASSED          → badge xanh lá "Đạt chất lượng"
    PAYMENT_PENDING    → badge đỏ nhạt "Chờ thanh toán"
    COMPLETED          → badge xanh đậm "Hoàn tất - Sẵn sàng nhận xe"
    CLOSED             → badge xám đậm "Đã đóng"
  - Ngày tiếp nhận: intakeOdometer kèm odometer
  - Nút "Xem chi tiết" → mở drawer/modal bên phải

B. DRAWER CHI TIẾT JOB CARD (khi click "Xem chi tiết"):
  - Header: Số lệnh + trạng thái badge
  - TIMELINE TRẠNG THÁI:
    Hiển thị dạng stepper vertical, các bước:
    [✓] Tiếp nhận xe → [✓] Báo giá → [✓] Duyệt → [🔄] Đang sửa → [ ] QC → [ ] Thanh toán → [ ] Hoàn tất
    Bước hiện tại: màu đỏ + icon spinner
    Bước đã qua: màu xanh + icon check
    Bước chưa tới: màu xám
  - DANH SÁCH TASK (useQuery lấy JobTask[]):
    API: GET {workshopApiUrl}/api/v1/job-cards/{jobCardId}/tasks
    Mỗi task: taskName + badge trạng thái JobTaskStatus
  - Footer drawer: "Có thắc mắc? Gọi 1800-xxxx"

C. TRẠNG THÁI TRANG:
  - Loading: 3 skeleton card
  - Empty: icon Wrench + "Bạn chưa có lần sửa chữa nào" + nút "Đặt lịch ngay"
  - Error: message lỗi + nút Thử lại

MAPPING MÀUN JobCardStatus → class Tailwind:
  const statusConfig = {
    INTAKE: { label: 'Đang tiếp nhận', class: 'bg-gray-100 text-gray-700' },
    IN_PROGRESS: { label: 'Đang sửa chữa', class: 'bg-yellow-100 text-yellow-800' },
    QC_PASSED: { label: 'Đạt chất lượng', class: 'bg-green-100 text-green-800' },
    COMPLETED: { label: 'Hoàn tất', class: 'bg-green-700 text-white' },
    // ... tương tự cho các status khác
  }

IMPORT:
- JobCard, JobTask, JobCardStatus, JobTaskStatus từ @mekong/types
- useMyJobCards hook
- useAuth từ @mekong/auth
- Protected từ @mekong/auth
- Wrench, CheckCircle, Clock, AlertCircle, ChevronRight từ lucide-react
- useState cho drawer mở/đóng và jobCard đang xem
```

---

## 10. VinLookupPage — Tra cứu số khung

### 📁 File cần tạo
- `apps/customer-portal/src/pages/VinLookupPage.tsx`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Tra cứu số khung VIN — trang công khai (không cần đăng nhập).

FILE: apps/customer-portal/src/pages/VinLookupPage.tsx

GIAO DIỆN (card giữa trang, max-w-xl):

A. FORM TRA CỨU:
  - Tiêu đề: "Tra cứu thông tin xe theo số khung"
  - Mô tả: "Nhập số VIN 17 ký tự để xem thông tin xe và lịch sử dịch vụ"
  - Input VIN: type="text", maxLength=17, placeholder="VD: 1HGBH41JXMN109186"
    + Tự chuyển uppercase khi nhập
    + Hiện bộ đếm: "12 / 17"
    + Viền đỏ nếu độ dài sai
  - Nút "Tra cứu" (disabled khi length !== 17 hoặc isLoading)

B. KẾT QUẢ TRA CỨU (hiện bên dưới khi có):

  Nếu tìm thấy (VehicleInventory):
  - Card xanh lá: "Xe hợp lệ — Chính hãng Toyota"
  - Thông tin: Số VIN | Trạng thái xe (status) | Trạng thái PDI (pdiStatus)
  - Nút CTA: "Đặt lịch dịch vụ" → /customer/service-bookings?vin=...

  Nếu không tìm thấy (404):
  - Card đỏ nhạt: "Không tìm thấy xe với VIN này"
  - Gợi ý: "Kiểm tra lại số VIN hoặc liên hệ 1800-xxxx"

C. HƯỚNG DẪN TÌM SỐ VIN:
  Section collapsible "Số VIN ở đâu trên xe?"
  - 3 vị trí: Cột chắn gió trước | Cánh cửa tài xế | Giấy tờ xe
  - Icon hướng dẫn

API:
  GET {vehicleApiUrl}/api/v1/vehicles/inventory/{vin}
  Response: ApiResponse<VehicleInventory>
  Lỗi 404: hiện "không tìm thấy"

KHÔNG dùng useQuery (vì search theo demand), dùng:
  const [result, setResult] = useState<VehicleInventory | null>(null)
  const [status, setStatus] = useState<'idle'|'loading'|'found'|'not-found'|'error'>('idle')
  const handleSearch = async () => { /* gọi API thủ công */ }
```

---

## 11. WarrantyPage — Sổ bảo hành điện tử

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/WarrantyPage.tsx`
- `apps/customer-portal/src/features/warranty/hooks/useWarranty.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Sổ bảo hành điện tử — cần đăng nhập.

Bọc bằng <Protected> từ @mekong/auth.

━━━ Hook ━━━
FILE: apps/customer-portal/src/features/warranty/hooks/useWarranty.ts

API (TBD — backend chưa confirm, dùng mock):
  GET {workshopApiUrl}/api/v1/warranty/my-vehicles?customerId={userId}
  Response cần mock: ApiResponse<WarrantyRecord[]>

Vì API chưa có, tạo mock data trong hook:
  interface WarrantyRecord {
    vin: string;
    vehicleName: string;
    purchaseDate: string;
    warrantyExpiry: string;
    mileageAtPurchase: number;
    warrantyType: 'MANUFACTURER' | 'EXTENDED';
    status: 'ACTIVE' | 'EXPIRED' | 'EXPIRING_SOON';
    serviceHistory: Array<{
      date: string;
      mileage: number;
      serviceType: string;
      dealer: string;
    }>;
  }

  Dùng useQuery với queryFn trả mock data, staleTime: Infinity
  Thêm comment: // TBD: thay bằng API thật khi backend sẵn sàng

━━━ Page ━━━
FILE: apps/customer-portal/src/pages/WarrantyPage.tsx

GIAO DIỆN:
A. HEADER: "Sổ bảo hành điện tử" + icon Shield

B. DANH SÁCH XE CÓ BẢO HÀNH (card mỗi xe):
  - Tên xe + số VIN
  - Ngày mua xe
  - Badge trạng thái bảo hành:
    ACTIVE         → xanh lá "Còn hiệu lực"
    EXPIRING_SOON  → vàng cam "Sắp hết hạn (< 60 ngày)"
    EXPIRED        → đỏ "Đã hết hạn"
  - Thanh progress: thời gian bảo hành đã dùng / tổng thời gian
  - Ngày hết hạn bảo hành
  - Nút "Xem lịch sử dịch vụ" → mở accordion bên dưới

C. ACCORDION LỊCH SỬ BẢO DƯỠNG (khi mở):
  Bảng: Ngày | Km | Loại dịch vụ | Đại lý thực hiện
  Rows: serviceHistory[]

D. THÔNG TIN BẢO HÀNH CHUNG (card thông tin):
  - Bảo hành nhà máy: 3 năm hoặc 100.000 km
  - Điều kiện: bảo dưỡng định kỳ tại đại lý Toyota chính hãng
  - Hotline bảo hành: 1800-xxxx

TRẠNG THÁI:
  - Loading: skeleton
  - Empty: "Chưa có thông tin bảo hành. Hãy liên hệ đại lý để kích hoạt."
```

---

## 12. ReviewPage — Đánh giá chất lượng

### 📁 Files cần tạo
- `apps/customer-portal/src/pages/ReviewPage.tsx`
- `apps/customer-portal/src/features/reviews/hooks/useSubmitReview.ts`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Viết trang Đánh giá chất lượng dịch vụ — cần đăng nhập.

Bọc bằng <Protected>.

━━━ Schema Zod (thêm vào packages/validation/src/service-schemas.ts) ━━━
export const reviewSchema = z.object({
  jobCardId: z.string().min(1, 'Vui lòng chọn lần dịch vụ'),
  overallRating: z.number().min(1).max(5),
  technicianRating: z.number().min(1).max(5),
  advisorRating: z.number().min(1).max(5),
  comment: z.string().min(10, 'Nhận xét ít nhất 10 ký tự').max(1000),
  wouldRecommend: z.boolean(),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

━━━ Hook ━━━
FILE: apps/customer-portal/src/features/reviews/hooks/useSubmitReview.ts

  - useMutation: POST {workshopApiUrl}/api/v1/reviews
  - Request: ReviewInput + customerId từ useAuth
  - Response: ApiResponse<{ id: string }>
  - onSuccess: hiện toast "Cảm ơn đánh giá của bạn!"

━━━ Page ━━━
FILE: apps/customer-portal/src/pages/ReviewPage.tsx

Trước form: Lấy danh sách JobCard đã COMPLETED của user (gọi useMyJobCards, lọc status=COMPLETED)

GIAO DIỆN (card form giữa trang, max-w-2xl):
Tiêu đề: "Đánh giá dịch vụ của chúng tôi"

BƯỚC 1 — CHỌN LẦN SỬA CHỮA:
  Select dropdown: danh sách JobCard COMPLETED
  Option text: "#{jobCardNumber} — ngày tiếp nhận"
  Khi chọn → hiện phần đánh giá bên dưới

BƯỚC 2 — FORM ĐÁNH GIÁ:
  RATING STARS (component StarRating dùng lại):
    - "Đánh giá tổng thể": 5 sao click được
    - "Kỹ thuật viên": 5 sao
    - "Cố vấn dịch vụ": 5 sao
    (Sao vàng khi chọn, xám khi chưa chọn — dùng Star icon từ lucide-react)

  NHẬ XÉT (textarea): placeholder "Chia sẻ trải nghiệm của bạn..."

  CÂU HỎI YES/NO:
    "Bạn có giới thiệu Mekong Auto cho người thân không?"
    Toggle / Radio: Có | Không

  Nút submit: "Gửi đánh giá" (disabled khi chưa chọn đủ sao + viết nhận xét)

TRẠNG THÁI SUCCESS:
  Icon Star màu vàng (to)
  "Cảm ơn bạn đã đánh giá!"
  "Phản hồi của bạn giúp chúng tôi cải thiện dịch vụ mỗi ngày"
  Nút "Xem trang chủ" → /customer
```

---

## 13. Cấu hình Router Tổng

### 📁 Files cần cập nhật
- `apps/customer-portal/src/routes/customer-routes.tsx`
- `apps/customer-portal/src/App.tsx`

### ✍️ Prompt đầy đủ

```
[DÁN KHỐI CONTEXT Ở TRÊN]

NHIỆM VỤ: Cấu hình Router cho toàn bộ Customer Portal.

━━━ FILE 1: customer-routes.tsx ━━━
PATH: apps/customer-portal/src/routes/customer-routes.tsx

Viết danh sách routes đầy đủ dùng RouteObject từ react-router-dom:

STRUCTURE:
  / → redirect về /customer
  /login → LoginPage (trang đăng nhập, viết inline đơn giản)
  /customer → PublicLayout (Outlet)
    index → HomePage
    /vehicles → VehicleCatalogPage
    /vehicles/:modelCode → VehicleDetailPage
    /test-drives → TestDrivePage
    /vin-lookup → VinLookupPage
    // Các trang sau cần Protected (đã xử lý trong CustomerLayout):
    /service-bookings → CustomerLayout > ServiceBookingPage
    /repair-tracking → CustomerLayout > RepairTrackingPage
    /warranty → CustomerLayout > WarrantyPage
    /reviews → CustomerLayout > ReviewPage
  * → NotFoundPage (trang 404)

Import tất cả Pages đã tạo.
Export: export const customerRoutes: RouteObject[]

━━━ FILE 2: App.tsx ━━━
PATH: apps/customer-portal/src/App.tsx

import { useRoutes } from 'react-router-dom';
import { customerRoutes } from './routes/customer-routes';
import { AppProviders } from './app/providers';

export function App() {
  const element = useRoutes(customerRoutes);
  return <AppProviders>{element}</AppProviders>;
}

━━━ FILE 3: LoginPage (inline, đơn giản) ━━━
PATH: apps/customer-portal/src/pages/LoginPage.tsx

Yêu cầu:
- Form: username + password
- Dùng react-hook-form + loginSchema từ @mekong/validation
- Gọi API: POST {authApiUrl}/api/v1/auth/login → AuthSession
- onSuccess: signIn(session) từ useAuth() → navigate /customer
- Hiện lỗi "Sai tài khoản hoặc mật khẩu" dạng alert đỏ
- Link "Liên hệ đại lý để tạo tài khoản" ở dưới
```

---

## 🗺️ PHẦN 14 — SƠ ĐỒ CÂY FILE SAU KHI HOÀN THÀNH

```text
apps/customer-portal/src/
├── app/
│   └── providers.tsx              ← QueryClient + AuthProvider + BrowserRouter
├── features/
│   ├── vehicles/
│   │   └── hooks/
│   │       ├── useVehicleModels.ts
│   │       └── useVehicleDetail.ts
│   ├── test-drive/
│   │   └── hooks/
│   │       └── useTestDriveForm.ts
│   ├── service-booking/
│   │   └── hooks/
│   │       └── useServiceBooking.ts
│   ├── repair-tracking/
│   │   └── hooks/
│   │       └── useMyJobCards.ts
│   ├── warranty/
│   │   └── hooks/
│   │       └── useWarranty.ts
│   └── reviews/
│       └── hooks/
│           └── useSubmitReview.ts
├── layouts/
│   ├── PublicLayout.tsx            ← Navbar + Footer + Outlet
│   └── CustomerLayout.tsx          ← Sidebar cá nhân + Protected
├── pages/
│   ├── HomePage.tsx
│   ├── VehicleCatalogPage.tsx
│   ├── VehicleDetailPage.tsx
│   ├── TestDrivePage.tsx
│   ├── ServiceBookingPage.tsx
│   ├── RepairTrackingPage.tsx
│   ├── VinLookupPage.tsx
│   ├── WarrantyPage.tsx
│   ├── ReviewPage.tsx
│   └── LoginPage.tsx
├── routes/
│   └── customer-routes.tsx         ← RouteObject[] tổng hợp
├── App.tsx                         ← useRoutes + AppProviders
└── main.tsx                        ← createRoot (không đổi)
```

---

## ⚙️ PHẦN 15 — THỨ TỰ VIẾT ĐƯỢC KHUYÊN

> [!TIP]
> Viết theo thứ tự này để tránh import lỗi (file phụ thuộc phải có trước):

```
Bước 1: providers.tsx + App.tsx           (nền tảng app)
Bước 2: PublicLayout.tsx                  (layout không cần data)
Bước 3: CustomerLayout.tsx               (layout cần auth)
Bước 4: customer-routes.tsx + LoginPage  (router xong mới chạy được)
Bước 5: HomePage.tsx                      (trang chủ, test luồng cơ bản)
Bước 6: useVehicleModels + VehicleCatalogPage
Bước 7: useVehicleDetail + VehicleDetailPage
Bước 8: TestDrivePage + schema Zod       (feature đầu tiên có form)
Bước 9: ServiceBookingPage
Bước 10: RepairTrackingPage              (feature phức tạp nhất - có drawer + timeline)
Bước 11: VinLookupPage
Bước 12: WarrantyPage
Bước 13: ReviewPage
```

---

## 🔗 PHẦN 16 — ROUTE ĐẦY ĐỦ ĐỂ THAM KHẢO

```text
/                             → redirect /customer
/login                        → Đăng nhập khách hàng
/customer                     → Trang chủ (HomePage)
/customer/vehicles            → Danh mục xe Toyota
/customer/vehicles/:modelCode → Chi tiết dòng xe + phiên bản
/customer/test-drives         → Đăng ký lái thử
/customer/vin-lookup          → Tra cứu số khung VIN
/customer/service-bookings    → Đặt lịch bảo dưỡng [🔒 CUSTOMER]
/customer/repair-tracking     → Theo dõi tiến độ sửa chữa [🔒 CUSTOMER]
/customer/warranty            → Sổ bảo hành điện tử [🔒 CUSTOMER]
/customer/reviews             → Đánh giá dịch vụ [🔒 CUSTOMER]
```

> [!NOTE]
> 🔒 = cần đăng nhập, xử lý qua `<Protected>` trong CustomerLayout hoặc từng Page.
> Trang công khai (không có 🔒) không cần đăng nhập, bất kỳ ai cũng xem được.
