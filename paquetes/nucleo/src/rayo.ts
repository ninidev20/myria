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

export type Rayo = { origen: Vec3; dir: Vec3 };

/** Punto en el centro de la cara apuntada (un poco hacia afuera), para medir el alcance. */
export function puntoDeCara(obj: Objetivo): Vec3 {
	const [x, y, z] = obj.celda;
	const [nx, ny, nz] = obj.normal;
	return { x: x + 0.5 + nx * 0.52, y: y + 0.5 + ny * 0.52, z: z + 0.5 + nz * 0.52 };
}

/** Celda donde va un bloque puesto sobre esa cara: la vecina por la normal, nunca la cámara. */
export const celdaVecina = (obj: Objetivo): [number, number, number] => [
	obj.celda[0] + obj.normal[0],
	obj.celda[1] + obj.normal[1],
	obj.celda[2] + obj.normal[2]
];

/** No hay bloques ni obstáculos entre dos puntos (los extremos no cuentan). */
export function despejado(a: Vec3, b: Vec3, terreno: Terreno, obstaculos: readonly Caja[] = []): boolean {
	const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
	const pasos = Math.ceil(d / 0.05);
	for (let i = 1; i < pasos; i++) {
		const t = i / pasos;
		const x = a.x + (b.x - a.x) * t;
		const y = a.y + (b.y - a.y) * t;
		const z = a.z + (b.z - a.z) * t;
		if (terreno.esSolido(Math.floor(x), Math.floor(y), Math.floor(z))) return false;
		if (obstaculos.some((o) => x > o.min.x && x < o.max.x && y > o.min.y && y < o.max.y && z > o.min.z && z < o.max.z)) return false;
	}
	return true;
}

/**
 * Apunta con un rayo que no sale de los ojos (la cámara en tercera persona o el cursor libre).
 * La cara elegida solo vale si está al alcance de los ojos y se ve desde ellos: así no se
 * construye atravesando una pared aunque la cámara esté del otro lado.
 */
export function apuntarDesde(
	rayo: Rayo,
	ojos: Vec3,
	terreno: Terreno,
	obstaculos: readonly Caja[] = [],
	alcance = ALCANCE
): Objetivo | null {
	const lejos = Math.hypot(rayo.origen.x - ojos.x, rayo.origen.y - ojos.y, rayo.origen.z - ojos.z) + alcance + 1;
	const obj = apuntar(rayo.origen, rayo.dir, terreno, obstaculos, lejos);
	if (!obj) return null;
	const cara = puntoDeCara(obj);
	const distancia = Math.hypot(cara.x - ojos.x, cara.y - ojos.y, cara.z - ojos.z);
	if (distancia > alcance + 0.5) return null;
	if (!despejado(ojos, cara, terreno, obstaculos)) return null;
	return { ...obj, distancia };
}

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

/**
 * Cuánto se puede avanzar desde `origen` hacia `dir` sin tocar un bloque ni un obstáculo, hasta
 * `maximo`. Sirve para la cámara en tercera persona: se acerca si hay pared o techo detrás.
 */
export function distanciaLibre(origen: Vec3, dir: Vec3, terreno: Terreno, obstaculos: readonly Caja[], maximo: number): number {
	const largo = Math.hypot(dir.x, dir.y, dir.z);
	if (!largo) return maximo;
	const golpe = apuntar(origen, dir, terreno, [], maximo);
	const d = [dir.x / largo, dir.y / largo, dir.z / largo];
	const obstaculo = distanciaAObstaculo([origen.x, origen.y, origen.z], d, obstaculos);
	return Math.max(0, Math.min(maximo, golpe ? golpe.distancia : maximo, obstaculo));
}
