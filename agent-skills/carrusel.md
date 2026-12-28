# Armar un carrusel
Cuándo: la persona pide un carrusel, o la idea es una lista, pasos, comparación o antes y después.

Si la idea es una sola afirmación, no es un carrusel: ofrecé un post o un reel.

## Estructura (6 a 8 slides; máximo 10)
1. TAPA: gancho de 6 palabras o menos ([ganchos.md](ganchos.md)), grande, con una línea de promesa. Es casi todo el resultado.
2. POR QUÉ IMPORTA: una frase. Funciona como segunda tapa (Instagram puede volver a mostrar el carrusel desde ahí).
3. CONTENIDO: una idea por slide, título de 3 a 7 palabras y hasta 25 palabras debajo. Si necesita un párrafo, son dos slides.
4. RESUMEN: todo en una lista que se entienda sola. Es la que se guarda y se envía.
5. CIERRE: una sola acción (guardar, comentar una palabra o seguir).

Numerá los slides y dejá el usuario en cada uno. Las plantillas ya lo hacen con `{{page}}`, `{{total}}` y `{{handle}}`.

## Pasos
1. Aclará tema y objetivo si falta. Datos del negocio: solo de `catalog_search` o de la persona.
2. Mostrá el texto slide por slide y esperá el visto bueno antes de generar.
3. `template_list`: nombrale a la persona las plantillas que sirven (nombre y una línea cada una), decile que puede verlas en la app, pantalla «Plantillas», y esperá que elija o pida una nueva ([plantillas.md](plantillas.md)). Si no tiene ninguna de ese formato, nombrá las de ejemplo de `get_brand` para que las agregue, u ofrecé diseñar una. Si pide cambiar el look, preguntá primero si es solo en esa plantilla o en todas. Proponé cuál para la tapa, los interiores y el cierre; todas del mismo formato.
4. `template_render` y mirá cada imagen. Corregí desbordes y cortes.
5. Caption con [caption.md](caption.md) (acá el caption trabaja), `lint_copy`, y `create_draft` con los archivos en orden. La persona lo acepta en la app.

Adaptado de instagram-agent-skill (MIT, Jake Schincariol).
