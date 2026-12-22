# Solución de problemas

| Qué ves | Causa | Qué hacer |
|---|---|---|
| El post no salió y sigue «Programado» | Publicación apagada, app cerrada o Instagram sin conectar | Revisá el aviso de arriba y Configuración |
| «La app estaba cerrada a la hora programada…» | Pasaron más de 2 horas desde la hora elegida | Volvé a programarlo con una hora futura |
| «Instagram rechazó el contenido (ERROR)» | Imagen o video no válido para ese formato | Revisá medidas y formato; reels MP4 de 3 a 90 s |
| «Un carrusel necesita entre 2 y 10 archivos» | Faltan o sobran archivos | Ajustá la cantidad |
| «Para programar o publicar hay que conectar el hosting de imágenes…» | No hay Cloudinary conectado (los borradores no lo necesitan) | Seguí la guía [hosting-media](#/ayuda/hosting-media) |
| Composio responde unauthorized | API key incorrecta o vencida | [Composio](#/ayuda/composio), paso 2 |
| El puerto 4358 está ocupado | Hay otra copia abierta | Cerrala o cambiá `PORT` en `.env` |
| El agente no ve las herramientas | No está configurado o no se reinició | [Conectar tu agente](#/ayuda/conectar-tu-agente) |
| «La app no arrancó» (en el agente) | No se pudo abrir sola | Abrila a mano y volvé a pedirlo |
| El agente cambió un archivo que no querías | — | En **Pendientes**, apretá **Deshacer** al lado del cambio |
| La página no carga | La app no está corriendo | Abrí `start.command` / `start.bat` |

## Probar todo sin publicar
Dejá la publicación **apagada**, programá un post y mirá que aparezca en el calendario. Prendé la publicación recién cuando todo lo demás esté bien. Para la primera prueba real, usá una historia o un post simple.

## Cuando nada funciona
Corré `npm run doctor` en la terminal: revisa tu instalación y dice cómo arreglar cada cosa.
