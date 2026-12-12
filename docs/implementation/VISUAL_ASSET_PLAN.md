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

## 3. Planned Assets for Public Landing & Experience Showcase (Future Tasks)

| Asset ID | Target Context | Style & Palette | Format & Performance Constraints |
| :--- | :--- | :--- | :--- |
| **Hero Memory Album Vignette** | Public Landing (`/`) Hero | Warm Golden Memories (`#FFF9EF`, `#F3E5CC`, `#855221`, `#1F4E3D` accent leaf) showing a stylized open album frame + gentle audio wave | Inline/static SVG or optimized WebP (`< 80 kB`), explicit `width`/`height` to prevent CLS (`< 0.1`) |
| **Caregiver & Patient Dual-Bridge Diagram** | Landing "How Memora Works" section | Clean architectural SVG illustrating Caregiver Approval Gate -> Patient Experience | Vector SVG (`aria-hidden="true"` with adjacent descriptive copy) |
| **4 Interaction Mode Previews** | Landing / Caregiver Help | Minimalist UI schematic cards for Independent, AI-Guided, Memora Together, and Caregiver-Operated | Vector SVG schematics (no tiny unreadable screenshots) |
| **Empty State & Calm Break Spot Illustrations** | `EmptyState.tsx`, `ComfortMode.tsx` | Soft sunlit horizon / warm tea-cup / botanical sprig line art in `#855221` & `#EAD2A8` | Lightweight `< 4 kB` inline SVGs |

---

## 4. Optional Juice Design Reference Workflow (Requires Explicit Approval)

If the user explicitly approves a Juice (`tryjuice.ai`, model `juice-latest`) design exploration for the public landing page in a future task:
1. Send **only** synthetic, brand-safe copy and Golden Memories token constraints.
2. Treat returned HTML strictly as visual layout reference and adapt it into Memora's React + TypeScript + `tokens.css` architecture.
