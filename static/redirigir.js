// SPDX-License-Identifier: AGPL-3.0-or-later
// El subdominio manda a ninidev20.dev, que es la dirección oficial (pedido de Ricardo, 2026-12-17).
//
// Va directo, sin aviso: la misma página con su consulta y su fragmento. No toca nada de lo
// guardado en el subdominio. Sin conexión no redirige, para que la app instalada siga abriendo.
//
// Lo carga un script en línea de src/app.html, solo en el subdominio.

/** @typedef {{ subdominio: string, destino: string, base: string }} Config */

/** @type {Config} */
export const CONFIG = {
	subdominio: 'myria.ninidev20.dev',
	destino: 'https://ninidev20.dev',
	base: '/myria'
};

/**
 * La misma página en ninidev20.dev: /jugar?x=1#y → https://ninidev20.dev/myria/jugar?x=1#y.
 * @param {string} url
 */
export function destinoDe(url, config = CONFIG) {
	const u = new URL(url);
	let camino = u.pathname;
	if (camino === config.base || camino.startsWith(`${config.base}/`)) camino = camino.slice(config.base.length);
	if (!camino.startsWith('/')) camino = `/${camino}`;
	return `${config.destino}${config.base}${camino}${u.search}${u.hash}`;
}

/**
 * Adónde mandar desde esta página, o null si se queda.
 * @param {{ href: string, hostname: string }} lugar
 * @param {boolean} enLinea
 */
export function adonde(lugar, enLinea, config = CONFIG) {
	if (lugar.hostname !== config.subdominio || !enLinea) return null;
	return destinoDe(lugar.href, config);
}

/** Arranca en el subdominio: redirige, o muestra la página si se queda. */
export function enviar(config = CONFIG) {
	const destino = adonde(location, navigator.onLine !== false, config);
	if (destino) location.replace(destino);
	else delete document.documentElement.dataset.redirigir;
}
