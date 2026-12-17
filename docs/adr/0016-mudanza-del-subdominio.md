# El subdominio manda directo a ninidev20.dev/myria

Ricardo pidió que myria.ninidev20.dev redirija a ninidev20.dev/myria (2026-12-17). La dirección oficial es la de ninidev20.dev, así que la redirección va directa, sin aviso.

## Cómo

- `src/app.html` trae un script en línea que solo actúa en myria.ninidev20.dev: oculta la página y carga `static/redirigir.js`, que manda a la misma página en ninidev20.dev/myria con su consulta y su fragmento (`partida?j=…` sigue sirviendo).
- No toca nada de lo guardado en el subdominio. Son orígenes distintos (ver 0015): lo guardado ahí no aparece solo en ninidev20.dev/myria.
- Sin conexión no redirige: la app instalada sigue abriendo offline.

## Historia

La primera versión (PR #46) mostraba un aviso para pasar lo guardado por un iframe antes de redirigir. Ricardo lo quitó el mismo día (PR #47): nadie usa el subdominio y la oficial es ninidev20.dev.

El mismo archivo (con su configuración) lo usan Eidos, Kinetra y el sitio de ESSIA.
