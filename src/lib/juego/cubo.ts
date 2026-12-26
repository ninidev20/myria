// El cubo de cada bloque para la barra y los botones: el mismo pixel art del bloque puesto, con la
// misma luz y el mismo tono de la escena, visto en tres cuartos. TypeScript puro, sin DOM.
//
// Arriba, un rombo de dos por uno (64 × 32) con un bloque entero de su textura, píxel por píxel. A
// los lados, dos paralelogramos. Con ese rombo la cámara mira 30° hacia abajo, y entonces el lado
// de un cubo se ve de 32·√2·cos 30° = 39 píxeles: con 32 saldría achatado. Todo junto: 64 × 71.
import { AMBAR, BASALTO, JADE, MARFIL, PIZARRA, VIDRIO } from '@myria/nucleo';
import { LUZ } from './luz';
import { CANTO, Lienzo, pintar, POR_METRO, type NombreTextura, type RGB } from './pixeles';

export const ANCHO_CUBO = 64;
export const ALTO_CUBO = 71;
const M = POR_METRO;
/** Filas de cada lado: las 39 que se ven y una que tapa el rombo, para que no quede rendija. */
const H = ALTO_CUBO - M + 1;

type Bloque = {
	arriba: NombreTextura;
	lados: NombreTextura;
	/** Cuál de los dieciséis bloques de la textura se muestra: uno que la represente bien. */
	trozo: readonly [number, number];
	/** El jade: cubierta de pasto que asoma sobre la tierra. */
	labio?: boolean;
	vidrio?: boolean;
};
const igual = (t: NombreTextura, trozo: Bloque['trozo'], mas: Partial<Bloque> = {}): Bloque => ({ arriba: t, lados: t, trozo, ...mas });
const BLOQUES: Record<number, Bloque> = {
	[MARFIL]: igual('marfil', [0, 3]),
	[PIZARRA]: igual('pizarra', [1, 1]),
	[JADE]: { arriba: 'pasto', lados: 'tierra', trozo: [1, 2], labio: true },
	[AMBAR]: igual('ambar', [1, 1]),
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
const CARAS = { arriba: luzDe([0, 1, 0]), izquierda: luzDe([0, 0, -1]), derecha: luzDe([0, 0, 1]) };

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

/** El píxel (u, v) de un bloque de la textura, con su canto y su luz. `v` crece hacia arriba. */
function muestra(t: NombreTextura, [bx, by]: Bloque['trozo'], u: number, v: number, luz: number[], sombra = 1): Muestra {
	const canto = CANTO[t] ?? 0;
	const l = pintar(t);
	const i = ((by * M + v) * l.w + bx * M + u) * 4;
	const oscuro = v === 0 || u === M - 1;
	const claro = !oscuro && (v === M - 1 || u === 0);
	const k = sombra * (1 - 0.5 * canto * +oscuro + 0.3 * canto * +claro);
	return { c: tono([0, 1, 2].map((q) => lineal(l.d[i + q]) * k * luz[q])), a: l.d[i + 3] };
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
const labio = (u: number) => 6 + Math.round(0.8 * Math.sin(u * 0.42) + 0.6 * Math.cos(u * 0.9));

function dibujar(id: number): Lienzo {
	const l = new Lienzo(ANCHO_CUBO, ALTO_CUBO, false);
	const b = BLOQUES[id] ?? BLOQUES[1];
	const lado = (derecha: boolean, u: number, v: number): Muestra => {
		const luz = derecha ? CARAS.derecha : CARAS.izquierda;
		if (!b.labio) return muestra(b.lados, b.trozo, u, v, luz);
		const bajo = M - 1 - v - labio(derecha ? u + M : u);
		if (bajo < 0) return muestra(b.arriba, b.trozo, u, v, luz, bajo === -1 ? 0.6 : 1);
		// La tierra va metida bajo el pasto: sombra justo debajo y un píxel menos en las orillas.
		const orilla = derecha ? u === M - 1 : u === 0;
		return orilla ? { c: [0, 0, 0], a: 0 } : muestra(b.lados, b.trozo, u, v, luz, bajo < 2 ? 0.55 : 1);
	};
	// `y` crece hacia arriba: los lados van abajo y el rombo ocupa las 32 filas de arriba.
	const lados = (atras: boolean, fuerza: number) => {
		for (const derecha of [false, true])
			for (let u = 0; u < M; u++) {
				const pie = (derecha !== atras ? u : M - 1 - u) >> 1;
				for (let y = 0; y < H; y++) encima(l, derecha ? M + u : u, pie + y + (atras ? 16 : 0), lado(derecha, u, Math.floor((y * M) / H)), fuerza);
			}
	};
	const rombo = (dy: number, fuerza: number) => {
		for (let y = 0; y < M; y++)
			for (let x = 0; x < ANCHO_CUBO; x++) {
				const [a, c] = [(x + 0.5 - M) / 2, y + 0.5];
				const [u, w] = [c + a, c - a];
				if (u < 0 || w < 0 || u >= M || w >= M) continue;
				// Los dos filos de atrás llevan la luz del canto y los dos de adelante, la sombra.
				encima(l, x, dy + M - 1 - y, muestra(b.arriba, b.trozo, Math.floor(u), M - 1 - Math.floor(w), CARAS.arriba), fuerza);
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
