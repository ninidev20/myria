// Bloques del mundo, guardados por sectores de 16×16×16 celdas. Una celda vale 0 (aire) o el id
// de un material. Solo existen los sectores que tienen algo.
import { AIRE } from './bloques';

export const LADO = 16;
const AREA = LADO * LADO;

export type Celda = readonly [number, number, number];

export const claveSector = (sx: number, sy: number, sz: number) => `${sx},${sy},${sz}`;
export const sectorDe = (x: number, y: number, z: number): Celda => [
	Math.floor(x / LADO),
	Math.floor(y / LADO),
	Math.floor(z / LADO)
];

export class Terreno {
	private sectores = new Map<string, Uint8Array>();

	leer(x: number, y: number, z: number): number {
		const [sx, sy, sz] = sectorDe(x, y, z);
		const sector = this.sectores.get(claveSector(sx, sy, sz));
		if (!sector) return AIRE;
		return sector[indice(x - sx * LADO, y - sy * LADO, z - sz * LADO)];
	}

	poner(x: number, y: number, z: number, valor: number): void {
		const [sx, sy, sz] = sectorDe(x, y, z);
		const clave = claveSector(sx, sy, sz);
		let sector = this.sectores.get(clave);
		if (!sector) {
			if (valor === AIRE) return;
			sector = new Uint8Array(LADO * AREA);
			this.sectores.set(clave, sector);
		}
		sector[indice(x - sx * LADO, y - sy * LADO, z - sz * LADO)] = valor;
	}

	esSolido(x: number, y: number, z: number): boolean {
		return this.leer(x, y, z) !== AIRE;
	}

	/** Claves de los sectores que existen, para dibujarlos. */
	claves(): string[] {
		return [...this.sectores.keys()];
	}

	/** Recorre cada celda con bloque. */
	paraCada(hacer: (x: number, y: number, z: number, valor: number) => void): void {
		for (const [clave, sector] of this.sectores) {
			const [sx, sy, sz] = clave.split(',').map(Number);
			for (let i = 0; i < sector.length; i++) {
				if (sector[i] === AIRE) continue;
				const lx = i % LADO;
				const lz = Math.floor(i / LADO) % LADO;
				const ly = Math.floor(i / AREA);
				hacer(sx * LADO + lx, sy * LADO + ly, sz * LADO + lz, sector[i]);
			}
		}
	}

	/** Caja que contiene todos los bloques: [mínimo, máximo] inclusive, o null si está vacío. */
	limites(): [Celda, Celda] | null {
		const min = [Infinity, Infinity, Infinity];
		const max = [-Infinity, -Infinity, -Infinity];
		this.paraCada((x, y, z) => {
			[x, y, z].forEach((v, i) => {
				min[i] = Math.min(min[i], v);
				max[i] = Math.max(max[i], v);
			});
		});
		if (min[0] === Infinity) return null;
		return [[min[0], min[1], min[2]], [max[0], max[1], max[2]]];
	}

	contar(): number {
		let n = 0;
		this.paraCada(() => n++);
		return n;
	}
}

function indice(x: number, y: number, z: number) {
	return x + z * LADO + y * AREA;
}
