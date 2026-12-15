@echo off
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
title Honor Roll 8770
cd /d "%~dp0"

set "PY="
for %%V in (313 312 311 310) do (
  if not defined PY if exist "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" set "PY=%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe"
)
if not defined PY (
  where py >nul 2>nul && set "PY=py -3"
)
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo.
  echo [x] Python 3.10+ not found. Run the main launcher first.
  echo.
  pause
  exit /b 1
)

netstat -ano | findstr /r /c:"TCP.*:8770 .*LISTENING" >nul 2>nul
if errorlevel 1 (
  echo Starting server on port 8770 ...
  start "Workstation 8770" /min "%PY%" run.py --no-browser
  ping -n 4 127.0.0.1 >nul
)

start "" "http://127.0.0.1:8770/honor?auto=12"
exit /b 0
