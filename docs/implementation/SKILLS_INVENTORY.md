# Memora — Agent Skills Inventory

**Audit Date:** 2026-12-11  
**Project Skill Directory:** `.agents/skills/`  
**Lockfile:** `skills-lock.json`  
**Skills CLI Version:** `1.5.18` (`npx skills`)

---

## 1. Installed Project-Scoped Skills

| Skill | Source | Path | Frontmatter & Structure | Status | Purpose in Memora |
|---|---|---|---|---|---|
| `frontend-design` | `anthropics/skills` | `.agents/skills/frontend-design/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | Distinctive landing page, visual hierarchy, typography |
| `ui-ux-pro-max` | `nextlevelbuilder/ui-ux-pro-max-skill` | `.agents/skills/ui-ux-pro-max/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | Design system intelligence, palettes, typography, accessibility |
| `vercel-react-best-practices` | `vercel-labs/agent-skills` | `.agents/skills/vercel-react-best-practices/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | React 18 performance, rendering, bundle optimization |
| `vercel-composition-patterns` | `vercel-labs/agent-skills` | `.agents/skills/vercel-composition-patterns/SKILL.md` | Valid YAML (`name`, `description`, `license`, `metadata`) | **Installed and discoverable** | Scalable adaptive patient UI composition |
| `web-design-guidelines` | `vercel-labs/agent-skills` | `.agents/skills/web-design-guidelines/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | Accessibility, keyboard support, responsive layout audits |
| `supabase` | `supabase/agent-skills` | `.agents/skills/supabase/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | Supabase Auth, Storage, RLS, Postgres, pgvector |
| `supabase-postgres-best-practices` | `supabase/agent-skills` | `.agents/skills/supabase-postgres-best-practices/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | Schema design, indexing, migrations, pgvector queries |
| `fastapi` | `fastapi/fastapi` | `.agents/skills/fastapi/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | FastAPI routers, Pydantic v2, SSE, dependencies |
| `webapp-testing` | `anthropics/skills` | `.agents/skills/webapp-testing/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | Playwright browser testing, screenshots, console verification |
| `find-skills` | `vercel-labs/skills` | `.agents/skills/find-skills/SKILL.md` | Valid YAML (`name`, `description`) | **Installed and discoverable** | On-demand skill discovery via `npx skills find` |
| `juice` | `tryjuice.ai` (project-scoped) | `.agents/skills/juice/SKILL.md` | Valid YAML + Memora Policy Override | **Already installed (discoverable)** | Design reference exploration (explicit user approval required) |

---

## 2. Official Documentation & Built-In Coverage (No Extra Redundant Skills Needed)

- **Python / Pytest / Async / Pydantic:** Covered by `fastapi` skill + existing `backend/tests/` suite (`pytest >=8.3.0`).
- **AI / LLM / RAG / Speech / Media:** Covered by official `google-genai`, `groq`, Azure AI Speech, and FFmpeg/FFprobe integrations already implemented in `backend/app/providers/` and `backend/app/agents/`.
- **Git / GitHub / Vercel / Render:** Covered by standard CLI/workspace tooling and `render.yaml` / `frontend/vercel.json`.

---

## 3. Security Review of Installed Skills

- All 11 `.agents/skills/*/SKILL.md` files were verified via `npx skills ls` and frontmatter inspection.
- `.agents/skills/juice/SKILL.md` explicitly includes a **Memora Policy Override** prohibiting automatic paid generations and forbidding any transmission of patient photographs, recordings, medical information, or personal memory records to Juice.
- Legacy `.agent/skills/` directory does not exist (no duplicate skill paths).
