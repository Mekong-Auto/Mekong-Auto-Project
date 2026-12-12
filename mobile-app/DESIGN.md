# Mekong Auto 3S — Mobile Design System (`DESIGN.md`)

> Single source of truth for the **Mekong Auto 3S Staff Mobile App** (Expo / React Native).
> Token implementation: [`src/theme/tokens.ts`](./src/theme/tokens.ts).

---

## 1. Visual Theme & Atmosphere

**Identity:** **Obsidian Carbon & Warm Porcelain** — inspired by Porsche / Polestar editorial showroom craft and industrial field-service precision (ServiceTitan / Tekmetric).

- **Purposeful Dark-to-Light Rhythm:**
  - **Obsidian Carbon Canopy (`#0E0F11 → #1C1E23`)** anchors high-authority brand moments: Splash intro, Welcome/Login hero, and collapsible dashboard canopies.
  - **Warm Porcelain Canvas (`#F6F5F2`) & Pure White Cards (`#FFFFFF`)** power every operational workspace so Service Advisors on the intake driveway, Technicians in bright bays, and Sales Consultants in outdoor vehicle lots read data instantaneously under harsh direct sunlight without screen glare.
- **Zero Blue-Slate Tint:** Neutrals carry a subtle warm limestone undertone (`#F6F5F2`, `#ECEAE4`, `#E5E3DD`, `#63625E`) instead of cold `#F8FAFC` / `#1E293B` generic AI SaaS blues.

---

## 2. Color Palette & Semantic Roles

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| Primary Ink & Primary CTA | `COLORS.ink` / `COLORS.brand700` | `#111113` | Headings, primary buttons, active pills, selected calendar/page circles |
| Obsidian Canopy Start | `AUTOMOTIVE.authBackground` | `#0E0F11` | Splash screen, Auth hero, top of collapsible canopy |
| Warm Porcelain Canvas | `COLORS.mist` / `COLORS.bg` | `#F6F5F2` | Main daylight workspace background |
| Elevated Card Surface | `COLORS.surface` / `COLORS.white` | `#FFFFFF` | Operational cards, modal sheets, inputs |
| Subtle Surface / Input Well | `COLORS.surfaceSubtle` | `#FAF9F6` | Inset panels, form fields, modal summary boxes |
| Warm Stone Pill / Secondary | `COLORS.mist2` / `COLORS.pillSurface` | `#ECEAE4` | Secondary buttons, inactive chips, circular modal close buttons, icon badges |
| Architectural Hairline | `COLORS.line` / `COLORS.border` | `#E5E3DD` | Crisp `1px` card & divider borders |
| Secondary Body Text | `COLORS.muted` | `#63625E` | Metadata labels, captions (WCAG AA ≥ 5.6:1 on `#FFFFFF`) |
| Accessible Placeholder | `COLORS.placeholder` | `#686660` | Input placeholders (WCAG AA ≥ 5.2:1 on `#F6F5F2` / `#FFFFFF`) |
| Surgical Brand Cobalt | `COLORS.brand600` | `#1D4ED8` | **5% cap:** Mekong Auto logo emblem & explicit text links (`Quên mật khẩu?`, `Liên hệ Quản trị`) only |
| Operational Success | `COLORS.success` / `successSoft` | `#047857` / `#ECFDF5` | Completed tasks, approved quotations, valid VIN status |
| Operational Warning / Recall | `COLORS.warning` / `warningSoft` | `#B45309` / `#FFFBEB` | Manufacturer recall campaigns, pending review, active warnings |
| Operational Error / Danger | `COLORS.error` / `errorSoft` | `#DC2626` / `#FEF2F2` | Destructive actions, validation errors, rejected status |

### The 5% Surgical Brand Accent Rule
`COLORS.brand600` (`#1D4ED8`) is strictly reserved for the Mekong Auto emblem and inline text links. **Do not** use blue fills (`brand50`, `brand200`, `brandBlueSoft`) for card borders, secondary buttons, status badges, loading spinners, or dashboard metric icon containers.

---

## 3. Typography Rules

**Typeface:** [`Manrope`](https://fonts.google.com/specimen/Manrope) loaded via `@expo-google-fonts/manrope` (`Regular 400`, `Medium 500`, `SemiBold 600`, `Bold 700`, `ExtraBold 800`).

| Token | Weight | Size / Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `TYPOGRAPHY.hero` | `800` | `32 / 38` | `-0.7` | Welcome headline, hero numbers |
| `TYPOGRAPHY.h1` | `800` | `26 / 32` | `-0.5` | Dashboard canopy title |
| `TYPOGRAPHY.h2` | `800` | `19 / 25` | `-0.25` | Section & modal headers |
| `TYPOGRAPHY.h3` | `700` | `16 / 22` | `0` | Card titles, vehicle model names |
| `TYPOGRAPHY.body` | `500` | `14 / 20` | `0` | Primary prose, field descriptions |
| `TYPOGRAPHY.bodyBold` | `700` | `14 / 20` | `0` | Key values, form labels, compact buttons |
| `TYPOGRAPHY.caption` | `500` | `12 / 17` | `0` | Timestamps, helper hints, pagination meta |
| `TYPOGRAPHY.badge` | `700` | `12 / 16` | `+0.2` | Status pills, metadata tags |
| `TYPOGRAPHY.eyebrow` | `700` | `12 / 16` | `+0.8` | Uppercase section eyebrows |

**Hard Typography Invariants:**
1. **Minimum font size is `12px`.** Zero `10px` or `11px` micro-labels anywhere in the app.
2. **Explicit `fontFamily: FONTS.*`** is mandatory on every `<Text>` and `<TextInput>` — never fall back to OS default fonts.
3. **Tabular Numerals (`fontVariant: ['tabular-nums']`)** on prices, VIN counters, odometers, bay numbers, pagination numbers, and timers.
4. **Font Scaling Ceiling:** `MOTION.maxFontScale = 1.35` on compact headers, pills, and navigation tabs to preserve layout integrity.

---

## 4. Layout, Components & Field Ergonomics

### Touch Targets & Outdoor Ergonomics
- **44pt Minimum Floor (`MOTION.touchMinSize = 44`):** Every interactive control (buttons, chips, search clear buttons, calendar day cells, modal close buttons, logout button, pagination arrows) must have at least `44×44pt` tappable area (using `minHeight: 44` or `HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 }`).
- **Role-Specific Field Workflows:**
  - **Cố vấn dịch vụ (Service Advisor):** 3-step intake stepper appears only during intake (`INTAKE`/`VEHICLE`), hidden on `Phiếu đã lưu`; saved VIN Job Cards render 2-line scannable summaries (code, status pill, timestamp, ODO, photo count) with `PaginationBar`; multi-campaign recalls use a swipeable horizontal carousel + full-detail swipe modal.
  - **Kỹ thuật viên (Technician):** `Khoang xưởng` defaults strictly to open/actionable jobs (`Chờ làm` / `Đang sửa`) isolated from thousands of completed records; `Đã hoàn thành` holds paginated history; accent-insensitive Vietnamese quick search filters by bay (`BAY-01..25`), plate, VIN, Job Card, or task code.
  - **Tư vấn bán hàng (Sales Consultant):** Live inventory list uses `FlatList` + `useCanopyScrollSlack`, monochrome skeleton loaders (`SkeletonBox`), and Obsidian-halo calendar picker (`SalesAppointmentPicker`).

### Collapsible Canopy Contract (`StaffHeader` + `useCanopyScrollSlack`)
Every scrollable dashboard screen (both `ScrollView` and `FlatList`) must wire `useCanopyScrollSlack(canopyHeight)` so short content always scrolls cleanly past the collapse threshold and never freezes with a half-collapsed grey lip.

### Floating Pill Pagination (`PaginationBar`)
All multi-page datasets (Technician tasks, Sales customer directory, Promotions, Advisor saved Job Cards) share `PaginationBar`:
- Floating white pill (`borderRadius: 999`, subtle shadow), `< 1 2 3 4 (5) ... N >`.
- Active page uses an Obsidian `#111113` circle wrapped in a soft `rgba(17,17,19,0.14)` outer halo.
- Tapping `...` opens a clean numeric jump-to-page modal.

### Unified Modal System
- **Full-Screen Modals** (`WorkshopReceptionModal`, `WorkshopQuotationsScreen`, `SalesLeadCreateModal`): Warm Porcelain canvas (`#F6F5F2`), `1px` bottom-bordered header (`COLORS.line`), `44×44` circular Warm Stone (`COLORS.mist2`) close/back button, Obsidian primary CTA.
- **Dialogs & Bottom Sheets** (`LuxuryModal`, `WorkshopRecallModal`, `SalesAppointmentPicker`): `RADIUS.modal` (`24`), `COLORS.backdrop` (`rgba(14,15,17,0.62)`), Warm Stone secondary action (`COLORS.mist`), Obsidian primary action (`#111113`), `1px` stone borders.

---

## 5. Motion & Interaction Grammar (Reanimated 4)

- **Timings (`MOTION`):** Press feedback `110ms` (`scale: 0.97`), tab/state switch `180ms`, card entrance `220ms`, sheet transition `300ms`.
- **Tab Transitions:** Every role dashboard wraps active tab content in `Animated.View` with `entering={FadeIn.duration(MOTION.stateDuration)}` keyed by the active tab.
- **Card & Modal Entrances:** `FadeInDown` (`220ms`) with subtle vertical travel (`≤ 12px`); zero bouncy overshoots on operational work forms.
- **GPU-Only Properties:** Animate strictly `transform` and `opacity` on the UI thread; synchronize tactile confirmation via `hapticSelection()` / `hapticLight()`.

---

## 6. Guardrails (Anti-AI-Slop Rules)

Future changes **MUST NOT** introduce:
1. Navy-blue (`#0F172A`, `#1E3A8A`) or purple/neon multi-stop gradients on dashboards or cards.
2. Decorative colored left-border stripes (`borderLeftWidth: 3`) on notice banners or cards — use uniform `1px` borders (`COLORS.line` / semantic border).
3. Pastel blue icon boxes (`#EFF4FF` / `#DBEAFE`) behind routine dashboard KPIs or confirmation modals — use monochrome Warm Stone (`COLORS.mist2`) on light surfaces or translucent frost (`rgba(255,255,255,0.10)`) on dark canopies.
4. Sub-`12px` typography or sub-`44pt` touch targets on operational screens.
5. Raw full-screen spinners where a `SkeletonBox` layout shimmer fits better.
