# Crear una serie o receta
Cuándo: la persona quiere un contenido recurrente (consejos semanales, mitos y verdades, novedades, "sabías que").

1. Preguntá de a una cosa: tema, formato (carrusel, post o historia), frecuencia, de dónde salen los datos (catálogo, un archivo suyo, ideas que ella aporte).
2. Guardá en `series/<nombre>.json`: `{ "nombre", "formato", "frecuencia", "tono", "estructura": [ {"template":"portada","idea":"..."}, ... ], "fuente", "hashtags": [], "ideas": [] }`. Usá plantillas que existan (`template_list`); si no hay ninguna, resolvé eso primero ([plantillas.md](plantillas.md)).
3. Para producir un episodio: leé la serie, elegí una idea no usada, generá el contenido con el playbook del formato, y anotá la idea usada en `series/<nombre>.json` (fs_edit).
4. Mostrá siempre lo que vas a guardar antes de guardarlo si la persona está cambiando una serie existente.
