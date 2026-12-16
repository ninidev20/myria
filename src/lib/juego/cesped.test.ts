// Puerta de aceptación del césped con volumen (Terreno.md), sin tarjeta gráfica: se revisa que la
// malla quede cerrada (ninguna rendija al vacío) en cada caso del paquete, y que quitar y reponer
// un bloque dé los cantos esperados.
import { describe, expect, test } from 'bun:test';
import { JADE, LADO, MARFIL, Partida, PIZARRA, Terreno, type DecoradoKit } from '@myria/nucleo';
import { DETALLES, onda } from './cesped';
import { mallaDeSector, SUPERFICIES } from './malla';

type P = [number, number, number];

/** Triángulos opacos de todo el terreno (todos los sectores juntos). */
function triangulos(t: Terreno, tapadas?: ReadonlySet<string>, detalle = DETALLES.medio): P[][] {
	const lista: P[][] = [];
	for (const clave of t.claves()) {
		const [sx, sy, sz] = clave.split(',').map(Number);
		const m = mallaDeSector(t, sx, sy, sz, tapadas, detalle).opaca;
		const p = (i: number): P => [m.posiciones[i * 3], m.posiciones[i * 3 + 1], m.posiciones[i * 3 + 2]];
		for (let i = 0; i < m.indices.length; i += 3) lista.push([p(m.indices[i]), p(m.indices[i + 1]), p(m.indices[i + 2])]);
	}
	return lista;
}

const r = (v: number) => Math.round(v * 1e5);
const clave = (p: P) => `${r(p[0])},${r(p[1])},${r(p[2])}`;

/**
 * Aristas que no tienen pareja en sentido opuesto. Admite uniones en T: una arista larga queda
 * cubierta por varias cortas de la otra cara sobre la misma recta.
 */
function aristasSueltas(tris: P[][]): number {
	type A = { a: P; b: P };
	const todas: A[] = [];
	for (const [a, b, c] of tris) todas.push({ a, b }, { a: b, b: c }, { a: c, b: a });
	const cuenta = new Map<string, number>();
	for (const e of todas) cuenta.set(clave(e.a) + '>' + clave(e.b), (cuenta.get(clave(e.a) + '>' + clave(e.b)) ?? 0) + 1);
	// Por recta: dirección canónica y punto más cercano al origen.
	const recta = (e: A) => {
		let d = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]];
		const l = Math.hypot(d[0], d[1], d[2]);
		d = d.map((v) => v / l);
		const s = d[0] < -1e-9 || (Math.abs(d[0]) < 1e-9 && (d[1] < -1e-9 || (Math.abs(d[1]) < 1e-9 && d[2] < 0))) ? -1 : 1;
		d = d.map((v) => v * s);
		const t = e.a[0] * d[0] + e.a[1] * d[1] + e.a[2] * d[2];
		const o = [e.a[0] - d[0] * t, e.a[1] - d[1] * t, e.a[2] - d[2] * t];
		return { k: `${d.map((v) => Math.round(v * 1e4)).join(',')}|${o.map((v) => Math.round(v * 1e4)).join(',')}`, d };
	};
	const porRecta = new Map<string, A[]>();
	for (const e of todas) {
		const { k } = recta(e);
		if (!porRecta.has(k)) porRecta.set(k, []);
		porRecta.get(k)!.push(e);
	}
	let sueltas = 0;
	for (const e of todas) {
		const inversa = clave(e.b) + '>' + clave(e.a);
		if ((cuenta.get(inversa) ?? 0) > 0) continue;
		const { k, d } = recta(e);
		const pr = (p: P) => p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
		const [e0, e1] = [pr(e.a), pr(e.b)];
		const sentido = Math.sign(e1 - e0);
		let cubierto = 0;
		for (const f of porRecta.get(k)!) {
			const [f0, f1] = [pr(f.a), pr(f.b)];
			if (Math.sign(f1 - f0) !== -sentido) continue;
			const lo = Math.max(Math.min(e0, e1), Math.min(f0, f1));
			const hi = Math.min(Math.max(e0, e1), Math.max(f0, f1));
			if (hi > lo) cubierto += hi - lo;
		}
		if (cubierto < Math.abs(e1 - e0) - 1e-5) sueltas++;
	}
	return sueltas;
}

function con(celdas: [number, number, number, number?][]): Terreno {
	const t = new Terreno();
	for (const [x, y, z, v] of celdas) t.poner(x, y, z, v ?? JADE);
	return t;
}

const CASOS: Record<string, [number, number, number, number?][]> = {
	aislado: [[2, 2, 2]],
	fila: [
		[2, 2, 2],
		[3, 2, 2],
		[4, 2, 2]
	],
	cuadro: [
		[2, 2, 2],
		[3, 2, 2],
		[2, 2, 3],
		[3, 2, 3]
	],
	ele: [
		[2, 2, 2],
		[3, 2, 2],
		[2, 2, 3]
	],
	diagonal: [
		[2, 2, 2],
		[3, 2, 3]
	],
	columna: [
		[2, 1, 2],
		[2, 2, 2],
		[2, 3, 2]
	],
	terraza: [
		[2, 2, 2],
		[3, 2, 2],
		[3, 3, 2],
		[2, 2, 3],
		[3, 2, 3],
		[3, 3, 3]
	],
	'piedra y tierra': [
		[2, 2, 2],
		[3, 2, 2, MARFIL],
		[2, 3, 2, PIZARRA],
		[2, 1, 2, MARFIL],
		[3, 1, 2],
		[2, 2, 3, MARFIL],
		[3, 2, 3]
	],
	'entre sectores': [
		[LADO - 1, 2, 2],
		[LADO, 2, 2],
		[LADO, 2, 3],
		[LADO - 1, LADO - 1, 2],
		[LADO - 1, LADO, 2],
		[LADO, LADO, 3]
	]
};

describe('césped con volumen', () => {
	for (const [nombre, celdas] of Object.entries(CASOS))
		test(`${nombre}: la malla queda cerrada, sin rendijas al vacío`, () => {
			for (const detalle of Object.values(DETALLES)) {
				const tris = triangulos(con(celdas), undefined, detalle);
				expect(tris.length).toBeGreaterThan(0);
				expect(aristasSueltas(tris)).toBe(0);
			}
		});

	test('toda la isla del kit queda cerrada, con losas, peldaños y poza', () => {
		const p = new Partida();
		const tapadas = (p.plantilla.decorado as DecoradoKit).tapadas;
		expect(aristasSueltas(triangulos(p.terreno, tapadas))).toBe(0);
	});

	test('al quitar el bloque del medio de una fila quedan dos bloques con su canto completo', () => {
		const solo = triangulos(con([[2, 2, 2]])).length;
		const fila = con(CASOS.fila);
		const entera = triangulos(fila).length;
		fila.poner(3, 2, 2, 0);
		expect(triangulos(fila).length).toBe(2 * solo);
		fila.poner(3, 2, 2, JADE);
		expect(triangulos(fila).length).toBe(entera);
		// La fila entera no repite tres bloques cerrados: menos triángulos que tres sueltos.
		expect(entera).toBeLessThan(3 * solo);
	});

	test('la cubierta es gruesa: el césped baja hasta el labio y sobresale de la tierra', () => {
		const t = con([[0, 0, 0]]);
		const m = mallaDeSector(t, 0, 0, 0).opaca;
		const pasto = m.grupos.find((g) => SUPERFICIES[g.superficie] === 'pasto-superior')!;
		const tierra = m.grupos.find((g) => SUPERFICIES[g.superficie] === 'tierra-lateral')!;
		const ys = (g: typeof pasto) => {
			const v: number[] = [];
			for (let i = g.inicio; i < g.inicio + g.cuenta; i++) v.push(m.posiciones[m.indices[i] * 3 + 1]);
			return v;
		};
		const xs = (g: typeof pasto) => {
			const v: number[] = [];
			for (let i = g.inicio; i < g.inicio + g.cuenta; i++) v.push(m.posiciones[m.indices[i] * 3]);
			return v;
		};
		// El verde empieza cerca de 0,8 (con su ola) y la tierra no pasa de ahí.
		expect(Math.min(...ys(pasto))).toBeLessThan(0.8);
		expect(Math.max(...ys(tierra))).toBeLessThan(0.84);
		// El flanco verde llega al borde de la celda; la tierra queda retraída.
		expect(Math.max(...xs(pasto))).toBeCloseTo(1, 5);
		expect(Math.max(...xs(tierra))).toBeLessThanOrEqual(1 - 0.045 + 1e-9);
		// Plano pisable en 1.
		expect(Math.max(...ys(pasto))).toBeCloseTo(1, 9);
	});

	test('la ola del labio sale de la posición en el mundo', () => {
		expect(onda(3, 4)).toBe(onda(3, 4));
		expect(Math.abs(onda(0.3, 0.7))).toBeLessThanOrEqual(0.034);
	});
});
