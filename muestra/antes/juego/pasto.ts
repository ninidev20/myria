// Dónde brota el pasto y las flores. Es TypeScript puro (se prueba con bun test).
//
// El pasto crece encima de cada bloque de jade que tiene aire arriba y que no está tapado por
// una losa del decorado. Lo que pone el jugador cuenta igual: un jade nuevo echa pasto y un bloque
// encima lo quita, porque la escena vuelve a pedir los brotes del sector que cambió.
// Las posiciones salen de un azar fijo por celda: el mismo mundo siempre se ve igual.
import { AIRE, JADE, LADO, type Terreno } from '@myria/nucleo';
import { solido } from './cesped';

/** Lo que se aparta una brizna del canto redondeado del césped en un lado al aire. */
export const BORDE_AL_AIRE = 0.08;

/** Cada brote son 6 números seguidos: x, y, z, giro, tamaño y tono (0 a 1). */
export const CAMPOS = 6;

export type Densidad = {
	/** Matas de pasto por metro cuadrado. */
	pasto: number;
	/** Flores por metro cuadrado. */
	flores: number;
};

export type Brotes = { pasto: Float32Array; flores: Float32Array };

/** Azar repetible (mulberry32) sembrado con la celda. */
function azarDe(x: number, y: number, z: number, sal: number) {
	let s = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(sal, 2654435761)) >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Cuántos brotes le tocan a una celda: la parte entera siempre y la fracción por azar. */
const cuantos = (densidad: number, azar: () => number) => Math.floor(densidad) + (azar() < densidad % 1 ? 1 : 0);

export function brotesDeSector(
	terreno: Terreno,
	sx: number,
	sy: number,
	sz: number,
	densidad: Densidad,
	tapadas: ReadonlySet<string> = new Set()
): Brotes {
	const pasto: number[] = [];
	const flores: number[] = [];
	const x0 = sx * LADO;
	const y0 = sy * LADO;
	const z0 = sz * LADO;
	for (let x = x0; x < x0 + LADO; x++)
		for (let y = y0; y < y0 + LADO; y++)
			for (let z = z0; z < z0 + LADO; z++) {
				if (terreno.leer(x, y, z) !== JADE || terreno.leer(x, y + 1, z) !== AIRE) continue;
				if (tapadas.has(`${x},${y},${z}`)) continue;
				const azar = azarDe(x, y, z, 1);
				// En un lado al aire el césped se redondea: las briznas no deben flotar sobre el canto.
				const lado = (dx: number, dz: number, margen: number) =>
					solido(terreno.leer(x + dx, y, z + dz)) ? margen : Math.max(margen, BORDE_AL_AIRE);
				const brotar = (lista: number[], n: number, margen: number) => {
					const x0 = lado(-1, 0, margen);
					const x1 = lado(1, 0, margen);
					const z0 = lado(0, -1, margen);
					const z1 = lado(0, 1, margen);
					for (let i = 0; i < n; i++)
						lista.push(
							x + x0 + azar() * (1 - x0 - x1),
							y + 1,
							z + z0 + azar() * (1 - z0 - z1),
							azar() * Math.PI * 2,
							0.75 + azar() * 0.55,
							azar()
						);
				};
				brotar(pasto, cuantos(densidad.pasto, azar), 0.02);
				brotar(flores, cuantos(densidad.flores, azar), 0.12);
			}
	return { pasto: new Float32Array(pasto), flores: new Float32Array(flores) };
}
