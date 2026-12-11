# LAN sin internet llega en la fase 1, con QR o texto

Dos equipos en la misma red con internet ya se conectan directo desde la fase 0: la señalización solo los presenta y el juego va por la red local. Sin internet no hay quién los presente, así que en la fase 1 se añade que se presenten pasándose un QR o un texto de un equipo al otro. La fase 0 no crece por esto. Decidido por Ricardo el 2026-12-11.

## Opciones consideradas

- QR ya en la fase 0: se juega sin internet desde el inicio, pero la fase 0 crece.
- Servidor local al que se entra por IP: el navegador solo no puede ser servidor, así que pide instalar un programa aparte. Queda para más adelante.

## Consecuencias

- En la fase 0, jugar con un amigo necesita internet aunque estén en la misma red.
- Que WebRTC conecte en una LAN sin internet es una suposición por cómo funciona; hay que probarlo en la fase 1.
