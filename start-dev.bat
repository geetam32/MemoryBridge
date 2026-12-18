@echo off
echo Starting MemoryBridge Backend and Frontend...

if exist "%~dp0backend\.venv\Scripts\python.exe" (
  start "MemoryBridge Backend" cmd /k "cd /d ""%~dp0backend"" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
) else (
  start "MemoryBridge Backend" cmd /k "cd /d ""%~dp0backend"" && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
)

start "MemoryBridge Frontend" cmd /k "cd /d ""%~dp0frontend"" && npm run dev -- --host 127.0.0.1 --port 5173"

echo Both servers have been launched in separate windows:
echo - Frontend: http://127.0.0.1:5173
echo - Backend:  http://127.0.0.1:8000
echo - Docs:     http://127.0.0.1:8000/docs
