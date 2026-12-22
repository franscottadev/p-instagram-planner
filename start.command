#!/bin/bash
# Doble clic para abrir el planificador (Mac). Deja esta ventana abierta mientras lo uses.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Falta instalar Node.js. Descargalo de https://nodejs.org (versión LTS) y volvé a abrir este archivo."
  read -r -p "Presioná Enter para cerrar..." _
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "Primera vez: instalando (puede tardar unos minutos)..."
  npm install || { read -r -p "Falló la instalación. Presioná Enter para cerrar..." _; exit 1; }
fi
npm start
read -r -p "El planificador se detuvo. Presioná Enter para cerrar..." _
