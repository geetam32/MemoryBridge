# Memora Frontend Design System, Everyday Care Readiness & Performance Specification

**Branch:** `feat/frontend-foundation`  
**Scope:** Read-only architecture audit & specification (Sections E, F, and G). No source files in `frontend/src/`, `backend/`, or `supabase/` were modified.

---

## 1. Executive Summary

Memora's frontend (`frontend/src/`) already has a strong foundation: a warm, accessible Golden Memories design system, strict separation between Caregiver Studio (`.cg-shell`) and Patient Experience (`.memora-patient-shell`), a unified adaptive `PatientProvider` + `MemoraPatientLayout` architecture, and English/Telugu/Tenglish localization.

Three targeted gaps must be addressed in upcoming implementation tasks:
1. **Patient Everyday Care Readiness (Section E):** `GET /api/v1/sessions/{session_id}/everyday` is unintegrated in `frontend/src/`, lacks `?token=` query parameter support on the backend, and lacks an explicit caregiver approval gate (`approval_status`) on `everyday_entries`.
2. **Component & Design Foundation (Section F):** Shared UI primitives are solid for buttons, cards, modals, and async states, but form controls (`input`, `select`, `textarea`) are duplicated inline across pages, `tokens.css` Night Mode misses `--color-canvas`, and `Skeleton.tsx` uses hardcoded cool-grey hex values.
3. **Bundle Performance (Section G):** `vite build` currently emits a single `1,246.63 kB` (`335.77 kB` gzip) entry chunk because `frontend/src/app/router.tsx` statically imports all 24+ routes, pulling `recharts` (`InsightsPage`) and `ForceGraphCanvas` (`MemoryGraphPage`) into the initial load for every user, including patients.

---

## 2. Patient Everyday Care Readiness (Section E)

### 2.1 Current Client & Backend Integration Status

| Layer | File | Current Status |
| :--- | :--- | :--- |
| **Database** | `supabase/migrations/005_everyday_care.sql` | Defines `public.everyday_entries` (`id`, `patient_id`, `kind`, `title`, `detail`, `aliases`, `memory_id`, `author_id`, `author_name`, `accepted_by`, `accepted_name`, `created_at`). RLS enabled; all privileges revoked from `anon`/`authenticated`; access mediated via `service_role`. |
| **Backend API** | `backend/app/api/v1/everyday.py` | Exposes caregiver CRUD (`/patients/{patient_id}/everyday`) and patient read endpoint `GET /api/v1/sessions/{session_id}/everyday` (lines 122–134), filtering `kind in ['event', 'object']` and requiring `session["status"] == "active"`. |
| **API Client** | `frontend/src/lib/api/client.ts` | `apiRequest<T>` attaches Supabase Bearer JWT if logged in, and skips `supabase.auth.signOut()` on `401` only when `X-Session-Token` header is present (line 48). |
| **API Hooks** | `frontend/src/lib/api/hooks.ts` | **No Everyday Care types or hooks exist.** |
| **Caregiver UI** | `frontend/src/features/everyday/EverydayCare.tsx` | Wired only to caregiver endpoints (`/api/v1/patients/{patientId}/everyday`). |
| **Patient UI** | `PatientDashboardPage.tsx`, `PatientExperiencePage.tsx` | **Zero references** to `/everyday` or `everyday_entries`. Not yet exposed to patients. |

### 2.2 Missing Backend Authorization & Approval Behavior

Before exposing Everyday Care data in any patient-facing view, the following backend gaps in `backend/app/api/v1/everyday.py` and `supabase/migrations/005_everyday_care.sql` must be resolved:

1. **Missing `?token=` Query Parameter Support in `patient_entries`:**
   - All other patient session endpoints (`sessions.py`, `family.py`, `conversation.py`) accept `token: str | None = Query(default=None)` and pass `token_query=token` to `authorize_session_access(...)`.
   - `GET /api/v1/sessions/{session_id}/everyday` (`everyday.py:122-125`) only accepts `authorization` and `x_session_token` headers. Calling it with `?token=...` (the pattern used by `PatientExperiencePage.tsx`, `MemoryViewerPage.tsx`, `FamilyAlbumPage.tsx`, etc.) without a caregiver session will fail with `401 UNAUTHENTICATED`.
   - **Required backend fix:** Add `token: str | None = Query(default=None)` and pass `token_query=token` to `authorize_session_access(...)`.

2. **Missing Caregiver Approval Gate on `everyday_entries`:**
   - Per `.agents/rules/memora.md` Section 3: *"Personal information in patient-facing responses must come strictly from authorized, caregiver-approved sources. Unknown information remains unknown."*
   - Currently, `everyday_entries` has **no** `approval_status` (e.g., `'pending_review' | 'approved' | 'rejected'`), `approved_by`, or `patient_visible` column. Any `event` or `object` inserted via `POST /patients/{patient_id}/everyday` by any user with `require_patient_access` is immediately returned by `GET /sessions/{session_id}/everyday`.
   - **Required backend fix:** Add an explicit approval/visibility gate (e.g., `approval_status` defaulting to `'pending_review'` or owner-approved `'approved'`, plus `approved_by` / `approved_at`) and filter `.eq("approval_status", "approved")` in `GET /sessions/{session_id}/everyday`.

3. **Unchecked `memory_id` Freshness at Read Time:**
   - `add_entry` (`everyday.py:55-60`) checks that a linked `memory_id` has `approval_status == 'approved'` at creation time, but `patient_entries` returns `memory_id` without verifying the linked memory is still approved (it could later be unpublished or rejected).
   - **Required backend fix:** Either clear/null `memory_id` in the patient response if the referenced memory is no longer `approved`, or join/filter against `memories.approval_status = 'approved'`.

4. **Over-broad Column Projection (`COLUMNS`):**
   - `COLUMNS = "id,kind,title,detail,aliases,memory_id,author_name,accepted_name,created_at"` (`everyday.py:15`) returns caregiver internal fields (`author_name`, `accepted_name`) to the patient endpoint. Patient-facing responses should project only patient-safe fields (`id, kind, title, detail, aliases, memory_id, created_at`).

### 2.3 Frontend Integration Contract (Ready for Future Activation)

Do **not** activate patient Everyday Care UI or invent sample entries until the backend approval gate above is in place. When ready, implement the contract below in `frontend/src/types/index.ts`, `frontend/src/lib/api/hooks.ts`, and `frontend/src/features/patient/`:

```ts
// 1. Types (frontend/src/types/index.ts)
export type PatientEverydayKind = 'event' | 'object';

export interface PatientEverydayEntry {
  id: string;
  kind: PatientEverydayKind;
  title: string;
  detail: string;
  aliases: string;
  memory_id: string | null;
  created_at: string;
}
```

```ts
// 2. Hook (frontend/src/lib/api/hooks.ts)
export function usePatientEverydayQuery(
  sessionId: string | undefined,
  token: string | undefined,
  enabled = true,
) {
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';
  return useQuery({
    queryKey: ['patient-everyday', sessionId, token ?? ''],
    queryFn: () =>
      apiRequest<PatientEverydayEntry[]>(`/api/v1/sessions/${sessionId}/everyday${tokenQs}`, {
        headers: token ? { 'X-Session-Token': token } : undefined,
      }),
    enabled: Boolean(sessionId && enabled),
  });
}
```

**Contract & Safety Rules:**
- Always pass `X-Session-Token` header when `token` is present so `apiRequest` (`client.ts:48`) does not inadvertently call `supabase.auth.signOut()` on a `401` during a tokenized patient session.
- **No fabrication / no fallback:** If the query returns `[]` or errors, render a calm empty/unknown state (or omit the card) — never synthesize placeholder events or object locations.
- **Route/Mode gating:** Only surface approved Everyday Care items in patient views when explicitly enabled in `AccessibilityPreferences` (e.g., `independent` mode or a dedicated preference flag), keeping `assisted` mode single-focus.

---

## 3. Component & Design Foundation Audit (Section F)

### 3.1 Inventory & Audit Matrix

| Area | Files Audited | Current State & Findings |
| :--- | :--- | :--- |
| **Layouts** | `CaregiverLayout.tsx`, `components/layout/PatientLayout.tsx`, `components/patient/layout/PatientLayout.tsx` | `CaregiverLayout` wraps `.cg-shell` with `data-caregiver-theme={caregiverTheme}`, sidebar, mobile drawer, header, and bottom nav. `components/layout/PatientLayout.tsx` is a thin wrapper delegating to `MemoraPatientLayout` (`components/patient/layout/PatientLayout.tsx`), which wraps `PatientProvider` + `.memora-patient-shell`. |
| **Forms** | `EverydayCare.tsx`, `PatientProfilePage.tsx`, `SessionsPage.tsx`, `LoginPage.tsx` | **Gap:** No shared `Input`, `Select`, `Textarea`, or `FormField` primitives in `frontend/src/components/ui/`. Form inputs use inline styles or feature-local CSS (`everyday.css`). |
| **Dialogs** | `components/ui/Modal.tsx`, `components/caregiver/ConfirmationDialog.tsx`, `components/patient/safety/CaregiverHelp.tsx` | `Modal` handles `Escape` key and `role="dialog"`/`aria-modal="true"`, but lacks focus trap / focus restoration (unlike `CaregiverHelp.tsx`, which properly saves and restores `prevFocusRef` and focuses `closeBtnRef`). |
| **Buttons** | `components/ui/Button.tsx`, `components/patient/accessibility/AccessibleButton.tsx` | `Button` supports `primary`, `secondary`, `soft`, `danger`, `ghost` and `sm`/`md`/`lg`/`xl`. `AccessibleButton` enforces `.memora-btn` (`min-height: 64px`, `48px` compact) and high-contrast variants (`primary`, `secondary`, `warm`, `surface`, `danger`). |
| **Cards** | `components/ui/Card.tsx`, `components/patient/home/ActivityCard.tsx` | `Card` supports `tone`/`tint` (`white`, `lavender`, `cyan`, `mint`, `peach`, `grey`) with `--radius-lg` and `--shadow-md`. `ActivityCard` uses `.memora-card` (`22px` radius, `28px` padding) with large touch targets. |
| **Navigation** | `CaregiverSidebar.tsx`, `CaregiverHeader.tsx`, `MobileBottomNav.tsx`, `MobileNavigationDrawer.tsx`, `CaregiverNavigationConfig.ts`, `PatientHeader.tsx`, `PatientSafetyBar.tsx` | Caregiver nav has 4 grouped sections (`Workspace`, `Memory Studio`, `Care & Support`, `Preferences`) in `CAREGIVER_NAV_GROUPS`, collapsing cleanly to a drawer + 4-item bottom nav on mobile. Patient nav keeps `Home`, `LanguageSelector`, `Take a Break`, `I Need Help`, and `Stop & Exit` persistent in `PatientHeader` + `PatientSafetyBar`. |
| **Async States** | `AsyncStateBar.tsx` (`AsyncLoadingBlock`, `AsyncErrorBlock`, `SuccessBanner`), `EmptyState.tsx`, `Skeleton.tsx`, `PatientStates.tsx` (`PatientLoadingState`, `PatientEmptyState`, `PatientErrorState`) | Strong coverage across both panels. **Minor gap:** `Skeleton.tsx` uses hardcoded cool-grey gradient (`#e9eaf0` / `#f4f5f9`), which clashes with warm Golden Memories and Night Mode surfaces. |
| **Accessibility Settings** | `PatientContext.tsx`, `MemoraPatientLayout`, `types/index.ts` (`AccessibilityPreferences`) | `MemoraPatientLayout` applies `.memora-scale-large` (`1.12`), `.memora-scale-extra-large` (`1.24`), `.memora-high-contrast`, and `.memora-reduced-motion` on `.memora-patient-shell`. `PatientContext` manages `paused` (`ComfortMode`), `helpOpen` (`CaregiverHelp`), `showOrientation`, `stopAllMedia()` (including `window.speechSynthesis.cancel()`), and `stopAndExit()`. |
| **Color Tokens** | `styles/tokens.css`, `styles/patient.css` | Caregiver uses Golden Memories (`--color-canvas: #fff9ef`, `--color-accent: #855221`, `--color-sidebar: #382c20`, `--color-text-primary: #382c20`) + `[data-caregiver-theme='night']` (`#111315` / `#1b1e23` / `#ff881e`). **Gap:** `[data-caregiver-theme='night']` overrides `--color-surface-subtle: #111315` but does **not** override `--color-canvas`, which `.cg-shell` uses for background. |
| **Typography** | `tokens.css`, `global.css`, `patient.css` | `--font-sans` (`Plus Jakarta Sans`, `Noto Sans`, `Noto Sans Telugu`), `--font-display` (`Fraunces`, `Noto Sans Telugu`). Patient shell scales all headings/body via `calc(clamp(...) * var(--memora-scale))`. |
| **Spacing & Radii** | `tokens.css`, `caregiver.css`, `patient.css` | `--space-1` (`4px`) through `--space-12` (`48px`), `--radius-sm/md/lg/xl/pill` (`10/16/20/24/9999px`), and `env(safe-area-inset-top/bottom)` on headers, drawers, and `PatientSafetyBar`. |
| **Breakpoints** | `caregiver.css`, `patient.css` | Caregiver: `1023px` (4/3-col grids -> 2-col), `1024px` (`.mg-workspace-grid` -> 1-col), `767px` (sidebar hidden, mobile drawer + bottom nav shown, grids -> 1-col). Patient: `1023px` (`.memora-memory-split` -> 1-col), `639px` (`.memora-grid-2` -> 1-col, `.memora-hide-mobile` hidden). |
| **Localization** | `lib/i18n/translations.ts`, `lib/i18n/patientTranslations.ts`, `LanguageToggle.tsx`, `LanguageSelector.tsx` | Caregiver supports `en` and `te` via `AppProviders`. Patient supports `en`, `te`, and `mixed` (Tenglish) via `PatientContext`. |
| **Reduced Motion** | `global.css`, `patient.css` | Global `@media (prefers-reduced-motion: reduce)` disables animations/transitions (`0.01ms !important`). Patient shell additionally supports `.memora-reduced-motion` class from patient preferences and disables `VoiceOrb` breathing/pulsing animations. |

### 3.2 Patient vs. Caregiver Theme Separation

Theme isolation is structurally enforced:
- Caregiver Night Mode (`[data-caregiver-theme='night']` in `tokens.css`) is applied exclusively to `<div className="cg-shell" data-caregiver-theme={caregiverTheme}>` in `CaregiverLayout.tsx`.
- Patient views render inside `<div className="memora-patient-shell ...">` in `MemoraPatientLayout`, which defines its own scoped `--memora-*` custom properties (`--memora-bg`, `--memora-primary`, `--memora-surface`, `--memora-text-primary`, etc.) and never reads `data-caregiver-theme`.
- **Action item for redesign:** Ensure `[data-caregiver-theme='night']` also overrides `--color-canvas: #111315` so `.cg-shell` background switches cleanly to Ink Black without affecting `body` or `.memora-patient-shell`.

### 3.3 Reusable Components & Unified Adaptive Patient Architecture

**Reusable Components for Memora Redesign:**
- **Caregiver UI:** `PageHeader`, `Card`, `Button`, `Badge`, `Modal`, `ConfirmationDialog`, `EmptyState`, `AsyncLoadingBlock`, `AsyncErrorBlock`, `SuccessBanner`, `LanguageToggle`, `CaregiverHeader`, `CaregiverSidebar`, `MobileBottomNav`, `MobileNavigationDrawer`.
- **Patient UI:** `MemoraPatientLayout`, `PatientHeader`, `PatientSafetyBar`, `PatientGreeting`, `ActivityCard`, `AccessibleButton`, `LanguageSelector`, `ComfortMode`, `CaregiverHelp`, `PatientLoadingState`, `PatientEmptyState`, `PatientErrorState`, `VoiceOrb`, `MemoryVideoPlayer`.
- **Recommended New Shared Primitives (next task):** `FormField`, `TextInput`, `SelectInput`, `TextArea` in `components/ui/` (theme-aware via `--color-*` tokens), focus-trap enhancement in `Modal.tsx`, and token-based `Skeleton.tsx` (`var(--color-border)` / `var(--color-surface-subtle)`).

**Confirming One Adaptive Patient Experience System (All 4 Modes):**
Per `.agents/rules/memora.md` Section 2, all patient interaction modes share one adaptive UI under `frontend/src/features/patient/` wrapped by `PatientProvider` + `MemoraPatientLayout`:
1. **Shared Shell & Safety:** Every mode (`/patient`, `/experience/:sessionId`, `/memory`, `/talk`, `/family`, `/journey`) inherits `PatientHeader` (`Home`, `LanguageSelector`, `Take a Break`, `Stop & Exit`), `PatientSafetyBar` (`I Need Help`, `Take a Break`, `Stop & Exit`), `ComfortMode` pause overlay, and `CaregiverHelp` modal.
2. **Unified Configuration:** `PatientExperiencePage.tsx` and `PatientDashboardPage.tsx` read `AccessibilityPreferences` (`interface_mode`: `'independent' | 'simplified' | 'assisted'`, `assisted_activity`, `enable_family_album`, `enable_guided_journey`, `text_scale`, `high_contrast`, `reduced_motion`) and adaptively render either the single-focus `assisted` card or the `independent`/`simplified` activity grid for the 4 core activities:
   - **My Memories** (`/memory` — `MemoryViewerPage`)
   - **Let's Talk** (`/talk` — `VoiceCompanionPage`)
   - **My Family** (`/family` — `FamilyAlbumPage`)
   - **Guided Journey** (`/journey` — `GuidedMemoryJourneyPage`)
3. **Visit Mode Integration:** Session launch modes (`explore`, `together`, `comfort` via `?mode=`) layer onto this same `PatientExperiencePage` shell without spawning separate apps or duplicate layouts.

---

## 4. Performance Review & Lazy-Loading Plan (Section G)

### 4.1 Observed Production Bundle Metrics

Running `cd frontend && npm run build` (`tsc -b && vite build`) produced:
- **Modules transformed:** `2,346`
- **`dist/index.html`:** `0.89 kB` (`gzip: 0.46 kB`)
- **`dist/assets/index-Bf8FL2hK.css`:** `19.08 kB` (`gzip: 4.64 kB`)
- **`dist/assets/index-B8J6yp0n.js`:** `1,246.63 kB` (`gzip: 335.77 kB`) — triggers Vite's `> 500 kB` chunk warning.

### 4.2 Root Causes of the ~1,246 kB Single Entry Chunk

1. **Zero Route-Level Code Splitting (`frontend/src/app/router.tsx`):** All 24+ page components (auth, 15 caregiver pages, and 6 patient pages) are statically imported at the top of `router.tsx`. A patient opening `/experience/:sessionId` downloads the entire Caregiver Studio, and a caregiver on `/caregiver/dashboard` downloads all patient views.
2. **Heavy Charting Library (`recharts`):** `InsightsPage.tsx` (`frontend/src/features/caregiver/insights/InsightsPage.tsx:14`) imports `recharts`, pulling `recharts` and its `d3-*` / `lodash` dependencies into the main bundle even when the user never visits `/caregiver/insights`.
3. **Interactive Graph Workspace (`ForceGraphCanvas`):** `MemoryGraphPage.tsx` (`frontend/src/features/caregiver/memory-graph/MemoryGraphPage.tsx:24`) statically imports `ForceGraphCanvas`, `GraphVerificationCentre`, and `NodeIntelligencePanel`, bundling the force-directed graph simulation into the entry chunk.
4. **No Rollup `manualChunks` (`frontend/vite.config.ts`):** `vite.config.ts` has no `build.rollupOptions.output.manualChunks` configuration to separate stable vendor libraries (`react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `@supabase/supabase-js`) from route chunks.

### 4.3 Concrete `React.lazy` + `Suspense` Recommendations

Refactor `frontend/src/app/router.tsx` to lazy-load all non-critical routes while keeping `CaregiverLayout`, `PatientLayout`, `RequireCaregiver`, and `LandingPage` (or `LoginPage`) eager for instant shell/auth boot:

```tsx
// Example helper in frontend/src/app/router.tsx
import { lazy, Suspense, type ReactNode } from 'react';
import { AsyncLoadingBlock } from '../components/ui/AsyncStateBar';
import { PatientLoadingState } from '../components/patient/shared/PatientStates';

function CaregiverSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<AsyncLoadingBlock label="Loading workspace..." />}>{children}</Suspense>;
}

function PatientSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PatientLoadingState />}>{children}</Suspense>;
}
```

**Priority Route Split Targets:**

| Priority | Route(s) | Heavy Dependencies Isolated | Wrapper |
| :--- | :--- | :--- | :--- |
| **P0 (Highest)** | `/caregiver/insights` -> `InsightsPage` | `recharts` + `d3-*` | `CaregiverSuspense` |
| **P0 (Highest)** | `/caregiver/memory-graph` -> `MemoryGraphPage` | `ForceGraphCanvas`, `GraphVerificationCentre`, `NodeIntelligencePanel` | `CaregiverSuspense` |
| **P1** | All remaining `/caregiver/*` pages (`DashboardPage`, `MemoryLibraryPage`, `MemoryReviewPage`, `MemoryVideosPage`, `ApprovalCenterPage`, `SessionsPage`, `CompanionManagementPage`, `LifeTimelinePage`, `FamilyManagementPage`, `PatientProfilePage`, `HelpAlertsPage`, `SettingsPage`, `EverydayCare`) | Caregiver-only workflows & `everyday.css` | `CaregiverSuspense` |
| **P1** | All `/patient` and `/experience/:sessionId/*` pages (`PatientDashboardPage`, `PatientExperiencePage`, `MemoryViewerPage`, `VoiceCompanionPage`, `FamilyAlbumPage`, `GuidedMemoryJourneyPage`) | Patient-only views, `MemoryVideoPlayer`, `VoiceOrb` | `PatientSuspense` |
| **P2** | `/login`, `/register` | Auth forms | `<Suspense fallback={null}>` or minimal spinner |

**Optional `vite.config.ts` `manualChunks`:**
Split core vendor dependencies (`react-vendor`, `supabase-vendor`, `query-vendor`, `charts-vendor`) via `build.rollupOptions.output.manualChunks` so browser caching persists across app deployments.

**Verification Criteria for Next Task:**
After applying `React.lazy` + `Suspense`, re-run `cd frontend && npm run build` and verify:
- Main entry chunk (`dist/assets/index-*.js`) drops well below `500 kB`.
- `InsightsPage` (`recharts`) and `MemoryGraphPage` (`ForceGraphCanvas`) emit separate async chunks.
- `npm run lint` and `npm test` (including `frontend/src/app/__tests__/router.test.tsx`) pass with zero errors.
