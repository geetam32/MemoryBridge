# Memora Visual Asset Plan

**Status:** Approved Plan (Task 2A)  
**Visual Direction:** Refined Golden Memories (`#FFF9EF`, `#855221`, `#382C20`, `#EAD2A8`)

---

## 1. Synthetic-Only & Privacy Policy

Per `.agents/rules/memora.md` Section 5:
- **Zero Real Patient Media:** Never use real patient photographs, family portraits, voice recordings, or medical/personal memory records in public landing pages, mockups, documentation, or external design services (including Juice / `tryjuice.ai`).
- **Synthetic & Vector First:** All landing page visuals, sample memory cards, and UI illustrations must be custom vector SVGs or clearly synthetic, non-identifiable imagery.

---

## 2. Completed Brand Assets (Task 2A)

| File | Format | Dimensions / ViewBox | Usage |
| :--- | :--- | :--- | :--- |
| `frontend/public/memora-mark.svg` | SVG | `64×64` | Standalone Memora bridge-arch emblem |
| `frontend/public/favicon.svg` | SVG | `32×32` | Browser tab favicon (`frontend/index.html`) |
| `frontend/public/memora-logo-light.svg` | SVG | `220×56` | Horizontal lockup for light `#FFF9EF` / `#FFFFFF` surfaces |
| `frontend/public/memora-logo-dark.svg` | SVG | `220×56` | Horizontal lockup for `#382C20` sidebar & `#111315` Night Mode |
| `frontend/src/components/brand/MemoraLogo.tsx` | TSX | `sm` / `md` / `lg` | Reusable React component (`light` / `dark` / `icon-only` + optional tagline) |

---

## 3. Completed Landing & Showcase Illustrations (Task 3)

All Task 3 illustrations are **100% original Memora vector SVGs** authored directly in React/TSX using the Refined Golden Memories palette (`#FFF9EF`, `#F3E5CC`, `#EAD2A8`, `#855221`, `#382C20`, `#1F4E3D`), with **zero real patient media**, **zero decorative AI brain iconography**, **zero continuous animations**, and **zero paid external generations**.

| Component | File | Exported Signature | ViewBox & Dimensions | Accessibility & CLS Attributes |
| :--- | :--- | :--- | :--- | :--- |
| `HeroMemoryAlbumSvg` | `frontend/src/components/landing/illustrations/HeroMemoryAlbumSvg.tsx` | `HeroMemoryAlbumSvg({ className }: { className?: string })` | `0 0 560 440` (`560×440`) | `aria-hidden="true"`, explicit `width` & `height` to prevent CLS, abstract sunlit album + audio-wave + botanical sprig (no faces). |
| `MemoryContinuitySvg` | `frontend/src/components/landing/illustrations/MemoryContinuitySvg.tsx` | `MemoryContinuitySvg({ activeStage = 0, className }: { activeStage?: number; className?: string })` | `0 0 880 240` (`880×240`) | `aria-hidden="true"` (paired with adjacent descriptive copy), explicit `width` & `height`, 5-stage bridge highlighting `activeStage` (`0..4`). |
| `ArchitectureDiagramSvg` | `frontend/src/components/landing/illustrations/ArchitectureDiagramSvg.tsx` | `ArchitectureDiagramSvg({ className }: { className?: string })` | `0 0 840 480` (`840×480`) | `aria-hidden="true"`, explicit `width` & `height`, architectural schematic of ICO, Personal Memory System, Memory Knowledge Graph, MAIE, Personalization Engine, and Patient Companion. |
| `InteractionModesSvg` | `frontend/src/components/landing/illustrations/InteractionModesSvg.tsx` | `InteractionModesSvg({ mode, className }: { mode: 'independent' \| 'ai_guided' \| 'together' \| 'caregiver_operated'; className?: string })` | `0 0 400 260` (`400×260`) | `aria-hidden="true"`, explicit `width` & `height`, minimalist schematic previews for all 4 adaptive patient modes. |

---

## 4. Remaining Planned Assets (Future Tasks)

| Asset ID | Target Context | Style & Palette | Format & Performance Constraints |
| :--- | :--- | :--- | :--- |
| **Empty State & Calm Break Spot Illustrations** | `EmptyState.tsx`, `ComfortMode.tsx` | Soft sunlit horizon / warm tea-cup / botanical sprig line art in `#855221` & `#EAD2A8` | Lightweight `< 4 kB` inline SVGs |

---

## 5. Optional Juice Design Reference Workflow (Requires Explicit Approval)

If the user explicitly approves a Juice (`tryjuice.ai`, model `juice-latest`) design exploration for the public landing page in a future task:
1. Send **only** synthetic, brand-safe copy and Golden Memories token constraints.
2. Treat returned HTML strictly as visual layout reference and adapt it into Memora's React + TypeScript + `tokens.css` architecture.
