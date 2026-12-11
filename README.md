# Myria

**Infinitos mundos. Infinitas posibilidades.**

Myria es una plataforma open source de [NiniDev20](https://ninidev20.dev) para crear y jugar mundos en el navegador: sin registro, funcionando offline, con amigos de navegador a navegador (P2P) y con mods abiertos que corren aislados.

> Estado: en definición. Todavía no hay juego que probar; este repositorio arranca con la página de presentación (landing).

## La landing

Sitio estático hecho con SvelteKit (Svelte 5 + TypeScript), CSS nativo y sin dependencias de interfaz. Se prerenderiza a HTML en `build/` y lo sirve Cloudflare Workers como archivos estáticos.

- Sin cookies, sin rastreadores y sin fuentes externas: usa las fuentes del sistema.
- Respeta `prefers-reduced-motion` (las islas dejan de flotar).
- La escena de la portada es SVG isométrico generado en código (`src/lib/iso.ts`), sin imágenes.

### Desarrollo

Requiere Bun 1.4 o más nuevo (y Node 22 o más nuevo, que usan Vite y Wrangler). El gestor de paquetes es Bun.

```bash
bun install
bun run dev      # servidor local
bun run check    # tipos y Svelte
bun run build    # genera build/
bun run preview  # sirve build/ en local
```

### Publicación (Cloudflare Workers Builds)

Se publica conectando este repo en Cloudflare con Workers Builds, sin workflow de GitHub ni tokens en el repo:

- Comando de build: `bun run build`
- Comando de deploy: `bunx wrangler deploy`
- Configuración: `wrangler.jsonc` (solo archivos estáticos de `build/`, con `404.html`).

Fusionar a `main` publica, una vez que el repo esté conectado.

## Estructura

```
src/
  app.css              estilos globales y paleta
  app.html             plantilla HTML
  lib/Logo.svelte      logo de la barra
  lib/mundo/           mundo de muestra, portada (imagen fija) y escena 3D en vivo con three.js
  routes/+page.svelte  la landing
  routes/logo/         página temporal con las variantes de logo para elegir
  routes/404/          página de error
static/                favicon, logos, renders, imagen para compartir, robots.txt y sitemap.xml
herramientas/          scripts que generan logos, renders e imagen para compartir
wrangler.jsonc         configuración de Cloudflare Workers
```

## Licencia

[AGPL-3.0-or-later](./LICENSE). Si alojas una versión modificada para otras personas, debes ofrecerles su código fuente.
