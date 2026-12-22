# Videos animados (reels e historias con movimiento)
Cuándo: hay que producir el archivo de video. El guion de un reel se escribe antes con [reel.md](reel.md).

La app no genera video: lo producís vos con las herramientas que tengas y ella lo guarda, lo programa y lo publica.

## Formato
- MP4 (H.264, audio AAC si hay), 1080x1920, 30 fps, máximo 60 MB.
- Reel: 3 a 90 s. Historia: 3 a 60 s.
- Texto lejos de los bordes. Reel: libres 250 px arriba, 480 abajo y 230 a la derecha. Historia: 250 arriba y 340 abajo.

## Con qué
- Si podés ejecutar código: Remotion o ffmpeg, en una carpeta aparte del planner. Remotion es gratis hasta 3 empleados.
- Si tenés una herramienta de generación de video conectada, usala.
- Si no tenés ninguna: escribí el guion y el texto en pantalla, y pedile a la persona el video grabado.
- Usá los colores y la tipografía de `config/brand.json`. Las mismas reglas de contenido valen para lo que se ve y se oye.

## Entregar
1. `import_media` con la ruta absoluta del archivo.
2. `create_draft` con `kind: "reel"` (o `story`) y la ruta `assets/...` que devolvió.
