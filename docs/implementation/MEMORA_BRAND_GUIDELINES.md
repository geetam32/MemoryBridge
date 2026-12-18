# Memora Brand Guidelines

**Status:** Approved Baseline (Task 2A)  
**Visual Direction:** Refined Golden Memories  
**Scope:** Brand identity, logo usage, bilingual/Tenglish typography, 3 core experiences, and 4 adaptive patient interaction modes.

---

## 1. Brand Purpose & Personality

Memora is a **caregiver-supported memory and everyday assistance companion** for people living with dementia and the family members who care for them. Memora is **not** a medical diagnosis, clinical monitoring, or treatment application.

### Brand Voice & Emotional Tone
- **Warm & Heirloom-Inspired:** Feels like a sunlit family photo album and a calm living room, never a hospital chart or sterile SaaS dashboard.
- **Dignified & Adult:** Respects the life history and autonomy of older adults. Avoids childish pastels, patronizing gamification, memory scores, or compulsory recall quizzes.
- **Unhurried & Predictable:** Uses plain, active language, clear signposting, and consistent placement of safety controls (`Home`, `Take a Break`, `I Need Help`, `Stop & Exit`).
- **Truthful & Caregiver-Anchored:** Personal information in patient views comes strictly from caregiver-approved sources. Unknown information remains unknown.

---

## 2. Brand Mark & Logo System

### 2.1 Assets Created
| Asset | Path | Purpose |
| :--- | :--- | :--- |
| **Standalone Mark** | `frontend/public/memora-mark.svg` | Square emblem (`64×64` viewBox) for app icons, splash badges, and compact headers. |
| **Favicon** | `frontend/public/favicon.svg` | Simplified `32×32` vector favicon for crisp browser-tab rendering at `16px`/`32px`. |
| **Light-Surface Lockup** | `frontend/public/memora-logo-light.svg` | Horizontal mark + `Fraunces` wordmark (`#382C20`) for `#FFF9EF` and `#FFFFFF` surfaces. |
| **Dark-Surface Lockup** | `frontend/public/memora-logo-dark.svg` | Horizontal mark + `#FFF9EF` wordmark for `#382C20` caregiver sidebar and `#111315` Night Mode. |
| **React Component** | `frontend/src/components/brand/MemoraLogo.tsx` | Reusable `<MemoraLogo variant="light" | "dark" | "icon-only" size="sm" | "md" | "lg" showTagline />`. |

### 2.2 Symbol Meaning
The Memora mark pairs **two interlocking warm arches** (the caregiver and loved one) forming a protective bridge around a **sunlit memory core**, resting above a calm horizon line.

### 2.3 Usage Rules (Dos & Don'ts)
- **Do** use `variant="light"` on `#FFF9EF` / `#FFFFFF` backgrounds and `variant="dark"` on `#382C20` / `#111315` backgrounds.
- **Do** maintain clear space around the lockup equal to at least `0.25×` the mark height.
- **Do** use `variant="icon-only"` when the caregiver sidebar is collapsed or in compact mobile headers (`min-size: 28px`).
- **Don't** recolor the mark to clinical neon blue, harsh pure black, or low-contrast grey.
- **Don't** stretch, rotate, add drop-shadow filters, or place the light wordmark over busy photography without a solid `#FFF9EF` or `#382C20` backing.

---

## 3. Typography & Multilingual Legibility (English / Telugu / Tenglish)

Memora serves families across **English (`en`)**, **Telugu (`te`)**, and **Tenglish (`mixed`)** (`PatientContext` + `AppProviders`).

### 3.1 Font Stack
- **Display / Brand (`--font-display`):** `'Fraunces', 'Noto Sans Telugu', Georgia, serif`
  - Used for the Memora wordmark, editorial landing headings, and warm caregiver greeting headers.
- **UI & Body (`--font-sans` / `--memora-font`):** `'Plus Jakarta Sans', 'Noto Sans', 'Noto Sans Telugu', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif` (Patient shell prioritizes `'Noto Sans', 'Noto Sans Telugu'`).
  - Chosen for open apertures, clear numeral distinction, and harmonious baseline alignment between Latin and Telugu scripts.

### 3.2 Telugu & Tenglish Typographic Rules
- **Generous Line-Height:** Minimum `1.5` in Caregiver Studio and `1.6–1.65` in Patient Experience so Telugu *maatras* (above/below vowel signs) and conjuncts never clip or collide.
- **Line Length:** Keep reading blocks under `70–80ch` on desktop and `45–60ch` in patient memory narratives.
- **Tenglish (`mixed`) Harmony:** Avoid `text-transform: uppercase` on labels that may mix English and Telugu tokens; prefer sentence case and `font-weight: 600` for emphasis.
- **Adaptive Scaling:** Patient typography scales uniformly via `--memora-scale` (`1.0` standard, `1.12` large, `1.24` extra-large) without breaking card grids or clipping touch targets.

---

## 4. Three Core Product Experiences

| Experience | Routes & Shell | Audience & Primary Job | Visual & Behavioral Guardrails |
| :--- | :--- | :--- | :--- |
| **1. Public Landing & Auth** | `/`, `/login`, `/register` | Introduce Memora to families and caregivers; provide calm sign-in. | Editorial Golden Memories warmth, clear non-medical positioning, synthetic-only showcase imagery, fast initial bundle. |
| **2. Caregiver Studio** | `/caregiver/*` (`.cg-shell`) | Curate memories, approve AI suggestions, manage Everyday Care, launch patient sessions, review alerts & insights. | Supports Day (`#FFF9EF`) and Night (`#111315`) themes via `data-caregiver-theme`; explicit approval gates before any content reaches the patient. |
| **3. Adaptive Patient Experience** | `/patient`, `/experience/:sessionId/*` (`.memora-patient-shell`) | Calm, dignified memory viewing, family album, gentle conversation, guided journey, and approved everyday support. | Strictly isolated from Caregiver Night Mode; persistent `Home`, `LanguageSelector`, `Take a Break`, `I Need Help`, and `Stop & Exit`. |

---

## 5. Four Interaction Modes (One Unified Adaptive Patient UI)

Per `.agents/rules/memora.md`, **all four interaction modes live inside one adaptive patient UI** (`frontend/src/features/patient/` wrapped by `PatientProvider` + `MemoraPatientLayout`) — never four separate applications.

1. **Independent Mode (`interface_mode: 'independent'`)**
   - Full self-paced access to approved activities (`My Memories`, `Let's Talk`, `My Family`, `Guided Journey`, and future gated Everyday Care cards).
   - Standard 2-column responsive activity grid with clear iconography and `64px` minimum touch targets.
2. **AI-Guided Mode (`interface_mode: 'simplified'` / `?mode=explore`)**
   - Reduced visual density and simplified choices with gentle voice/text prompts from the Voice Companion (`VoiceOrb`).
   - Respects `voice_guidance` and `reduced_motion` preferences; never quizzes or scores the user.
3. **Caregiver-Assisted / Memora Together (`?mode=together`)**
   - Designed for a caregiver and loved one sitting side-by-side sharing photos, memory films, and family stories together on a tablet or laptop.
   - Uses the same `.memora-patient-shell` chrome while prioritizing shared media playback (`MemoryVideoPlayer`) and easy pause/skip controls.
4. **Caregiver-Operated Mode (`interface_mode: 'assisted'` + `assisted_activity` / `?mode=comfort`)**
   - Single-focus calm view where the caregiver selects one specific activity or calming memory to display, removing multi-card navigation clutter.
   - Keeps `Take a Break` (`ComfortMode`), `I Need Help` (`CaregiverHelp`), and `Stop & Exit` immediately reachable at all times.
