// A qué bloque apunta el jugador: recorrido de celdas (DDA) desde los ojos.
import type { Caja, Vec3 } from './caja';
import type { Terreno } from './terreno';

export type Objetivo = {
	celda: [number, number, number];
	/** Cara por la que entró el rayo: la celda vecina por ahí es donde se pone un bloque. */
	normal: [number, number, number];
	distancia: number;
};

export const ALCANCE = 6;

export function apuntar(
	origen: Vec3,
	dir: Vec3,
	terreno: Terreno,
	obstaculos: readonly Caja[] = [],
	alcance = ALCANCE
): Objetivo | null {
	const largo = Math.hypot(dir.x, dir.y, dir.z);
	if (!largo) return null;
	const d = [dir.x / largo, dir.y / largo, dir.z / largo];
	const o = [origen.x, origen.y, origen.z];
	const celda: [number, number, number] = [Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2])];
	const paso = d.map((v) => (v > 0 ? 1 : v < 0 ? -1 : 0));
	const delta = d.map((v) => (v === 0 ? Infinity : Math.abs(1 / v)));
	const siguiente = d.map((v, i) => {
		if (v === 0) return Infinity;
		const borde = v > 0 ? celda[i] + 1 - o[i] : o[i] - celda[i];
		return borde * delta[i];
	});

	const tope = Math.min(alcance, distanciaAObstaculo(o, d, obstaculos));
	let t = 0;
	let normal: [number, number, number] = [0, 0, 0];
	while (t <= tope) {
		if (terreno.esSolido(...celda)) return { celda: [...celda], normal, distancia: t };
		const eje = siguiente[0] < siguiente[1] ? (siguiente[0] < siguiente[2] ? 0 : 2) : siguiente[1] < siguiente[2] ? 1 : 2;
		t = siguiente[eje];
		siguiente[eje] += delta[eje];
		celda[eje] += paso[eje];
		normal = [0, 0, 0];
		normal[eje] = -paso[eje];
	}
	return null;
}

/** Distancia hasta el obstáculo más cercano (el tronco tapa lo que hay detrás). */
function distanciaAObstaculo(o: number[], d: number[], obstaculos: readonly Caja[]): number {
	let mejor = Infinity;
	for (const c of obstaculos) {
		const min = [c.min.x, c.min.y, c.min.z];
		const max = [c.max.x, c.max.y, c.max.z];
		let t0 = 0;
		let t1 = Infinity;
		let vale = true;
		for (let i = 0; i < 3 && vale; i++) {
			if (d[i] === 0) {
				if (o[i] < min[i] || o[i] > max[i]) vale = false;
				continue;
			}
			let a = (min[i] - o[i]) / d[i];
			let b = (max[i] - o[i]) / d[i];
			if (a > b) [a, b] = [b, a];
			t0 = Math.max(t0, a);
			t1 = Math.min(t1, b);
			if (t0 > t1) vale = false;
		}
		if (vale) mejor = Math.min(mejor, t0);
	}
	return mejor;
}
