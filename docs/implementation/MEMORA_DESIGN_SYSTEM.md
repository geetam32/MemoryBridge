# Memora Design System

**Status:** Approved Baseline (Task 2A)  
**Chosen Direction:** Direction B — Refined Golden Memories  
**Applies To:** Public Landing, Caregiver Studio (`.cg-shell`), and Adaptive Patient Experience (`.memora-patient-shell`).

---

## 1. Visual Direction Exploration & Decision

Two candidate visual directions were evaluated against six Memora-specific criteria:

| Criterion | Direction A: Warm Botanical Intelligence (`#FAF8F3`, `#356B60`, `#E4EEE8`, `#253B36`, `#D9B47C`) | Direction B: Refined Golden Memories (`#FFF9EF`, `#855221`, `#382C20`, `#F3E5CC`, `#EAD2A8` + Night `#111315`/`#1B1E23`/`#FF881E`) |
| :--- | :--- | :--- |
| **Brand Distinctiveness** | Calm and organic, but closer to general healthcare/wellness SaaS templates. | Unmistakably Memora: evokes sunlit family photo albums, warm heirloom paper, and golden-hour memories. |
| **Emotional Appropriateness** | Restorative and gentle, though cool teal leans slightly clinical. | Warm, dignified, personal, and non-clinical — ideal for family memory companionship. |
| **WCAG 2.2 AA Contrast** | Passes AA (`#253B36` on `#FAF8F3`: `11.26:1`; `#FFFFFF` on `#356B60`: `6.13:1`; `#356B60` on `#FAF8F3`: `5.78:1`). | Passes AA/AAA (`#382C20` on `#FFF9EF`: `12.94:1`; `#675747` on `#FFF9EF`: `6.61:1`; `#855221` on `#FFF9EF`: `6.21:1`; `#FFFFFF` on `#855221`: `6.51:1`; Night `#F4F5F7` on `#111315`: `17.07:1`; `#111315` on `#FF881E`: `7.80:1`). |
| **Telugu Typography** | Good legibility on `#FAF8F3`. | Excellent legibility on `#FFF9EF` warm ivory (reduces pure-white halation) with `Noto Sans Telugu` + `1.6` line-height. |
| **Caregiver Day/Night** | Teal + `#FF881E` Night Mode creates a jarring hue jump between themes. | Seamless warm continuity: Amber Day (`#855221`) transitions naturally into Koi Orange Night (`#FF881E`) on Ink Black (`#111315`). |
| **Patient Predictability** | Would require re-theming `.memora-patient-shell`, introducing visual discontinuity for existing users. | **100% continuity** with `patient.css`, `CaregiverLayout`, and `FRONTEND_DESIGN_SYSTEM_SPEC.md`. |

### Decision: **Direction B — Refined Golden Memories**
We adopt **Refined Golden Memories** as Memora's single coherent visual direction. It preserves the existing Golden Memories foundation while incorporating botanical forest (`#1F4E3D` / `#286348`) strictly for semantic success and Everyday Care clarity, and resolving the three token gaps identified below.

---

## 2. Token Architecture & Recommendations for `@ui-engineer`

### 2.1 Core Semantic Tokens (`frontend/src/styles/tokens.css`)
- **Canvas & Surfaces (Day):**
  - `--color-canvas: #fff9ef` (warm ivory canvas)
  - `--color-surface: #ffffff` / `--color-white: #ffffff` (elevated cards)
  - `--color-accent: #855221` (hover `#704319`, pressed `#603916`, soft `#f3e5cc`, warm `#ead2a8`)
  - `--color-on-accent: #ffffff` (`6.51:1` contrast)
  - `--color-sidebar: #382c20`
  - `--color-text-primary: #382c20` (`12.94:1`), `--color-text-secondary: #675747` (`6.61:1`)
  - `--color-border: #ddcbb1`
- **Caregiver Night Mode (`[data-caregiver-theme='night']`):**
  - **Required Fix 1:** Add `--color-canvas: #111315;` inside `[data-caregiver-theme='night']` so `.cg-shell` switches cleanly to Ink Black (`17.07:1` with `#F4F5F7`).
  - **Required Fix 2:** Add `--color-on-accent: #111315;` inside `[data-caregiver-theme='night']` and use `var(--color-on-accent)` (or `var(--color-surface-subtle)`) for text on `--color-accent` (`#ff881e`). **Never** place `#FFFFFF` on `#FF881E` (`2.39:1` — fails WCAG AA), whereas `#111315` on `#FF881E` achieves **`7.80:1`**.
  - **Required Fix 3:** Add `--color-skeleton-base` and `--color-skeleton-highlight` (`#f3e5cc` / `#fff9ef` in Day; `#1b1e23` / `#262b33` in Night) so `Skeleton.tsx` no longer uses hardcoded cool-grey `#e9eaf0` / `#f4f5f9`.

### 2.2 Strict Theme Isolation (`.cg-shell` vs `.memora-patient-shell`)
- Caregiver Night Mode (`data-caregiver-theme="night"`) is scoped **exclusively** to `.cg-shell`.
- Patient views render inside `.memora-patient-shell` (`frontend/src/styles/patient.css`) using `--memora-*` variables (`--memora-bg: #FFF9EF`, `--memora-primary: #855221`, `--memora-text-primary: #382C20`).
- `.memora-patient-shell.memora-high-contrast` switches to `#FFFFFF` background, `#1F160E` text, `#5E3713` primary, and `#855221` borders.

---

## 3. Component Contracts

### 3.1 Existing Caregiver & Shared Primitives (`frontend/src/components/ui/` & `caregiver/`)
- **`Button`:** `primary | secondary | soft | danger | ghost`, sizes `sm | md | lg | xl` (`xl` enforces `minHeight: 64px`).
- **`Card`:** `tone` (`white | lavender | cyan | mint | peach | grey`) mapped to warm Golden Memories tints in `tokens.css`.
- **`Badge` / `AsyncStateBar` / `EmptyState`:** Token-backed status, loading, error, and empty states.
- **`Modal` & `ConfirmationDialog`:** Currently handle `Escape` and `role="dialog"` / `aria-modal="true"`. **Upgrade needed:** Add focus trap and focus restoration (`prevFocusRef`) matching `CaregiverHelp.tsx`.

### 3.2 Recommended New Shared Form Primitives (`@ui-engineer`)
Replace duplicated inline form styles across `EverydayCare.tsx`, `PatientProfilePage.tsx`, `SessionsPage.tsx`, and `LoginPage.tsx` with theme-aware primitives in `frontend/src/components/ui/`:
- `FormField` (visible `<label>`, optional helper text, `aria-describedby` inline error near field)
- `TextInput`, `SelectInput`, `TextArea` (min-height `44px`, `var(--color-surface)` background, `var(--color-border)` border, `3px` visible `:focus-visible` ring in `var(--color-accent)`)

### 3.3 Existing Patient Primitives (`frontend/src/components/patient/`)
- `MemoraPatientLayout`, `PatientHeader`, `PatientSafetyBar`, `AccessibleButton` (`min-height: 64px`, `48px` compact), `ActivityCard`, `LanguageSelector`, `ComfortMode`, `CaregiverHelp`, `PatientLoadingState`, `PatientEmptyState`, `PatientErrorState`, `VoiceOrb`, `MemoryVideoPlayer`.

---

## 4. Adaptive UI Foundation (Future MAIE Personalization)

All patient personalization flows through `AccessibilityPreferences` in `PatientContext` and CSS modifiers on `.memora-patient-shell`:
- `language`: `'en' | 'te' | 'mixed'`
- `text_scale`: `'standard' | 'large' | 'extra_large'` -> `--memora-scale` (`1` | `1.12` | `1.24`)
- `high_contrast`: `boolean` -> `.memora-high-contrast`
- `reduced_motion`: `boolean` -> `.memora-reduced-motion` (disables `VoiceOrb` breathing/pulsing and transitions)
- `interface_mode`: `'independent' | 'simplified' | 'assisted'` + `assisted_activity`
- **MAIE Guardrail:** Any future AI-proposed adaptation (e.g., suggesting larger text or simplified mode) must remain a **caregiver-reviewed proposal** — never an automatic reduction of patient independence.

---

## 5. External Discovery Verification (21st-dev MCP & Juice API)

- **21st-dev MCP:** Configured at `C:\Users\vbs\.gemini\antigravity\mcp_config.json` (`npx -y @21st-dev/magic@latest`) and verified in [TASK_00_READINESS_REPORT.md](file:///f:/Projects/MemoryBridge-main/docs/implementation/TASK_00_READINESS_REPORT.md) (`find`, `show`, `create`, `check`, `more`). In this swarm worker session, MCP tools are not bridged into the worker toolset; direct inspection of `frontend/src/components/ui/Modal.tsx`, `EmptyState.tsx`, `Button.tsx`, and `CaregiverHelp.tsx` confirmed the exact accessible dialog (focus trap/restoration), form-primitive, and warm-skeleton upgrades required.
- **Juice API (`tryjuice.ai`):** Verified non-billably via `GET https://api.tryjuice.ai/v1/models` using `MEMORA_DESIGN` from `memorybridgebackend.env.txt` (HTTP 200: `juice-1`, alias `juice-latest`; `/v1/account` returned `404 Not Found`). No paid generations or credit purchases were triggered, and no credential was printed or exposed.
