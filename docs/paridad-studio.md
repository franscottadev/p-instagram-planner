# Paridad Studio ↔ planner

> **Desactualizado:** el chat interno se reemplazó por un servidor MCP (el agente es el de la persona) y los diseños/Remotion por plantillas HTML. Ver `CLAUDE.md`.

Qué hace el Studio con el agente de Claude Code y qué quedó en el asistente del planner. Estado al 2026-12-17.
Leyenda: ✅ hecho · 🟡 parcial · ⏳ etapa aparte (reels) · ❌ no se replica (con motivo).

## Skills
| Studio | Estado | En el planner |
|---|---|---|
| `studio-plan` / `ig-plan` | ✅ | `agent-skills/plan.md` + `get_agenda`, `list_posts`, `set_planned_date`. La cadencia sale de la configuración del usuario |
| `studio-carousel` | ✅ | `carrusel.md` + `render_carousel` (cover/item/text/cta) + `view_image` (si el modelo ve imágenes) + `create_draft` |
| `studio-post` | ✅ | `post.md` |
| `studio-story`, `ig-story` | ✅ | `historia.md` + `render_story` |
| `studio-novedad` | 🟡 | Se arma con `catalog_search` + carrusel/historia; falta el filtro «novedad» (depende del adaptador de catálogo) y slides de imagen propia con logos de terceros |
| `studio-padelpedia` | 🟡 | Reemplazado por **series y recetas** (`series.md`, carpeta `series/`) con fuente de datos del usuario; el contenido de la tienda no se incluye |
| `ig-caption` | ✅ | `caption.md` + `lint_copy` (`core/copy-check.ts`) |
| `ig-human` (detect/humanize) | ✅ | Port a TS: `cleanCopy`, `slopHits`, `copyReport` (invisibles, rayas largas, frases de relleno) |
| `ig-repurpose` | 🟡 | El agente puede hacerlo con archivos de `notas/`; sin playbook propio todavía |
| `studio-reel`, `ig-reel` (hookscore, beats), launch/installments reels | ⏳ | Etapa B7 aparte |
| Captura web fluida con voz en off (`capture`, `walk`) | ⏳/❌ | Depende de Chrome por CDP y voz sintetizada; se evalúa aparte |
| `ig-viral`, `ig-audit`, `ig-comment`, `ig-reply`, `ig-dm`, `ig-profile` | ❌ | Exigen una persona en el navegador o automatizar Instagram |

## Herramientas
| Studio | Estado | En el planner |
|---|---|---|
| `catalog` | ✅ | `catalog_search` sobre los adaptadores de catálogo |
| `week` | ✅ | `get_agenda` |
| `sales list/get/date/note/schedule/unschedule` | ✅ | `list_posts`, `set_planned_date`, `schedule_post`/`unschedule_post` (tarjetas) |
| `push` | ✅ | `create_draft` (tarjeta; sube las imágenes al aceptar) |
| Looks de la tienda (court/color) | ✅ distinto | Reemplazados por **diseños propios**: cada persona define el suyo con el asistente (`design_save`, `disenos/*.json`) y lo reutiliza con `design` en el spec |
| `slides`/`story` | 🟡 | Tipos cover/item/text/cta. No están `facts`, `brand`, `lesson`, `image` ni los fondos court/color (identidad de la tienda) |
| Python (`caption.py`, `detect.py`…) | ✅ | Portado a TS: el instalable no depende de Python |
| `highlights`, `ffmpeg` | ⏳ | Con reels |

## Memoria, reglas y guardrails
| Studio | Estado | En el planner |
|---|---|---|
| `.instagram/voice.md`, `plan.md` | ✅ | `config/voice.md`, `config/business.md` en la carpeta de trabajo |
| Decisiones aprobadas | ✅ | `notas/decisiones.md`, solo con permiso |
| Sin precios/descuentos/stock | ✅ | `lintCopy` (render, borrador y programación) |
| ≤5 hashtags, sin links, 2200 caracteres | ✅ | `copyReport` bloquea |
| Borrador por defecto, nunca publicar | ✅ | Ninguna herramienta publica; programar y borrar son tarjetas con clic; tests lo verifican |
| Aprobaciones de las skills | ✅ | Tarjetas de propuesta |

## Capacidades de Claude Code que no se replican
| Capacidad | Motivo |
|---|---|
| Terminal libre, instalar paquetes, `git` | Decisión de producto: archivos + acciones de la app |
| Editar código y plantillas de render | Solo la carpeta de datos del usuario |
| Subagentes, hooks, modo plan | No hacen falta en una app guiada |
| Buscar en la web | Pendiente: herramienta opcional con confirmación |

## Proveedores
Cada persona usa su IA: Anthropic, OpenAI, Gemini, OpenRouter o un modelo local. Dos adaptadores (`anthropic`, `openai-compat`).
