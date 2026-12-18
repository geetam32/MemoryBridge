# Memora — Development Environment Reference

**Audit Date:** 2026-12-11  
**Workspace:** `F:\Projects\MemoryBridge-main`  
**OS:** Windows

---

## 1. System Runtimes & CLI Tools

| Tool | Version / Status | Path / Notes |
|---|---|---|
| **Git** | `2.51.0.windows.1` | `C:\Program Files\Git\cmd\git.exe` |
| **Node.js** | `v22.19.0` | `C:\Program Files\nodejs\node.exe` |
| **npm / npx** | `10.9.3` (npx skills `1.5.18`) | `C:\Program Files\nodejs\npm.ps1` |
| **Python** | `3.12.10` | `C:\Users\vbs\AppData\Local\Programs\Python\Python312\python.exe` |
| **Backend venv** | `Python 3.12.10` | `backend\.venv\Scripts\python.exe` |
| **FFmpeg** | `9.0.2-full_build-www.gyan.dev` | Installed via WinGet (`libx264`, `aac` verified) |
| **FFprobe** | `9.0.2-full_build-www.gyan.dev` | Installed via WinGet |
| **Codex CLI** | `0.149.1` | `C:\Users\vbs\AppData\Local\Programs\OpenAI\Codex\bin\codex.exe` |
| **Supabase CLI** | **MISSING** | Not installed globally; required only for local Supabase stack |
| **Docker** | **MISSING** | Not installed; required only if running local Supabase containers |
| **Playwright CLI** | **MISSING** | Not installed in `frontend/` or global PATH (built-in browser subagent available) |
| **Antigravity CLI (`agy`)** | **MISSING** | Not on PATH |

---

## 2. Project Rules & Configuration

- **Workspace Rules:** `.agents/rules/memora.md` (created in Task 0)
- **Frontend Manifest:** `frontend/package.json` (`react ^18.3.1`, `vite ^5.4.11`, `typescript ~5.6.2`, `@tanstack/react-query ^5.61.5`, `@supabase/supabase-js ^2.46.1`, `react-router-dom ^6.28.0`, `recharts ^2.13.3`, `zod ^3.23.8`, `lucide-react ^0.460.0`, `vitest ^2.1.5`)
- **Backend Manifest:** `backend/requirements.txt` (`fastapi >=0.115.0`, `uvicorn[standard] >=0.32.0`, `pydantic-settings >=2.6.0`, `supabase >=2.10.0`, `PyJWT[crypto] >=2.10.0`, `httpx >=0.27.0`, `Pillow >=11.0.0`, `google-genai >=1.0.0`, `groq >=0.11.0`, `python-multipart >=0.0.12`, `pytest >=8.3.0`)
- **Deployment Configs:** `frontend/vercel.json` (Vercel SPA), `render.yaml` (`memorybridge-api` web + `memorybridge-video-worker` worker)

---

## 3. Environment Files (Keys Only — Values Redacted)

| File | Git Status | Purpose |
|---|---|---|
| `backend/.env` | Gitignored | Backend runtime secrets (`SUPABASE_*`, `GEMINI_*`, `GROQ_API_KEY`, `MAGIC_HOUR_API_KEY`, `REPLICATE_API_TOKEN`, `IMAGE_VIDEO_API_KEY`, `STT_API_KEY`, `TTS_API_KEY`) |
| `frontend/.env.local` | Gitignored | Frontend public config (`VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) |
| `memorybridgebackend.env.txt` | Gitignored | Consolidated local env backup including `MEMORA_DESIGN` (Juice-1 API key) |
| `backend/.env.example` | Tracked | Template for backend env vars |
| `frontend/.env.example` | Tracked | Template for frontend env vars |

---

## 4. Telugu Font & Media Notes

- **Windows Telugu Font:** `C:\Windows\Fonts\Nirmala.ttc` is present on the host. `TELUGU_FONT_PATH` is not currently set in `backend/.env` (optional in `.env.example`).
- **Synthetic Media Verification:** `ffmpeg` + `ffprobe` successfully generated and probed a 1.0s `h264`/`aac` MP4 in scratch storage.
