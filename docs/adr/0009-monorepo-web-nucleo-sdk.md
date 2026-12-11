# Un solo repo con web, núcleo y SDK, cada uno con su licencia

El juego vive en `ninidev20/myria` junto a la landing, separado en tres partes: la web (landing y juego), el núcleo del motor y el SDK para escribir mods. La web y el núcleo van con AGPL-3.0-or-later; el SDK se publica como paquete NPM con MPL-2.0, siguiendo la regla de NiniDev20 de AGPL para apps y MPL para paquetes, para que los creadores de mods no queden atados a la AGPL. Decidido por Ricardo el 2026-12-11.

## Opciones consideradas

- Todo dentro de la app de la landing: mezcla licencias y no deja publicar el SDK aparte.
- Un repo aparte para el juego: separa cosas que cambian juntas.
