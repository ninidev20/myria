# Herramientas de arte

Scripts que generan las imágenes de la landing. Todo el arte es original y se hace aquí.

- `logos.mjs`: genera las variantes del logo en `static/marca/`. Uso: `node herramientas/logos.mjs static/marca`.
- `exportar.mts`: guarda el mundo de muestra (`src/lib/mundo/mundo.ts`) como JSON. Uso: `node herramientas/exportar.mts mundo.json` (Node 22.18 o más nuevo).
- `render_blender.py`: renderiza ese JSON con Blender (paquete `bpy` de Python) en Cycles, con fondo transparente. Uso: `python herramientas/render_blender.py mundo.json renders 128 hero`.
- `compartir.py`: arma la imagen para compartir (1200 × 630) con el logo y el render. Necesita Pillow y la fuente Inter.

La portada usa `renders/hero.png` convertido a WebP en `static/mundos/` (1300 y 650 px de ancho).
