# Conectar Instagram con Composio

**Qué es:** Composio es el servicio que se conecta a Instagram con tu permiso y publica por vos. Evita crear una app propia en Meta, que es lo más engorroso.

**Para qué lo necesitás:** para que los posts programados salgan de verdad. Sin esto podés armar y programar, pero no se publica.

**Costo:** tiene plan gratuito con un tope de uso; para publicar unos pocos posts por semana alcanza. Revisá los precios vigentes en su sitio.

> Los nombres de los menús pueden cambiar con el tiempo. Si algo no coincide, buscá la opción equivalente.

Antes de empezar: tené lista tu [cuenta de Instagram profesional](#/ayuda/instagram-cuenta).

## Paso a paso
1. Creá una cuenta en https://composio.dev e ingresá al panel.
2. Copiá tu **API key** desde la configuración del proyecto. Es secreta: no la compartas ni la subas a ningún lado.
3. Conectá Instagram: en el panel buscá la integración **Instagram**, elegí conectar una cuenta y autorizá con tu usuario de Instagram (te pide permisos de publicación).
4. Anotá el **user ID** con el que quedó creada la conexión (en Composio se llama user ID o entity ID; si no elegiste otro, suele ser `default`).
5. Conseguí el **ID de la cuenta de Instagram (Business)**: es un número. Una forma: en la sección de herramientas de Composio, ejecutá la acción de Instagram que devuelve los datos del usuario (*Get user info*) y copiá el campo `id`.
6. En esta app: **Configuración > Instagram (Composio)**. Pegá los tres datos y apretá **Guardar** y después **Probar conexión**.

## Dónde se copia cada valor
| En la app | De dónde sale |
|---|---|
| Composio API key | Panel de Composio, paso 2 |
| Composio user ID | Paso 4 |
| ID de la cuenta de Instagram | Paso 5 |

## Después de conectar
La publicación real sigue **apagada**. Primero programá un post de prueba, mirá que todo esté bien y recién ahí prendé el interruptor en Configuración.

## Errores comunes
| Mensaje | Causa probable | Arreglo |
|---|---|---|
| Composio respondió: … unauthorized | API key mal copiada o vencida | Copiarla de nuevo |
| …no connected account | El user ID no coincide con la conexión | Revisar el paso 4 |
| Instagram rechazó el contenido (ERROR) | Archivo con formato o medidas no válidas | Ver [solución de problemas](#/ayuda/solucion-de-problemas) |
