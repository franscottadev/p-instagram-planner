# Catálogo desde un archivo CSV o JSON

Sirve para que los textos usen nombres, links y fotos **reales** de tus productos o servicios.

## CSV
Una fila por producto, con encabezados en la primera fila. Columnas recomendadas:

| Columna | Qué es |
|---|---|
| `slug` | Identificador corto sin espacios (ej. `pan-masa-madre`) |
| `name` | Nombre |
| `description` | Descripción |
| `url` | Link para comprar o ver más |
| `image` | Link público a una foto |
| `price` | Opcional. Solo se usa si en las reglas permitiste mostrar precios |

Guardá el archivo como CSV UTF-8 y poné su ruta en el asistente.

## JSON
Una lista de objetos con las mismas claves.
