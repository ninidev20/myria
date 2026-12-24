// Física del jugador: una caja que cae, salta, choca con los bloques y sube sola un escalón
// de un bloque al caminar (así el camino de la isla se recorre sin saltar).
//
// Agacharse (paquete de controles de Arais): el cuerpo baja a 1,5 de alto, camina más lento y,
// si estaba en el suelo, no sale al vacío: cada paso lateral se recorta antes de quedarse sin
// apoyo bajo la huella. Bajar un escalón de un bloque sigue permitido, saltar también, y quien ya
// estaba cayendo sigue cayendo: no es vuelo ni teletransporte. Al dejar de agacharse bajo un techo
// bajo, sigue agachado hasta que hay espacio.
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
	escalon: 1,
	altoAgachado: 1.5,
	ojosAgachado: 1.27,
	velocidadAgachado: 1.6,
	/** Volando (modo construir): más rápido de lado, y sube o baja con Espacio y Shift. */
	velocidadVuelo: 7,
	subidaVuelo: 6
} as const;

/** Cuánto se recorta un paso cada vez que se queda sin apoyo (agachado). */
const RECORTE = 0.02;

const PASO = 1 / 120;
const EPS = 1e-4;

export type Cuerpo = {
	/** Centro de los pies. */
	pos: Vec3;
	vel: Vec3;
	enSuelo: boolean;
	/** Agachado: más bajo, más lento y protegido del borde. */
	agachado?: boolean;
	/**
	 * Volando: sin gravedad; saltar sube y agacharse baja. Choca igual con los bloques. Al bajar
	 * hasta tocar el suelo deja de volar, como en los juegos de bloques.
	 */
	volando?: boolean;
	/** Un empujón (esquivar, un golpe): manda sobre caminar y se apaga solo. Choca igual con todo. */
	impulso?: { x: number; z: number; en: number; dura: number };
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
	/** Quiere agacharse (Shift o el botón táctil). */
	agachar?: boolean;
};

export const ENTRADA_QUIETA: Entrada = { adelante: 0, derecha: 0, saltar: false, giro: 0 };

export type Solidos = { terreno: Terreno; obstaculos: readonly Caja[] };

export const altoDe = (cuerpo: Pick<Cuerpo, 'agachado'>) => (cuerpo.agachado ? JUGADOR.altoAgachado : JUGADOR.alto);
export const ojosDe = (cuerpo: Pick<Cuerpo, 'agachado'>) => (cuerpo.agachado ? JUGADOR.ojosAgachado : JUGADOR.ojos);

export function cajaDelCuerpo(pos: Vec3, alto: number = JUGADOR.alto): Caja {
	const m = JUGADOR.ancho / 2;
	return {
		min: { x: pos.x - m, y: pos.y, z: pos.z - m },
		max: { x: pos.x + m, y: pos.y + alto, z: pos.z + m }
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

export const estaLibre = (pos: Vec3, mundo: Solidos, alto: number = JUGADOR.alto) =>
	chocaCon(cajaDelCuerpo(pos, alto), mundo).length === 0;

/**
 * Hay suelo bajo alguna parte de la huella, a no más de un escalón de los pies. Sirve para el
 * borde: agachado se puede bajar un escalón, pero no salir al vacío.
 */
export function haySoporte(pos: Vec3, mundo: Solidos): boolean {
	const m = JUGADOR.ancho / 2;
	const bajo: Caja = {
		min: { x: pos.x - m, y: pos.y - JUGADOR.escalon - 0.02, z: pos.z - m },
		max: { x: pos.x + m, y: pos.y + EPS * 2, z: pos.z + m }
	};
	return chocaCon(bajo, mundo).length > 0;
}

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
	if (cuerpo.volando) return pasoVolando(cuerpo, entrada, h, mundo);
	// Agacharse es inmediato; levantarse, solo si cabe de pie.
	if (entrada.agachar) cuerpo.agachado = true;
	else if (cuerpo.agachado && estaLibre(cuerpo.pos, mundo, JUGADOR.alto)) cuerpo.agachado = false;
	const velocidad = cuerpo.agachado ? JUGADOR.velocidadAgachado : JUGADOR.velocidad;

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
	cuerpo.vel.x = ax * velocidad;
	cuerpo.vel.z = az * velocidad;
	const imp = cuerpo.impulso;
	if (imp) {
		const queda = 1 - imp.en / imp.dura;
		cuerpo.vel.x = imp.x * queda;
		cuerpo.vel.z = imp.z * queda;
		imp.en += h;
		if (imp.en >= imp.dura) cuerpo.impulso = undefined;
	}

	if (entrada.saltar && cuerpo.enSuelo) {
		cuerpo.vel.y = JUGADOR.salto;
		cuerpo.enSuelo = false;
	}
	cuerpo.vel.y = Math.max(cuerpo.vel.y - JUGADOR.gravedad * h, -JUGADOR.caidaMaxima);

	const estabaEnSuelo = cuerpo.enSuelo;
	// La protección del borde vale solo si estaba apoyado y no acaba de saltar.
	const borde = !!cuerpo.agachado && estabaEnSuelo && cuerpo.vel.y <= 0;
	moverVertical(cuerpo, cuerpo.vel.y * h, mundo);
	const apoyado = estabaEnSuelo || cuerpo.enSuelo;
	moverHorizontal(cuerpo, 'x', cuerpo.vel.x * h, mundo, apoyado, borde);
	moverHorizontal(cuerpo, 'z', cuerpo.vel.z * h, mundo, apoyado, borde);
}

function pasoVolando(cuerpo: Cuerpo, entrada: Entrada, h: number, mundo: Solidos) {
	// Se vuela de pie (si cabe); Shift sirve para bajar.
	if (cuerpo.agachado && estaLibre(cuerpo.pos, mundo, JUGADOR.alto)) cuerpo.agachado = false;
	const sen = Math.sin(entrada.giro);
	const cos = Math.cos(entrada.giro);
	let ax = -sen * entrada.adelante + cos * entrada.derecha;
	let az = -cos * entrada.adelante - sen * entrada.derecha;
	const largo = Math.hypot(ax, az);
	if (largo > 1) {
		ax /= largo;
		az /= largo;
	}
	cuerpo.vel.x = ax * JUGADOR.velocidadVuelo;
	cuerpo.vel.z = az * JUGADOR.velocidadVuelo;
	const subir = (entrada.saltar ? 1 : 0) - (entrada.agachar ? 1 : 0);
	cuerpo.vel.y = subir * JUGADOR.subidaVuelo;
	moverVertical(cuerpo, cuerpo.vel.y * h, mundo);
	// Bajando hasta el suelo: se aterriza.
	if (subir < 0 && cuerpo.enSuelo) cuerpo.volando = false;
	moverHorizontal(cuerpo, 'x', cuerpo.vel.x * h, mundo, false);
	moverHorizontal(cuerpo, 'z', cuerpo.vel.z * h, mundo, false);
}

function moverVertical(cuerpo: Cuerpo, dy: number, mundo: Solidos) {
	cuerpo.pos.y += dy;
	const alto = altoDe(cuerpo);
	const hits = chocaCon(cajaDelCuerpo(cuerpo.pos, alto), mundo);
	cuerpo.enSuelo = false;
	if (!hits.length) return;
	if (dy < 0) {
		cuerpo.pos.y = Math.max(...hits.map((c) => c.max.y));
		cuerpo.enSuelo = true;
	} else {
		cuerpo.pos.y = Math.min(...hits.map((c) => c.min.y)) - alto;
	}
	cuerpo.vel.y = 0;
}

function moverHorizontal(cuerpo: Cuerpo, eje: 'x' | 'z', d: number, mundo: Solidos, enSuelo: boolean, borde = false) {
	if (d === 0) return;
	if (borde && haySoporte(cuerpo.pos, mundo)) {
		// Recorta el paso hasta que la huella siga apoyada (si ya no lo estaba, no se corrige nada).
		const signo = Math.sign(d);
		while (d !== 0 && !haySoporte({ ...cuerpo.pos, [eje]: cuerpo.pos[eje] + d }, mundo))
			d = Math.abs(d) <= RECORTE ? 0 : d - signo * RECORTE;
		if (d === 0) return;
	}
	const alto = altoDe(cuerpo);
	const antes = cuerpo.pos[eje];
	cuerpo.pos[eje] += d;
	const hits = chocaCon(cajaDelCuerpo(cuerpo.pos, alto), mundo);
	if (!hits.length) return;

	// Subir un escalón: si lo que estorba no pasa de un bloque y arriba hay espacio.
	if (enSuelo) {
		const tope = Math.max(...hits.map((c) => c.max.y));
		const subir = tope - cuerpo.pos.y;
		if (subir > 0 && subir <= JUGADOR.escalon + EPS) {
			const arriba = { ...cuerpo.pos, y: tope };
			if (estaLibre(arriba, mundo, alto)) {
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
