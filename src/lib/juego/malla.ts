// Caras visibles de un sector de 16×16×16, listas para la tarjeta gráfica. Es TypeScript puro
// (no depende del motor 3D) y se prueba con bun test.
//
// - Una malla por sector y no un objeto por cubo; nunca se dibujan caras internas.
// - El vidrio va aparte (transparente). Entre dos vidrios no hay cara; un bloque opaco
//   junto al vidrio sí muestra su cara, para verse a través.
// - Cada vértice lleva oclusión ambiental (las esquinas cóncavas se oscurecen) y un «bisel»:
//   coordenadas por cara para que el sombreado sugiera el microbisel de la cerámica.
import { AIRE, esTransparente, LADO, material, type Terreno } from '@myria/nucleo';

export type Malla = {
	posiciones: Float32Array;
	normales: Float32Array;
	colores: Float32Array;
	/** u, v dentro de la cara (0 a 1) y fuerza del bisel (0 = superficie lisa). */
	bisel: Float32Array;
	aspereza: Float32Array;
	indices: Uint32Array;
	caras: number;
};

export type MallasDeSector = { opaca: Malla; vidrio: Malla };

type Cara = { normal: [number, number, number]; esquinas: [number, number, number][] };

// Esquinas en sentido antihorario visto desde fuera.
const CARAS: Cara[] = [
	{ normal: [1, 0, 0], esquinas: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
	{ normal: [-1, 0, 0], esquinas: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
	{ normal: [0, 1, 0], esquinas: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
	{ normal: [0, -1, 0], esquinas: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
	{ normal: [0, 0, 1], esquinas: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
	{ normal: [0, 0, -1], esquinas: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }
];
const UV: [number, number][] = [
	[0, 0],
	[1, 0],
	[1, 1],
	[0, 1]
];
const BRILLO_AO = [0.55, 0.72, 0.86, 1];

/** sRGB (#RRGGBB) a lineal, que es lo que espera el sombreado. */
export function lineal(hex: string): [number, number, number] {
	const n = parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
		const s = c / 255;
		return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	}) as [number, number, number];
}

const colores = new Map<string, [number, number, number]>();
const colorDe = (hex: string) => {
	let c = colores.get(hex);
	if (!c) colores.set(hex, (c = lineal(hex)));
	return c;
};

class Constructor {
	posiciones: number[] = [];
	normales: number[] = [];
	colores: number[] = [];
	bisel: number[] = [];
	aspereza: number[] = [];
	indices: number[] = [];
	caras = 0;

	cara(x: number, y: number, z: number, c: Cara, color: [number, number, number], fuerzaBisel: number, aspereza: number, ao: number[]) {
		const base = this.posiciones.length / 3;
		for (let i = 0; i < 4; i++) {
			const e = c.esquinas[i];
			this.posiciones.push(x + e[0], y + e[1], z + e[2]);
			this.normales.push(...c.normal);
			const b = BRILLO_AO[ao[i]];
			this.colores.push(color[0] * b, color[1] * b, color[2] * b);
			this.bisel.push(UV[i][0], UV[i][1], fuerzaBisel);
			this.aspereza.push(aspereza);
		}
		// Se parte el cuadro por la diagonal que deja la sombra más pareja.
		if (ao[0] + ao[2] > ao[1] + ao[3]) this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
		else this.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
		this.caras++;
	}

	cerrar(): Malla {
		return {
			posiciones: Float32Array.from(this.posiciones),
			normales: Float32Array.from(this.normales),
			colores: Float32Array.from(this.colores),
			bisel: Float32Array.from(this.bisel),
			aspereza: Float32Array.from(this.aspereza),
			indices: Uint32Array.from(this.indices),
			caras: this.caras
		};
	}
}

/** ¿Se ve la cara de un bloque `propio` que da hacia `vecino`? */
export function caraVisible(propio: number, vecino: number): boolean {
	if (vecino === AIRE) return true;
	if (!esTransparente(vecino)) return false;
	return !esTransparente(propio);
}

export function mallaDeSector(terreno: Terreno, sx: number, sy: number, sz: number): MallasDeSector {
	const opaca = new Constructor();
	const vidrio = new Constructor();
	const ox = sx * LADO;
	const oy = sy * LADO;
	const oz = sz * LADO;
	const solido = (x: number, y: number, z: number) => {
		const v = terreno.leer(x, y, z);
		return v !== AIRE && !esTransparente(v);
	};

	for (let ly = 0; ly < LADO; ly++)
		for (let lz = 0; lz < LADO; lz++)
			for (let lx = 0; lx < LADO; lx++) {
				const x = ox + lx;
				const y = oy + ly;
				const z = oz + lz;
				const v = terreno.leer(x, y, z);
				if (v === AIRE) continue;
				const m = material(v)!;
				const destino = m.opacidad !== undefined ? vidrio : opaca;
				for (const c of CARAS) {
					const [nx, ny, nz] = c.normal;
					if (!caraVisible(v, terreno.leer(x + nx, y + ny, z + nz))) continue;
					const arriba = ny === 1;
					const color = colorDe(arriba && m.superior ? m.superior : m.color);
					// La superficie jade se lee como color liso: sin bisel en su cara de arriba.
					const fuerza = arriba && m.superior ? 0 : m.opacidad !== undefined ? 0.4 : 1;
					const ao = c.esquinas.map((e) => oclusion(solido, x, y, z, c.normal, e));
					destino.cara(x, y, z, c, color, fuerza, m.aspereza, ao);
				}
			}

	return { opaca: opaca.cerrar(), vidrio: vidrio.cerrar() };
}

/** 0 (muy tapada) a 3 (libre), según los bloques que rodean la esquina por fuera de la cara. */
function oclusion(
	solido: (x: number, y: number, z: number) => boolean,
	x: number,
	y: number,
	z: number,
	normal: [number, number, number],
	esquina: [number, number, number]
): number {
	const fuera = [x + normal[0], y + normal[1], z + normal[2]];
	const ejes = [0, 1, 2].filter((i) => normal[i] === 0);
	const lado = ejes.map((i) => (esquina[i] === 1 ? 1 : -1));
	const desplazar = (cambios: [number, number][]) => {
		const p = [...fuera];
		for (const [i, d] of cambios) p[i] += d;
		return solido(p[0], p[1], p[2]);
	};
	const a = desplazar([[ejes[0], lado[0]]]);
	const b = desplazar([[ejes[1], lado[1]]]);
	const c = desplazar([
		[ejes[0], lado[0]],
		[ejes[1], lado[1]]
	]);
	if (a && b) return 0;
	return 3 - (Number(a) + Number(b) + Number(c));
}
