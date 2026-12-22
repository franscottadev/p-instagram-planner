# Instagram Planner

Una aplicación para organizar el Instagram de tu negocio desde tu computadora: ideas, diseños, textos, calendario y publicación. La manejás conversando con tu asistente de IA.

## Instalarlo

No hace falta saber programar. Lo instala tu asistente por vos.

**Necesitás** un asistente que pueda instalar programas en tu computadora, como Claude Code o Codex.

**Copiá este mensaje y pegáselo:**

```
Instalá Instagram Planner desde https://github.com/franscottadev/p-instagram-planner siguiendo el archivo AGENTS.md. No sé programar: explicame cada paso en palabras simples y avisame cuando tenga que hacer algo yo.
```

Cuando termine:

1. Cerrá tu asistente y volvé a abrirlo.
2. Abrí Instagram Planner (si no sabés cómo, pedíselo).
3. Contestá las preguntas sobre tu negocio: nombre, qué vendés, cómo querés sonar.

Si algo falla, copiale el error a tu asistente.

## Usarlo

Hablale como a una persona y nombrá el planner, así usa tu marca y tus reglas:

- «Planificá la semana en el planner.»
- «Armá un carrusel en el planner con 5 consejos para mis clientes.»
- «Escribime en el planner el guion de un reel sobre cómo trabajamos.»
- «Hacé en el planner una historia avisando el horario de hoy.»

**Vos tenés la última palabra.** Lo que el asistente propone guardar o programar aparece en la pantalla **Pendientes**. Ahí lo aceptás o lo rechazás.

## Publicar en Instagram

Podés crear y ordenar publicaciones sin conectar nada. Para que salgan solas necesitás:

- Una cuenta de Instagram profesional (de empresa o de creador).
- Conectar dos servicios, Composio y Cloudinary, desde **Configuración**. La app te guía paso a paso. Las claves las cargás vos en la app: no se las pases al asistente.
- Prender la publicación en **Configuración** (viene apagada).

Un post programado sale solo si la computadora está prendida a esa hora.

## Ayuda

Dentro de la app, en la sección **Ayuda**, o en [`docs/ayuda/`](docs/ayuda/).

---

## Para quien desarrolla

```
npm install
npm run setup      # compila la interfaz y conecta el MCP en los agentes que encuentre
npm run desktop    # abre la app
npm test && npm run typecheck
npm run dist       # instalador para tu sistema, en release/
```

Detalles en [`CLAUDE.md`](CLAUDE.md). Los instaladores de Mac y Windows los arma `.github/workflows/release.yml` al subir una etiqueta `v*`; todavía no hay ninguno publicado.

## Licencias

Las guías de contenido (`agent-skills/` y `.claude/skills/ig-*`) incluyen material adaptado de [instagram-agent-skill](https://github.com/Jakeschincariol/instagram-agent-skill), licencia MIT.
