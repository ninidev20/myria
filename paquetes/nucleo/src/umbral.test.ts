/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { AMBAR } from './bloques';
import { Partida } from './partida';
import {
	ALTURA_FRUTA,
	ANCLAS,
	ARCO_UMBRAL,
	cruzaArco,
	elegirUmbral,
	esUmbralFuturo,
	leerUmbral,
	MANZANAS,
	pista,
	posicionManzana,
	usarUmbral,
	type Lugar
} from './umbral';
import type { Vec3 } from './caja';

const ida = (e: unknown) => leerUmbral(JSON.parse(JSON.stringify(e)));

/** Ojos a `lejos` metros de un punto, del lado `angulo`, mirándolo. */
function mirando(p: Vec3, angulo: number, lejos = 1.1, alto = 1.62) {
	const pies = { x: p.x + Math.sin(angulo) * lejos, y: Math.floor(p.y), z: p.z + Math.cos(angulo) * lejos };
	const ojo = { x: pies.x, y: pies.y + alto, z: pies.z };
	return { ojo, dir: { x: p.x - ojo.x, y: p.y - ojo.y, z: p.z - ojo.z } };
}

describe('Despierta el Umbral: estado', () => {
	test('los seis órdenes de recogida, con doble toque, arco antes de tiempo y recarga entre medias', () => {
		const ordenes: Lugar[][] = [];
		for (const a of MANZANAS) for (const b of MANZANAS) if (a !== b) ordenes.push([a, b, MANZANAS.find((x) => x !== a && x !== b)!]);
		expect(ordenes.length).toBe(6);
		for (const orden of ordenes) {
			let e = leerUmbral(null);
			for (const id of orden) {
				expect(usarUmbral(e, 'arco')).toBe(e);
				e = usarUmbral(e, id);
				expect(usarUmbral(e, id)).toBe(e);
				e = ida(e);
			}
			const fin = usarUmbral(e, 'arco');
			expect(fin.activo).toBe(true);
			expect(usarUmbral(fin, 'arco')).toBe(fin);
			expect(ida(fin)).toEqual(fin);
		}
	});

	test('un dato dañado o ausente es el estado inicial, y no se activa sin las tres', () => {
		expect(leerUmbral({ v: 1, tomadas: ['agua', 'agua', 'x'], activo: true })).toEqual({ v: 1, tomadas: ['agua'], activo: false });
		expect(leerUmbral(undefined)).toEqual({ v: 1, tomadas: [], activo: false });
		expect(leerUmbral('basura')).toEqual({ v: 1, tomadas: [], activo: false });
		expect(leerUmbral({ v: 1, tomadas: 'agua' })).toEqual({ v: 1, tomadas: [], activo: false });
	});

	test('un dato de una versión futura se reconoce para no sobrescribirlo', () => {
		expect(esUmbralFuturo({ v: 2, otra: 'cosa' })).toBe(true);
		expect(esUmbralFuturo({ v: 1 })).toBe(false);
		expect(esUmbralFuturo(undefined)).toBe(false);
		const p = new Partida({ umbral: { v: 2 } });
		expect(p.umbral).toBeNull();
		expect(p.interactuar()).toBeNull();
	});

	test('la pista del arco nombra un solo sitio pendiente', () => {
		expect(pista(leerUmbral(null))).toBe('escalera');
		expect(pista({ v: 1, tomadas: ['escalera', 'agua'], activo: false })).toBe('arbol');
		expect(pista({ v: 1, tomadas: [...MANZANAS], activo: false })).toBeNull();
	});
});

describe('Despierta el Umbral: en la isla', () => {
	const p = new Partida();
	const obs = p.plantilla.obstaculos;

	test('la primera isla no tiene manzanitas', () => {
		expect(new Partida({ plantilla: 'isla-umbral' }).umbral).toBeNull();
	});

	test('las tres manzanitas están en su sitio, sobre suelo y con espacio libre', () => {
		for (const m of MANZANAS) {
			const a = ANCLAS[m];
			expect(posicionManzana(m, p.terreno, obs)).toEqual({ x: a.x, y: a.y + ALTURA_FRUTA, z: a.z });
		}
	});

	test('cada manzanita se puede recoger mirándola de cerca, y el arco examinarse', () => {
		const e = leerUmbral(null);
		const lados: Record<Lugar, number> = { escalera: Math.PI / 2, arbol: -Math.PI / 2, agua: -Math.PI / 2 };
		for (const m of MANZANAS) {
			const { ojo, dir } = mirando(posicionManzana(m, p.terreno, obs)!, lados[m]);
			expect(elegirUmbral(ojo, dir, e, p.terreno, obs)?.id).toBe(m);
		}
		const { ojo, dir } = mirando(ARCO_UMBRAL.frente, 0, 1.5);
		expect(elegirUmbral(ojo, dir, e, p.terreno, obs)?.id).toBe('arco');
	});

	test('lejos, de espaldas o detrás del tronco no se puede recoger', () => {
		const e = leerUmbral(null);
		const fruta = posicionManzana('escalera', p.terreno, obs)!;
		const lejos = mirando(fruta, Math.PI / 2, 3);
		expect(elegirUmbral(lejos.ojo, lejos.dir, e, p.terreno, obs)).toBeNull();
		const cerca = mirando(fruta, Math.PI / 2);
		const espalda = { x: -cerca.dir.x, y: -cerca.dir.y, z: -cerca.dir.z };
		expect(elegirUmbral(cerca.ojo, espalda, e, p.terreno, obs)).toBeNull();
		// Desde el lado del camino (este), el tronco tapa la fruta del árbol.
		const arbol = posicionManzana('arbol', p.terreno, obs)!;
		const tapado = mirando(arbol, Math.PI / 2, 1.9);
		expect(Math.hypot(tapado.dir.x, tapado.dir.y, tapado.dir.z)).toBeLessThan(2.4);
		expect(elegirUmbral(tapado.ojo, tapado.dir, e, p.terreno, obs)).toBeNull();
	});

	test('una manzanita ya tomada no se vuelve a ofrecer', () => {
		const e = usarUmbral(leerUmbral(null), 'agua');
		const { ojo, dir } = mirando(posicionManzana('agua', p.terreno, obs)!, -Math.PI / 2);
		expect(elegirUmbral(ojo, dir, e, p.terreno, obs)).toBeNull();
	});

	test('si una edición la tapa, se mueve al sitio libre más cercano sin borrar nada', () => {
		const q = new Partida();
		const a = ANCLAS.escalera;
		q.terreno.poner(Math.floor(a.x), a.y, Math.floor(a.z), AMBAR);
		const nueva = posicionManzana('escalera', q.terreno, q.plantilla.obstaculos)!;
		expect(nueva).not.toBeNull();
		expect(Math.hypot(nueva.x - a.x, nueva.z - a.z)).toBeLessThan(3.5);
		expect(q.terreno.leer(Math.floor(a.x), a.y, Math.floor(a.z))).toBe(AMBAR);
	});

	test('sin ningún sitio libre se recupera desde la mochila; el arco se activa desde ahí estando cerca', () => {
		const q = new Partida();
		const a = ANCLAS.agua;
		for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) for (let y = -2; y <= 4; y++) q.terreno.poner(Math.floor(a.x) + x, a.y + y, Math.floor(a.z) + z, AMBAR);
		expect(q.manzanas().find((m) => m.lugar === 'agua')?.posicion).toBeNull();
		expect(q.desdeMochila('escalera')).toBeNull();
		expect(q.desdeMochila('agua')?.cambio).toBe(true);
		q.umbral = { v: 1, tomadas: [...MANZANAS], activo: false };
		expect(q.desdeMochila('arco')).toBeNull();
		q.jugador.pos = { x: 0, y: 2, z: -7 };
		expect(q.desdeMochila('arco')?.estado.activo).toBe(true);
	});

	test('interactuar revalida: si ya no mira lo que se mostró, no hace nada', () => {
		const q = new Partida();
		const fruta = posicionManzana('escalera', q.terreno, q.plantilla.obstaculos)!;
		q.jugador.pos = { x: fruta.x + 1.1, y: 0, z: fruta.z };
		q.mirar(Math.PI / 2, -0.85);
		expect(q.interaccion()?.id).toBe('escalera');
		expect(q.interactuar('arco')).toBeNull();
		const t = q.interactuar('escalera')!;
		expect(t.cambio).toBe(true);
		expect(q.umbral!.tomadas).toEqual(['escalera']);
		expect(q.interactuar()).toBeNull();
	});

	test('cruzar el vano del arco se detecta; pasar por fuera o por un lado, no', () => {
		const z = ARCO_UMBRAL.z;
		expect(cruzaArco({ x: 0, y: 2, z: z + 0.1 }, { x: 0.2, y: 2, z: z - 0.1 })).toBe(true);
		expect(cruzaArco({ x: 0, y: 2, z: z - 0.1 }, { x: 0, y: 2, z: z + 0.1 })).toBe(true);
		expect(cruzaArco({ x: 2, y: 2, z: z + 0.1 }, { x: 2, y: 2, z: z - 0.1 })).toBe(false);
		expect(cruzaArco({ x: 0, y: 2, z: z + 0.3 }, { x: 0, y: 2, z: z + 0.1 })).toBe(false);
	});

	test('editar bloques no cambia el progreso', () => {
		const q = new Partida({ umbral: { v: 1, tomadas: ['arbol'], activo: false } });
		q.terreno.poner(0, 5, 0, AMBAR);
		expect(q.umbral).toEqual({ v: 1, tomadas: ['arbol'], activo: false });
	});
});
