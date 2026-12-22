#!/bin/bash
# Doble clic: baja el instalador de Instagram Planner para tu Mac y lo abre.
# Antes de repartir este archivo, poné acá el repositorio donde se publican los instaladores.
REPO="CAMBIAR-ANTES-DE-PUBLICAR/p-instagram-planner"

cd "$(dirname "$0")" || exit 1
case "$(uname -m)" in arm64) ARCH="arm64" ;; *) ARCH="x64" ;; esac
echo "Buscando la última versión para Mac ($ARCH)..."
URL=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | grep -o "https://[^\"]*mac-$ARCH\.dmg" | head -1)
if [ -z "$URL" ]; then
  echo "No encontré el instalador. Revisá tu conexión a internet o pedí ayuda a quien te pasó este archivo."
  read -r -p "Presioná Enter para cerrar..." _
  exit 1
fi
DEST="$HOME/Downloads/$(basename "$URL")"
echo "Descargando (son unos 165 MB)..."
curl -fL --progress-bar -o "$DEST" "$URL" || { echo "Falló la descarga."; read -r -p "Presioná Enter para cerrar..." _; exit 1; }
open "$DEST"
echo "Listo. Arrastrá Instagram Planner a Aplicaciones y abrilo desde ahí."
