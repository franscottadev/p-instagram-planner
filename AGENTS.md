# Instalar Instagram Planner (instrucciones para el agente)

La persona te pasó este repositorio para usar el planner. Instalalo y conectalo a tu cliente MCP.

1. Requisitos: `git` y Node 22.5 o más (`node -v`). Si falta Node, pedile que lo instale de https://nodejs.org (LTS).
2. Cloná: `git clone https://github.com/franscottadev/p-instagram-planner.git` en una carpeta que vaya a conservar (el MCP queda apuntando ahí).
3. `npm install`
4. `npm run setup` (compila la interfaz y configura Claude Code, Claude Desktop y Codex si están). Para otro cliente, usá el JSON que imprime.
5. Pedile a la persona que reinicie el agente y abrí la app: `npm run desktop`.
6. Ya conectado: llamá `get_brand`. Si el negocio no está configurado, `setup_business` (preguntale a la persona, no inventes) o el asistente de la app.
7. Las conexiones (Composio para Instagram, Cloudinary para archivos) las carga la persona en la app, pantalla Configuración. **Nunca pidas ni escribas claves.** La publicación real queda apagada hasta que la persona la prenda.
8. Recomendale crear un proyecto solo para su Instagram y ofrecé prepararlo, como explica «Creá un proyecto para tu Instagram» en `docs/ayuda/conectar-tu-agente.md`. Nunca dentro de la carpeta de este repositorio.

Problemas: `npm run doctor`, y `server.log` en la carpeta de datos.

## Para desarrollar el proyecto
Leé `CLAUDE.md`.
