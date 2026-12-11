# Señalización P2P propia en Cloudflare

Para que dos navegadores se encuentren por WebRTC hace falta un punto de encuentro. Myria usa un servicio propio y pequeño en Cloudflare que solo intercambia los datos de conexión y no ve la partida: una vez conectados, el juego va directo entre navegadores. Así no dependemos de servidores públicos de terceros que pueden cambiar o desaparecer, y el costo queda bajo nuestro control. Decidido por Ricardo el 2026-12-11.

## Opciones consideradas

- Relés públicos de terceros (por ejemplo los que trae Trystero por defecto): gratis, pero fuera de nuestro control y sin garantía de que sigan.

## Consecuencias

- Hay que mantener y vigilar ese servicio; si cae, nadie puede abrir partidas P2P nuevas, aunque las abiertas siguen.
- Las redes que bloquean la conexión directa necesitarán un relé TURN; queda por decidir cuál.
