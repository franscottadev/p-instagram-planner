# Instagram Planner

Planificador de Instagram que corre en tu computadora: calendario, borradores, programación y creación de contenido (carruseles, reels, historias) para tu negocio. Un asistente de preguntas lo deja configurado a tu medida.

## Para empezar (sin terminal)
1. Hacé doble clic en `Instalar.command` (Mac) o `Instalar.bat` (Windows): baja el instalador y lo abre.
2. Instalá y abrí **Instagram Planner** como cualquier otra aplicación.
3. El asistente te hace unas preguntas sobre tu negocio y listo. Guía completa: `docs/ayuda/instalar-y-abrir.md`.

> Un post sale a su hora solo si la computadora está prendida. Si cerraste la app, se abre sola en segundo plano para publicarlo.

## Para desarrollar o armar los instaladores
```
npm run desktop     # la app de escritorio desde el código (Electron)
npm run dist        # instalador para tu sistema, en release/ (baja el Chrome de Remotion e incluye todo)
```
Los instaladores de Mac y Windows los arma `.github/workflows/release.yml` al subir una etiqueta `v*`. Antes de repartir `Instalar.*`, poné en el archivo el repositorio donde se publican (`REPO`).

## Asistente de IA
Un chat dentro de la app que planifica, escribe y arma publicaciones con **tu propia IA** (Anthropic, OpenAI, Gemini, OpenRouter o un modelo local). Trabaja sobre una carpeta de tu computadora, propone y espera tu clic: nunca publica solo. Ver la guía «Usar el asistente» dentro de la app.

## Con terminal y tu agente (sin la app de escritorio)
```
npm install
npm run doctor     # revisa que todo esté listo
npm run init       # asistente por terminal (o la skill /planner-init)
npm run posts -- list   # ver y manejar posts desde la terminal
npm start          # http://127.0.0.1:4358
```

## Ayuda
Guías paso a paso de cada servicio externo en `docs/ayuda/` (también dentro de la app, sección Ayuda).

## Licencias
- Skills `ig-*`: MIT, de github.com/Jakeschincariol/instagram-agent-skill (ver `.claude/skills/LICENSE-instagram-agent-skill`).
- Remotion (render de imágenes y videos) es gratis hasta 3 empleados; por encima se necesita licencia comercial.

Estado: v0 en construcción (ver `CLAUDE.md`).
# p-instagram-planner
