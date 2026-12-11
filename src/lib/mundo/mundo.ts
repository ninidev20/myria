// Mundo de muestra de Myria: tres islas flotantes generadas con una semilla fija.
// Lo usan la escena 3D en vivo de la portada y el script que hace los renders fijos,
// así la imagen de respaldo y la escena en vivo muestran el mismo mundo.
// Todo es original: islas, pista, ruinas y ciudad hechas con bloques y formas simples.

export const PALETA = [
	'#62d9b0', // 0 césped
	'#7a4f3a', // 1 tierra
	'#5c3a2c', // 2 tierra oscura
	'#8c86d6', // 3 piedra
	'#5a52a8', // 4 piedra oscura
	'#ff8a6b', // 5 pista
	'#fff1e6', // 6 línea de salida
	'#4b4aa0', // 7 edificio
	'#b9b4ff', // 8 edificio claro
	'#ffd166', // 9 ventana
	'#4fb3e8', // 10 agua
	'#f2d49b', // 11 arena
	'#6b4a12', // 12 madera
	'#3fbf8f' // 13 hojas
] as const;

export type Prop =
	| { tipo: 'esfera'; x: number; y: number; z: number; r: number; color: number }
	| { tipo: 'rampa'; x: number; y: number; z: number; color: number }
	| { tipo: 'cilindro'; x: number; y: number; z: number; r: number; h: number; color: number };

export type Mundo = { voxeles: Map<string, number>; props: Prop[] };

/** Malla lista para dibujar: triángulos con normales y colores por vértice (0–1). */
export type Malla = { posiciones: number[]; normales: number[]; colores: number[] };

function azar(semilla: number): () => number {
	let a = semilla >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const clave = (x: number, y: number, z: number) => `${x},${y},${z}`;

export function crearMundo(semilla = 20): Mundo {
	const r = azar(semilla);
	const vox = new Map<string, number>();
	const props: Prop[] = [];
	const poner = (x: number, y: number, z: number, c: number) => vox.set(clave(x, y, z), c);
	const quitar = (x: number, y: number, z: number) => vox.delete(clave(x, y, z));

	/** Isla flotante: superficie en `y0`, panza escalonada que se afina hacia abajo. */
	function isla(cx: number, cz: number, radio: number, y0: number, top: number, fondo: number) {
		const celdas: [number, number, number][] = [];
		for (let x = -radio - 1; x <= radio + 1; x++)
			for (let z = -radio - 1; z <= radio + 1; z++) {
				const d = Math.hypot(x, z) + (r() - 0.5) * 0.9;
				if (d > radio) continue;
				const prof = Math.max(1, Math.round((1 - d / radio) * fondo + r() * 1.5));
				poner(cx + x, y0, cz + z, top);
				for (let k = 1; k <= prof; k++) poner(cx + x, y0 - k, cz + z, k > prof * 0.6 ? 2 : 1);
				celdas.push([cx + x, cz + z, d]);
			}
		return celdas;
	}

	function arbol(x: number, y: number, z: number) {
		const alto = 2 + Math.round(r());
		for (let k = 1; k <= alto; k++) poner(x, y + k, z, 12);
		props.push({ tipo: 'esfera', x: x + 0.5, y: y + alto + 1.3, z: z + 0.5, r: 1.4 + r() * 0.5, color: 13 });
	}

	// Aventura: colinas, un estanque, ruinas y una torre.
	const ax = -15, az = -2, ay = 2;
	const celdasA = isla(ax, az, 7, ay, 0, 7);
	for (const [x, z] of celdasA) {
		const colina = Math.round(2.2 * Math.exp(-((x - ax - 3) ** 2 + (z - az + 3) ** 2) / 8));
		for (let k = 1; k <= colina; k++) poner(x, ay + k, z, 0);
		if (colina > 0) poner(x, ay, z, 1);
	}
	for (const [x, z] of celdasA)
		if (Math.hypot(x - (ax - 2), z - (az + 2)) < 2.2) {
			quitar(x, ay, z);
			poner(x, ay - 1, z, 10);
		}
	// torre de piedra hueca
	const tx = ax - 4, tz = az - 3;
	for (let y = 1; y <= 7; y++)
		for (let x = 0; x < 3; x++)
			for (let z = 0; z < 3; z++) {
				const borde = x !== 1 || z !== 1;
				if (borde) poner(tx + x, ay + y, tz + z, y % 3 === 0 ? 4 : 3);
			}
	for (const [x, z] of [
		[0, 0],
		[2, 0],
		[0, 2],
		[2, 2]
	])
		poner(tx + x, ay + 8, tz + z, 3);
	// columnas de ruinas
	for (const [x, z, h] of [
		[3, 2, 3],
		[5, 2, 2],
		[3, 4, 4],
		[5, 4, 1]
	])
		for (let k = 1; k <= h; k++) poner(ax + x, ay + k, az + z, k === h ? 4 : 3);
	arbol(ax - 1, ay, az - 5);
	arbol(ax + 1, ay, az + 5);

	// Carreras: pista en anillo con línea de salida, rampa y un corredor.
	const bx = 11, bz = 5, by = 0;
	const celdasB = isla(bx, bz, 8, by, 0, 8);
	for (const [x, z] of celdasB) {
		const d = Math.hypot(x - bx, z - bz);
		if (d > 4.4 && d < 6.6) poner(x, by, z, x === bx && z > bz ? ((z + x) % 2 === 0 ? 6 : 5) : 5);
	}
	for (let k = -1; k <= 1; k++) poner(bx + k, by, bz + 5, k % 2 === 0 ? 6 : 9);
	props.push({ tipo: 'rampa', x: bx - 6, y: by + 1, z: bz, color: 9 });
	props.push({ tipo: 'esfera', x: bx + 5.5, y: by + 1.6, z: bz - 2.5, r: 0.6, color: 9 });
	props.push({ tipo: 'esfera', x: bx - 2.5, y: by + 1.6, z: bz - 5, r: 0.6, color: 8 });
	arbol(bx, by, bz);
	arbol(bx + 2, by, bz - 1);
	arbol(bx - 1, by, bz + 2);

	// Ciudad: plaza de arena con edificios de alturas distintas y ventanas encendidas.
	const cx = -1, cz = -16, cy = 7;
	isla(cx, cz, 6, cy, 11, 6);
	const lotes: [number, number, number, number, number][] = [
		[-4, -3, 3, 3, 8],
		[0, -4, 3, 2, 5],
		[-4, 1, 2, 3, 4],
		[1, 0, 3, 3, 10],
		[-1, 3, 2, 2, 6],
		[3, -3, 2, 2, 3]
	];
	for (const [x0, z0, w, d, h] of lotes)
		for (let y = 1; y <= h; y++)
			for (let x = 0; x < w; x++)
				for (let z = 0; z < d; z++) {
					const fuera = x === 0 || z === 0 || x === w - 1 || z === d - 1;
					const ventana = fuera && y % 2 === 0 && y < h && r() > 0.35;
					poner(cx + x0 + x, cy + y, cz + z0 + z, ventana ? 9 : y === h ? 8 : 7);
				}
	props.push({ tipo: 'cilindro', x: cx - 2.5, y: cy + 1, z: cz + 4.5, r: 0.6, h: 3, color: 8 });

	// Rocas sueltas que flotan entre las islas.
	for (const [x, y, z] of [
		[-4, 5, 2],
		[3, 9, -6],
		[-9, 9, -11],
		[18, 4, -4],
		[-22, 6, 6]
	]) {
		poner(x, y, z, 3);
		if (r() > 0.4) poner(x + 1, y, z, 4);
		if (r() > 0.5) poner(x, y - 1, z, 4);
	}

	return { voxeles: vox, props };
}

const CARAS: { n: [number, number, number]; v: [number, number, number][] }[] = [
	{ n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
	{ n: [-1, 0, 0], v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
	{ n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
	{ n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
	{ n: [0, 0, 1], v: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
	{ n: [0, 0, -1], v: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] }
];

export function hexARgb(hex: string): [number, number, number] {
	const n = parseInt(hex.slice(1), 16);
	return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Convierte los vóxeles en triángulos, sin las caras que quedan tapadas entre bloques. */
export function mallar(mundo: Mundo): Malla {
	const posiciones: number[] = [];
	const normales: number[] = [];
	const colores: number[] = [];
	for (const [k, c] of mundo.voxeles) {
		const [x, y, z] = k.split(',').map(Number);
		const rgb = hexARgb(PALETA[c]);
		for (const cara of CARAS) {
			if (mundo.voxeles.has(clave(x + cara.n[0], y + cara.n[1], z + cara.n[2]))) continue;
			// sombreado suave por cara: las de abajo un poco más oscuras
			const luz = cara.n[1] < 0 ? 0.75 : 1;
			for (const i of [0, 1, 2, 0, 2, 3]) {
				const v = cara.v[i];
				posiciones.push(x + v[0], y + v[1], z + v[2]);
				normales.push(...cara.n);
				colores.push(rgb[0] * luz, rgb[1] * luz, rgb[2] * luz);
			}
		}
	}
	return { posiciones, normales, colores };
}
