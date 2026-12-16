// Service worker de Myria: permite instalarla como app y abrirla sin conexión.
// Solo guarda en caché los archivos del propio sitio; Mis mundos sigue en IndexedDB y este archivo no lo toca.
// Su alcance es la carpeta donde vive: «/» en myria.ninidev20.dev y «/myria/» en ninidev20.dev, donde
// conviven otras apps; solo crea y borra cachés con su prefijo (ver lib/pwa/caches.ts).
import { assets, immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';
import { cachesViejas, prefijoDeCache } from '../lib/pwa/caches';

const sw = self as unknown as ServiceWorkerGlobalScope;
const ALCANCE = new URL(sw.registration.scope).pathname;
const PREFIJO = prefijoDeCache(ALCANCE);
const CACHE = `${PREFIJO}${version}`;

// Las rutas del manifiesto son relativas a la base del sitio; las pasamos a rutas absolutas.
const ruta = (relativa: string) => new URL(relativa, sw.registration.scope).pathname;
const build = immutable.map((f) => ruta(f.path));
const files = assets.map((f) => ruta(f.path));
const paginas = prerendered.map((f) => ruta(f.path));

// Lo que se guarda al instalar: el código, las páginas y los archivos pequeños de marca.
// Las imágenes grandes (portada, arte de mundos) se guardan la primera vez que se ven.
const ligeros = files.filter((f) => !/^(portada|arte)\//.test(f.slice(ALCANCE.length)) && !f.endsWith('.jpg'));
const PRECARGA = [...build, ...ligeros, ...paginas];
const FIJOS = new Set([...build, ...files]);

const FIJOS_DE_CODIGO = new Set(build);

sw.addEventListener('install', (evento) => {
	evento.waitUntil(
		caches
			.open(CACHE)
			// Al instalar no se baja el código (`build`): cada juego y la isla se guardan la primera vez
			// que se abren (ver `desdeCache`), así la portada no descarga los juegos antes de tiempo y lo
			// ya abierto sigue sirviendo sin conexión.
			.then((cache) => cache.addAll(PRECARGA.filter((f) => !FIJOS_DE_CODIGO.has(f))))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (evento) => {
	evento.waitUntil(
		caches
			.keys()
			.then((nombres) => Promise.all(cachesViejas(nombres, CACHE, PREFIJO).map((n) => caches.delete(n))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (evento) => {
	const { request } = evento;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== sw.location.origin || !url.pathname.startsWith(ALCANCE)) return;

	// Archivos con versión o estáticos: primero la caché, y si falta, la red (y se guarda).
	if (FIJOS.has(url.pathname)) {
		evento.respondWith(desdeCache(request));
		return;
	}

	// Páginas: primero la red, para ver siempre lo último; sin conexión, la copia guardada.
	if (request.mode === 'navigate') {
		evento.respondWith(paginaConRespaldo(request, url));
	}
});

async function desdeCache(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	const guardada = await cache.match(request);
	if (guardada) return guardada;
	const respuesta = await fetch(request);
	if (respuesta.ok) cache.put(request, respuesta.clone());
	return respuesta;
}

async function paginaConRespaldo(request: Request, url: URL): Promise<Response> {
	const cache = await caches.open(CACHE);
	try {
		const respuesta = await fetch(request);
		if (respuesta.ok) cache.put(request, respuesta.clone());
		return respuesta;
	} catch {
		const sinBarra = url.pathname.replace(/\/$/, '') || '/';
		return (
			(await cache.match(request, { ignoreSearch: true })) ??
			(await cache.match(sinBarra)) ??
			(await cache.match(ALCANCE)) ??
			(await cache.match(ALCANCE.replace(/\/$/, '') || '/')) ??
			Response.error()
		);
	}
}
