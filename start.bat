@echo off
REM Doble clic para abrir el planificador (Windows). Deja esta ventana abierta mientras lo uses.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar Node.js. Descargalo de https://nodejs.org ^(version LTS^) y volve a abrir este archivo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Primera vez: instalando ^(puede tardar unos minutos^)...
  call npm install
  if errorlevel 1 (
    echo Fallo la instalacion.
    pause
    exit /b 1
  )
)
call npm start
pause
