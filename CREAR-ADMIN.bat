@echo off
title Serpentina - datos del panel de administracion
cd /d "%~dp0"
chcp 65001 >nul
set "NODEEXE=%~dp0node-portable\node.exe"
if not exist "%NODEEXE%" (
  echo Primero abre JUGAR.bat una vez para preparar Node.
  pause
  exit /b 1
)
"%NODEEXE%" tools\crear-admin.js
pause
