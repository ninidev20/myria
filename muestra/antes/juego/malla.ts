// Caras visibles de un sector de 16×16×16, listas para la tarjeta gráfica. Es TypeScript puro
// (no depende del motor 3D) y se prueba con bun test.
//
// - Una malla por sector y no un objeto por cubo; nunca se dibujan caras internas.
// - El vidrio va aparte (transparente). Entre dos vidrios no hay cara; un bloque opaco
//   junto al vidrio sí muestra su cara, para verse a través.
// - Las caras se agrupan por superficie del kit (pasto, tierra, piedra crema...), para dibujar
//   cada grupo con su textura; el color sale de la textura y del material, no del vértice.
// - Cada vértice lleva oclusión ambiental (las esquinas cóncavas se oscurecen, en `colores`) y un
//   «bisel»: coordenadas por cara para que el sombreado sugiera el microbisel de la cerámica.
// - El jade se dibuja con volumen (cesped.ts): tierra retraída y cubierta gruesa de césped que se
//   junta con sus vecinos. Los demás materiales siguen siendo cubos.
// - Las caras de arriba tapadas por una losa, un peldaño o la poza van en grupos aparte
//   (`cubierta`), que la escena dibuja un poco hacia atrás en profundidad: así no parpadean contra
//   la losa, y por el bisel redondeado del borde de la losa se ve piso y no el vacío de abajo.
import { AIRE, esTransparente, JADE, LADO, material, type Terreno } from '@myria/nucleo';
import { DETALLES, mallarCesped, type Consulta, type Detalle, type Salida, type Vec } from './cesped';

/** Superficies del kit (texturas/materiales.json), en el orden de sus índices. */
export const SUPERFICIES = [
	'piedra-crema',
	'pizarra-verde-azulada',
	'pasto-superior',
	'tierra-lateral',
	'arcilla-mostaza',
	'piedra-lila',
	'agua-turquesa'
] as const;
export type Superficie = (typeof SUPERFICIES)[number];

/** Qué superficie lleva la cara de un bloque: el jade tiene pasto arriba y tierra a los lados. */
export function superficieDe(valor: number, arriba: boolean): number {
	if (valor === JADE) return arriba ? 2 : 3;
	return [0, 0, 1, 2, 4, 5, 6][valor] ?? 0;
}

export type Grupo = { superficie: number; cubierta: boolean; inicio: number; cuenta: number };

export type Malla = {
	posiciones: Float32Array;
	normales: Float32Array;
	/** Oclusión ambiental (gris) por vértice. */
	colores: Float32Array;
	/** u, v dentro de la cara (0 a 1) y fuerza del bisel (0 = superficie lisa). */
	bisel: Float32Array;
	indices: Uint32Array;
	/** Tramos de `indices` por superficie. */
	grupos: Grupo[];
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

class Constructor implements Salida {
	posiciones: number[] = [];
	normales: number[] = [];
	colores: number[] = [];
	bisel: number[] = [];
	/** Una lista por superficie y otra por superficie cubierta (desde `SUPERFICIES.length`). */
	indices: number[][] = [...SUPERFICIES, ...SUPERFICIES].map(() => []);
	caras = 0;
	/** Triángulos sueltos (los del jade con volumen); las caras de cubo cuentan aparte. */
	triangulos = 0;

	cara(x: number, y: number, z: number, c: Cara, superficie: number, fuerzaBisel: number, ao: number[], cubierta = false) {
		const base = this.posiciones.length / 3;
		for (let i = 0; i < 4; i++) {
			const e = c.esquinas[i];
			this.posiciones.push(x + e[0], y + e[1], z + e[2]);
			this.normales.push(...c.normal);
			const b = BRILLO_AO[ao[i]];
			this.colores.push(b, b, b);
			this.bisel.push(UV[i][0], UV[i][1], fuerzaBisel);
		}
		// Se parte el cuadro por la diagonal que deja la sombra más pareja.
		const destino = this.indices[superficie + (cubierta ? SUPERFICIES.length : 0)];
		if (ao[0] + ao[2] > ao[1] + ao[3]) destino.push(base, base + 1, base + 2, base, base + 2, base + 3);
		else destino.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
		this.caras++;
	}

	vertice(p: Vec, n: Vec, ao: number): number {
		this.posiciones.push(p[0], p[1], p[2]);
		this.normales.push(n[0], n[1], n[2]);
		this.colores.push(ao, ao, ao);
		this.bisel.push(0.5, 0.5, 0);
		return this.posiciones.length / 3 - 1;
	}

	triangulo(superficie: number, a: number, b: number, c: number) {
		this.indices[superficie].push(a, b, c);
		this.triangulos++;
	}

	cerrar(): Malla {
		const grupos: Grupo[] = [];
		let inicio = 0;
		this.indices.forEach((lista, i) => {
			if (!lista.length) return;
			const cubierta = i >= SUPERFICIES.length;
			grupos.push({ superficie: i % SUPERFICIES.length, cubierta, inicio, cuenta: lista.length });
			inicio += lista.length;
		});
		return {
			posiciones: Float32Array.from(this.posiciones),
			normales: Float32Array.from(this.normales),
			colores: Float32Array.from(this.colores),
			bisel: Float32Array.from(this.bisel),
			indices: Uint32Array.from(this.indices.flat()),
			grupos,
			caras: this.caras + this.triangulos / 2
		};
	}
}

/** ¿Se ve la cara de un bloque `propio` que da hacia `vecino`? */
export function caraVisible(propio: number, vecino: number): boolean {
	if (vecino === AIRE) return true;
	if (!esTransparente(vecino)) return false;
	return !esTransparente(propio);
}

export function mallaDeSector(
	terreno: Terreno,
	sx: number,
	sy: number,
	sz: number,
	tapadas: ReadonlySet<string> = new Set(),
	detalle: Detalle = DETALLES.medio,
	oculta?: (x: number, y: number, z: number) => boolean
): MallasDeSector {
	const opaca = new Constructor();
	const vidrio = new Constructor();
	const ox = sx * LADO;
	const oy = sy * LADO;
	const oz = sz * LADO;
	const solido = (x: number, y: number, z: number) => {
		const v = terreno.leer(x, y, z);
		return v !== AIRE && !esTransparente(v);
	};
	const consulta: Consulta = {
		terreno,
		perfilada: (x, y, z) => terreno.leer(x, y, z) === JADE && !tapadas.has(`${x},${y},${z}`),
		superficie: superficieDe
	};

	for (let ly = 0; ly < LADO; ly++)
		for (let lz = 0; lz < LADO; lz++)
			for (let lx = 0; lx < LADO; lx++) {
				const x = ox + lx;
				const y = oy + ly;
				const z = oz + lz;
				const v = terreno.leer(x, y, z);
				if (v === AIRE || oculta?.(x, y, z)) continue;
				if (consulta.perfilada(x, y, z)) {
					mallarCesped(opaca, consulta, x, y, z, detalle);
					continue;
				}
				const m = material(v)!;
				const destino = m.opacidad !== undefined ? vidrio : opaca;
				for (const c of CARAS) {
					const [nx, ny, nz] = c.normal;
					const adyacente = oculta?.(x + nx, y + ny, z + nz) ? AIRE : terreno.leer(x + nx, y + ny, z + nz);
					if (!caraVisible(v, adyacente)) continue;
					const arriba = ny === 1;
					const cubierta = arriba && tapadas.has(`${x},${y},${z}`);
					// El pasto y la tierra son orgánicos: sin microbisel. La cerámica y la piedra sí.
					const fuerza = v === JADE ? 0 : m.opacidad !== undefined ? 0.4 : 1;
					const ao = c.esquinas.map((e) => oclusion(solido, x, y, z, c.normal, e));
					destino.cara(x, y, z, c, superficieDe(v, arriba), fuerza, ao, cubierta);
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
