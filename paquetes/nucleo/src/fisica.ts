// Física del jugador: una caja que cae, salta, choca con los bloques y sube sola un escalón
// de un bloque al caminar (así el camino de la isla se recorre sin saltar).
import { cajaDeCelda, seTocan, type Caja, type Vec3 } from './caja';
import type { Terreno } from './terreno';

export const JUGADOR = {
	ancho: 0.6,
	alto: 1.8,
	ojos: 1.62,
	velocidad: 4.3,
	salto: 9,
	gravedad: 30,
	caidaMaxima: 50,
	/** Lo más alto que sube caminando, sin saltar. */
	escalon: 1
} as const;

const PASO = 1 / 120;
const EPS = 1e-4;

export type Cuerpo = {
	/** Centro de los pies. */
	pos: Vec3;
	vel: Vec3;
	enSuelo: boolean;
};

/** Lo que el jugador quiere hacer en este momento. */
export type Entrada = {
	/** -1 a 1: hacia adelante (+) o atrás (−). */
	adelante: number;
	/** -1 a 1: hacia la derecha (+) o la izquierda (−). */
	derecha: number;
	saltar: boolean;
	/** Hacia dónde mira, en radianes alrededor del eje vertical (0 = norte, −z). */
	giro: number;
};

export const ENTRADA_QUIETA: Entrada = { adelante: 0, derecha: 0, saltar: false, giro: 0 };

export type Solidos = { terreno: Terreno; obstaculos: readonly Caja[] };

export function cajaDelCuerpo(pos: Vec3): Caja {
	const m = JUGADOR.ancho / 2;
	return {
		min: { x: pos.x - m, y: pos.y, z: pos.z - m },
		max: { x: pos.x + m, y: pos.y + JUGADOR.alto, z: pos.z + m }
	};
}

/** Cajas sólidas (bloques y obstáculos) que tocan la caja dada. */
function chocaCon(c: Caja, mundo: Solidos): Caja[] {
	const hits: Caja[] = [];
	for (let x = Math.floor(c.min.x + EPS); x <= Math.floor(c.max.x - EPS); x++)
		for (let y = Math.floor(c.min.y + EPS); y <= Math.floor(c.max.y - EPS); y++)
			for (let z = Math.floor(c.min.z + EPS); z <= Math.floor(c.max.z - EPS); z++)
				if (mundo.terreno.esSolido(x, y, z)) hits.push(cajaDeCelda(x, y, z));
	for (const o of mundo.obstaculos) if (seTocan(c, o)) hits.push(o);
	return hits;
}

export const estaLibre = (pos: Vec3, mundo: Solidos) => chocaCon(cajaDelCuerpo(pos), mundo).length === 0;

/** Avanza el cuerpo `dt` segundos. */
export function avanzar(cuerpo: Cuerpo, entrada: Entrada, dt: number, mundo: Solidos): void {
	let resto = Math.min(dt, 0.1);
	while (resto > 1e-6) {
		const h = Math.min(PASO, resto);
		paso(cuerpo, entrada, h, mundo);
		resto -= h;
	}
}

function paso(cuerpo: Cuerpo, entrada: Entrada, h: number, mundo: Solidos) {
	// Dirección en el suelo según hacia dónde mira.
	const sen = Math.sin(entrada.giro);
	const cos = Math.cos(entrada.giro);
	let ax = -sen * entrada.adelante + cos * entrada.derecha;
	let az = -cos * entrada.adelante - sen * entrada.derecha;
	const largo = Math.hypot(ax, az);
	if (largo > 1) {
		ax /= largo;
		az /= largo;
	}
	cuerpo.vel.x = ax * JUGADOR.velocidad;
	cuerpo.vel.z = az * JUGADOR.velocidad;

	if (entrada.saltar && cuerpo.enSuelo) {
		cuerpo.vel.y = JUGADOR.salto;
		cuerpo.enSuelo = false;
	}
	cuerpo.vel.y = Math.max(cuerpo.vel.y - JUGADOR.gravedad * h, -JUGADOR.caidaMaxima);

	const estabaEnSuelo = cuerpo.enSuelo;
	moverVertical(cuerpo, cuerpo.vel.y * h, mundo);
	moverHorizontal(cuerpo, 'x', cuerpo.vel.x * h, mundo, estabaEnSuelo);
	moverHorizontal(cuerpo, 'z', cuerpo.vel.z * h, mundo, estabaEnSuelo);
}

function moverVertical(cuerpo: Cuerpo, dy: number, mundo: Solidos) {
	cuerpo.pos.y += dy;
	const hits = chocaCon(cajaDelCuerpo(cuerpo.pos), mundo);
	cuerpo.enSuelo = false;
	if (!hits.length) return;
	if (dy < 0) {
		cuerpo.pos.y = Math.max(...hits.map((c) => c.max.y));
		cuerpo.enSuelo = true;
	} else {
		cuerpo.pos.y = Math.min(...hits.map((c) => c.min.y)) - JUGADOR.alto;
	}
	cuerpo.vel.y = 0;
}

function moverHorizontal(cuerpo: Cuerpo, eje: 'x' | 'z', d: number, mundo: Solidos, enSuelo: boolean) {
	if (d === 0) return;
	const antes = cuerpo.pos[eje];
	cuerpo.pos[eje] += d;
	const hits = chocaCon(cajaDelCuerpo(cuerpo.pos), mundo);
	if (!hits.length) return;

	// Subir un escalón: si lo que estorba no pasa de un bloque y arriba hay espacio.
	if (enSuelo) {
		const tope = Math.max(...hits.map((c) => c.max.y));
		const subir = tope - cuerpo.pos.y;
		if (subir > 0 && subir <= JUGADOR.escalon + EPS) {
			const arriba = { ...cuerpo.pos, y: tope };
			if (estaLibre(arriba, mundo)) {
				cuerpo.pos.y = tope;
				cuerpo.enSuelo = true;
				return;
			}
		}
	}

	const m = JUGADOR.ancho / 2;
	cuerpo.pos[eje] = d > 0 ? Math.min(...hits.map((c) => c.min[eje])) - m - EPS : Math.max(...hits.map((c) => c.max[eje])) + m + EPS;
	// Si al corregir quedara peor de lo que estaba, se queda donde estaba.
	if (d > 0 ? cuerpo.pos[eje] < antes : cuerpo.pos[eje] > antes) cuerpo.pos[eje] = antes;
}
