# Herramientas de arte

Scripts que generan las imágenes de la landing.

- `logos.mjs`: dibuja el logo de la puerta, vectorizado a mano a partir del logo que Ricardo generó con IA. Escribe `static/marca/` (logo sobre claro, logo sobre oscuro y símbolo), `static/favicon.svg` y `src/lib/marca/piezas.ts`, con cada pétalo, la puerta y su luz como piezas separadas para animarlas. Uso: `node herramientas/logos.mjs`. El `apple-touch-icon.png` (180 px) es el favicon rasterizado sin esquinas redondeadas.
- `iconos.mjs`: los íconos PNG de la app instalable (`static/iconos/`: 192 y 512 px, y uno «maskable» con el dibujo dentro de la zona segura), a partir de `static/favicon.svg`. Usa `@resvg/resvg-js`, que no es dependencia del sitio: instálalo en una carpeta aparte y corre `bun iconos.mjs /ruta/a/myria` desde ahí.
- `compartir.py`: arma la imagen para compartir (1200 × 630) con la ilustración de portada y el logo. Necesita Pillow y la fuente Inter.

La ilustración de portada fue generada con IA por Ricardo (NiniDev20). Está en `static/portada/` en AVIF y WebP a 640, 1024 y 1672 px de ancho.

## Avatar v2

- `avatar-v2.ts`: prepara el avatar modular v2 de Arais (`Myria-Avatar-v2.glb` del paquete) en `static/arte/avatar/`, cuantizado y con gzip, y arma dos recambios de prueba (melena y chaqueta larga). Usa `@gltf-transform`, que no es dependencia del sitio: instrucciones en el archivo.
- `foto-avatar.ts`: dibuja por software una hoja de fotos del avatar (frente, perfil, espalda, marcha, saludo, recambios y tinte) con el mismo código del juego, para revisarlo donde no hay WebGL. Uso: `bun herramientas/foto-avatar.ts salida.png`.
