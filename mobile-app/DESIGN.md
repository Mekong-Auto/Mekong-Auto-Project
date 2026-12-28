# Mekong Auto 3S — Mobile Design System (`DESIGN.md`)

> Single source of truth for the **Mekong Auto 3S Staff Mobile App** (Expo / React Native).
> Token implementation: [`src/theme/tokens.ts`](./src/theme/tokens.ts) & [`src/theme/RoleThemeContext.tsx`](./src/theme/RoleThemeContext.tsx).
> Multi-role palette (**Ý tưởng 1 · Đồng Thau & Lam Thép**): **Cố vấn dịch vụ — Ngọc Bích (`#005F69`)** · **Kỹ thuật viên — Hổ Phách Đồng Thau (`#8E661A`)** · **Tư vấn bán hàng — Xanh Lam Thép (`#2E5090`)** · **WCAG AA/AAA verified** · **0% AI neon/generic SaaS blue**.

---

## 1. Visual Theme & Atmosphere

**Identity:** **Showroom Luxury Bright Porcelain Cockpit** — glare-free porcelain white canvas (`#F4F8F9` / `#FFFFFF`) and a crisp white-to-mist top canopy (`#FFFFFF → #F4FAFB`) featuring the authentic on-light Mekong Auto brand lockup (`logo-lockup.webp` & `emblem-light.webp`), harmonized by an analogous architectural teal pair (`Peacock #005F69` at `186°` + `Sea-Glass "N" #77B2BD` at `189°`) and balanced by warm Antique Brass (`#9C6B3B`), Pine Emerald (`#157A5E`), Terracotta (`#B53E28`), and Matte Charcoal (`#1C2022` reserved strictly for Welcome/Login & license plates).

- **Density:** Balanced Operational (`6/10`) — high legibility in bright outdoor vehicle lots and workshop bays (`≥ 6.4:1` contrast on active pills and `7.39:1 AAA` on primary CTAs).
- **Variance:** Intentional Asymmetric (`7/10`) — soft sea-glass asymmetric telemetry card inside the Porcelain Canopy, hairline-divided spec tables, and clear 3-tier action hierarchy (**Solid Peacock `#005F69`** primary CTA · **Soft Sea-Glass `#EDF6F8` + `#77B2BD` rim** secondary actions & active chips · **White outline** tertiary buttons).
- **Motion:** Weighted Tactile Light Liquid Glass (`8/10`) — GPU-only `Reanimated 4` + `Gesture.Pan` 120fps physics across the floating Light Crystal Liquid Glass dock (`#005F69` active ink), recessed Porcelain-Mist `SlidingSegmentControl` (`#E6F0F2`) with draggable White Crystal Liquid Glass bubble (`#77B2BD` sheen), and recessed Login role tray.
- **Zero-Seam Porcelain Canopy:** Bright top canopy (`#FFFFFF → #F4FAFB` with `#D4E6EA` bottom rim) paired with a white GPU overscroll curtain inside `AutomotiveBackdrop` and dark `<StatusBar style="dark" />` across all 3 staff dashboards.

---

## 2. Per-Role Identity Palettes & Semantic Roles

Each staff role adopts a dedicated daylight porcelain backdrop and primary accent synced 1:1 across the Login header crossfade (`src/app/index.tsx`), role dashboard (`RoleThemeProvider`), floating Liquid Glass dock, and global `LuxuryModal` (`useActiveRoleTheme`):

| Role | Theme Name | Primary CTA (`AA/AAA` vs white) | Deep Ink (on soft surface) | Mid Rim / Refraction |
| :--- | :--- | :--- | :--- | :--- |
| **Cố vấn dịch vụ (`SERVICE_ADVISOR`)** | Ngọc Bích (Peacock Jade) | `#005F69` (`7.39:1 AAA`) | `#00474F` | `#77B2BD` |
| **Kỹ thuật viên (`TECHNICIAN`)** | Hổ Phách Đồng Thau (Warm Amber-Bronze) | `#8E661A` (`5.17:1 AA`) | `#6B4B0F` (`7.96:1 AAA`) | `#D4A955` |
| **Tư vấn bán hàng (`CAR_SALES_STAFF`)** | Xanh Lam Thép (Steel Sapphire) | `#2E5090` (`7.88:1 AAA`) | `#2D487B` (`9.03:1 AAA`) | `#6B8FCC` |

### Shared Base & Semantic Tokens (Cố vấn mặc định)

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| Bright Porcelain Canvas | `COLORS.mist` / `COLORS.bg` | `#F4F8F9` | Glare-free daylight operational canvas — zero navy-slate cast |
| Pure Surface & Canopy Top | `COLORS.surface` / `AUTOMOTIVE.canopyTop` | `#FFFFFF` | Elevated cards, modal sheets, Porcelain Canopy top & overscroll curtain |
| Canopy Bottom & Stage | `AUTOMOTIVE.canopyBottom` / `AUTOMOTIVE.stage` | `#F4FAFB` / `#ECF3F5` | Porcelain canopy wash & panoramic vehicle showcase plinths |
| Recessed Track & Tray | `COLORS.mist2` | `#E6F0F2` | `SlidingSegmentControl` track, Login role tray, neutral pills |
| Architectural Hairline | `COLORS.line` / `AUTOMOTIVE.canopyBorder` | `#DDE9EC` / `#D4E6EA` | Crisp `1px` dividers replacing box-in-box nesting |
| Primary Mineral Ink | `COLORS.ink` / `COLORS.text` | `#0B2A2F` | Headings & primary copy (`14+:1` AAA on white — zero navy blue) |
| Secondary / Placeholder Ink | `COLORS.muted` / `COLORS.placeholder` | `#526C70` / `#506B70` | Metadata & placeholders (`5.44:1+` WCAG AA+ on daylight canvas) |
| **Mekong Peacock (Primary CTA)** | `COLORS.peacock` / `COLORS.brand700` | `#005F69` | Primary staff CTAs (*Tạo Lead*, *Tra cứu VIN*, *Lập lệnh sửa chữa*), active dock/segment ink (`7.39:1` AAA vs white) |
| **Peacock Deep Ink** | `COLORS.peacockDark` | `#00474F` | Crisp ink on soft Sea-Glass pills, secondary buttons, badges (`6.74:1+` AA+) |
| **Sea-Glass "N" (Mid Companion)** | `COLORS.seaGlass` | `#77B2BD` | Exact sampled lower-half `"N"` hue (`189°`): `#005F69 → #77B2BD` fuel/progress gradients, `1.5px` active chip & secondary button rims, Liquid Glass refraction sheen |
| **Sea-Glass Mist Surface** | `COLORS.seaGlassSoft` / `COLORS.seaGlassBorder` | `#EDF6F8` / `#C3DFE5` | Soft Tinted active chips (`10k km`, `1/2`, `Cản trước`), secondary action buttons (*Chụp ảnh*, *Quét*), Bản A KPI telemetry card, bay tags |
| **Antique Brass Counterpoint** | `COLORS.accent` / `accentSoft` / `accentBorder` | `#9C6B3B` / `#F8F2EA` / `#DEC8B0` | Selected Lead highlight card, Recall carousel & modal switcher, Warm Lead tags |
| **Pine Emerald (Completion/Live)** | `COLORS.success` / `successStrong` / `successSoft` | `#157A5E` / `#11644D` / `#EAF9F4` | *Hoàn thành hạng mục* button, *Workshop* live status pill, available stock |
| **Terracotta (Hot / Urgent)** | `COLORS.error` / `errorDark` / `errorSoft` / `errorBg` | `#B53E28` / `#A63622` / `#FDF0ED` / `#F0C5BC` | *Lead nóng*, critical recalls, destructive actions, validation errors (`5.12:1+` WCAG AA+ on `errorSoft`) |
| **Matte Charcoal (Plates)** | `COLORS.charcoal` | `#1C2022` | Vietnamese License Plate badges (`51A-TEST01`); Welcome/Login uses Peacock Silk gradient when unselected and crossfades to each selected role's light porcelain backdrop |

---

## 3. Typography Rules

**Typeface:** [`Manrope`](https://fonts.google.com/specimen/Manrope) (`Regular 400`, `Medium 500`, `SemiBold 600`, `Bold 700`, `ExtraBold 800`).

| Role | Weight | Size / Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Telemetry Hero Numeral | `800` | `36 / 40` | `-1.5` | Asymmetric canopy anchor figure (`tabular-nums`) |
| Canopy Title (`h1`) | `800` | `28 / 35` | `-0.45` | Role dashboard header |
| Vehicle / Showroom Title | `800` | `22–25 / 28–31` | `-0.4` | Vehicle Dossier, Featured Showroom Plinth, Inventory Title |
| Price Anchor | `800` | `23 / 28` | `-0.6` | Listed vehicle price (`tabular-nums`) |
| Section Heading (`h2`) | `800` | `17–19 / 23–25` | `-0.3` | Operational sections & modals |
| Body (`body` / `bodyBold`) | `500` / `700` | `14 / 20` | `0` | Form labels, prose, descriptions |
| Caption / Badge / Eyebrow | `500` / `700` | `12 / 16–17` | `+0.6–1.1` | Hard floor `12px` — zero `10px` or `11px` labels anywhere |

**Hard Invariants:**
1. Minimum font size **`12px`** across every screen.
2. Explicit **`fontFamily: FONTS.*`** on every `<Text>` and `<TextInput>` — zero OS fallback leaks.
3. **`fontVariant: ['tabular-nums']`** on VINs, license plates, bay codes, prices, timers, ODOs, and telemetry counts.

---

## 4. Signature Components & Liquid Glass Language

- **Bright Porcelain Canopy (`StaffShell.tsx` + `TodaySummaryBar.tsx`):** `#FFFFFF → #F4FAFB` canopy with official `logo-lockup.webp` & `emblem-light.webp`, dark `<StatusBar style="dark" />`, soft `#EDF6F8` telemetry enclosure, and `#005F69 → #77B2BD` hero indicator rail.
- **Light Crystal Floating Dock (`FloatingDock` + `AnimatedDockTabs`):** Native iOS 26 `GlassContainer` + `GlassView` (and multi-layer optical crystal glass on Android/Web), `#77B2BD` rim refraction, `1.08×` draggable magnifying droplet, and Peacock `#005F69` active icon/label morphing.
- **Porcelain Liquid Glass Segmented Control (`SlidingSegmentControl`):** Recessed `#E6F0F2` track + White Crystal Liquid Glass draggable bubble (`colorScheme="light"` on iOS 26) with `#77B2BD` border/glint and Peacock `#005F69` active text.
- **Soft Tinted Active Chips & Sea-Glass Secondary Actions:** Selected options (`10k km`, `1/2`, `Cản trước`, filter pills) and secondary actions (`Chụp ảnh`, `Quét`) use `#EDF6F8` fill + `1.25–1.5px` `#77B2BD` border + `#00474F` ink (`6.74:1 AA+`), never using white text directly over `#77B2BD`.
- **Role-Synced Global Modals (`LuxuryModal.tsx`):** Reads active dashboard palette via `useActiveRoleTheme()` so alerts, confirmations, and receipts match Jade / Amber-Bronze / Steel Sapphire; switches automatically to a 2-over-1 button hierarchy when 3 actions are shown so labels never cramp into 3 lines.
- **Peacock → Sea-Glass Telemetry Gradients:** Fuel gauge bar (Advisor) and live labor progress bar (Technician) transition smoothly using each role's `primary → accent` gradient.

---

## 5. Anti-Patterns (Strict Guardrails — Zero AI Slop)

Future contributors **MUST NOT** introduce:
1. **AI navy or generic SaaS blue** (`#0F172A`, `#1E293B`, `#1E3A8A`, `#1D4ED8`, `#2563EB`, `#3B82F6`, `#60A5FA`) anywhere in UI chrome.
2. **White text directly on `#77B2BD`** (`2.36:1` — fails WCAG AA outdoors). Always pair `#77B2BD` with `#0B2A2F` (`6.41:1`), or use `#EDF6F8` surface + `#77B2BD` border + `#00474F` text (`6.74:1`).
3. **All-black or all-Peacock button monotony** — preserve Welcome/Login Charcoal (`#1C2022`), Warm Brass Recall/Selected Lead (`#9C6B3B`), Pine Emerald Completion (`#157A5E`), and Terracotta Hot/Alert (`#B53E28`).
4. **Sub-`12px` typography**, **sub-`44pt` touch targets**, or implicit system fonts.
