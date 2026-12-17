# El subdominio manda a ninidev20.dev/myria y ofrece pasar lo guardado

Ricardo pidió que myria.ninidev20.dev redirija a ninidev20.dev/myria (2026-12-17). Son orígenes distintos (ver 0015): los mundos, ajustes y variantes guardados en el subdominio no aparecen solos en la dirección nueva.

## Cómo

- `src/app.html` trae un script en línea que solo actúa en myria.ninidev20.dev: oculta la página y carga `static/mudanza.js`.
- Si no hay nada guardado de Myria en ese navegador, va directo a la misma página en ninidev20.dev/myria, con su consulta y su fragmento (`partida?j=…` sigue sirviendo).
- Si hay algo, muestra un aviso con tres salidas: **pasarlo y seguir**, **exportar a mano aquí** (abre Mis mundos sin redirigir durante esa pestaña) o **seguir aquí por ahora**.
- «Pasar» abre en un iframe oculto `ninidev20.dev/myria/mudanza.html`, que recibe lo guardado por `postMessage` (solo desde el origen del subdominio) y agrega lo que no existe allá: claves `myria.*` de localStorage y filas de las tablas `mundos` y `bloques`. Lo que ya existe allá no se pisa. En el subdominio no se borra nada.
- El subdominio y ninidev20.dev son el mismo sitio, así que el iframe usa el almacenamiento normal de ninidev20.dev: los navegadores solo separan el de iframes de otros sitios.
- Hecha la mudanza, el subdominio guarda una huella de lo que pasó y la próxima vez redirige directo. Si lo guardado cambia, el aviso vuelve a salir.
- Sin conexión no redirige: la app instalada sigue abriendo offline.

El mismo archivo (con su configuración) lo usan Eidos, Kinetra y el sitio de ESSIA.
