@echo off
setlocal
cd /d "%~dp0"
if exist "Daybook.exe" (
  start "" "Daybook.exe"
  exit /b
)
set HOST=127.0.0.1
echo Open http://127.0.0.1:8765 once the server starts. Close this console to stop Daybook.
where py >nul 2>nul
if not errorlevel 1 (py -3 -m daybook) else (python -m daybook)
if errorlevel 1 pause
