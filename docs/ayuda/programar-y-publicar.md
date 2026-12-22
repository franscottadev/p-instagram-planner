# Cómo funciona la programación

El planificador corre **en tu computadora**. Mientras la ventana de la app esté abierta (y la compu prendida y con internet), cada minuto revisa si hay un post cuya hora llegó y lo publica.

## Reglas simples
1. Todo post empieza como **borrador**.
2. Para programar, elegí fecha y hora. El post queda en «Próximos».
3. La **publicación real** debe estar prendida (Configuración). Si está apagada, nada sale.
4. Si abrís la app **tarde**: un post vencido por menos de 2 horas sale enseguida. Si pasó más tiempo, **no se publica solo**: queda marcado con error («La app estaba cerrada…») para que decidas si reprogramarlo.

## Qué pasa si la compu está apagada
Nada se publica en ese momento. Al volver a abrir la app se aplica la regla 4. Para publicar con la compu apagada hace falta dejar la app en un equipo que esté siempre prendido.

## Dejarla abierta cómoda
- **Mac:** abrí `start.command`; podés minimizar la ventana de la terminal.
- **Windows:** abrí `start.bat` y minimizá la ventana.
- Evitá que la compu se suspenda a la hora de publicar (Configuración de energía).

## Estados de un post
| Estado | Significa |
|---|---|
| draft | Borrador, no sale |
| scheduled | Programado, sale a su hora |
| publishing | Instagram lo está procesando (típico en reels) |
| published | Ya está en Instagram |
| failed | Falló; el motivo se ve en el post |
