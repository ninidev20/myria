// El cubo de cada bloque para la barra y los botones: el mismo pixel art del bloque puesto, con la
// misma luz y el mismo tono de la escena, visto en tres cuartos. TypeScript puro, sin DOM.
//
// - Se dibuja al tamaño justo en que se ve (40 píxeles de ancho), y no más grande para que el
//   navegador lo encoja: al encoger se borran las juntas y quedan solo los brillos.
// - Cada cara es un bloque entero de su textura llevado de 32 a 20 píxeles sin promediar: los
//   ladrillos y las piedras se vuelven a dibujar chicos, con la junta de un píxel entera.
// - Con un rombo de dos por uno (40 × 20) la cámara mira 30° hacia abajo, y el lado de un cubo se ve
//   de 20·√2·cos 30° = 24 píxeles: con 20 saldría achatado. Todo junto: 40 × 44.
// - Se ven la cara de arriba y dos sin sol directo, que es como uno encuentra casi siempre un
//   bloque puesto: con el sol de frente la pizarra se pone verdosa.
import { AMBAR, BASALTO, JADE, MARFIL, PIZARRA, VIDRIO } from '@myria/nucleo';
import { LUZ } from './luz';
import { CANTO, columnas, Lienzo, pintar, POR_METRO, type NombreTextura, type RGB } from './pixeles';

export const ANCHO_CUBO = 40;
export const ALTO_CUBO = 44;
/** Lado de una cara, en píxeles del cubo. */
const M = ANCHO_CUBO / 2;
/** Filas de cada lado: las 24 que se ven y una que tapa el rombo, para que no quede rendija. */
const H = ALTO_CUBO - M + 1;

type Bloque = {
	arriba: NombreTextura;
	lados: NombreTextura;
	/** Cuál de los dieciséis bloques de la textura se muestra: uno que la represente bien. */
	trozo: readonly [number, number];
	/** El jade: cubierta de pasto que asoma sobre la tierra. */
	labio?: boolean;
	vidrio?: boolean;
	hiladas?: boolean;
};
const igual = (t: NombreTextura, trozo: Bloque['trozo'], mas: Partial<Bloque> = {}): Bloque => ({ arriba: t, lados: t, trozo, ...mas });
const BLOQUES: Record<number, Bloque> = {
	[MARFIL]: igual('marfil', [0, 3]),
	[PIZARRA]: igual('pizarra', [1, 2], { hiladas: true }),
	[JADE]: { arriba: 'pasto', lados: 'tierra', trozo: [1, 2], labio: true },
	[AMBAR]: igual('ambar', [1, 1], { hiladas: true }),
	[BASALTO]: igual('basalto', [1, 1]),
	[VIDRIO]: igual('vidrio', [0, 0], { vidrio: true })
};

const lineal = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const srgb = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const lineales = (h: string) => [1, 3, 5].map((i) => lineal(parseInt(h.slice(i, i + 2), 16)));

/** Luz que recibe una cara plana según hacia dónde mira: cielo, sol y relleno. */
function luzDe(n: readonly [number, number, number]): number[] {
	const [arriba, abajo] = [lineales(LUZ.cielo.arriba), lineales(LUZ.cielo.abajo)];
	const punto = (v: readonly number[]) => Math.max(0, v[0] * n[0] + v[1] * n[1] + v[2] * n[2]);
	const [sol, relleno] = [LUZ.sol, LUZ.relleno].map((l) => lineales(l.color).map((c) => c * l.intensidad * punto(l.hacia)));
	const k = 0.5 + 0.5 * n[1];
	return [0, 1, 2].map((c) => (LUZ.cielo.intensidad * (abajo[c] + (arriba[c] - abajo[c]) * k) + sol[c] + relleno[c]) / Math.PI);
}
const CARAS = { arriba: luzDe([0, 1, 0]), izquierda: luzDe([-1, 0, 0]), derecha: luzDe([0, 0, 1]) };

/** El ajuste de tono de la escena (`NeutralToneMapping` de three.js), para llegar al mismo color. */
function tono(c: number[]): RGB {
	const x = Math.min(...c);
	const resta = x < 0.08 ? x - 6.25 * x * x : 0.04;
	c = c.map((v) => v - resta);
	const pico = Math.max(...c);
	if (pico >= 0.76) {
		const nuevo = 1 - 0.0576 / (pico - 0.52);
		const g = 1 - 1 / (0.15 * (pico - nuevo) + 1);
		c = c.map((v) => ((v * nuevo) / pico) * (1 - g) + nuevo * g);
	}
	return [Math.round(srgb(c[0])), Math.round(srgb(c[1])), Math.round(srgb(c[2]))];
}

type Muestra = { c: RGB; a: number };
type Cara = { alto: number; d: Uint8Array };

type Caras = { tapa: Cara; pared: Cara };
const nueva = (alto: number): Cara => ({ alto, d: new Uint8Array(M * alto * 4) });

/** Un bloque de la textura (32 × 32) en M × `alto` píxeles: en cada uno queda el color más repetido. */
function reducir(t: NombreTextura, [bx, by]: Bloque['trozo'], alto: number): Cara {
	const l = pintar(t);
	const f = nueva(alto);
	const P = POR_METRO;
	const cuentas = Array.from({ length: M * alto }, () => new Map<number, number>());
	for (let y = 0; y < P; y++)
		for (let x = 0; x < P; x++) {
			const i = ((by * P + y) * l.w + bx * P + x) * 4;
			const c = cuentas[Math.floor((y * alto) / P) * M + Math.floor((x * M) / P)];
			const k = ((l.d[i] << 24) | (l.d[i + 1] << 16) | (l.d[i + 2] << 8) | l.d[i + 3]) >>> 0;
			c.set(k, (c.get(k) ?? 0) + 1);
		}
	cuentas.forEach((c, n) => {
		const [k] = [...c].reduce((a, b) => (b[1] > a[1] ? b : a));
		f.d.set([k >>> 24, (k >>> 16) & 255, (k >>> 8) & 255, k & 255], n * 4);
	});
	return f;
}

/**
 * Pizarra y ámbar: se leen los ladrillos de la textura (dónde cortan y de qué tono es cada uno) y
 * se vuelven a poner en pequeño, con su junta de un píxel, su filo de luz y nada más.
 */
function ladrillos(t: NombreTextura, [bx, by]: Bloque['trozo'], alto: number, filo: boolean): Cara {
	const l = pintar(t);
	const f = nueva(alto);
	const P = POR_METRO;
	const en = (x: number, y: number) => {
		const i = ((by * P + y) * l.w + bx * P + x) * 4;
		return [l.d[i], l.d[i + 1], l.d[i + 2]];
	};
	const junta = en(0, 0);
	const esJunta = (c: number[]) => c.every((v, q) => v === junta[q]);
	const hilada = alto / 4;
	// Tan chicos, un ladrillo muy claro junto a uno muy oscuro se lee como mancha: se acercan un poco
	// al tono medio de los ladrillos (sin contar las juntas).
	const medio = [0, 0, 0];
	let n = 0;
	for (let i = 0; i < l.d.length; i += 4) if (!esJunta([l.d[i], l.d[i + 1], l.d[i + 2]])) (n++, medio.forEach((_, q) => (medio[q] += l.d[i + q])));
	const suave = (c: number[]) => c.map((v, q) => Math.round(v * 0.65 + (medio[q] / n) * 0.35));
	for (let h = 0; h < 4; h++) {
		const cortes = Array.from({ length: P }, (_, x) => x).filter((x) => [3, 4, 5, 6].every((y) => esJunta(en(x, h * 8 + y))));
		const bordes = [-1, ...cortes, P];
		for (let k = 0; k < bordes.length - 1; k++) {
			const [a, b] = [bordes[k] + 1, bordes[k + 1]];
			const veces = new Map<string, number>();
			for (let x = a; x < b; x++) for (let y = 2; y < 7; y++) veces.set(en(x, h * 8 + y).join(), (veces.get(en(x, h * 8 + y).join()) ?? 0) + 1);
			if (!veces.size) continue;
			const cuerpo = [...veces].reduce((m, n) => (n[1] > m[1] ? n : m))[0].split(',').map(Number);
			const tono = suave(cuerpo);
			const luz = en(Math.min(b - 1, a + 2), h * 8 + 7);
			const [u0, u1] = [Math.floor((a * M) / P), k === bordes.length - 2 ? M : Math.floor((b * M) / P)];
			for (let u = u0; u < u1; u++) for (let v = 1; v < hilada; v++) f.d.set([...(filo && v === hilada - 1 ? luz : tono), 255], ((h * hilada + v) * M + u) * 4);
		}
		for (let v = 0; v < hilada; v++)
			for (let u = 0; u < M; u++) if (!f.d[((h * hilada + v) * M + u) * 4 + 3]) f.d.set([...junta, 255], ((h * hilada + v) * M + u) * 4);
	}
	return f;
}

/** Basalto: el mismo dibujo de columnas, hecho desde el principio con piedras más chicas. */
function basalto(): Caras {
	const l = columnas(2 * M, M / 3);
	const trozo = (x0: number, y0: number, alto: number) => {
		const f = nueva(alto);
		for (let v = 0; v < alto; v++) for (let u = 0; u < M; u++) f.d.set(l.d.subarray(((y0 + v) * l.w + x0 + u) * 4, ((y0 + v) * l.w + x0 + u) * 4 + 4), (v * M + u) * 4);
		return f;
	};
	return { tapa: trozo(M, 0, M), pared: trozo(0, 0, H - 1) };
}

/** El píxel (u, v) de una cara, con su canto y su luz. `v` crece hacia arriba. */
function muestra(f: Cara, canto: number, u: number, v: number, luz: number[], sombra = 1): Muestra {
	const i = (v * M + u) * 4;
	const oscuro = v === 0 || u === M - 1;
	const claro = !oscuro && (v === f.alto - 1 || u === 0);
	const k = sombra * (1 - 0.5 * canto * +oscuro + 0.3 * canto * +claro);
	return { c: tono([0, 1, 2].map((q) => lineal(f.d[i + q]) * k * luz[q])), a: f.d[i + 3] };
}

/** Pinta encima de lo que haya, respetando la transparencia (el vidrio). */
function encima(l: Lienzo, x: number, y: number, { c, a }: Muestra, fuerza = 1) {
	const i = (y * l.w + x) * 4;
	const [n, v] = [(a / 255) * fuerza, l.d[i + 3] / 255];
	const s = n + v * (1 - n);
	if (!s) return;
	const m = (q: number) => Math.round((c[q] * n + l.d[i + q] * v * (1 - n)) / s);
	l.px(x, y, [m(0), m(1), m(2)], Math.round(s * 255));
}

/** Alto del labio de pasto sobre la tierra, en píxeles, con su onda (como en cesped.ts). */
const labio = (u: number) => 5 + Math.round(0.7 * Math.sin(u * 0.62) + 0.5 * Math.cos(u * 1.4));

function dibujar(id: number): Lienzo {
	const l = new Lienzo(ANCHO_CUBO, ALTO_CUBO, false);
	const b = BLOQUES[id] ?? BLOQUES[1];
	// Las filas de los lados son 24, seis por hilada; la de más la tapa el rombo.
	const { tapa, pared }: Caras =
		id === BASALTO
			? basalto()
			: b.hiladas
				? { tapa: ladrillos(b.arriba, b.trozo, M, false), pared: ladrillos(b.lados, b.trozo, H - 1, true) }
				: { tapa: reducir(b.arriba, b.trozo, M), pared: reducir(b.lados, b.trozo, H - 1) };
	const pasto = b.labio ? reducir(b.arriba, b.trozo, H - 1) : pared;
	const canto = CANTO[b.lados] ?? 0;
	const lado = (derecha: boolean, u: number, y: number): Muestra => {
		const luz = derecha ? CARAS.derecha : CARAS.izquierda;
		const v = Math.min(y, H - 2);
		if (!b.labio) return muestra(pared, canto, u, v, luz);
		const bajo = H - 2 - v - labio(derecha ? u + M : u);
		if (bajo < 0) return muestra(pasto, 0, u, v, luz, bajo === -1 ? 0.65 : 1);
		// La tierra va metida bajo el pasto: sombra justo debajo y un píxel menos en las orillas.
		const orilla = derecha ? u === M - 1 : u === 0;
		return orilla ? { c: [0, 0, 0], a: 0 } : muestra(pared, 0, u, v, luz, bajo < 1 ? 0.55 : 1);
	};
	// `y` crece hacia arriba: los lados van abajo y el rombo ocupa las 20 filas de arriba.
	const lados = (atras: boolean, fuerza: number) => {
		for (const derecha of [false, true])
			for (let u = 0; u < M; u++) {
				const pie = (derecha !== atras ? u : M - 1 - u) >> 1;
				for (let y = 0; y < H; y++) encima(l, derecha ? M + u : u, pie + y + (atras ? M / 2 : 0), lado(derecha, u, y), fuerza);
			}
	};
	const rombo = (dy: number, fuerza: number) => {
		for (let y = 0; y < M; y++)
			for (let x = 0; x < ANCHO_CUBO; x++) {
				const [a, c] = [(x + 0.5 - M) / 2, y + 0.5];
				const [u, w] = [c + a, c - a];
				if (u < 0 || w < 0 || u >= M || w >= M) continue;
				// Los dos filos de atrás llevan la luz del canto y los dos de adelante, la sombra.
				encima(l, x, dy + M - 1 - y, muestra(tapa, canto, Math.floor(u), M - 1 - Math.floor(w), CARAS.arriba), fuerza);
			}
	};
	if (b.vidrio) {
		// Por el vidrio se ven, más suaves, el fondo y las dos caras de atrás.
		rombo(0, 0.45);
		lados(true, 0.45);
	}
	lados(false, 1);
	rombo(H - 1, 1);
	return l;
}

const hechos = new Map<number, Lienzo>();
/** El cubo de un material (su id), dibujado la primera vez que se pide. */
export function cubo(id: number): Lienzo {
	let l = hechos.get(id);
	if (!l) hechos.set(id, (l = dibujar(id)));
	return l;
}
