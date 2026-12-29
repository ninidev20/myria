# Myria

**Infinitos mundos. Infinitas posibilidades.**

Myria es una plataforma open source de [NiniDev20](https://ninidev20.dev) para crear y jugar mundos en el navegador: sin registro, funcionando offline, con amigos de navegador a navegador (P2P) y con mods abiertos que corren aislados.

> Estado: fase 0. Ya hay una primera isla jugable, **Isla Umbral**: desde Mis mundos abres un mundo, caminas en primera persona y pones o quitas bloques, y todo se guarda en tu navegador. El resto de la app (Explorar, Mods, Galería) sigue siendo vista previa con ejemplos.

## En pausa (2026-12-28)

Ricardo dejó Myria como «Próximamente». Mientras `EN_PAUSA` sea `true` en `herramientas/construir.ts`, `bun run build` publica la página de `pausa/` en todas las direcciones del juego. El código, las ramas y los mundos guardados en cada navegador siguen igual.

- **Volver a abrirla:** `EN_PAUSA = false` y fusionar a `main`. Cuando responda en vivo, cambiar su estado en la web (`src/lib/juegos.ts` de `ninidev20.dev`).
- **Trabajar en el juego mientras tanto:** `bun run dev`, o `MYRIA_JUEGO=1 bun run build` para construirlo. Las pruebas de GitHub ya lo hacen así.

## Isla Umbral (primer paseo jugable)

- `/aventura?mundo=<id>` abre una aventura de Mis mundos: un pueblo con comerciante, un solar que se compra con cristales, el guardián del claro y un puente que reparar. Las reglas viven en `paquetes/nucleo/src/aventura/` y el plan en `docs/specs/mundo-principal.md`.
- `/jugar?mundo=<id>` abre una isla para construir de Mis mundos. Empieza como Isla Umbral (una isla de unos 28 × 24 bloques con tres alturas, un camino con escalones que no obliga a saltar, un arco al fondo, un árbol curvo y una cascada).
- Escritorio: WASD o flechas para caminar, clic para capturar el ratón y mirar, Espacio para saltar, 1–6 para el material, clic izquierdo quita y clic derecho pone. Esc suelta el ratón y abre la pausa.
- Táctil: palanca a la izquierda para caminar, arrastrar sobre la vista para mirar, y botones de saltar, quitar y poner (todos de 44 px o más, sin taparse a 320, 360 y 390 px, en vertical y horizontal).
- Los bloques se guardan solos en IndexedDB, junto al mundo, y viajan en el archivo `.myria` al exportar.
- Las reglas (mundo de bloques, colisiones, caer y volver al inicio, poner y quitar, guardado) viven en el núcleo sin pantalla `paquetes/nucleo`, probado con `bun test`. El dibujo solo lee su estado.
- El dibujo usa **three.js de forma provisional**, aislado en `src/lib/juego/escena.ts`: la comparación three.js / Babylon.js del ticket #6 todavía no se hizo y puede cambiarlo sin tocar el núcleo. El motor se descarga solo al abrir un mundo.

## La landing

Sitio estático hecho con SvelteKit (Svelte 5 + TypeScript), CSS nativo y sin dependencias de interfaz. Se prerenderiza a HTML en `build/` y lo sirve Cloudflare Workers como archivos estáticos.

- Sin cookies, sin rastreadores y sin fuentes externas: usa las fuentes del sistema.
- Respeta `prefers-reduced-motion` (las islas dejan de flotar).
- La portada usa la ilustración de `static/portada/` (AVIF y WebP) y, en «Conceptos de mundos», el arte de tres mundos de ejemplo.
- Se puede instalar como app (PWA): `static/manifest.webmanifest` y el service worker de `src/service-worker/` guardan el sitio para abrirlo sin conexión. El service worker solo guarda archivos del propio sitio; Mis mundos sigue en IndexedDB y no pasa por él.

### Desarrollo

Requiere Bun 1.4 o más nuevo (y Node 22 o más nuevo, que usan Vite y Wrangler). El gestor de paquetes es Bun.

```bash
bun install
bun run dev      # servidor local
bun run check    # tipos y Svelte
bun run build    # genera build/
bun run preview  # sirve build/ en local
bun test         # pruebas del núcleo y de la app
```

Pruebas en un navegador de verdad (sirven `build/` y buscan Chromium solas; `CHROMIUM=/ruta` para elegirlo):

```bash
bun run build && bun run probar       # juega la isla, una partida de dos y la aventura (escritorio y 390/360/320 px); capturas e informe en capturas/probador/
GPU=1 bun run probar                  # con la tarjeta del equipo: solo así los FPS sirven de medida
bun run prueba:navegador              # Isla Umbral a fondo
```

La última revisa la pausa, poner y quitar, que lo construido siga al reabrir y los controles táctiles a 320/360/390 px; deja capturas en `capturas/`.

### Publicación (Cloudflare Workers Builds)

El repo ya está conectado a Cloudflare con Workers Builds: cada push a `main` construye y publica el sitio en https://myria.ninidev20.dev, sin workflow de GitHub ni tokens en el repo.

- Comando de build: `bun run build`
- Comando de deploy: `bunx cf deploy build`
- Configuración: `cloudflare.config.ts`, para el CLI `cf` de Cloudflare (solo archivos estáticos de `build/`, con `404.html`, y el dominio `myria.ninidev20.dev`).
- Para probar sin subir nada: `bun run build && bunx cf deploy build --dry-run`.

Fusionar a `main` publica, una vez que el repo esté conectado.

### También en ninidev20.dev/myria (ADR 0015)

`bun run build` construye dos copias en `build/`: la raíz (myria.ninidev20.dev) y `build/myria/` con base `/myria`, que sirve el mismo Worker en ninidev20.dev/myria mediante una ruta de la zona ninidev20.dev. Los enlaces y archivos de `static/` pasan por `src/lib/rutas.ts`; `bun run prueba:rutas` (después del build) revisa que cada enlace de las dos copias exista. Los mundos no se comparten entre los dos dominios: se mudan exportando en el subdominio e importando en ninidev20.dev/myria, así que el subdominio sigue vivo.

### Señalización (partidas por enlace entre redes)

`senal/` es un Worker aparte (ADR 0012): tiene código de servidor, así que no puede ir con los estáticos del sitio. Un Durable Object por link de invitación pasa las ofertas de WebRTC entre el anfitrión y cada invitado; no ve la partida ni guarda nada.

- Proyecto propio en Workers Builds, con la carpeta raíz `senal`: comando de build `bun install`, comando de deploy `bunx cf deploy`.
- Dominio: `senal.myria.ninidev20.dev` (lo crea Cloudflare al desplegar).
- Pruebas: `cd senal && bun test`. Local: `bunx vite dev --port 8799` y, en el navegador, `localStorage.setItem('myria.senal', 'http://localhost:8799')`.
- Sin relé (TURN): entre algunas redes estrictas no conecta, y la pantalla lo dice. En el mismo equipo (dos pestañas) no hace falta la señalización.

## Estructura

```
src/
  app.css              estilos globales y paleta
  app.html             plantilla HTML
  lib/Logo.svelte      ícono de la barra
  lib/LogoAnimado.svelte  logo de la portada, con los pétalos que se abren
  lib/marca/piezas.ts  piezas del logo (generado por herramientas/logos.mjs)
  service-worker/      caché para instalar y abrir sin conexión
  routes/+page.svelte  la landing
  routes/(app)/        la app en vista previa: Explorar, Mods, Mis mundos y Galería
  lib/partida/         partidas por enlace: conexiones (mismo equipo o WebRTC) y sesiones
paquetes/nucleo/src/partidas/  mesa, ronda y protocolo de una partida, sin red ni pantalla
senal/                 Worker de señalización (Cloudflare, aparte del sitio)
  routes/aventura/     jugar una aventura (la pantalla está en lib/aventura/)
  routes/jugar/        jugar un mundo (Isla Umbral): HUD y controles
  lib/juego/           dibujo 3D (three.js, provisional), mallas por sector y controles
  lib/mundos/          Mis mundos: formato .myria y guardado en IndexedDB
  routes/404/          página de error
paquetes/nucleo/       núcleo sin pantalla (@myria/nucleo): bloques, terreno, física, puntería, partida y formato de bloques
paquetes/nucleo/src/aventura/  reglas del mundo principal para varios jugadores (docs/specs/mundo-principal.md)
pruebas/               pruebas en navegador: el probador, Isla Umbral y el servidor que usan
static/                favicon, logos, ilustración de portada, imagen para compartir, robots.txt y sitemap.xml
herramientas/          scripts que generan los logos y la imagen para compartir
cloudflare.config.ts   configuración de Cloudflare (CLI cf)
```

## Créditos

- La ilustración de la portada (`static/portada/`) fue generada con IA por Ricardo (NiniDev20). La imagen para compartir (`static/compartir.jpg`) usa esa ilustración con el logo encima.
- Las ilustraciones de los mundos de ejemplo (`static/arte/mundos/`) son arte conceptual generado con IA, que Ricardo (NiniDev20) aportó con la propuesta de portada. No son capturas de Myria: se muestran como «Conceptos de mundos» o con la etiqueta «Ejemplo».
- El logo (una puerta en arco rodeada de pétalos de colores) fue generado con IA por Ricardo (NiniDev20) y vectorizado a mano. Sus versiones en `static/marca/`, el ícono (`static/favicon.svg`, `static/apple-touch-icon.png`, `static/iconos/`) y las piezas que usa la página salen de `herramientas/logos.mjs`.

- Isla Umbral (diseño de la isla, materiales, dirección de arte y referencia de la interfaz) sale del paquete de diseño que Arais preparó para Ricardo (NiniDev20). El juego no usa sus imágenes: la isla se dibuja en 3D a partir de esa referencia.

## Licencia

[AGPL-3.0-or-later](./LICENSE). Si alojas una versión modificada para otras personas, debes ofrecerles su código fuente.
