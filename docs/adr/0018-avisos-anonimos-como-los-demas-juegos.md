# El contador cuenta avisos anónimos del navegador, como en los demás juegos

Reemplaza la [ADR 0005](0005-contador-solo-servicio-oficial.md), que contaba solo a quien estuviera conectado al servicio oficial. Decidido por Ricardo el 2026-12-28 («Cuéntala también»). Ese mismo día dejó Myria como próximamente, así que empieza a contar cuando Myria vuelva.

El 2026-12-28 Ricardo pidió saber cuánta gente juega cada juego de NiniDev20 y mostrarlo en público. En Myria casi todo se juega a solas o directo entre dos navegadores, así que contar conexiones daría casi cero. El navegador manda a `ninidev20.dev/latido` un aviso cada cinco minutos mientras se juega: que es Myria, si es el primero del día y cuántas partidas empezaron.

## Qué se conserva de la 0005

- No se guarda la dirección IP ni nada que identifique a la persona, y no se dice a qué mundo o partida entró.
- Cada quien lo apaga en `ninidev20.dev/privacidad`, y respeta al navegador que pide que no lo sigan.
- Nunca afecta al juego: se carga cuando ya se está jugando y, si falla, no pasa nada.

## Qué cambia

- Quien juega a solas o entre amigos también manda avisos. Sin internet no sale ninguno.
- La 0005 pedía una revisión legal antes de este paso, y no se ha hecho: Ricardo decidió contar sin esperarla.
