// Reemplaza al service worker de Myria mientras está en pausa: borra las copias guardadas del juego
// (solo las suyas, ver src/lib/pwa/caches.ts) y se quita. Los mundos viven en IndexedDB y no se tocan.
// Sin esto, quien ya había jugado seguiría abriendo el juego viejo sin conexión.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => {
	const alcance = new URL(self.registration.scope).pathname;
	const prefijo = alcance === '/' ? 'myria-' : `myria@${alcance}-`;
	evento.waitUntil(
		caches
			.keys()
			.then((nombres) => Promise.all(nombres.filter((n) => n.startsWith(prefijo)).map((n) => caches.delete(n))))
			.then(() => self.registration.unregister())
	);
});
