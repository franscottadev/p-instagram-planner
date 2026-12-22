# La carpeta de trabajo

Es donde [tu agente](#/ayuda/conectar-tu-agente) lee y escribe. Está dentro de tu carpeta de datos y podés abrirla y editarla a mano también.

| Carpeta | Qué hay |
|---|---|
| `config/` | Voz, descripción del negocio y reglas. `voice.md` y `business.md` se pueden editar; `planner.config.json`, `answers.json` y `brand.json` son de solo lectura para el agente |
| `series/` | Tus [series y recetas](#/ayuda/series-y-recetas) |
| `plantillas/` | Tus [plantillas](#/ayuda/plantillas) de posts |
| `skills/` | Los «paso a paso» que sigue el agente (plan, carrusel, caption…). Podés ajustarlos; no se pisan al actualizar |
| `notas/` | Planes, ideas y decisiones |
| `assets/` | Fotos y videos importados |
| `out/` | Imágenes generadas (`out/<nombre>/slide-1.jpg`) |

## Seguridad
- Escribe archivos de texto (`.md`, `.json`, `.txt`, `.csv`; `.html` y `.css` solo en `plantillas/`) e importa imágenes y videos a `assets/`.
- Nunca toca `.env` (tus claves) ni la base de datos.
- Cada cambio guarda una copia: usá **Deshacer** en la pantalla Pendientes.
- Borrar y mover piden tu confirmación.

Las imágenes de tus posts (las que subís en el editor o aceptás en Pendientes) se guardan aparte, en la carpeta `media/` de tu carpeta de datos.

**Copia de seguridad:** copiá la carpeta de datos entera cuando quieras.
