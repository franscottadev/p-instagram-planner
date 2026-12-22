# Instagram Planner

Planificador de Instagram que corre en tu computadora: calendario, borradores, programación y creación de contenido (carruseles, reels, historias) para tu negocio. Un asistente de preguntas lo deja configurado a tu medida.

## Para empezar (sin terminal)
1. Hacé doble clic en `Instalar.command` (Mac) o `Instalar.bat` (Windows): baja el instalador y lo abre.
2. Instalá y abrí **Instagram Planner** como cualquier otra aplicación.
3. El asistente te hace unas preguntas sobre tu negocio y listo. Guía completa: `docs/ayuda/instalar-y-abrir.md`.

> Un post sale a su hora solo si la computadora está prendida. Si cerraste la app, se abre sola en segundo plano para publicarlo.

## Con tu agente
Pasale a tu agente el link de este repositorio y pedile que lo instale: sigue `AGENTS.md`. O a mano:
```
npm install
npm run setup      # compila la interfaz y conecta Claude Code, Claude Desktop y Codex
npm run desktop    # abre la app
```
La app no incluye IA: tu agente usa sus herramientas por MCP (marca, reglas, plantillas HTML, calendario, catálogo, fotos y videos). Guardar un borrador o programar queda en **Pendientes** hasta que lo aceptes; nunca publica solo.

## Para desarrollar o armar los instaladores
```
npm test && npm run typecheck
npm run dist       # instalador para tu sistema, en release/
```
Los instaladores de Mac y Windows los arma `.github/workflows/release.yml` al subir una etiqueta `v*`. Antes de repartir `Instalar.*`, poné en el archivo el repositorio donde se publican (`REPO`).

## Ayuda
Guías paso a paso de cada servicio externo en `docs/ayuda/` (también dentro de la app, sección Ayuda).

## Licencias
- Skills `ig-*`: MIT, de github.com/Jakeschincariol/instagram-agent-skill (ver `.claude/skills/LICENSE-instagram-agent-skill`).

Estado: v0 en construcción (ver `CLAUDE.md`).
# p-instagram-planner
