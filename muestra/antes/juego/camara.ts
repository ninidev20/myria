// Dónde va la cámara. Primera persona: en los ojos. Tercera: detrás y un poco encima, se acerca
// al instante si hay pared o techo y vuelve a alejarse suave. La cámara no empuja al jugador:
// su colisión es aparte de la del cuerpo. Sin three.js, para probarla.
import { distanciaLibre, type Caja, type Terreno, type Vec3 } from '@myria/nucleo';

export const TERCERA = {
	/** Distancia detrás de la cabeza cuando no estorba nada. */
	distancia: 3.6,
	/** Cuánto sube el punto de giro sobre los ojos (la mira pasa por encima de la cabeza). */
	alto: 0.45,
	/** Separación de la pared, para no ver a través de ella. */
	margen: 0.3,
	minima: 0.35,
	/** Qué tan rápido recupera distancia (por segundo). */
	recuperar: 5,
	/** Por debajo de esta distancia el avatar se vuelve transparente para no tapar. */
	atenuar: 1.6
};

type Solidos = { terreno: Terreno; obstaculos: readonly Caja[] };

/** El punto alrededor del cual gira la cámara: encima de los ojos, sin meterse en el techo. */
export function pivote(ojos: Vec3, mundo: Solidos): Vec3 {
	const libre = distanciaLibre(ojos, { x: 0, y: 1, z: 0 }, mundo.terreno, mundo.obstaculos, TERCERA.alto + 0.15);
	return { x: ojos.x, y: ojos.y + Math.max(0, Math.min(TERCERA.alto, libre - 0.15)), z: ojos.z };
}

/** Distancia a la que cabe la cámara detrás del pivote, mirando en `dir`. */
export function distanciaMeta(desde: Vec3, dir: Vec3, mundo: Solidos): number {
	const atras = { x: -dir.x, y: -dir.y, z: -dir.z };
	const libre = distanciaLibre(desde, atras, mundo.terreno, mundo.obstaculos, TERCERA.distancia + TERCERA.margen);
	return Math.max(TERCERA.minima, Math.min(TERCERA.distancia, libre - TERCERA.margen));
}

/** Se acerca de golpe (si no, se vería a través de la pared) y se aleja suave. */
export function suavizarDistancia(actual: number, meta: number, dt: number): number {
	if (meta <= actual) return meta;
	return actual + (meta - actual) * Math.min(1, dt * TERCERA.recuperar);
}

export const posicionDeCamara = (desde: Vec3, dir: Vec3, distancia: number): Vec3 => ({
	x: desde.x - dir.x * distancia,
	y: desde.y - dir.y * distancia,
	z: desde.z - dir.z * distancia
});

/** Opacidad del avatar propio: entero de lejos, casi transparente si la cámara se le pega. */
export function opacidadAvatar(distancia: number): number {
	if (distancia >= TERCERA.atenuar) return 1;
	const t = Math.max(0, (distancia - TERCERA.minima) / (TERCERA.atenuar - TERCERA.minima));
	return 0.2 + 0.8 * t;
}

// --- Cámara que sigue a un coche (Vuelta al Faro). ---
// Va detrás y encima del coche, mirando un poco por delante de él. El rumbo de la cámara alcanza al
// del coche con retraso (así se siente la curva) y la distancia se acorta de golpe si hay una barda
// o el faro detrás, igual que la tercera persona. Solo dibuja: nunca toca la simulación.
export const PERSECUCION = {
	distancia: 6.4,
	/** Altura del punto de giro sobre el suelo del coche. */
	pivote: 1.5,
	/** Cuánto sube la cámara sobre el pivote a distancia completa. */
	alto: 1.4,
	/** Hacia dónde mira: metros por delante del coche y altura. */
	adelante: 4,
	mirar: 0.8,
	minima: 1.6,
	margen: 0.4,
	/** Qué tan rápido el rumbo de la cámara alcanza al del coche (por segundo). */
	rumbo: 4,
	/** Si el coche salta más que esto (vuelta a la pista, revancha), la cámara no se arrastra. */
	salto: 4
};

export type Rumbo = { x: number; y: number; z: number; giro: number };

/** El coche avanza hacia -Z con giro 0, como la cámara de three.js. */
export const frenteDe = (giro: number) => ({ x: -Math.sin(giro), z: -Math.cos(giro) });

/** Acerca un ángulo a otro por el camino corto. */
export function acercarAngulo(actual: number, meta: number, t: number): number {
	const d = Math.atan2(Math.sin(meta - actual), Math.cos(meta - actual));
	return actual + d * Math.min(1, Math.max(0, t));
}

/** Dirección (unitaria) desde el pivote hacia donde quiere ir la cámara, para un rumbo dado. */
export function haciaAtras(giro: number): Vec3 {
	const f = frenteDe(giro);
	const largo = Math.hypot(PERSECUCION.distancia, PERSECUCION.alto);
	return { x: (-f.x * PERSECUCION.distancia) / largo, y: PERSECUCION.alto / largo, z: (-f.z * PERSECUCION.distancia) / largo };
}

/** Cuánto cabe la cámara detrás del pivote sin meterse en una barda, el faro o el suelo. */
export function distanciaPersecucion(pivote: Vec3, giro: number, mundo: Solidos): number {
	const largo = Math.hypot(PERSECUCION.distancia, PERSECUCION.alto);
	const libre = distanciaLibre(pivote, haciaAtras(giro), mundo.terreno, mundo.obstaculos, largo + PERSECUCION.margen);
	return Math.max(PERSECUCION.minima, Math.min(largo, libre - PERSECUCION.margen));
}

export type Persecucion = { giro: number; distancia: number; ultimo: { x: number; z: number } | null };

/**
 * Un paso de la cámara de persecución: devuelve dónde va y a qué punto mira. `p` guarda el rumbo y
 * la distancia suavizados entre cuadros.
 */
export function pasoPersecucion(p: Persecucion, coche: Rumbo, mundo: Solidos, dt: number) {
	const salto = !p.ultimo || Math.hypot(coche.x - p.ultimo.x, coche.z - p.ultimo.z) > PERSECUCION.salto;
	p.giro = salto ? coche.giro : acercarAngulo(p.giro, coche.giro, dt * PERSECUCION.rumbo);
	p.ultimo = { x: coche.x, z: coche.z };
	const pivote = { x: coche.x, y: coche.y + PERSECUCION.pivote, z: coche.z };
	const meta = distanciaPersecucion(pivote, p.giro, mundo);
	p.distancia = salto ? meta : suavizarDistancia(p.distancia, meta, dt);
	const atras = haciaAtras(p.giro);
	const f = frenteDe(coche.giro);
	return {
		posicion: { x: pivote.x + atras.x * p.distancia, y: pivote.y + atras.y * p.distancia, z: pivote.z + atras.z * p.distancia },
		mira: { x: coche.x + f.x * PERSECUCION.adelante, y: coche.y + PERSECUCION.mirar, z: coche.z + f.z * PERSECUCION.adelante }
	};
}
