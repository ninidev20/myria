// Pruebas de static/mudanza.js: la mudanza del subdominio a ninidev20.dev sin borrar ni pisar nada.
/// <reference types="bun" />
import { describe, test } from 'bun:test';
import assert from 'node:assert/strict';
import { indexedDBFalso } from '../../pruebas/indexeddb-falso.js';
import {
	CONFIG,
	clavesPropias,
	contar,
	destinoDe,
	escribirBases,
	filtrarBases,
	huella,
	importarLocal,
	leerBases
} from '../../static/mudanza.js';

const SUB = `https://${CONFIG.subdominio}`;

function almacenFalso(inicial: Record<string, string> = {}) {
	const m = new Map(Object.entries(inicial));
	return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

function usar(idb: unknown) {
	globalThis.indexedDB = idb as IDBFactory;
}

/** Un origen con una fila por tabla de la app. */
async function origenConDatos(prefijo: string) {
	const idb = indexedDBFalso();
	usar(idb);
	for (const base of CONFIG.bases) {
		const filas = base.tablas.map((nombre) => ({ nombre, filas: [{ id: `${prefijo}-1`, editado: 1, datos: new Uint8Array([1, 2, 3]) }] }));
		await escribirBases([{ nombre: base.nombre, tablas: filas }]);
	}
	return idb;
}

describe('mudanza a ninidev20.dev', () => {
	test('la misma página, con su consulta y su fragmento, bajo la ruta nueva', () => {
		assert.equal(destinoDe(`${SUB}/`), `https://ninidev20.dev${CONFIG.base}/`);
		assert.equal(destinoDe(`${SUB}/partida?j=abc&v=2#sala=x`), `https://ninidev20.dev${CONFIG.base}/partida?j=abc&v=2#sala=x`);
		// La copia con base que también sirve el subdominio no duplica la ruta.
		assert.equal(destinoDe(`${SUB}${CONFIG.base}/algo`), `https://ninidev20.dev${CONFIG.base}/algo`);
		assert.equal(destinoDe(`${SUB}${CONFIG.base}`), `https://ninidev20.dev${CONFIG.base}/`);
	});

	test('solo toma las claves de esta app', () => {
		const propias = CONFIG.local.map((p) => `${p}x`);
		assert.deepEqual(clavesPropias(['otra-app', ...propias, 'ninidev20.mudanza.hecha']), propias);
	});

	test('las claves que ya existen allá no se pisan', () => {
		if (!CONFIG.local.length) return;
		const [p] = CONFIG.local;
		const destino = almacenFalso({ [`${p}a`]: 'de allá' });
		const r = importarLocal({ [`${p}a`]: 'de aquí', [`${p}b`]: 'nueva', ajena: 'no' }, destino);
		assert.deepEqual(r, { copiados: 1, omitidos: 1 });
		assert.equal(destino.getItem(`${p}a`), 'de allá');
		assert.equal(destino.getItem(`${p}b`), 'nueva');
		assert.equal(destino.getItem('ajena'), null);
	});

	test('descarta bases, tablas y filas que la app no conoce', () => {
		const filtradas = filtrarBases([{ nombre: 'intrusa', tablas: [] }, ...CONFIG.bases.map((b) => ({ nombre: b.nombre, tablas: [{ nombre: 'rara', filas: [{ id: 'x' }] }, { nombre: b.tablas[0], filas: [{ id: 1 }, null, { id: 'bien' }] }] }))]);
		assert.equal(filtradas.length, CONFIG.bases.length);
		for (const base of filtradas) {
			assert.deepEqual(base.tablas.map((t) => t.nombre), CONFIG.bases.find((b) => b.nombre === base.nombre)?.tablas);
			assert.deepEqual(base.tablas[0].filas, [{ id: 'bien' }]);
		}
	});

	test('pasa lo guardado sin pisar lo que ya existe allá ni borrar nada aquí', async () => {
		if (!CONFIG.bases.length) return;
		const aqui = await origenConDatos('aqui');
		const paquete = { local: {}, bases: await leerBases() };
		assert.equal(contar(paquete), CONFIG.bases.reduce((n, b) => n + b.tablas.length, 0));

		// Allá ya hay una fila con el mismo id en la primera tabla: se queda la de allá.
		const alla = indexedDBFalso();
		usar(alla);
		const primera = CONFIG.bases[0]!;
		await escribirBases([{ nombre: primera.nombre, tablas: [{ nombre: primera.tablas[0], filas: [{ id: 'aqui-1', editado: 99 }] }] }]);
		const r = await escribirBases(paquete.bases);
		const total = contar(paquete);
		assert.deepEqual(r, { copiados: total - 1, omitidos: 1 });
		assert.equal(alla.bases.get(primera.nombre).tablas.get(primera.tablas[0]).get('aqui-1').editado, 99);
		assert.equal(alla.bases.get(primera.nombre).version, primera.version);
		for (const base of CONFIG.bases)
			for (const t of base.tablas.slice(base === primera ? 1 : 0))
				assert.deepEqual(alla.bases.get(base.nombre).tablas.get(t).get('aqui-1').datos, new Uint8Array([1, 2, 3]));

		// Aquí no se borró nada.
		usar(aqui);
		assert.equal(contar({ local: {}, bases: await leerBases() }), total);
	});

	test('sin nada guardado no crea bases vacías en el subdominio', async () => {
		const vacio = indexedDBFalso();
		usar(vacio);
		const bases = await leerBases();
		assert.equal(contar({ local: {}, bases }), 0);
		assert.equal(vacio.bases.size, 0);
	});

	test('la huella cambia si cambia lo guardado', () => {
		const a = { local: { x: 'uno' }, bases: [{ nombre: 'b', tablas: [{ nombre: 't', filas: [{ id: '1', editado: 1 }] }] }] };
		const b = { local: { x: 'uno' }, bases: [{ nombre: 'b', tablas: [{ nombre: 't', filas: [{ id: '1', editado: 2 }] }] }] };
		assert.equal(huella(a), huella(structuredClone(a)));
		assert.notEqual(huella(a), huella(b));
	});
});
