# Mekong Auto 3S — Mobile Design System (`DESIGN.md`)

> Single source of truth for the **Mekong Auto 3S Staff Mobile App** (Expo / React Native).
> Token implementation: [`src/theme/tokens.ts`](./src/theme/tokens.ts).

---

## 1. Visual Theme & Atmosphere

**Identity:** **Obsidian Carbon & Warm Porcelain Editorial Cockpit** — inspired by Porsche / Polestar automotive consoles and industrial field-service precision (ServiceTitan / Tekmetric).

- **Density:** Balanced Operational (`6/10`) — high legibility in bright outdoor vehicle lots and workshop bays.
- **Variance:** Intentional Asymmetric (`7/10`) — breaks monotonous symmetrical AI card grids via an asymmetric telemetry header, hairline-divided spec tables, and distinct visual peaks per role.
- **Motion:** Weighted Tactile Spring (`7/10`) — GPU-only `Reanimated 4` spring physics (`FloatingDock` gliding pill, `SlidingSegmentControl`, `MotionPressable` rebound, capped `StaggeredEntrance`).
- **Bookended Obsidian Frame:** Matte Obsidian Carbon top canopy (`#0B0C0E → #141519`) + Matte Obsidian floating bottom dock (`#111215` with spring-gliding pure white active capsule) bookend a bright Warm Porcelain (`#F6F5F2`) daylight canvas for zero outdoor glare.

---

## 2. Color Palette & Semantic Roles

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| Primary Ink & Primary CTA | `COLORS.ink` / `COLORS.brand700` | `#111113` | Headings, primary buttons, bay stamps, active segments, pagination active ring |
| Architectural Matte Canopy | `AUTOMOTIVE.authBackground` | `#0B0C0E` | Splash, Auth hero, collapsible matte canopy (zero blurry radial orbs) |
| Floating Cockpit Dock | — | `#111215` | Bottom floating dock housing spring-gliding `#FFFFFF` active pill |
| Warm Porcelain Canvas | `COLORS.mist` / `COLORS.bg` | `#F6F5F2` | Daylight operational canvas — zero blue-slate tint |
| Panoramic Showroom Stage | — | `#ECE9E2` | Full-bleed warm limestone vehicle showcase plinth (Advisor & Sales) |
| Elevated Surface | `COLORS.surface` / `COLORS.white` | `#FFFFFF` | Hero vehicle dossiers, bay cockpit cards, modal sheets |
| Subtle Spec Well | `COLORS.surfaceSubtle` | `#FAF9F6` | Engraved VIN bars, form inputs, selected lead rows |
| Warm Stone Pill | `COLORS.mist2` | `#ECEAE4` | Secondary pills, circular modal close buttons, inactive chips |
| Architectural Hairline | `COLORS.line` | `#E5E3DD` | Crisp `1px` dividers replacing box-in-box nesting |
| Secondary Text | `COLORS.muted` | `#63625E` | Metadata labels (WCAG AA ≥ 5.6:1 on `#FFFFFF`) |
| Accessible Placeholder | `COLORS.placeholder` | `#686660` | Input placeholders (WCAG AA ≥ 5.2:1 on `#F6F5F2`) |
| Surgical Brand Cobalt | `COLORS.brand600` | `#1D4ED8` | **5% cap:** Mekong Auto emblem & explicit login text links ONLY |
| Semantic Status Dots | `success` / `warning` / `error` | `#047857` / `#B45309` / `#DC2626` | Restrained `6px` status dots and recall/error banners only |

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

## 4. Signature Automotive Components & Role Peaks

- **Architectural Matte Canopy & Asymmetric Telemetry (`StaffShell.tsx` + `TodaySummaryBar.tsx`):** Replaces the banned 3-equal-glass-box row with a clean `1px`-divided asymmetric split: oversized `38px` hero anchor on the left + two `44pt` hairline telemetry rows on the right, wired to `useCanopyScrollSlack`.
- **Floating Obsidian Cockpit Dock (`AutomotiveSurface.tsx`):** Dark `#111215` capsule with a Reanimated 4 full-slot spring-gliding pure white `#FFFFFF` active pill + automatic `hapticSelection()`.
- **Spring-Gliding Segmented Control (`SlidingSegmentControl`):** Physical spring sliding pill for Technician bay filters and Sales mode toggles.
- **Authentic License Plate Badge (`LicensePlateBadge`):** Crisp double-bordered white metal Vietnamese plate shared across Advisor Vehicle Dossiers and Technician Bay Cockpits.
- **Role Visual Peaks:**
  - **Cố vấn dịch vụ:** Borderless architectural 3-step rail; full-bleed panoramic **Vehicle Dossier Card** (plate, large cutout vehicle, engraved VIN strip, open hairline-divided owner/ODO grid); hairline-divided paginated Saved Job Card ledger (`PaginationBar`); multi-campaign horizontal recall carousel.
  - **Kỹ thuật viên:** Active bay isolation (`Khoang xưởng` shows open/actionable jobs only; `Đã hoàn thành` holds paginated history); accent-insensitive Vietnamese quick search; **Bay Cockpit Card** (industrial bay stamp + plate + 2-column hairline work-order spec grid + Matte Obsidian live chronometer).
  - **Tư vấn bán hàng:** Matte Obsidian **Featured Test-Drive Hero Card** with pure white pill CTA; full-bleed **Showroom Spec Inventory Cards** (warm limestone panoramic stage, color swatch & dot status overlays, engraved VIN/location bar, `23px` tabular price anchor); monochrome Lead selection & Obsidian-halo calendar picker (`SalesAppointmentPicker`).

---

## 5. Motion & Interaction Grammar (Reanimated 4)

- **Spring Physics:** `withSpring({ duration: 260–300, dampingRatio: 0.82–0.85 })` for gliding dock pills, segment controls, and `MotionPressable` rebounds.
- **Staggered Cascade:** `StaggeredEntrance` (`260ms`, `cubic-bezier(0.16, 1, 0.3, 1)`, capped to first 5–6 items) for lists and hero cards.
- **Tab Continuity:** `FadeIn.duration(180)` keyed by active tab; full `useReducedMotion()` fallback across all primitives.
- **Touch Floor:** Minimum `44×44pt` (`MOTION.touchMinSize = 44`) on all interactive elements.

---

## 6. Anti-Patterns (Strict Guardrails — Zero AI Slop)

Future contributors **MUST NOT** introduce:
1. **3 equal horizontal glassmorphic KPI cards** inside the canopy or dashboards.
2. **Blurry white/blue radial glow orbs** or navy/purple multi-stop gradients.
3. **Box-in-box nesting** (bordered grey cards inside white cards) where `1px` architectural hairlines communicate cleaner hierarchy.
4. **Pastel blue fills (`#EFF4FF` / `#DBEAFE`) or `borderLeftWidth` stripes** on routine cards, spinners, selected rows, or status pills.
5. **Sub-`12px` typography**, **sub-`44pt` touch targets**, or implicit system fonts.
