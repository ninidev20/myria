# El contador de jugadores cuenta solo conexiones al servicio oficial

**Reemplazada por la [ADR 0018](0018-avisos-anonimos-como-los-demas-juegos.md) el 2026-12-28.**

Al inicio, el contador de jugadores cuenta solo a quienes están conectados al servicio oficial. Es exacto, cuesta casi nada y los jugadores en modo offline, en partidas P2P o en servidores comunitarios no mandan ningún aviso, lo que baja el riesgo legal por la IP. Decidido por Ricardo el 2026-12-11.

## Consecuencias

- El número se queda corto: no cuenta P2P ni servidores comunitarios. El texto público tiene que decirlo.
- Se puede pasar más adelante a avisos de clientes con muestreo (error cercano al 3%), después de una revisión legal.
- Sigue en pie que cada jugador puede apagar el contador y que nunca afecta al juego.
