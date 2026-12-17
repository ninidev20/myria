# Myria también vive en ninidev20.dev/myria, con el mismo repo y el mismo Worker

Ricardo quiere que ninidev20.dev sea la casa de todos los proyectos, con rutas como ninidev20.dev/myria, /eidos o /aevora, sin mover cada proyecto de su repo ni de su Worker (2026-12-16). Myria es el primero.

## Cómo

- `bun run build` construye dos veces en una sola carpeta `build/`: la raíz, para myria.ninidev20.dev, y una copia con `paths.base = '/myria'` en `build/myria/`. El Worker `myria` publica las dos.
- En la zona ninidev20.dev, una ruta del Worker `myria` para `ninidev20.dev/myria` y `ninidev20.dev/myria/*`. Una ruta gana a un dominio propio en el mismo host, así que el Worker del sitio de NiniDev20 sigue sirviendo todo lo demás sin cambios.
- Todo enlace interno y todo archivo de `static/` pasa por `src/lib/rutas.ts` (`pagina()` y `archivo()`). El prerender falla si una página enlaza algo fuera de la base, y `pruebas/rutas-base.ts` revisa que cada enlace de las dos copias exista.
- El manifiesto de la app usa rutas relativas y no tiene `id`: su identidad es `start_url`, que en el subdominio sigue siendo la de siempre y bajo /myria es /myria/.
- El service worker tiene como alcance su carpeta (`/myria/` en ninidev20.dev) y solo crea y borra cachés con su prefijo (`myria@/myria/-`), nunca las de otras apps del dominio. En el subdominio sigue usando `myria-`.
- La señalización acepta también el origen https://ninidev20.dev.

## Mundos guardados

ninidev20.dev y myria.ninidev20.dev son orígenes distintos: cada uno tiene su propio IndexedDB. Un mundo pasa de uno a otro exportándolo (.myria) en el subdominio e importándolo en ninidev20.dev/myria, con sus bloques, su plantilla y el progreso de «Despierta el Umbral». Por eso el subdominio sigue funcionando: es donde están las partidas de hoy. Cualquier redirección del subdominio tiene que dejar Mis mundos ahí para exportar.

## Patrón para los demás proyectos

1. El proyecto construye una copia con su base (`/eidos`, `/aevora`…) además de la suya, o solo esa si no tiene subdominio.
2. Todos sus enlaces y archivos pasan por la base; nada escrito a mano con «/».
3. Su Worker recibe la ruta `ninidev20.dev/<nombre>` y `ninidev20.dev/<nombre>/*` en `triggers` de `cloudflare.config.ts` (`{ type: 'fetch', pattern, zone: 'ninidev20.dev' }`), así Workers Builds la crea al desplegar.
4. Si tiene service worker: alcance en su carpeta y cachés con prefijo propio.
5. Si guarda datos en el navegador y ya tenía subdominio: exportar/importar y subdominio vivo hasta que la gente se mude.
