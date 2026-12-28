# Plantillas: crear y ajustar el look de los posts

Las plantillas son HTML + CSS que se guardan y se reutilizan. El diseño se decide con la persona.

## Elegir
Antes de generar, nombrá las plantillas que sirven (nombre y una línea cada una). Si la persona no sabe cómo son: en la app, pantalla «Plantillas», se ven todas con su marca. Esperá que elija.

Las de ejemplo son opcionales: `get_brand` lista las que no agregó. Las agrega la persona en «Plantillas»; vos no podés usarlas hasta entonces.

## ¿Solo esta o todas?
Ante cualquier cambio de look (fondo, tipografía, colores, márgenes), **preguntá antes de tocar**: «¿Lo cambio solo en esta plantilla o en todas, para que los posts mantengan el mismo estilo?». Si ya lo dijo, no preguntes de nuevo.

- **Todas** → `style_save` (`plantillas/global.css`). Leé el actual con `fs_read` y agregale el cambio. Colores y tipografía: redefiní las variables en `:root`.
- **Solo esta** → `plantillas/<id>/propio.css` con `fs_write` o `fs_edit`. Gana sobre el global.
- Si el cambio es global y alguna tiene estilo propio, preguntá si esa también cambia.

Mirá las muestras: un fondo nuevo puede dejar texto sin contraste en alguna.

## Pasos
1. Mirá lo que hay (`template_list`) y los colores, tipografía y logo (`config/brand.json`).
2. Preguntá una cosa a la vez: qué tipo de post, qué estilo, si hay fotos propias (traelas con `import_media`), referencias.
3. Proponé el diseño en palabras y guardalo con `template_save` (con `sample`: textos de ejemplo realistas para la muestra). Mirá la muestra que devuelve.
4. Ajustá hasta que la persona diga que le gusta. Para acomodar el diseño usá `fs_edit` sobre `style.css` y volvé a renderizar.
5. Para un post real usá `template_render`; un carrusel puede mezclar plantillas del mismo formato (tapa, interiores, cierre).

## Criterio
- Se lee en un celular: títulos de 70 px o más, texto de 36 px o más, márgenes de 80 px o más.
- Una idea por slide. Contraste alto. Usá las variables de marca en vez de colores fijos.
- Poné `maxLength` y `maxItems` para que ningún texto rompa el diseño.
- En historias dejá libres 250 px arriba y 340 px abajo.
- Si `template_render` avisa que algo se sale o queda cortado, corregilo antes de mostrarlo.
