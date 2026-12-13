# Mekong Auto 3S — Mobile Design System (`DESIGN.md`)

> Single source of truth for the **Mekong Auto 3S Staff Mobile App** (Expo / React Native).
> Token implementation: [`src/theme/tokens.ts`](./src/theme/tokens.ts).
> Palette curated from `https://csstools.io/` — **Bản 3: Mekong Graphite & Brass (88/12)** · **0% AI blue / 0% navy** (official Mekong Auto brand logo preserved).

---

## 1. Visual Theme & Atmosphere

**Identity:** **Graphite & Antique Brass Editorial Cockpit (Leica / Polestar)** — soft, glare-free monochrome foundations (`Eerie Black #141416` / `Graphite Ink #18181A` + `White Smoke #F5F5F3` / `Soft White #FDFDFC`) energized by ~12% warm living natural accents (`Antique Brass #A67C52`, `Sage Myrtle #2D6A4F`, `Dark Goldenrod #B8860B`, `Brick Red #B83B3B`, `Moss Gray #5E6461`).

- **Density:** Balanced Operational (`6/10`) — high legibility in bright outdoor vehicle lots and workshop bays.
- **Variance:** Intentional Asymmetric (`7/10`) — breaks monotonous symmetrical AI card grids via an asymmetric telemetry header, hairline-divided spec tables, and distinct visual peaks per role.
- **Motion:** Weighted Tactile Liquid Glass (`8/10`) — GPU-only `Reanimated 4` + `Gesture.Pan` 120fps physics (floating overlay Light Liquid Glass dock with draggable magnifying droplet, dark Graphite `SlidingSegmentControl` with draggable Liquid Glass bubble, recessed `Mist Stone` Login role tray with vertical gliding Liquid Glass lens).
- **Zero-Seam Monolith Canopy:** Matte Eerie Graphite top canopy (`#141416 → #202024`) paired with a GPU overscroll curtain inside `AutomotiveBackdrop` keeps header + pull-to-refresh spinner + overview canopy seamlessly united.

---

## 2. Color Palette & Semantic Roles (Bản 3 · Mekong Graphite & Brass)

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| Matte Canopy & Auth Hero | `AUTOMOTIVE.authBackground` | `#141416` | Splash, BrandIntro, Auth hero, collapsible canopy & overscroll curtain |
| Primary Graphite Ink & CTA | `COLORS.ink` / `COLORS.brand700` | `#18181A` | Headings, primary buttons, bay stamps, dark segment track, active page badge |
| White Smoke Canvas | `COLORS.mist` / `COLORS.bg` | `#F5F5F3` | Glare-free daylight operational canvas — zero blue-slate tint |
| Soft White Surface | `COLORS.surface` | `#FDFDFC` | Elevated cards, modal sheets, login sheet |
| Panoramic Stage & Tray | `AUTOMOTIVE.stage` / `COLORS.mist2` | `#ECECE8` / `#EAEAE6` | Vehicle showcase plinths, recessed Liquid Glass role tray, secondary pills |
| Architectural Hairline | `COLORS.line` | `#DFDFDA` | Crisp `1px` dividers replacing box-in-box nesting |
| Secondary Text | `COLORS.muted` | `#626266` | Metadata labels (WCAG AA ≥ 5.8:1 on `#FDFDFC`) |
| Accessible Placeholder | `COLORS.placeholder` | `#707075` | Input placeholders (WCAG AA ≥ 4.7:1 on `#F5F5F3`) |
| **Antique Brass (Mid)** | `COLORS.accent` | `#A67C52` | Selected lead borders, pagination halo, custom SVG empty-state line accents |
| **Bronze Umber (Links / Secondary)** | `COLORS.accentDark` / `COLORS.brand600` | `#875F37` | Links (*Quên mật khẩu*, *Liên hệ Quản trị*), secondary action text, receipt highlights (5.4:1 AA+) |
| **Warm Brass Light (On Dark)** | `COLORS.accentLight` / `COLORS.brand300` | `#D4B083` | `"Auto"` wordmark on dark, telemetry brand dot/rail, active chronometer icon |
| **Brass Mist Surface** | `COLORS.accentSoft` / `COLORS.accentBorder` | `#F6F1EA` / `#E2D4C3` | Secondary action pills (*Quét*, *Gọi*, *EmptyState CTA*), receipt badges, selected lead wash |
| **Sage Myrtle (Success)** | `COLORS.success` / `successSoft` | `#2D6A4F` / `#EEF6F1` | Completed tasks, available vehicles, connected realtime indicator (`#52B788` on dark) |
| **Dark Goldenrod (Warning)** | `COLORS.warning` / `warningBright` / `warningSoft` | `#9A6F08` / `#B8860B` / `#FAF5E6` | Waiting jobs, warm leads, recall banners (`#E9C46A` on dark) |
| **Brick Red (Alert / Hot)** | `COLORS.error` / `errorSoft` | `#B83B3B` / `#FCEFEF` | Errors, critical recalls, hot leads (`#E07A5F` on dark) |
| **Moss Gray (Info)** | `COLORS.info` / `infoBg` | `#5E6461` / `#EFEFEA` | Neutral informational tags & cool leads — **0% sky/navy blue** |

---

## 3. Typography Rules

**Typeface:** [`Manrope`](https://fonts.google.com/specimen/Manrope) (`Regular 400`, `Medium 500`, `SemiBold 600`, `Bold 700`, `ExtraBold 800`).

| Role | Weight | Size / Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Telemetry Hero Numeral | `800` | `38 / 42` | `-1.6` | Asymmetric canopy anchor figure (`tabular-nums`) |
| Canopy Title (`h1`) | `800` | `28 / 34` | `-0.9` | Role dashboard header |
| Vehicle / Showroom Title | `800` | `22–25 / 28–31` | `-0.6` | Vehicle Dossier, Featured Showroom Hero, Inventory Title |
| Price Anchor | `800` | `23 / 28` | `-0.6` | Listed vehicle price (`tabular-nums`) |
| Section Heading (`h2`) | `800` | `17–19 / 23–25` | `-0.3` | Operational sections & modals |
| Body (`body` / `bodyBold`) | `500` / `700` | `14 / 20` | `0` | Form labels, prose, descriptions |
| Caption / Badge / Eyebrow | `500` / `700` | `12 / 16–17` | `+0.6–1.1` | Hard floor `12px` — zero `10px` or `11px` labels anywhere |

**Hard Invariants:**
1. Minimum font size **`12px`** across every screen.
2. Explicit **`fontFamily: FONTS.*`** on every `<Text>` and `<TextInput>` — zero OS fallback leaks.
3. **`fontVariant: ['tabular-nums']`** on VINs, license plates, bay codes, prices, timers, ODOs, and telemetry counts.

---

## 4. Signature Automotive Components & Liquid Glass Language

- **Overlay Light Liquid Glass Dock (`FloatingDock` + `AnimatedDockTabs` in `AutomotiveSurface.tsx`):** Floats over scrolled cards with native iOS 26 `GlassContainer` + `GlassView` (and multi-layer optical crystal glass on Android/Web), finger-draggable `1.08×` lens bubble (`Gesture.Pan`), boundary haptics, and UI-thread `-outline` ↔ filled Obsidian icon morphing.
- **Obsidian Liquid Glass Segmented Control (`SlidingSegmentControl`):** Matte `#18181A` recessed pill track echoing the top canopy with a draggable translucent luminous Liquid Glass bubble and warm brass edge dispersion on drag.
- **Recessed Login Role Tray (`LiquidGlassRoleTray` in `index.tsx`):** Mist Stone `#EAEAE6` tray with a vertical spring-gliding Liquid Glass lens and high-contrast `#18181A` check badge for outdoor glare clarity.
- **Bespoke Graphite & Brass SVG Empty States (`EmptyStateCard.tsx`):** Custom vector illustrations (`inventory`, `workshop`, `leads`, `history`) in `#18181A` + `#A67C52` + `#2D6A4F` — zero blue raster art or AI sparkle stars.
- **Architectural Matte Canopy & Asymmetric Telemetry (`StaffShell.tsx` + `TodaySummaryBar.tsx`):** Seamless GPU overscroll curtain + `1px`-divided asymmetric hero split with Antique Brass & Sage/Goldenrod/Brick status dots.

---

## 5. Anti-Patterns (Strict Guardrails — Zero AI Slop)

Future contributors **MUST NOT** introduce:
1. **AI blue, cobalt, sky blue, indigo, purple, or navy** (`#1D4ED8`, `#2563EB`, `#60A5FA`, `#0F172A`, `#EFF4FF`, `#E0F2FE`) anywhere in UI chrome (only the official Mekong Auto brand logo asset retains its brand blue).
2. **AI sparkle stars (`✦`)** or generic neon-blue illustrations in empty states or badges.
3. **3 equal horizontal glassmorphic KPI cards** inside the canopy or dashboards.
4. **Box-in-box nesting** where `1px` architectural hairlines (`#DFDFDA`) communicate cleaner hierarchy.
5. **Sub-`12px` typography**, **sub-`44pt` touch targets**, or implicit system fonts.
