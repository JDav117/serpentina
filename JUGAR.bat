@echo off
title Serpentina
cd /d "%~dp0"
set "NODEEXE=%~dp0node-portable\node.exe"

REM --- 1) Preparar Node portatil (solo la primera vez) ---
if not exist "%NODEEXE%" (
  echo Preparando Node por primera vez, espera unos segundos...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$z = Get-ChildItem \"$env:USERPROFILE\Downloads\node-v*-win-x64.zip\" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if(-not $z){ Write-Host 'NO_ZIP'; exit 1 }; $dst=\"$env:TEMP\nodeext\"; if(Test-Path $dst){ Remove-Item $dst -Recurse -Force }; Expand-Archive -LiteralPath $z.FullName -DestinationPath $dst -Force; $src=(Get-ChildItem $dst -Directory | Select-Object -First 1).FullName; New-Item -ItemType Directory -Force -Path '%~dp0node-portable' | Out-Null; Copy-Item \"$src\*\" '%~dp0node-portable' -Recurse -Force"
)
if not exist "%NODEEXE%" (
  echo.
  echo No encontre el ZIP de Node en tu carpeta Descargas.
  echo Baja "Standalone Binary .zip" desde nodejs.org/en/download y vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)

REM --- 2) Acceso directo "Serpentina" en el Escritorio (renombra el viejo si existe) ---
powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; $d=$s.SpecialFolders('Desktop'); $old=Join-Path $d 'La Culebrita.lnk'; $new=Join-Path $d 'Serpentina.lnk'; if((Test-Path $old) -and -not (Test-Path $new)){ Move-Item $old $new }; $l=$s.CreateShortcut($new); $l.TargetPath='%~f0'; $l.WorkingDirectory='%~dp0'; if(Test-Path '%~dp0serpentina.ico'){ $l.IconLocation='%~dp0serpentina.ico,0' } elseif(Test-Path '%NODEEXE%'){ $l.IconLocation='%NODEEXE%,0' }; $l.Description='Serpentina: la culebrita de papel'; $l.Save()" >nul 2>&1

REM --- 3) Detener una instancia anterior y arrancar limpio ---
taskkill /IM node.exe /F >nul 2>&1
echo Iniciando Serpentina...
start "Serpentina - servidor (NO CERRAR)" "%NODEEXE%" server.js
ping -n 3 127.0.0.1 >nul
start "" http://localhost:3000
echo.
echo Listo: el juego se abrio en http://localhost:3000
echo Para apagarlo cierra la ventana negra titulada "Serpentina - servidor".
timeout /t 5 >nul
