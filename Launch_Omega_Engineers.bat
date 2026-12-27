@echo off
title Omega Engineers Service Station
cd /d "%~dp0"

set "LOCAL_RELEASE_EXE=%~dp0release\win-unpacked\Omega Engineers Service Station.exe"
set "INSTALLED_EXE=%LOCALAPPDATA%\Programs\Omega Engineers Service Station\Omega Engineers Service Station.exe"

if exist "%LOCAL_RELEASE_EXE%" (
    start "" "%LOCAL_RELEASE_EXE%"
) else if exist "%INSTALLED_EXE%" (
    start "" "%INSTALLED_EXE%"
) else (
    echo [INFO] Starting application via npm development server...
    cmd /c npm run dev
)
exit
