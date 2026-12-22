# Hosting de imágenes y videos (Cloudinary)

**Por qué hace falta:** Instagram no recibe el archivo desde tu computadora: lo **descarga de una dirección pública de internet**. Por eso cada imagen o video que subís acá se guarda en un servicio de hosting y se usa esa dirección.

**Cuándo se usa:** tus imágenes y videos **se guardan en tu computadora** (carpeta `media/`). Armar borradores, el calendario y el agente funcionan sin cuenta de hosting. Recién cuando **programás** un post, la app sube sus archivos al hosting; y cuando el post ya salió, borra esas copias públicas (las tuyas quedan).

**Costo:** Cloudinary tiene un plan gratuito generoso para este uso.

## Paso a paso
1. Creá una cuenta en https://cloudinary.com.
2. En el panel (Dashboard) vas a ver tres datos: **Cloud name**, **API key** y **API secret**. El secret es privado.
3. En esta app: **Configuración > Hosting**. Pegá los tres, **Guardar** y **Probar conexión**.

## Dónde se copia cada valor
| En la app | En Cloudinary |
|---|---|
| Cloud name | Dashboard, arriba |
| API key | Dashboard > Settings > API Keys |
| API secret | Misma pantalla (mostrar secret) |

## Tené en cuenta
- Los archivos quedan guardados en tu cuenta de Cloudinary y cuentan para su cuota gratuita.
- Las imágenes del feed se convierten a JPEG y se ajustan a las proporciones que acepta Instagram antes de subirse.
- Videos: hasta 60 MB desde la app.

## Errores comunes
| Mensaje | Arreglo |
|---|---|
| Cloudinary rechazó las credenciales | Copiar de nuevo API key y secret, sin espacios |
| No existe ese cloud name | Revisar el cloud name en el Dashboard |
