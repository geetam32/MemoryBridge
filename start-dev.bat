@echo off
echo Starting MemoryBridge Backend and Frontend...

start "MemoryBridge Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

start "MemoryBridge Frontend" cmd /k "cd /d %~dp0frontend && npm run dev -- --host 127.0.0.1 --port 5173"

echo Both servers have been launched in separate windows:
echo - Frontend: http://localhost:5173
echo - Backend:  http://localhost:8000
echo - Docs:     http://localhost:8000/docs
