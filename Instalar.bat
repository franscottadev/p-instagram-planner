@echo off
REM Doble clic: baja el instalador de Instagram Planner para Windows y lo ejecuta.
REM Antes de repartir este archivo, pone aca el repositorio donde se publican los instaladores.
set REPO=CAMBIAR-ANTES-DE-PUBLICAR/p-instagram-planner

echo Buscando la ultima version para Windows...
powershell -NoProfile -Command ^
  "$r = Invoke-RestMethod https://api.github.com/repos/%REPO%/releases/latest;" ^
  "$a = $r.assets | Where-Object { $_.name -like '*win-x64.exe' } | Select-Object -First 1;" ^
  "if (-not $a) { Write-Host 'No encontre el instalador.'; exit 1 };" ^
  "$f = Join-Path $env:USERPROFILE ('Downloads\' + $a.name);" ^
  "Write-Host 'Descargando (son unos 165 MB)...';" ^
  "Invoke-WebRequest $a.browser_download_url -OutFile $f;" ^
  "Start-Process $f"
if errorlevel 1 (
  echo No se pudo descargar el instalador. Revisa tu conexion a internet.
  pause
)
