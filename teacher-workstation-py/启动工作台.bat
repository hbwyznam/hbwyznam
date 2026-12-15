@echo off
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
title Python Workstation 8770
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
  echo [x] Python 3.10+ not found.
  echo     winget install --id Python.Python.3.12 -e --scope user
  echo.
  pause
  exit /b 1
)

echo Python: %PY%
%PY% -c "import fastapi, uvicorn, jinja2, multipart" >nul 2>nul
if errorlevel 1 (
  echo Installing dependencies, please wait ...
  %PY% -m pip install --disable-pip-version-check -r requirements.txt
  if errorlevel 1 (
    echo [x] pip install failed. Check network and retry.
    pause
    exit /b 1
  )
)

%PY% run.py
echo.
echo Server stopped.
pause
