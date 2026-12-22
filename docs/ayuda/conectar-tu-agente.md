# Conectar tu agente

La app no trae una IA. Creás y planificás desde **tu agente** (Claude Code, Claude Desktop, Codex u otro que use MCP), y la app le presta las herramientas: tu marca, tus reglas, plantillas, calendario y catálogo.

## Claude Code, Claude Desktop y Codex
Desde la carpeta del proyecto:

```
npm run setup
```

Detecta los que tengas instalados y los configura (guarda una copia del archivo que modifica). Después cerrá y abrí tu agente.

## A mano
En la app: **Configuración > Conectar tu agente**. Ahí copiás el comando para Claude Code o la configuración en JSON para otros clientes.

## Creá un proyecto para tu Instagram (recomendado)
Así no tenés que nombrar el planner en cada pedido. Copiá este texto:

```
Todo lo que te pida sobre Instagram (posts, carruseles, reels, historias, textos o calendario) hacelo con Instagram Planner. Empezá llamando get_brand y, antes de crear una pieza, pedí su guía con get_guide.
```

- **Claude, Chat o Cowork:** creá un proyecto nuevo y pegá el texto en sus instrucciones.
- **Claude, Code:** pedile «creá una carpeta Mi Instagram con un archivo CLAUDE.md que tenga este texto» y después abrí esa carpeta.
- **ChatGPT / Codex:** lo mismo, con un archivo AGENTS.md.

Trabajá siempre dentro de ese proyecto. Fuera de él, nombrá el planner en el pedido.

## Cómo se usa
Pedile cosas como:
- «Planificá mi semana de Instagram.»
- «Armá un carrusel sobre … con una plantilla nueva.»
- «Hacé un reel con este video.»

Si la app está cerrada, se abre sola en segundo plano cuando el agente la necesita.

## Qué puede y qué no
- Crea plantillas, imágenes y archivos en tu [carpeta de trabajo](#/ayuda/carpeta-de-trabajo); cada cambio se puede deshacer.
- Guardar un borrador, programar, borrar o reemplazar algo tuyo queda en **Pendientes** hasta que lo aceptes.
- No tiene ninguna herramienta para publicar ni para leer tus claves.
- Un agente con acceso a la terminal de tu computadora tiene, por fuera de estas herramientas, el mismo acceso que vos. Usá agentes en los que confíes.

## ChatGPT en la web
No funciona: solo acepta servidores publicados en internet y esta app corre únicamente en tu computadora.
