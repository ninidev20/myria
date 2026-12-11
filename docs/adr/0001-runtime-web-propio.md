# Runtime web propio con piezas open source, sin Luanti como base

Myria corre su propio runtime en TypeScript para el navegador, armado con piezas open source permisivas, en vez de montarse sobre Luanti. Luanti es la base libre más madura, pero su cliente web en WASM es experimental, no guarda y depende de un proxy de terceros; Myria tiene que vivir en el navegador desde el primer día. Decidido por Ricardo el 2026-12-11.

## Consecuencias

- El motor solo acepta dependencias con licencias MIT, BSD, Apache o MPL, para no chocar con la AGPL de Myria ni con la excepción de licencia para mods.
