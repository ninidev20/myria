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
