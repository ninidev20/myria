/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { JUGADOR } from '@myria/nucleo';
import {
	archivosDe,
	ARMARIO_INICIAL,
	atuendoActivo,
	CATALOGO,
	CLAVE_ARMARIO,
	correcaminos,
	guardarArmario,
	leerArmario,
	MAX_ATUENDOS,
	otraOpcion,
	PRENDAS,
	RUTA_ARMARIO,
	SIN_PRENDA,
	todosLosArchivos,
	type Atuendo
} from './armario';
import { armarModelo } from './vestuario';
import { OPCIONES_ORIGINALES } from './recambios-v2';

const carpeta = `static${RUTA_ARMARIO}`;
const abrir = async (nombre: string) => {
	const b = gunzipSync(readFileSync(`${carpeta}/${nombre}`));
	return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
};
const peso = (n: string) => readFileSync(`${carpeta}/${n}`).byteLength;

const memoria = (inicial?: string) => {
	const datos = new Map<string, string>(inicial ? [[CLAVE_ARMARIO, inicial]] : []);
	return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), datos };
};

describe('piezas del armario', () => {
	test('solo se publican las 72 piezas comprimidas del catálogo (sin el GLB entero, .blend ni vistas)', () => {
		expect(readdirSync(carpeta).sort()).toEqual(todosLosArchivos().sort());
		expect(todosLosArchivos()).toHaveLength(72);
		expect(todosLosArchivos().every((n) => n.endsWith('.glb.gz'))).toBe(true);
	});

	test('ninguna pieza pasa de 60 KB y un atuendo completo baja en menos de 300 KB', () => {
		for (const n of todosLosArchivos()) expect(peso(n)).toBeLessThan(60 * 1024);
		// El peor caso real: la pieza más pesada de cada prenda.
		let total = peso(`base-corredora.glb.gz`);
		for (const p of PRENDAS) total += Math.max(...CATALOGO[p].opciones.map((_, i) => peso(`${p}-${String(i).padStart(2, '0')}.glb.gz`)));
		expect(total).toBeLessThan(300 * 1024);
	});

	test('el Correcaminos armado con las piezas mide como el jugador y pisa el suelo', async () => {
		const escenas = await Promise.all(archivosDe(correcaminos()).map(async (n) => (await abrir(n)).scene));
		const modelo = armarModelo(escenas);
		modelo.updateMatrixWorld(true);
		const caja = new THREE.Box3().setFromObject(modelo, true);
		expect(caja.min.y).toBeGreaterThan(-0.02);
		expect(caja.min.y).toBeLessThan(0.05);
		// La base llega a 1.8 m; el pelo puede asomar un poco por encima.
		expect(caja.max.y).toBeGreaterThan(JUGADOR.alto - 0.05);
		expect(caja.max.y).toBeLessThan(JUGADOR.alto + 0.15);
		// Cabe en el ancho de un bloque y queda centrado (no se movió la figura al separar piezas).
		expect(caja.max.x - caja.min.x).toBeLessThan(1.1);
		expect(Math.abs((caja.max.x + caja.min.x) / 2)).toBeLessThan(0.1);
	});

	test('las piezas cuantizadas traen materiales y mallas visibles', async () => {
		for (const n of ['base-corredor.glb.gz', 'capa-06.glb.gz', 'pelo-04.glb.gz']) {
			const g = await abrir(n);
			let mallas = 0;
			g.scene.traverse((o) => {
				if ((o as THREE.Mesh).isMesh) mallas++;
			});
			expect(mallas).toBeGreaterThan(0);
			const caja = new THREE.Box3().setFromObject(g.scene, true);
			expect(caja.max.y - caja.min.y).toBeGreaterThan(0.05);
		}
	});
});

describe('atuendos guardados', () => {
	test('sin nada guardado se juega con el avatar v2 original y se ofrece el Correcaminos', () => {
		const a = leerArmario(memoria());
		expect(a.activo).toBeNull();
		expect(a.v2).toEqual(OPCIONES_ORIGINALES);
		expect(atuendoActivo(a)).toBeNull();
		expect(a.atuendos).toEqual([correcaminos()]);
		expect(ARMARIO_INICIAL.activo).toBeNull();
	});

	test('guarda varios atuendos y el puesto, y los vuelve a leer igual', () => {
		const m = memoria();
		const otro: Atuendo = { id: 'b', nombre: 'Lluvia', base: 'corredor', piezas: { ...correcaminos().piezas, botas: 3, capa: SIN_PRENDA } };
		expect(guardarArmario(m, { v: 1, atuendos: [correcaminos(), otro], activo: 'b', v2: { ...OPCIONES_ORIGINALES } })).toBe(true);
		const leido = leerArmario(m);
		expect(leido.atuendos).toEqual([correcaminos(), otro]);
		expect(atuendoActivo(leido)).toEqual(otro);
		expect(archivosDe(otro)).toEqual([
			'base-corredor.glb.gz',
			'pelo-00.glb.gz',
			'chaqueta-00.glb.gz',
			'panuelo-00.glb.gz',
			'cinto-00.glb.gz',
			'pantalon-00.glb.gz',
			'botas-03.glb.gz'
		]);
	});

	test('lo guardado antes del avatar v2 se lee igual: atuendos y el puesto siguen, con el v2 original', () => {
		const viejo = { v: 1, atuendos: [{ ...correcaminos('mio'), nombre: 'Mío', piezas: { ...correcaminos().piezas, pelo: 4 } }], activo: 'mio' };
		const leido = leerArmario(memoria(JSON.stringify(viejo)));
		expect(leido.atuendos).toEqual(viejo.atuendos);
		expect(atuendoActivo(leido)?.id).toBe('mio');
		expect(leido.v2).toEqual(OPCIONES_ORIGINALES);
		// Y quien no se había puesto nada pasa al v2 (antes era el avatar de bloques).
		expect(atuendoActivo(leerArmario(memoria(JSON.stringify({ ...viejo, activo: null }))))).toBeNull();
	});

	test('el pelo y la chaqueta del v2 se guardan y siguen al recargar; lo raro vuelve al original', () => {
		const m = memoria();
		expect(guardarArmario(m, { ...structuredClone(ARMARIO_INICIAL), v2: { pelo: 1, chaqueta: 1 } })).toBe(true);
		expect(leerArmario(m).v2).toEqual({ pelo: 1, chaqueta: 1 });
		const raro = leerArmario(memoria(JSON.stringify({ v: 1, atuendos: [], activo: null, v2: { pelo: 7, chaqueta: 'larga', capa: 1 } })));
		expect(raro.v2).toEqual(OPCIONES_ORIGINALES);
	});

	test('lo dañado no rompe nada: piezas fuera del catálogo vuelven a la original y el puesto perdido al v2', () => {
		expect(leerArmario(memoria('{no es json')).activo).toBeNull();
		expect(leerArmario(memoria('{"v":2,"atuendos":[],"activo":"x"}'))).toEqual(structuredClone(ARMARIO_INICIAL));
		const raro = leerArmario(
			memoria(
				JSON.stringify({
					v: 1,
					activo: 'nadie',
					atuendos: [
						{ id: 'a', nombre: '   ', base: 'gigante', piezas: { pelo: 99, chaqueta: -1, capa: -1, botas: 2.5 } },
						{ id: 'a', nombre: 'repetido' },
						{ nombre: 'sin id' },
						'basura'
					]
				})
			)
		);
		expect(raro.activo).toBeNull();
		expect(raro.atuendos).toHaveLength(1);
		const [a] = raro.atuendos;
		expect(a.nombre).toBe('Atuendo');
		expect(a.base).toBe('corredora');
		expect(a.piezas).toEqual({ ...correcaminos().piezas, capa: SIN_PRENDA });
	});

	test('no guarda más de ocho atuendos ni nombres larguísimos', () => {
		const m = memoria();
		const muchos = Array.from({ length: 12 }, (_, i) => ({ ...correcaminos(`a${i}`), nombre: 'x'.repeat(100) }));
		guardarArmario(m, { v: 1, atuendos: muchos, activo: null, v2: { ...OPCIONES_ORIGINALES } });
		const leido = leerArmario(m);
		expect(leido.atuendos).toHaveLength(MAX_ATUENDOS);
		expect(leido.atuendos[0].nombre.length).toBeLessThanOrEqual(24);
	});

	test('si el navegador no deja guardar, avisa en vez de romperse', () => {
		const lleno = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } };
		expect(guardarArmario(lleno, ARMARIO_INICIAL)).toBe(false);
		expect(guardarArmario(undefined, ARMARIO_INICIAL)).toBe(false);
	});

	test('las flechas dan la vuelta y solo la capa tiene "sin"', () => {
		expect(otraOpcion('pelo', 9, 1)).toBe(0);
		expect(otraOpcion('pelo', 0, -1)).toBe(9);
		expect(otraOpcion('capa', 9, 1)).toBe(SIN_PRENDA);
		expect(otraOpcion('capa', SIN_PRENDA, 1)).toBe(0);
		expect(otraOpcion('capa', 0, -1)).toBe(SIN_PRENDA);
		for (const p of PRENDAS) expect(CATALOGO[p].opciones).toHaveLength(10);
	});
});
