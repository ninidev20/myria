// Pixel art de Myria, pintado con código: no se descarga nada. Es TypeScript puro (sin DOM ni motor
// 3D) y se prueba con bun test. Arte propio, hecho para Myria.
//
// - 32 píxeles por metro. Cada textura mide 128 × 128: cuatro bloques por lado, así dos bloques
//   vecinos no salen iguales, y se repite sin costuras (todo se pinta dando la vuelta al borde).
// - Se pinta por escalones de una rampa corta (de sombra a luz) y no por mezclas: manchas limpias,
//   sin ruido suelto. El tono promedio de cada una es distinto, para reconocerlas de lejos.
// - `x` crece a la derecha e `y` hacia arriba, como en las coordenadas de textura.

export const POR_METRO = 32;
export const LADO_TEXTURA = 128;

export type RGB = readonly [number, number, number];
type Rampa = readonly RGB[];

const hex = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rampa = (...c: string[]): Rampa => c.map(hex);

/** Azar repetible (mulberry32): el mismo dibujo siempre. */
export class Azar {
	private s: number;
	constructor(semilla: number) {
		this.s = semilla >>> 0;
	}
	n(): number {
		this.s = (this.s + 0x6d2b79f5) >>> 0;
		let t = this.s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	}
	/** Entero de 0 a n − 1. */
	e(n: number): number {
		return Math.floor(this.n() * n);
	}
	entre(a: number, b: number): number {
		return a + this.n() * (b - a);
	}
}

export class Lienzo {
	readonly d: Uint8Array<ArrayBuffer>;
	constructor(
		readonly w: number,
		readonly h: number,
		/** Las texturas dan la vuelta al borde; los dibujos sueltos (plantas) se cortan. */
		readonly vuelta = true
	) {
		this.d = new Uint8Array(w * h * 4);
	}
	private i(x: number, y: number): number {
		if (this.vuelta) {
			x = ((x % this.w) + this.w) % this.w;
			y = ((y % this.h) + this.h) % this.h;
		} else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
		return (y * this.w + x) * 4;
	}
	px(x: number, y: number, c: RGB, a = 255) {
		const i = this.i(x, y);
		if (i < 0) return;
		this.d[i] = c[0];
		this.d[i + 1] = c[1];
		this.d[i + 2] = c[2];
		this.d[i + 3] = a;
	}
	caja(x: number, y: number, w: number, h: number, c: RGB, a = 255) {
		for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, a);
	}
	/** Dibujo por filas de arriba abajo: cada letra es un color y el espacio no pinta. */
	sello(x: number, y: number, filas: readonly string[], colores: Record<string, RGB>) {
		filas.forEach((f, r) => [...f].forEach((l, i) => colores[l] && this.px(x + i, y + filas.length - 1 - r, colores[l])));
	}
}

/** Escalones de una rampa por píxel: se pinta con números y al final se pasa a color. */
class Escalones {
	readonly v: Int8Array;
	constructor(
		readonly n: number,
		base: number
	) {
		this.v = new Int8Array(n * n).fill(base);
	}
	private i(x: number, y: number) {
		const n = this.n;
		return (((y % n) + n) % n) * n + (((x % n) + n) % n);
	}
	leer(x: number, y: number) {
		return this.v[this.i(x, y)];
	}
	poner(x: number, y: number, k: number) {
		this.v[this.i(x, y)] = k;
	}
	mover(x: number, y: number, dk: number) {
		this.v[this.i(x, y)] += dk;
	}
	pintar(r: Rampa): Lienzo {
		const l = new Lienzo(this.n, this.n);
		for (let i = 0; i < this.v.length; i++) {
			const c = r[Math.max(0, Math.min(r.length - 1, this.v[i]))];
			l.d[i * 4] = c[0];
			l.d[i * 4 + 1] = c[1];
			l.d[i * 4 + 2] = c[2];
			l.d[i * 4 + 3] = 255;
		}
		return l;
	}
}

/** Manchas suaves que se repiten sin costura, de 0 a 1. `px`, `py`: tamaño de la mancha. */
function manchas(n: number, px: number, py: number, z: Azar): (x: number, y: number) => number {
	const a = n / px;
	const b = n / py;
	const g = Array.from({ length: a * b }, () => z.n());
	const s = (t: number) => t * t * (3 - 2 * t);
	return (x, y) => {
		const u = x / px;
		const v = y / py;
		const i = Math.floor(u);
		const j = Math.floor(v);
		const p = (di: number, dj: number) => g[((j + dj) % b) * a + ((i + di) % a)];
		const fu = s(u - i);
		const fv = s(v - j);
		return (p(0, 0) * (1 - fu) + p(1, 0) * fu) * (1 - fv) + (p(0, 1) * (1 - fu) + p(1, 1) * fu) * fv;
	};
}

/** Celdas irregulares sin costura: la más cercana, y cuánto falta para la vecina (0 en la junta). */
function celdas(n: number, paso: number, desorden: number, z: Azar) {
	const c = n / paso;
	const pts: [number, number][] = [];
	for (let j = 0; j < c; j++)
		for (let i = 0; i < c; i++)
			pts.push([(i + 0.5 + (j % 2 ? 0.25 : -0.25) + (z.n() - 0.5) * desorden) * paso, (j + 0.5 + (z.n() - 0.5) * desorden) * paso]);
	const vuelta = (d: number) => (d > n / 2 ? d - n : d < -n / 2 ? d + n : d);
	return (x: number, y: number) => {
		let d1 = 1e9;
		let d2 = 1e9;
		let id = 0;
		let dx = 0;
		let dy = 0;
		// Solo las celdas de alrededor: con desorden menor que 1 la vecina nunca está más lejos.
		const ci = Math.floor(x / paso);
		const cj = Math.floor(y / paso);
		for (let q = 0; q < 25; q++) {
			const k = ((cj + Math.floor(q / 5) - 2 + c) % c) * c + ((ci + (q % 5) - 2 + c) % c);
			const ax = vuelta(x + 0.5 - pts[k][0]);
			const ay = vuelta(y + 0.5 - pts[k][1]);
			const d = ax * ax + ay * ay;
			if (d < d1) {
				d2 = d1;
				d1 = d;
				id = k;
				dx = ax;
				dy = ay;
			} else if (d < d2) d2 = d;
		}
		return { id, junta: Math.sqrt(d2) - Math.sqrt(d1), dx, dy };
	};
}

const N = LADO_TEXTURA;
const cada = (f: (x: number, y: number) => void) => {
	for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(x, y);
};

/** Grieta que baja en zigzag, con su filo de luz al lado. */
function grieta(e: Escalones, z: Azar, x: number, y: number, largo: number, sombra: number, luz: number) {
	const lado = z.e(2) ? 1 : -1;
	for (let i = 0; i < largo; i++) {
		e.poner(x, y, sombra);
		e.poner(x + 1, y - 1, luz);
		const p = z.e(5);
		if (p < 2) x += lado;
		else if (p === 2) x -= lado;
		if (p !== 1) y--;
	}
}

/** Las columnas del basalto en un lienzo de `n` píxeles, con piedras de unos `paso` píxeles. */
export function columnas(n: number, paso: number): Lienzo {
	const z = new Azar(130);
	const e = new Escalones(n, 2);
	const c = celdas(n, paso, 0.55, z);
	const g = manchas(n, paso / 2, paso / 2, z);
	const tonos = Array.from({ length: (n / paso) ** 2 }, () => [1, 2, 2, 3, 3, 2][z.e(6)]);
	const escala = paso / 8;
	for (let y = 0; y < n; y++)
		for (let x = 0; x < n; x++) {
			const { id, junta, dx, dy } = c(x, y);
			if (junta < Math.max(1.1 * escala, 0.85)) {
				e.poner(x, y, 0);
				continue;
			}
			let t = tonos[id];
			const borde = junta < Math.max(2.7 * escala, 2.1);
			if (borde && dy - dx > 1.4 * escala) t += 2;
			else if (borde && dy - dx < -1.4 * escala) t -= 1;
			else if (g(x, y) > 0.78) t += 1;
			e.poner(x, y, Math.max(1, t));
		}
	return e.pintar(rampa('#33284d', '#4c3f6e', '#66568d', '#8371aa', '#a493c8', '#cfc1ea'));
}

const PINTAR = {
	/** Cerámica marfil: placa clara y lisa, con vetas, picaduras y algún rombo tallado. */
	marfil() {
		const z = new Azar(41);
		const e = new Escalones(N, 3);
		const g = manchas(N, 16, 4, z);
		const f = manchas(N, 8, 2, z);
		cada((x, y) => {
			// Vetas acostadas y, en cada bloque, el brillo del esmalte en diagonal.
			const v = g(x, y) * 0.6 + f(x, y) * 0.4;
			const s = (Math.floor(x / 32) * 7 + Math.floor(y / 32) * 11) % 13;
			const d = (x % 32) + (y % 32) - 34 - s;
			const brillo = (d >= 0 && d < 5) || (d >= 8 && d < 10);
			e.poner(x, y, (v < 0.3 ? 2 : 3) + (brillo ? 1 : 0));
		});
		for (let i = 0; i < 20; i++) {
			// Picadura: un hoyo de dos píxeles con luz en el borde de abajo.
			const x = z.e(N);
			const y = z.e(N);
			const w = 1 + z.e(3);
			for (let k = 0; k < w; k++) {
				e.poner(x + k, y, 1);
				e.poner(x + k, y - 1, 5);
			}
		}
		for (const [bx, by] of [[0, 2], [2, 0], [3, 3]]) grieta(e, z, bx * 32 + 8 + z.e(14), by * 32 + 28, 9 + z.e(6), 1, 5);
		// El rombo de Myria, tallado en uno de cada dieciséis bloques.
		const [cx, cy] = [32 + 15, 32 + 15];
		for (let j = -8; j <= 9; j++)
			for (let i = -8; i <= 9; i++) {
				const d = Math.abs(i - 0.5) + Math.abs(j - 0.5);
				if (d === 8 || d === 4) e.poner(cx + i, cy + j, i + j < 1 ? 1 : 5);
				else if (d === 7 || d === 3) e.poner(cx + i, cy + j, i + j < 1 ? 4 : 2);
			}
		return e.pintar(rampa('#8c7059', '#b59574', '#dcc49c', '#e8d4ae', '#f3e4c4', '#fff8e4'));
	},

	/** Pizarra azul: lajas en hiladas de un cuarto de metro, cada una con su filo. */
	pizarra() {
		const z = new Azar(7);
		const e = new Escalones(N, 2);
		const g = manchas(N, 8, 4, z);
		for (let hilada = 0; hilada < 16; hilada++) {
			const y0 = hilada * 8;
			const x0 = (hilada % 2) * 8 + z.e(3);
			const cortes: number[] = [0];
			while (N - cortes[cortes.length - 1] > 22) cortes.push(cortes[cortes.length - 1] + 11 + z.e(8));
			cortes.push(N);
			for (let k = 0; k < cortes.length - 1; k++) {
				const [a, b] = [cortes[k], cortes[k + 1]];
				const tono = [2, 2, 3, 3, 1][z.e(5)];
				const muesca = z.e(4) === 0;
				for (let y = 0; y < 8; y++)
					for (let i = a; i < b; i++) {
						const x = x0 + i;
						const v = g((x + N) % N, y0 + y);
						let t = tono + (v > 0.68 ? 1 : v < 0.3 ? -1 : 0);
						if (y === 7) t = tono + 2;
						if (y === 1) t = tono - 1;
						if (y === 0 || i === b - 1) t = 0;
						if (muesca && y <= 1 && i > b - 5) t = 0;
						e.poner(x, y0 + y, Math.max(0, t));
					}
			}
		}
		return e.pintar(rampa('#1c3a47', '#2b5563', '#3a6f7c', '#4d8a94', '#6aa9ad', '#93cbc8'));
	},

	/** Pasto visto desde arriba: manchas anchas y tranquilas, briznas sueltas, trébol y alguna florcita. */
	pasto() {
		const z = new Azar(23);
		const e = new Escalones(N, 2);
		const g = manchas(N, 32, 32, z);
		const f = manchas(N, 8, 8, z);
		cada((x, y) => {
			const v = g(x, y) * 0.6 + f(x, y) * 0.4;
			e.poner(x, y, v > 0.62 ? 3 : v < 0.36 ? 1 : 2);
		});
		for (let i = 0; i < 230; i++) {
			// Brizna: dos o tres píxeles un escalón más claros, con su sombra al pie.
			const x = z.e(N);
			const y = z.e(N);
			const base = e.leer(x, y);
			const h = 2 + z.e(2);
			const l = z.e(3) - 1;
			for (let k = 0; k < h; k++) e.poner(x + (k === h - 1 ? l : 0), y + k, base + 1);
			e.poner(x + 1, y, base - 1);
		}
		const l = e.pintar(rampa('#467f39', '#54903e', '#619e43', '#6fac49', '#82bb52', '#98ca60'));
		const trebol = hex('#86c25c');
		const sombra = hex('#467f39');
		for (let i = 0; i < 8; i++) l.sello(z.e(N), z.e(N), [' a a ', 'aabaa', ' bab ', ' aas '], { a: trebol, b: hex('#619e43'), s: sombra });
		for (const c of ['#fff6de', '#ffd45e', '#f4a9c4']) l.sello(z.e(N), z.e(N), [' p ', 'pcp', ' ps'], { p: hex(c), c: hex('#f0a93c'), s: sombra });
		return l;
	},

	/** Tierra: vetas acostadas, piedritas y raíces. */
	tierra() {
		const z = new Azar(5);
		const e = new Escalones(N, 2);
		const g = manchas(N, 16, 8, z);
		const f = manchas(N, 8, 4, z);
		cada((x, y) => {
			const v = g(x, y) * 0.55 + f(x, y) * 0.45;
			e.poner(x, y, v > 0.6 ? 3 : v < 0.38 ? 1 : 2);
		});
		for (let i = 0; i < 90; i++) {
			// Terrón: tres o cuatro píxeles de luz con su sombra debajo.
			const x = z.e(N);
			const y = z.e(N);
			const w = 2 + z.e(3);
			const base = e.leer(x, y);
			for (let k = 0; k < w; k++) {
				e.poner(x + k, y, base + 1);
				e.poner(x + k, y - 1, base - 1);
			}
		}
		const l = e.pintar(rampa('#4b2d27', '#6b4231', '#87573b', '#a36f49', '#bf8c5e'));
		const piedra = { a: hex('#c9b7a6'), b: hex('#9c8a86'), c: hex('#6d5d64'), s: hex('#4b2d27') };
		for (let i = 0; i < 9; i++) l.sello(z.e(N), z.e(N), [' aab ', 'aabbc', 'abbcc', ' sss '], piedra);
		for (let i = 0; i < 12; i++) l.sello(z.e(N), z.e(N), ['ab', 'bc', 'ss'], piedra);
		// Raíces finas.
		for (let i = 0; i < 5; i++) {
			let x = z.e(N);
			let y = z.e(N);
			for (let k = 0; k < 13; k++) {
				l.px(x, y, hex(k < 8 ? '#d9b27c' : '#bf8c5e'));
				l.px(x, y - 1, piedra.s);
				x++;
				y += z.e(3) - 1;
			}
		}
		// Un caracol dormido en la tierra, de los que ya no caminan.
		l.sello(74, 41, [' aaaa  ', 'abbbba ', 'abaaba ', 'abab ba', 'abbbbba', ' aaaaa '], { a: hex('#e6d0a8'), b: hex('#8c7059') });
		return l;
	},

	/** Cerámica ámbar: ladrillo vidriado de medio metro, trabado. */
	ambar() {
		const z = new Azar(88);
		const e = new Escalones(N, 2);
		const g = manchas(N, 8, 4, z);
		for (let hilada = 0; hilada < 16; hilada++)
			for (let k = 0; k < 8; k++) {
				const x0 = k * 16 + (hilada % 2) * 8;
				const y0 = hilada * 8;
				const tono = [2, 2, 3, 3, 3, 4, 1][z.e(7)];
				for (let y = 0; y < 8; y++)
					for (let x = 0; x < 16; x++) {
						const v = g((x0 + x) % N, y0 + y);
						let t = tono + (v > 0.72 ? 1 : v < 0.26 ? -1 : 0);
						if (y === 7 || x === 0) t = tono + 1;
						if (y === 1 || x === 14) t = tono - 1;
						if (y === 0 || x === 15) t = 0;
						e.poner(x0 + x, y0 + y, Math.max(0, t));
					}
				// Brillo del vidriado.
				if (z.e(3) === 0) {
					const x = x0 + 2 + z.e(4);
					for (const [i, j] of [[0, 5], [1, 5], [2, 5], [0, 4]]) e.poner(x + i, y0 + j, 5);
				}
			}
		return e.pintar(rampa('#8a4420', '#b8651f', '#db8a29', '#efa93b', '#fcc85d', '#ffeaa8'));
	},

	/** Basalto lila: columnas vistas de frente, juntas hondas y filo arriba a la izquierda. */
	basalto: () => columnas(N, 8),

	/** Vidrio turquesa: marco firme por bloque, casi nada en el centro y dos reflejos. */
	vidrio() {
		const l = new Lienzo(N, N);
		const claro = hex('#d8fff6');
		const medio = hex('#6fd6cd');
		const hondo = hex('#2a9aa0');
		cada((x, y) => {
			const [i, j] = [x % 32, y % 32];
			const orilla = Math.min(i, j, 31 - i, 31 - j);
			if (orilla === 0) l.px(x, y, i === 0 || j === 31 ? medio : hondo, 235);
			else if (orilla === 1) l.px(x, y, i === 1 || j === 30 ? claro : medio, 190);
			else l.px(x, y, medio, 70);
		});
		for (let bj = 0; bj < 4; bj++)
			for (let bi = 0; bi < 4; bi++) {
				const s = ((bi * 3 + bj * 5) % 4) * 2;
				const raya = (x: number, y: number, n: number, w: number) => {
					for (let k = 0; k < n; k++) for (let q = 0; q < w; q++) l.px(bi * 32 + x + k + q, bj * 32 + y + k, claro, 170);
				};
				raya(5 + s, 15, 10, 3);
				raya(11 + s, 14, 7, 1);
				raya(19 - s, 5, 5, 2);
			}
		return l;
	},

	/** Agua: red de luz sobre turquesa. */
	agua() {
		const z = new Azar(61);
		const e = new Escalones(N, 2);
		const c = celdas(N, 16, 0.8, z);
		const g = manchas(N, 16, 8, z);
		const w = Math.PI / 32;
		cada((x, y) => {
			// Las celdas se tuercen con una onda que también se repite: así la red no sale de panal.
			const tx = x + 3 * Math.sin(y * w * 2) + 2 * Math.sin(y * w * 5);
			const ty = y + 3 * Math.sin(x * w * 2 + 1) + 2 * Math.sin(x * w * 6);
			const { junta } = c((tx + N) % N, (ty + N) % N);
			const v = g(x, y);
			e.poner(x, y, junta < 1 && v > 0.42 ? 5 : junta < 2 && v > 0.25 ? 4 : junta < 3 ? 3 : v > 0.62 ? 1 : 2);
		});
		return e.pintar(rampa('#1b6f86', '#23879a', '#2fa1ab', '#48bdbd', '#7ad8d0', '#d2fbf0'));
	},

	/** Agua que cae: hilos de espuma a lo largo, de largos distintos. */
	caida() {
		const z = new Azar(52);
		const e = new Escalones(N, 2);
		const g = manchas(N, 4, 32, z);
		cada((x, y) => {
			const v = g(x, y);
			e.poner(x, y, v > 0.66 ? 3 : v < 0.34 ? 1 : 2);
		});
		for (let i = 0; i < 120; i++) {
			const x = z.e(N);
			const y = z.e(N);
			const h = 8 + z.e(34);
			const w = 1 + z.e(2);
			for (let k = 0; k < h; k++) for (let q = 0; q < w; q++) e.poner(x + q, y + k, k < 3 ? 5 : k > h - 4 ? 3 : 4);
		}
		return e.pintar(rampa('#1b6f86', '#2a93a3', '#3fb0b6', '#6cd0ca', '#a4ebe0', '#e9fffa'));
	},

	// --- Texturas que tiñen: van en grises claros y el color lo pone el material de cada pieza. ---

	/** Corteza: tiras a lo largo con surcos. */
	corteza() {
		const z = new Azar(19);
		const e = new Escalones(N, 2);
		const g = manchas(N, 4, 32, z);
		const f = manchas(N, 8, 16, z);
		cada((x, y) => {
			const v = g(x, y) * 0.65 + f(x, y) * 0.35;
			e.poner(x, y, v > 0.62 ? 3 : v > 0.42 ? 2 : v > 0.3 ? 1 : 0);
		});
		cada((x, y) => {
			if (e.leer(x, y) === 0 && e.leer(x - 1, y) >= 2) e.poner(x - 1, y, 4);
		});
		return e.pintar(rampa('#7d746f', '#a89f98', '#cdc5bd', '#e8e1d8', '#ffffff'));
	},

	/** Hojas: miles de hojitas encimadas, más claras las de arriba. */
	hojas() {
		const z = new Azar(77);
		const e = new Escalones(N, 0);
		const formas = [
			[' cc ', 'cbba', ' ba '],
			['cc  ', 'bbb ', ' baa'],
			['  cc', ' bbb', 'aab '],
			[' c ', 'cbb', 'bba', ' a ']
		];
		for (let i = 0; i < 1500; i++) {
			const capa = Math.floor((i / 1500) * 3);
			const x = z.e(N);
			const y = z.e(N);
			formas[z.e(4)].forEach((f, r) => [...f].forEach((l, k) => l !== ' ' && e.poner(x + k, y - r, capa + 'abc'.indexOf(l))));
		}
		return e.pintar(rampa('#64796c', '#8ba38c', '#b4c8aa', '#dce8c9', '#ffffff'));
	},

	/** Piedra tallada para arcos y rocas. */
	talla() {
		const z = new Azar(301);
		const e = new Escalones(N, 3);
		const g = manchas(N, 8, 4, z);
		const f = manchas(N, 16, 8, z);
		cada((x, y) => {
			const v = g(x, y) * 0.5 + f(x, y) * 0.5;
			e.poner(x, y, v > 0.6 ? 4 : v < 0.3 ? 2 : 3);
		});
		for (let i = 0; i < 46; i++) {
			const x = z.e(N);
			const y = z.e(N);
			e.poner(x, y, 1);
			e.poner(x + 1, y, z.e(2) ? 1 : 3);
			e.poner(x, y - 1, 5);
		}
		for (let i = 0; i < 5; i++) grieta(e, z, z.e(N), z.e(N), 8 + z.e(8), 1, 5);
		return e.pintar(rampa('#a0938e', '#bcafa7', '#dbd0c6', '#e6dcd1', '#f0e7dc', '#ffffff'));
	},

	/** Madera de una pieza (tablas, vigas, postes): veta larga, nudos y alguna raja. */
	madera() {
		const z = new Azar(63);
		const e = new Escalones(N, 2);
		const g = manchas(N, 32, 2, z);
		const f = manchas(N, 64, 4, z);
		cada((x, y) => {
			const v = g(x, y) * 0.6 + f(x, y) * 0.4;
			e.poner(x, y, v > 0.6 ? 3 : v < 0.38 ? 1 : 2);
		});
		for (let i = 0; i < 22; i++) {
			// Raja fina con su filo de luz debajo.
			const x = z.e(N);
			const y = z.e(N);
			const w = 6 + z.e(16);
			for (let k = 0; k < w; k++) {
				e.poner(x + k, y, 0);
				if (k > 1) e.poner(x + k, y - 1, 3);
			}
		}
		for (let i = 0; i < 9; i++) {
			const x = z.e(N);
			const y = z.e(N);
			['  aaa  ', ' a...a ', 'a.aaa.a', ' a...a ', '  aaa  '].forEach((fila, r) => [...fila].forEach((l, k) => l !== ' ' && e.poner(x + k, y - r, l === 'a' ? 0 : 2)));
		}
		return e.pintar(rampa('#9a8a80', '#c4b5a8', '#dfd3c6', '#f1e8dc', '#ffffff'));
	},

	/** Tela: trama en diagonal y pliegues suaves. */
	tela() {
		const z = new Azar(29);
		const e = new Escalones(N, 2);
		const g = manchas(N, 8, 32, z);
		cada((x, y) => {
			const v = g(x, y);
			e.poner(x, y, (v > 0.66 ? 3 : v < 0.34 ? 1 : 2) + ((x + y) % 4 === 0 && (x - y + N) % 8 === 0 ? -1 : 0));
		});
		return e.pintar(rampa('#c9bdb6', '#dcd2c8', '#eee6dc', '#ffffff'));
	},

	/** Cristal: facetas en diagonal con destellos. */
	cristal() {
		const z = new Azar(97);
		const e = new Escalones(N, 2);
		const c = celdas(N, 16, 0.9, z);
		cada((x, y) => {
			const { id, junta, dx, dy } = c(x, (y + x) % N);
			let t = 1 + ((id * 7) % 3);
			if (dx + dy > 0) t += 1;
			if (junta < 1.2) t = 5;
			e.poner(x, y, t);
		});
		return e.pintar(rampa('#8f86a0', '#aaa0bb', '#c6bdd6', '#ded6ea', '#f0eaf8', '#ffffff'));
	},

	/** Tablas de madera acostadas, de un cuarto de metro. */
	tablas() {
		const z = new Azar(14);
		const e = new Escalones(N, 2);
		const g = manchas(N, 32, 2, z);
		for (let t = 0; t < 16; t++) {
			const tono = [2, 2, 3, 2, 1][z.e(5)];
			const corte = z.e(N);
			for (let y = 0; y < 8; y++)
				for (let x = 0; x < N; x++) {
					const v = g(x, t * 8 + y);
					let k = tono + (v > 0.66 ? 1 : v < 0.32 ? -1 : 0);
					if (y === 7) k = tono + 1;
					if (y === 0 || x === corte) k = 0;
					e.poner(x, t * 8 + y, Math.max(0, k));
				}
			// Clavos junto al corte y un nudo de vez en cuando.
			for (const dx of [-3, 3]) e.poner(corte + dx, t * 8 + 4, 0), e.poner(corte + dx, t * 8 + 5, 4);
			if (z.e(3) === 0) {
				const x = corte + 30 + z.e(50);
				for (const [i, j] of [[0, 3], [1, 3], [2, 3], [-1, 4], [3, 4], [0, 5], [1, 5], [2, 5]]) e.poner(x + i, t * 8 + j, 0);
			}
		}
		return e.pintar(rampa('#8d7f78', '#bfb1a6', '#dcd0c4', '#f0e7dc', '#ffffff'));
	}
} satisfies Record<string, () => Lienzo>;

export type NombreTextura = keyof typeof PINTAR;
export const TEXTURAS = Object.keys(PINTAR) as NombreTextura[];

/** Cuánto se marca, en cada bloque, el canto de un píxel (luz arriba, sombra abajo). Sin nombre: nada. */
export const CANTO: Partial<Record<NombreTextura, number>> = { marfil: 0.9, pizarra: 0.5, ambar: 0.5, basalto: 0.5 };

const hechas = new Map<NombreTextura, Lienzo>();
/** Una textura, pintada la primera vez que se pide. */
export function pintar(nombre: NombreTextura): Lienzo {
	let l = hechas.get(nombre);
	if (!l) hechas.set(nombre, (l = PINTAR[nombre]()));
	return l;
}

/** Color promedio (sRGB), para lo que se ve muy de lejos y para las pruebas. */
export function promedio(l: Lienzo): RGB {
	const s = [0, 0, 0];
	let n = 0;
	for (let i = 0; i < l.d.length; i += 4) {
		if (!l.d[i + 3]) continue;
		for (let c = 0; c < 3; c++) s[c] += l.d[i + c];
		n++;
	}
	return [s[0] / n, s[1] / n, s[2] / n];
}

// --- Plantas: dibujos sueltos sobre fondo transparente, a los mismos 32 píxeles por metro. ---

const VERDES = rampa('#275234', '#336b35', '#4b8a3b', '#6fab48', '#9cca5e', '#d3e990');
/** El pasto suelto usa los verdes del suelo, un poco más claros en la punta: así no hace ruido. */
const MATAS = rampa('#467f39', '#54903e', '#64a146', '#7ab550', '#97c95f');
const JADES = rampa('#1d4a4a', '#28685c', '#37896d', '#58ab7f', '#8ccd9a', '#c8efc0');

/** Hoja que sale de (x, y) y se curva: ancha abajo y en punta, con luz por un lado. */
function hoja(l: Lienzo, x: number, y: number, dx: number, alto: number, ancho: number, r: Rampa, base: number, caida = 0) {
	const pasos = Math.ceil(Math.hypot(dx, alto) * 1.6);
	for (let k = 0; k <= pasos; k++) {
		const t = k / pasos;
		const cx = x + dx * Math.pow(t, 1.5);
		const cy = y + alto * (t - caida * t * t * t);
		const w = Math.max(1, Math.round(ancho * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.72))));
		const claro = t > 0.72 ? 1 : 0;
		for (let i = 0; i < w; i++) {
			const u = w === 1 ? 0.5 : i / (w - 1);
			const e = base + claro + (u < 0.34 ? 1 : u > 0.7 ? -1 : 0) - (t < 0.2 ? 1 : 0);
			l.px(Math.round(cx - w / 2 + i), Math.round(cy), r[Math.max(0, Math.min(r.length - 1, e))]);
		}
	}
}

const PLANTAR = {
	/** Roseta: hojas carnosas que se abren desde el centro. */
	'roseta-jade'() {
		const l = new Lienzo(48, 40, false);
		for (const [dx, h, c] of [[-21, 15, 0.5], [21, 14, 0.5], [-16, 23, 0.25], [16, 24, 0.25], [-9, 30, 0.1], [10, 29, 0.1], [0, 34, 0]]) hoja(l, 24, 5, dx, h, 7, JADES, 2, c);
		for (const [dx, h] of [[-12, 13], [12, 12], [-5, 17], [6, 16]]) hoja(l, 24, 4, dx, h, 6, JADES, 3, 0.3);
		return l;
	},
	/** Lanzas: varas altas y finas. */
	'mata-lanzas'() {
		const l = new Lienzo(40, 40, false);
		const z = new Azar(9);
		for (let i = 0; i < 17; i++) hoja(l, 14 + z.e(13), 5, z.entre(-13, 13), 18 + z.e(16), 2 + z.e(2), VERDES, 1 + (i > 9 ? 1 : 0) + z.e(2), 0.12);
		return l;
	},
	/** Helecho: frondas en arco con hojuelas a los lados. */
	'helecho-terraza'() {
		const l = new Lienzo(48, 46, false);
		for (const [dx, h, c, b] of [[-21, 26, 0.55, 1], [21, 25, 0.55, 1], [-13, 36, 0.28, 2], [14, 35, 0.28, 2], [-3, 39, 0.12, 3], [-17, 15, 0.6, 3], [17, 14, 0.6, 3]])
			for (let k = 0; k <= 26; k++) {
				const t = k / 26;
				const x = 24 + dx * Math.pow(t, 1.3);
				const y = 6 + h * (t - c * t * t * t);
				l.px(Math.round(x), Math.round(y), VERDES[b]);
				const n = Math.round(5 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)));
				if (k % 2) for (let q = 1; q <= n; q++) {
					l.px(Math.round(x - q), Math.round(y + q * 0.4), VERDES[Math.min(5, b + (q === n ? 2 : 1))]);
					l.px(Math.round(x + q), Math.round(y - q * 0.3), VERDES[Math.min(5, b + (q === n ? 1 : 0))]);
				}
			}
		return l;
	},
	/** Flores de marfil sobre hojas bajas. */
	'flores-marfil'() {
		const l = new Lienzo(46, 40, false);
		const z = new Azar(31);
		for (let i = 0; i < 13; i++) hoja(l, 16 + z.e(14), 5, z.entre(-17, 17), 9 + z.e(12), 3, VERDES, 1 + z.e(2), 0.3);
		const p = { p: hex('#fff6de'), s: hex('#d3b88f'), c: hex('#f0a93c'), b: hex('#ffffff') };
		for (const [x, y] of [[7, 21], [16, 29], [27, 32], [36, 24], [22, 20], [31, 15], [12, 13]]) {
			for (let k = 5; k < y; k++) l.px(Math.round(23 + (x + 2 - 23) * (k / y)), k, VERDES[2]);
			l.sello(x, y, [' bp  ', 'bppps', 'ppcps', ' pss ', '  s  '], p);
		}
		return l;
	},
	/** Mata de pasto (medio metro de ancho, un tercio de alto). */
	mata() {
		const l = new Lienzo(16, 12, false);
		const brizna = (x: number, lado: number, h: number, b: number) => {
			for (let k = 0; k < h; k++) {
				const t = k / (h - 1);
				const cx = x + Math.round(lado * t * t);
				l.px(cx, k, MATAS[t < 0.3 ? b - 1 : t > 0.8 ? b + 1 : b]);
				if (t < 0.55) l.px(cx + 1, k, MATAS[b - 1]);
			}
		};
		for (const [x, d, h, b] of [[3, -3, 6, 2], [12, 3, 7, 2], [5, -2, 9, 2], [10, 2, 10, 2], [7, 1, 12, 3], [8, -1, 8, 3], [6, -4, 5, 3], [11, 1, 5, 3]]) brizna(x, d, h, b);
		return l;
	},
	/** Tallo de flor con dos hojitas. */
	tallo() {
		const l = new Lienzo(9, 9, false);
		for (let y = 0; y < 8; y++) l.px(4, y, VERDES[y < 3 ? 1 : 2]);
		for (const [x, y] of [[3, 2], [2, 3], [5, 3], [6, 4]]) l.px(x, y, VERDES[3]);
		return l;
	},
	/** Corola en claro: el color lo pone cada flor. */
	corola() {
		const l = new Lienzo(5, 5, false);
		l.sello(0, 0, ['  a  ', ' aaa ', 'aacab', ' aab ', '  b  '], { a: hex('#ffffff'), b: hex('#d9cfc8'), c: hex('#ffd98a') });
		return l;
	}
} satisfies Record<string, () => Lienzo>;

export type NombrePlanta = keyof typeof PLANTAR;
export const DIBUJOS_PLANTA = Object.keys(PLANTAR) as NombrePlanta[];

/** Un dibujo suelto. Lo transparente guarda el color promedio, para que de lejos no salga un borde oscuro. */
export function plantar(nombre: NombrePlanta): Lienzo {
	const l = PLANTAR[nombre]();
	const c = promedio(l);
	for (let i = 0; i < l.d.length; i += 4) if (!l.d[i + 3]) for (let k = 0; k < 3; k++) l.d[i + k] = c[k];
	return l;
}
