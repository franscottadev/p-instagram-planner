# CLAUDE.md

## What this is
**Instagram Planner**: standalone, local-first product (SQLite + local web UI + Electron) to plan, create and publish Instagram content for any business. No built-in AI: the person's own agent drives it through the app's MCP server. Derived from `../p-padelar-studio` and the marketing module of `../p-padelar-sales`, but a blank canvas: nothing business-specific is hardcoded; a wizard fills `config/`. Padelar repos are NOT touched by this project.
Plan: `/Users/fran/.claude/plans/quiero-crear-una-especie-abundant-finch-of-b3534728-dcb3-4cfe-9308-88ac7c5c063c.md`.

## Commands
`npm run desktop` (app), `npm start` (server + scheduler without rendering, port 4358), `npm run setup` (build + register the MCP in the agents found), `npm run init` (terminal wizard), `npm run doctor`, `npm test`, `npm run typecheck`. Install instructions for agents: `AGENTS.md`.

## Conventions
- Node >= 22.5, ESM, TypeScript run natively: import with `.ts`, erasable syntax only (no enums/namespaces/parameter properties). `node:test` + `node:assert`, tests beside code.
- Pure vs I/O: `core/` is pure (no fs, no fetch, no framework). I/O lives in `server/`, `adapters/`, `scripts/`.
- User-facing strings in Spanish (neutral; dialect comes from `config/voice.md`); code and comments in English.
- No business-specific strings in code. Grep guard: no "padel", "Padelar", "Urich".
- Secrets only in `.env`; server binds 127.0.0.1; never print keys.
- Drafts by default; publish toggle `PUBLISH_ENABLED` off by default; schedule only on explicit user yes.

## Layout
`core/` pure logic (`core/mcp/` tool specs, brief, paths policy, copy check; `template.ts`, `video.ts`), `server/` API + scheduler + publisher (`server/mcp/` tools, cards, working folder), `mcp/` stdio bridge, `electron/` desktop shell + HTML renderer, `ui/` SPA, `adapters/{catalog,media-host,publisher}`, `agent-skills/` playbooks, `starter-templates/`, `config/` wizard output, `data/` db (gitignored), `docs/ayuda/` help pages, `.claude/skills/` (`ig-*`, MIT).

## Agent (MCP)
- `mcp/server.ts` is a thin stdio bridge: tool list from `core/mcp/tool-specs.ts`, every call goes to `POST /api/mcp/tool` of the running app (found via `runtime.json` in the data folder; started with `--mcp` if closed). No logic or data in the bridge; nothing but the protocol on stdout.
- Playbooks: `agent-skills/*.md` are copied to `skills/` in the person's folder and served by `get_guide` (and as MCP prompts). `seedSkills` updates the ones they did not edit. The content craft in them is adapted from `.claude/skills/ig-*` (MIT; license copied to `agent-skills/`).
- No tool publishes. `create_draft`, `schedule_post`, `unschedule_post`, `fs_delete`, `fs_move`, overwriting files/templates and re-running setup are cards (`ui/pages/Pending.tsx`); only `/api/proposals/:id/accept` acts, re-applying the content rules. Changes to files keep a snapshot (Undo).
- Working folder areas: `config series plantillas skills notas assets out`; `.html`/`.css` writable only in `plantillas/`. Keys are never read or written by tools.
- Templates (`core/template.ts`): manifest + HTML + CSS, filled by the app into one self-contained page (CSP, no scripts, only Google Fonts), screenshot by `electron/render-html.ts`. Set the device metrics only after the page loaded (before it, Electron segfaults). Rendering needs the desktop app.
- Gallery (`server/mcp/gallery.ts`, `ui/pages/Templates.tsx`): previews are real renders cached in `data/previews/` by a hash of the built page. `server/mcp/templates.ts` is the one place that loads, checks and builds a template; `sample` in the manifest is the example text. Style layers: `style.css` < `plantillas/global.css` (`style_save`) < `plantillas/<id>/propio.css`; the person removes either from the gallery. `ui/pages/Brand.tsx` (`PUT /api/brand`) edits colours, font and logo without the wizard: writes only `brand.json` and the brand keys of `answers.json`. `starter-templates/` are optional: offered in the gallery, added or removed only by the person (removed folders go to `data/historial/plantillas-quitadas/`). `ui/components/PostPreview.tsx` is the Instagram mock used in Pendientes and the editor.
- Video is produced outside (the agent's tools) and imported; `core/video.ts` reads duration and size from the MP4.
- The `ai_threads/ai_proposals/ai_changes` tables are reused (a thread = one agent session); `ai_messages/ai_usage` are unused.

- Updates (`server/update.ts`, `scripts/update.ts`, `npm run update`): git installs only. Daily check → banner in the app (the agent does not announce it); `update_app` or the banner button start a separate Node process that waits for the app to close, backs up, fast-forwards, installs, builds and rolls back on failure. `update.lock` keeps the bridge from reopening the app meanwhile. That process imports Node built-ins only.

- `server/shortcut.ts`: source installs get an «Instagram Planner» entry (`~/Applications` on macOS, Start menu on Windows), made when the desktop app starts with the default data folder and by `npm run setup`. Windows untested.

## Rutas, Salir y autoapagado (E1 de la versión instalable)
- `server/paths.ts` es la única fuente de rutas: `APP_DIR` (código y recursos de solo lectura: `ui/dist`, `docs/`, `agent-skills/`, `starter-templates/`) y `HOME_DIR` (datos de la persona: `data/`, `config/`, `.env`). Por defecto son la carpeta del proyecto; `PLANNER_HOME` / `PLANNER_APP_DIR` las mueven (la app de escritorio las apunta a la carpeta de datos del sistema). Las imágenes generadas van a `out/<id>/`.
- `POST /api/ping` (la UI lo manda cada 30 s con la pestaña visible) y `POST /api/quit`. `IDLE_MINUTES` activa el autoapagado por inactividad (sin definir = nunca, que es lo que usan `npm start`). Nunca corta una publicación en curso (`core/idle.ts`).
- Shell de escritorio (E2): `npm run desktop` abre `electron/main.ts`. Corre `server/index.ts` en un `utilityProcess` con `PLANNER_HOME` = carpeta de datos del sistema e `IDLE_MINUTES=60`, muestra la UI en una ventana, deja un ícono en la barra (Abrir / Salir) y usa instancia única. Cerrar la ventana no cierra la app (los posts programados la necesitan); cuando el servidor termina (Salir, inactividad o error) la app termina. Al salir mata el árbol de procesos (`electron/proc.ts`). `--background` arranca sin ventana (lo usará la reanudación de E3). El servidor lee `.env` solo con `process.loadEnvFile`. Log del servidor: `server.log` en la carpeta de datos.
- Reanudación automática (E3, solo app de escritorio): `core/wake.ts` calcula cuándo (1 min antes del próximo post programado, nada si pasó la gracia de 2 h) y arma el LaunchAgent (macOS) o la tarea XML (Windows, con "despertar el equipo"). `server/wake.ts` la registra con `launchctl`/`schtasks`; `syncWake()` corre tras cada pasada del programador y al cerrar. Solo se registra si la publicación está activa e Instagram conectado. La tarea abre la app con `--background` (`PLANNER_BACKGROUND=1`): publica y se cierra sola cuando no queda nada vencido ni en curso; si una ventana la usa (`/api/ping`) pasa a sesión normal. Probado en macOS: launchd dispara en el minuto indicado. Windows sin probar. `PLANNER_LAUNCH` = cómo reabrir la app.
- Reglas del contenido en el editor (E5): la API deja guardar un borrador que rompe las reglas (devuelve `warnings`) pero no deja programarlo (422).
- Empaquetado: `npm run dist` (o `dist:dir`) arma el instalador en `release/` (`electron-builder` no es dependencia: se baja con `npx` en versión fija, así quien instala la app no lo recibe); `asar: false` (los `.ts` corren tal cual), sin firma. `.github/workflows/release.yml` arma mac/Windows con etiquetas `v*` (sin correr todavía). `Instalar.*` necesitan `REPO`.
- Pendiente: firma y notarización, actualizaciones automáticas, ícono propio, probar Windows, catálogos shopify/tiendanube/supabase, analytics.
