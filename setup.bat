@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3.11 or newer is required. Install Python and add it to PATH.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.12 or newer is required. Install Node.js LTS first.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" python -m venv .venv
if errorlevel 1 exit /b 1
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
if errorlevel 1 exit /b 1
pushd frontend
call npm ci
if errorlevel 1 (
  popd
  exit /b 1
)
popd
where nasm >nul 2>nul
if errorlevel 1 echo NOTE: NASM is not on PATH. Full source examples need NASM. Keystone snippets still work.
echo.
echo Setup complete. Run start.bat to open Assembly Studio.
