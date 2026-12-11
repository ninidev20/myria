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

El repo ya está conectado a Cloudflare con Workers Builds: cada push a `main` construye y publica el sitio en https://myria.ninidev20.dev, sin workflow de GitHub ni tokens en el repo.

- Comando de build: `bun run build`
- Comando de deploy: `bunx cf deploy build`
- Configuración: `cloudflare.config.ts`, para el CLI `cf` de Cloudflare (solo archivos estáticos de `build/`, con `404.html`, y el dominio `myria.ninidev20.dev`).
- Para probar sin subir nada: `bun run build && bunx cf deploy build --dry-run`.

Fusionar a `main` publica, una vez que el repo esté conectado.

## Estructura

```
src/
  app.css              estilos globales y paleta
  app.html             plantilla HTML
  lib/Logo.svelte      ícono de la barra
  lib/LogoAnimado.svelte  logo de la portada, con los pétalos que se abren
  lib/marca/piezas.ts  piezas del logo (generado por herramientas/logos.mjs)
  routes/+page.svelte  la landing
  routes/404/          página de error
static/                favicon, logos, ilustración de portada, imagen para compartir, robots.txt y sitemap.xml
herramientas/          scripts que generan los logos y la imagen para compartir
cloudflare.config.ts   configuración de Cloudflare (CLI cf)
```

## Créditos

- La ilustración de la portada (`static/portada/`) fue generada con IA por Ricardo (NiniDev20). La imagen para compartir (`static/compartir.jpg`) usa esa ilustración con el logo encima.
- El logo (una puerta en arco rodeada de pétalos de colores) fue generado con IA por Ricardo (NiniDev20) y vectorizado a mano. Sus versiones en `static/marca/`, el ícono (`static/favicon.svg`, `static/apple-touch-icon.png`) y las piezas que usa la página salen de `herramientas/logos.mjs`.

## Licencia

[AGPL-3.0-or-later](./LICENSE). Si alojas una versión modificada para otras personas, debes ofrecerles su código fuente.
