// SPDX-License-Identifier: AGPL-3.0-or-later
// Mudanza del subdominio a ninidev20.dev (pedido de Ricardo, 2026-12-17).
//
// El subdominio y ninidev20.dev son orígenes distintos: cada uno tiene su propio localStorage e
// IndexedDB, así que lo guardado en uno no aparece solo en el otro. Este archivo hace las dos
// puntas de la mudanza y no borra nada en ninguna de ellas:
//
// - En el subdominio (`enviar`): si no hay nada guardado, manda directo a la misma página en
//   ninidev20.dev, con su consulta y su fragmento. Si hay algo, muestra un aviso que ofrece
//   pasarlo de una vez, exportarlo a mano o seguir aquí por ahora.
// - En ninidev20.dev, dentro de un iframe (`recibir`, página mudanza.html): recibe lo guardado y
//   solo agrega lo que no existe; lo que ya está allá se queda como está.
//
// El subdominio y ninidev20.dev son el mismo sitio, así que el iframe usa el almacenamiento normal
// de ninidev20.dev (los navegadores solo separan el de iframes de otros sitios).
//
// Lo usa src/app.html (un script en línea lo carga solo en el subdominio) y static/mudanza.html.

/**
 * @typedef {{ nombre: string, version: number, tablas: string[] }} BaseEsperada
 * @typedef {{ id: string, editado?: number, modificado?: number, [campo: string]: unknown }} Fila
 * @typedef {{ nombre: string, tablas: { nombre: string, filas: Fila[] }[] }} Base
 * @typedef {{ v?: number, local: Record<string, string>, bases: Base[] }} Paquete
 * @typedef {{
 *   app: string, subdominio: string, destino: string, base: string, color: string,
 *   local: string[], bases: BaseEsperada[], exportarEn: string, describir: (paquete: Paquete) => string
 * }} Config
 */

/** @type {Config} */
export const CONFIG = {
	app: 'Myria',
	subdominio: 'myria.ninidev20.dev',
	destino: 'https://ninidev20.dev',
	base: '/myria',
	color: '#f2b84b',
	// Ajustes, apodo y variantes de juegos (localStorage) y Mis mundos (IndexedDB, src/lib/mundos/almacen.ts).
	local: ['myria.'],
	bases: [{ nombre: 'myria', version: 2, tablas: ['mundos', 'bloques'] }],
	// Mis mundos tiene el botón Exportar de cada mundo (.myria).
	exportarEn: '/mundos',
	describir(paquete) {
		const n = paquete.bases[0].tablas[0].filas.length;
		if (n === 0) return 'tus ajustes guardados';
		return n === 1 ? '1 mundo guardado' : `${n} mundos guardados`;
	}
};

const QUEDARME = 'ninidev20.mudanza.quedarme';
const HECHA = 'ninidev20.mudanza.hecha';
const ESPERA_LISTO = 10_000;
const ESPERA_HECHO = 60_000;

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
 * Solo las claves de esta app.
 * @param {string[]} claves
 */
export function clavesPropias(claves, config = CONFIG) {
	return claves.filter((c) => config.local.some((prefijo) => c.startsWith(prefijo)));
}

/**
 * Cuántas cosas trae el paquete (claves de localStorage y filas de IndexedDB).
 * @param {Paquete} paquete
 */
export function contar(paquete) {
	let n = Object.keys(paquete.local).length;
	for (const base of paquete.bases) for (const tabla of base.tablas) n += tabla.filas.length;
	return n;
}

/**
 * Huella corta de lo guardado: si cambia después de mudarse, el aviso vuelve a salir.
 * @param {Paquete} paquete
 */
export function huella(paquete) {
	const partes = Object.entries(paquete.local)
		.map(([k, v]) => `${k}:${v.length}`)
		.sort();
	for (const base of paquete.bases)
		for (const tabla of base.tablas)
			for (const fila of tabla.filas)
				partes.push(`${base.nombre}/${tabla.nombre}/${fila.id}:${fila.editado ?? fila.modificado ?? ''}`);
	partes.sort();
	let h = 5381;
	for (const c of partes.join('|')) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
	return `${partes.length}-${(h >>> 0).toString(36)}`;
}

/**
 * Copia a `almacen` (un Storage) las claves que no existan; devuelve cuántas copió y omitió.
 * @param {Record<string, unknown>} local
 * @param {Pick<Storage, 'getItem' | 'setItem'>} almacen
 */
export function importarLocal(local, almacen, config = CONFIG) {
	let copiados = 0;
	let omitidos = 0;
	for (const clave of clavesPropias(Object.keys(local), config)) {
		if (typeof local[clave] !== 'string') continue;
		if (almacen.getItem(clave) !== null) omitidos++;
		else {
			almacen.setItem(clave, /** @type {string} */ (local[clave]));
			copiados++;
		}
	}
	return { copiados, omitidos };
}

/**
 * Deja solo las bases, tablas y filas que esta app conoce (nunca confía en lo que llega).
 * @param {unknown} bases
 * @returns {Base[]}
 */
export function filtrarBases(bases, config = CONFIG) {
	/** @type {any[]} */
	const lista = Array.isArray(bases) ? bases : [];
	return config.bases.map((esperada) => {
		const llegada = lista.find((b) => b && b.nombre === esperada.nombre);
		return {
			nombre: esperada.nombre,
			tablas: esperada.tablas.map((nombre) => {
				const tabla = llegada && Array.isArray(llegada.tablas) ? llegada.tablas.find((/** @type {any} */ t) => t && t.nombre === nombre) : undefined;
				/** @type {any[]} */
				const filas = tabla && Array.isArray(tabla.filas) ? tabla.filas : [];
				return { nombre, filas: filas.filter((f) => f && typeof f === 'object' && typeof f.id === 'string') };
			})
		};
	});
}

// ——— IndexedDB ———

/**
 * Abre la base con la versión de la app, creando las tablas que falten (como hace la app).
 * @param {BaseEsperada} esperada
 * @returns {Promise<IDBDatabase>}
 */
function abrir(esperada) {
	return new Promise((listo, falla) => {
		const pedido = indexedDB.open(esperada.nombre, esperada.version);
		pedido.onupgradeneeded = () => {
			const db = pedido.result;
			for (const tabla of esperada.tablas)
				if (!db.objectStoreNames.contains(tabla)) db.createObjectStore(tabla, { keyPath: 'id' });
		};
		pedido.onsuccess = () => listo(pedido.result);
		pedido.onerror = (e) => {
			// Una versión más nueva de la app ya subió la base: se abre tal como está.
			if (pedido.error && pedido.error.name === 'VersionError') {
				e.preventDefault();
				const otra = indexedDB.open(esperada.nombre);
				otra.onsuccess = () => listo(otra.result);
				otra.onerror = () => falla(otra.error);
			} else falla(pedido.error);
		};
	});
}

/** @param {string} nombre */
async function existeBase(nombre) {
	if (typeof indexedDB.databases !== 'function') return true;
	const lista = await indexedDB.databases();
	return lista.some((b) => b.name === nombre);
}

/** @returns {Promise<Base[]>} */
export async function leerBases(config = CONFIG) {
	/** @type {Base[]} */
	const bases = [];
	for (const esperada of config.bases) {
		if (!(await existeBase(esperada.nombre))) {
			bases.push({ nombre: esperada.nombre, tablas: esperada.tablas.map((nombre) => ({ nombre, filas: [] })) });
			continue;
		}
		const db = await abrir(esperada);
		/** @type {Base['tablas']} */
		const tablas = [];
		for (const nombre of esperada.tablas) {
			if (!db.objectStoreNames.contains(nombre)) {
				tablas.push({ nombre, filas: [] });
				continue;
			}
			/** @type {Fila[]} */
			const filas = await new Promise((listo, falla) => {
				const pedido = db.transaction(nombre, 'readonly').objectStore(nombre).getAll();
				pedido.onsuccess = () => listo(pedido.result);
				pedido.onerror = () => falla(pedido.error);
			});
			tablas.push({ nombre, filas });
		}
		db.close();
		bases.push({ nombre: esperada.nombre, tablas });
	}
	return bases;
}

/**
 * Agrega las filas que no existan (por id); las que ya están se cuentan como omitidas.
 * @param {unknown} bases
 */
export async function escribirBases(bases, config = CONFIG) {
	let copiados = 0;
	let omitidos = 0;
	for (const base of filtrarBases(bases, config)) {
		if (!base.tablas.some((t) => t.filas.length)) continue;
		const esperada = /** @type {BaseEsperada} */ (config.bases.find((b) => b.nombre === base.nombre));
		const db = await abrir(esperada);
		await /** @type {Promise<void>} */ (
			new Promise((listo, falla) => {
			const tx = db.transaction(esperada.tablas, 'readwrite');
			for (const tabla of base.tablas)
				for (const fila of tabla.filas) {
					const pedido = tx.objectStore(tabla.nombre).add(fila);
					pedido.onsuccess = () => copiados++;
					pedido.onerror = (e) => {
						// Ya existe: se deja la que está, sin abortar las demás.
						e.preventDefault();
						e.stopPropagation();
						omitidos++;
					};
				}
			tx.oncomplete = () => listo();
			tx.onerror = () => falla(tx.error);
			tx.onabort = () => falla(tx.error);
			})
		);
		db.close();
	}
	return { copiados, omitidos };
}

// ——— Punta del subdominio ———

/**
 * @param {Config} config
 * @returns {Promise<Paquete>}
 */
async function juntar(config) {
	/** @type {Record<string, string>} */
	const local = {};
	for (const clave of clavesPropias(Object.keys(localStorage), config)) local[clave] = localStorage.getItem(clave) ?? '';
	return { v: 1, local, bases: await leerBases(config) };
}

function irAlDestino() {
	location.replace(destinoDe(location.href));
}

function mostrarPagina() {
	delete document.documentElement.dataset.mudanza;
}

/** Arranca en el subdominio: redirige, o muestra el aviso si hay algo guardado sin mudar. */
export async function enviar(config = CONFIG) {
	if (location.hostname !== config.subdominio) return mostrarPagina();
	// Sin conexión (por ejemplo, la app instalada abierta offline) se queda aquí: allá no cargaría.
	if (navigator.onLine === false) return mostrarPagina();
	try {
		if (sessionStorage.getItem(QUEDARME)) return mostrarPagina();
	} catch {
		// Sin sessionStorage (modo muy privado): se sigue con la mudanza.
	}
	let paquete;
	try {
		paquete = await juntar(config);
	} catch {
		// Si no se puede leer lo guardado, mejor no redirigir a ciegas: se avisa igual.
		return aviso(config, null);
	}
	if (contar(paquete) === 0 || localStorage.getItem(HECHA) === huella(paquete)) return irAlDestino();
	aviso(config, paquete);
}

/**
 * @param {Config} config
 * @param {Paquete} paquete
 * @returns {Promise<{ copiados: number, omitidos: number }>}
 */
function pasar(config, paquete) {
	return new Promise((listo, falla) => {
		const marco = document.createElement('iframe');
		marco.hidden = true;
		marco.title = 'Mudanza';
		marco.src = `${config.destino}${config.base}/mudanza.html`;
		let reloj = setTimeout(() => terminar(new Error('La dirección nueva no respondió.')), ESPERA_LISTO);
		/**
		 * @param {Error | null} error
		 * @param {any} [resultado]
		 */
		function terminar(error, resultado) {
			clearTimeout(reloj);
			removeEventListener('message', alRecibir);
			marco.remove();
			if (error) falla(error);
			else listo(resultado);
		}
		/** @param {MessageEvent} e */
		function alRecibir(e) {
			if (e.origin !== config.destino || e.source !== marco.contentWindow || !e.data) return;
			if (e.data.tipo === 'mudanza:listo') {
				clearTimeout(reloj);
				reloj = setTimeout(() => terminar(new Error('La dirección nueva no terminó de guardar.')), ESPERA_HECHO);
				marco.contentWindow?.postMessage({ tipo: 'mudanza:paquete', paquete }, config.destino);
			} else if (e.data.tipo === 'mudanza:hecho') terminar(null, e.data);
			else if (e.data.tipo === 'mudanza:error') terminar(new Error(e.data.mensaje || 'No se pudo guardar allá.'));
		}
		addEventListener('message', alRecibir);
		document.body.append(marco);
	});
}

/**
 * @param {Config} config
 * @param {Paquete | null} paquete
 */
function aviso(config, paquete) {
	const destino = destinoDe(location.href);
	const raiz = document.createElement('div');
	raiz.id = 'mudanza';
	const sombra = raiz.attachShadow({ mode: 'open' });
	sombra.innerHTML = `
<style>
	:host { all: initial; position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center;
		padding: 16px; background: #0b0a14ee; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
		color: #f1eef9; visibility: visible; }
	section { box-sizing: border-box; width: min(100%, 440px); background: #1a1727; border: 1px solid #332d4d;
		border-radius: 16px; padding: 22px 20px; display: grid; gap: 14px; }
	h1 { margin: 0; font-size: 1.25rem; line-height: 1.3; }
	p { margin: 0; line-height: 1.5; color: #c9c3dc; }
	strong { color: #f1eef9; }
	.botones { display: grid; gap: 10px; }
	button, a { box-sizing: border-box; font: inherit; font-weight: 600; border-radius: 10px; padding: 12px 14px;
		text-align: center; cursor: pointer; text-decoration: none; min-height: 44px; }
	.principal { background: ${config.color}; color: #0b0a14; border: 0; }
	.secundario { background: transparent; color: #f1eef9; border: 1px solid #4a4268; }
	.enlace { background: none; border: 0; color: #c9c3dc; text-decoration: underline; font-weight: 400; }
	button:disabled { opacity: .6; cursor: progress; }
	:focus-visible { outline: 2px solid ${config.color}; outline-offset: 2px; }
	[role=status]:empty { display: none; }
</style>
<section role="dialog" aria-modal="true" aria-labelledby="titulo">
	<h1 id="titulo"></h1>
	<p id="texto"></p>
	<p role="status" id="estado"></p>
	<div class="botones">
		<button class="principal" id="pasar"></button>
		<button class="secundario" id="exportar">Exportar a mano aquí</button>
		<button class="enlace" id="quedarme">Seguir aquí por ahora</button>
	</div>
</section>`;
	const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (sombra.getElementById(id));
	const lugar = `ninidev20.dev${config.base}`;
	$('titulo').textContent = `${config.app} ahora vive en ${lugar}`;
	$('texto').innerHTML = paquete
		? `En este navegador tienes <strong></strong> en la dirección vieja. Pásalo a la nueva antes de seguir. Aquí no se borra nada.`
		: `No pude revisar lo que tienes guardado en esta dirección. Si tienes algo, expórtalo a mano antes de seguir. Aquí no se borra nada.`;
	const fuerte = $('texto').querySelector('strong');
	if (paquete && fuerte) fuerte.textContent = config.describir(paquete);
	$('pasar').textContent = paquete ? `Pasar a ${lugar} y seguir` : `Ir a ${lugar}`;

	const quedarme = (/** @type {string} */ camino = '') => {
		try {
			sessionStorage.setItem(QUEDARME, '1');
		} catch {
			// Sin sessionStorage el aviso vuelve a salir al recargar; no pasa nada más.
		}
		if (camino) location.assign(camino);
		else {
			raiz.remove();
			mostrarPagina();
		}
	};
	$('quedarme').onclick = () => quedarme();
	$('exportar').onclick = () => quedarme(config.exportarEn);
	$('pasar').onclick = async () => {
		if (!paquete) return location.assign(destino);
		for (const b of sombra.querySelectorAll('button')) b.disabled = true;
		$('estado').textContent = 'Pasando lo guardado…';
		try {
			const r = await pasar(config, paquete);
			localStorage.setItem(HECHA, huella(paquete));
			if (r.omitidos > 0) {
				$('estado').textContent = `Listo. ${r.omitidos === 1 ? 'Una cosa ya existía' : `${r.omitidos} cosas ya existían`} en ${lugar} y la dejé como estaba; la versión de aquí sigue guardada aquí.`;
				$('pasar').textContent = `Seguir a ${lugar}`;
				$('pasar').onclick = () => location.replace(destino);
				for (const b of sombra.querySelectorAll('button')) b.disabled = false;
				$('pasar').focus();
			} else {
				$('estado').textContent = 'Listo, ya está allá.';
				location.replace(destino);
			}
		} catch (error) {
			$('estado').textContent = `No se pudo pasar solo (${error instanceof Error ? error.message : error}). Exporta a mano y ábrelo en ${lugar}.`;
			for (const b of sombra.querySelectorAll('button')) b.disabled = false;
			$('exportar').focus();
		}
	};
	document.documentElement.append(raiz);
	$('pasar').focus();
}

// ——— Punta de ninidev20.dev (mudanza.html, dentro del iframe) ———

/** Arranca en mudanza.html: solo habla con el subdominio de esta app y con su ventana madre. */
export function recibir(config = CONFIG) {
	if (window.parent === window) {
		location.replace(`${config.base}/`);
		return;
	}
	const origen = `https://${config.subdominio}`;
	addEventListener('message', async (e) => {
		if (e.origin !== origen || e.source !== window.parent || !e.data || e.data.tipo !== 'mudanza:paquete') return;
		try {
			const paquete = e.data.paquete || {};
			const local = importarLocal(paquete.local || {}, localStorage, config);
			const bases = await escribirBases(paquete.bases, config);
			window.parent.postMessage(
				{ tipo: 'mudanza:hecho', copiados: local.copiados + bases.copiados, omitidos: local.omitidos + bases.omitidos },
				origen
			);
		} catch (error) {
			window.parent.postMessage({ tipo: 'mudanza:error', mensaje: error instanceof Error ? error.message : String(error) }, origen);
		}
	});
	window.parent.postMessage({ tipo: 'mudanza:listo' }, origen);
}
