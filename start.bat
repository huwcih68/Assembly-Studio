@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  call setup.bat
  if errorlevel 1 exit /b 1
)
if not exist "frontend\node_modules\vite\package.json" (
  call setup.bat
  if errorlevel 1 exit /b 1
)
".venv\Scripts\python.exe" scripts\launch.py
if errorlevel 1 pause
