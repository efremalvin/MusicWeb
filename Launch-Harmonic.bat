@echo off
setlocal
set "EXE=%~dp0src-tauri\target\release\harmonic-desktop.exe"

if not exist "%EXE%" (
    echo [Harmonic] File tidak ditemukan:
    echo %EXE%
    echo.
    echo Jalankan "npm run tauri build -- --no-bundle" terlebih dahulu untuk membuat .exe.
    pause
    exit /b 1
)

start "" /D "%~dp0src-tauri\target\release" "%EXE%"
exit /b 0
