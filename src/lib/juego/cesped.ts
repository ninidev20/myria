// Bloque de jade con volumen: cuerpo de tierra un poco retraído y una cubierta gruesa de césped
// con labio ondulado, flanco abombado y canto redondeado (perfil de Arais, Terreno.md del paquete
// «Myria-Klarihel-v2»). Es TypeScript puro: se prueba con bun test.
//
// - El perfil solo se retrae en los lados que dan al aire. Hacia un vecino sólido el bloque llega
//   al borde de la celda, así dos céspedes vecinos se juntan sin pared ni bisel por dentro.
// - Cada esquina se resuelve con la ocupación 2×2 que la rodea: redonda (convexa), recta (sigue
//   la pared del vecino), cóncava (muesca alrededor de la esquina) o llena.
// - Donde dos perfiles distintos se tocan (césped junto a tierra tapada, jade junto a un cubo de
//   otro material, una celda encima de otra) se cierra la diferencia con una cara de transición:
//   nunca queda una rendija por la que se vea el vacío.
// - Las ondas del labio salen de la posición en el mundo, así dos celdas (y dos sectores) calculan
//   el mismo borde.
import { AIRE, esTransparente, JADE, type Terreno } from '@myria/nucleo';

/** Segmentos por esquina redonda y por lado (menos en calidad baja, sin perder el escalón). */
export type Detalle = { curva: number; lado: number };
export const DETALLES = {
	bajo: { curva: 2, lado: 3 },
	medio: { curva: 3, lado: 5 },
	alto: { curva: 4, lado: 8 }
} satisfies Record<string, Detalle>;

/** Lo que el mallado necesita para escribir triángulos (lo da malla.ts). */
export interface Salida {
	vertice(p: Vec, n: Vec, ao: number): number;
	triangulo(superficie: number, a: number, b: number, c: number): void;
}

export type Vec = [number, number, number];

const PASTO = 2; // pasto-superior
const TIERRA = 3; // tierra-lateral
/** Suma del retranqueo y el radio de la esquina redonda en todo el perfil. */
const R = 0.13;

/** Un anillo del perfil: altura, retranqueo en los lados al aire, si ondula, y su sombra. */
type Anillo = { y: number; dentro: number; onda: boolean; ao: number };

const PIE: Anillo[] = [
	{ y: 0, dentro: 0.085, onda: false, ao: 0.9 },
	{ y: 0.04, dentro: 0.045, onda: false, ao: 0.95 }
];
const BASE: Anillo = { y: 0, dentro: 0.045, onda: false, ao: 1 };
const TIERRA_ALTA: Anillo[] = [
	{ y: 0.72, dentro: 0.045, onda: false, ao: 1 },
	{ y: 0.795, dentro: 0.045, onda: true, ao: 0.62 }
];
const CUBIERTA: Anillo[] = [
	{ y: 0.795, dentro: 0.045, onda: true, ao: 0.78 },
	{ y: 0.808, dentro: 0.016, onda: true, ao: 0.9 },
	{ y: 0.838, dentro: 0, onda: true, ao: 1 },
	{ y: 0.945, dentro: 0, onda: false, ao: 1 },
	{ y: 0.983, dentro: 0.017, onda: false, ao: 1 },
	{ y: 1, dentro: 0.055, onda: false, ao: 1 }
];
const TECHO: Anillo = { y: 1, dentro: 0.045, onda: false, ao: 1 };

/** Bandas del perfil de una celda según tenga aire arriba y abajo. */
export function bandas(arriba: boolean, abajo: boolean): { tierra: Anillo[]; pasto: Anillo[] } {
	const tierra = [...(abajo ? PIE : [BASE]), ...(arriba ? TIERRA_ALTA : [TECHO])];
	return { tierra, pasto: arriba ? CUBIERTA : [] };
}

/** Onda del labio, en coordenadas del mundo (igual en cualquier celda o sector). */
export const onda = (x: number, z: number) => 0.022 * Math.sin(9 * x + 6 * z) + 0.012 * Math.cos(19 * x - 17 * z);

type Tipo = 'redonda' | 'rectaX' | 'rectaZ' | 'concava' | 'llena';

/** Esquinas en orden (vistas desde arriba): (1,1), (0,1), (0,0), (1,0). */
const ESQUINAS: [number, number][] = [
	[1, 1],
	[0, 1],
	[0, 0],
	[1, 0]
];

export const solido = (v: number) => v !== AIRE && !esTransparente(v);

type Celda = {
	x: number;
	y: number;
	z: number;
	/** ¿Hay sólido al lado? Orden: +x, +z, -x, -z. */
	lados: boolean[];
	tipos: Tipo[];
};

function celda(t: Terreno, x: number, y: number, z: number): Celda {
	const s = (dx: number, dz: number) => solido(t.leer(x + dx, y, z + dz));
	const lados = [s(1, 0), s(0, 1), s(-1, 0), s(0, -1)];
	const tipos = ESQUINAS.map(([cx, cz]) => {
		const dx = cx ? 1 : -1;
		const dz = cz ? 1 : -1;
		const a = s(dx, 0);
		const b = s(0, dz);
		if (!a && !b) return 'redonda';
		if (!a) return 'rectaX';
		if (!b) return 'rectaZ';
		return s(dx, dz) ? 'llena' : 'concava';
	}) as Tipo[];
	return { x, y, z, lados, tipos };
}

/** Lado (índice en `lados`) que toca la esquina c por su eje x o z. */
const ladoX = (c: number) => (ESQUINAS[c][0] ? 0 : 2);
const ladoZ = (c: number) => (ESQUINAS[c][1] ? 1 : 3);

/**
 * Puntos (a, b) de una esquina, medidos desde la esquina hacia dentro en x y en z, del lado x al
 * lado z. Con `i` = retranqueo del anillo.
 */
function puntosEsquina(tipo: Tipo, i: number, k: number): [number, number][] {
	const p: [number, number][] = [];
	for (let j = 0; j <= k; j++) {
		const t = j / k;
		const th = (t * Math.PI) / 2;
		if (tipo === 'redonda') p.push([R - (R - i) * Math.cos(th), R - (R - i) * Math.sin(th)]);
		else if (tipo === 'rectaX') p.push([i, R * (1 - t)]);
		else if (tipo === 'rectaZ') p.push([R * t, i]);
		else if (tipo === 'concava') p.push([i * Math.sin(th), i * Math.cos(th)]);
		else p.push([0, 0]);
	}
	return p;
}

type Contorno = {
	/** Puntos (x, z) en coordenadas del mundo, en orden alrededor de la celda. */
	pts: [number, number][];
	/** ¿El tramo de pts[j] a pts[j+1] es pared visible (y no el borde con un vecino)? */
	pared: boolean[];
};

/**
 * Contorno horizontal de una celda con retranqueo `i`. Mismo número de puntos y mismo orden para
 * cualquier celda: así dos contornos se pueden unir punto a punto.
 */
function contorno(c: { x: number; z: number; lados: boolean[]; tipos: Tipo[] }, i: number, d: Detalle): Contorno {
	const pts: [number, number][] = [];
	const pared: boolean[] = [];
	for (let e = 0; e < 4; e++) {
		const [cx, cz] = ESQUINAS[e];
		const dx = cx ? -1 : 1;
		const dz = cz ? -1 : 1;
		let lista = puntosEsquina(c.tipos[e], i, d.curva);
		// Las esquinas impares entran por su lado z: se recorren al revés.
		if (e % 2) lista = lista.reverse();
		for (const [a, b] of lista) {
			pts.push([c.x + cx + dx * a, c.z + cz + dz * b]);
			pared.push(c.tipos[e] !== 'llena');
		}
		// Lado entre esta esquina y la siguiente.
		const lado = e % 2 ? ladoX(e) : ladoZ(e);
		const visible = !c.lados[lado];
		pared[pared.length - 1] = visible;
		const desde = pts[pts.length - 1];
		const siguiente = (e + 1) % 4;
		const [nx, nz] = ESQUINAS[siguiente];
		let primera = puntosEsquina(c.tipos[siguiente], i, d.curva);
		if (siguiente % 2) primera = primera.reverse();
		const hasta: [number, number] = [c.x + nx + (nx ? -1 : 1) * primera[0][0], c.z + nz + (nz ? -1 : 1) * primera[0][1]];
		for (let j = 1; j < d.lado; j++) {
			const t = j / d.lado;
			pts.push([desde[0] + (hasta[0] - desde[0]) * t, desde[1] + (hasta[1] - desde[1]) * t]);
			pared.push(visible);
		}
	}
	return { pts, pared };
}

/** Contorno de un cubo entero (otro material): las cuatro esquinas llenas. */
const LLENO: Tipo[] = ['llena', 'llena', 'llena', 'llena'];

function cruz(a: Vec, b: Vec, c: Vec): Vec {
	const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
	return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}
const punto = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const largo = (a: Vec) => Math.hypot(a[0], a[1], a[2]);

/** Cuadro plano (cuatro puntos) con su normal hacia `fuera`; omite triángulos sin área. */
function cuadroPlano(s: Salida, sup: number, q: Vec[], fuera: Vec) {
	const n: Vec = [...fuera];
	const idx: (number | undefined)[] = [];
	const indice = (j: number) => (idx[j] ??= s.vertice(q[j], n, 1));
	for (const [a, b, c] of [
		[0, 1, 2],
		[0, 2, 3]
	]) {
		const g = cruz(q[a], q[b], q[c]);
		if (largo(g) < 1e-9) continue;
		if (punto(g, fuera) >= 0) s.triangulo(sup, indice(a), indice(b), indice(c));
		else s.triangulo(sup, indice(a), indice(c), indice(b));
	}
}

/** Malla de una banda: anillos unidos por tiras, con normales suavizadas dentro de la banda. */
function banda(s: Salida, sup: number, c: Celda, anillos: Anillo[], d: Detalle, olas: number[]) {
	if (anillos.length < 2) return;
	const conts = anillos.map((a) => contorno(c, a.dentro, d));
	const n = conts[0].pts.length;
	const pos: Vec[][] = conts.map((ct, k) =>
		ct.pts.map(([x, z], j) => [x, c.y + anillos[k].y + (anillos[k].onda ? olas[j] : 0), z] as Vec)
	);
	const normal: Vec[][] = pos.map((fila) => fila.map(() => [0, 0, 0] as Vec));
	const tris: [number, number, number, number, number, number][] = [];
	const cx = c.x + 0.5;
	const cz = c.z + 0.5;
	for (let k = 0; k + 1 < anillos.length; k++)
		for (let j = 0; j < n; j++) {
			if (!conts[k].pared[j]) continue;
			const j2 = (j + 1) % n;
			const q: [number, number][] = [
				[k, j],
				[k, j2],
				[k + 1, j2],
				[k + 1, j]
			];
			const m = q.map(([a, b]) => pos[a][b]);
			const medio: Vec = [(m[0][0] + m[2][0]) / 2 - cx, 0, (m[0][2] + m[2][2]) / 2 - cz];
			for (const [a, b, e] of [
				[0, 1, 2],
				[0, 2, 3]
			]) {
				let g = cruz(m[a], m[b], m[e]);
				if (largo(g) < 1e-9) continue;
				let t = [q[a], q[b], q[e]];
				if (punto(g, medio) < 0) {
					t = [q[a], q[e], q[b]];
					g = [-g[0], -g[1], -g[2]];
				}
				for (const [ka, ja] of t) {
					const v = normal[ka][ja];
					v[0] += g[0];
					v[1] += g[1];
					v[2] += g[2];
				}
				tris.push([t[0][0], t[0][1], t[1][0], t[1][1], t[2][0], t[2][1]]);
			}
		}
	const idx = new Map<number, number>();
	const indice = (k: number, j: number) => {
		const clave = k * n + j;
		let i = idx.get(clave);
		if (i === undefined) {
			const v = normal[k][j];
			const l = largo(v) || 1;
			i = s.vertice(pos[k][j], [v[0] / l, v[1] / l, v[2] / l], anillos[k].ao);
			idx.set(clave, i);
		}
		return i;
	};
	for (const [k0, j0, k1, j1, k2, j2] of tris) s.triangulo(sup, indice(k0, j0), indice(k1, j1), indice(k2, j2));
}

/** Tapa plana (techo o piso) en abanico desde el centro: el contorno siempre se ve desde el centro. */
function tapa(s: Salida, sup: number, c: Celda, a: Anillo, d: Detalle, arriba: boolean) {
	const ct = contorno(c, a.dentro, d);
	const y = c.y + a.y;
	const n: Vec = [0, arriba ? 1 : -1, 0];
	const centro = s.vertice([c.x + 0.5, y, c.z + 0.5], n, a.ao);
	const idx = ct.pts.map(([x, z]) => s.vertice([x, y, z], n, a.ao));
	for (let j = 0; j < idx.length; j++) {
		const j2 = (j + 1) % idx.length;
		const [x1, z1] = ct.pts[j];
		const [x2, z2] = ct.pts[j2];
		const area = (x1 - c.x - 0.5) * (z2 - c.z - 0.5) - (x2 - c.x - 0.5) * (z1 - c.z - 0.5);
		if (Math.abs(area) < 1e-10) continue;
		// Con y hacia arriba, el triángulo centro→1→2 mira arriba si su área (x, z) es negativa.
		if (area < 0 === arriba) s.triangulo(sup, centro, idx[j], idx[j2]);
		else s.triangulo(sup, centro, idx[j2], idx[j]);
	}
}

/** Lo que sabe una celda de su vecina para cerrar diferencias. */
type Vecina = { valor: number; perfilada: boolean };

export type Consulta = {
	terreno: Terreno;
	/** ¿Esta celda de jade se dibuja con volumen? (no si la tapa una losa o la poza). */
	perfilada(x: number, y: number, z: number): boolean;
	/** Superficie de la cara de un cubo de otro material. */
	superficie(valor: number, arriba: boolean): number;
};

function vecina(q: Consulta, x: number, y: number, z: number): Vecina {
	return { valor: q.terreno.leer(x, y, z), perfilada: q.perfilada(x, y, z) };
}

/** Anillos de una celda de jade perfilada, de abajo arriba, sin repetir la unión de bandas. */
function perfilDe(q: Consulta, x: number, y: number, z: number): Anillo[] {
	const b = bandas(!solido(q.terreno.leer(x, y + 1, z)), !solido(q.terreno.leer(x, y - 1, z)));
	return [...b.tierra, ...b.pasto.slice(1)];
}

/** Retranqueo y altura del perfil en el extremo de un lado, interpolado a una altura. */
function enAltura(lista: { y: number; e: number }[], y: number): number {
	if (y <= lista[0].y) return lista[0].e;
	for (let k = 0; k + 1 < lista.length; k++) {
		const a = lista[k];
		const b = lista[k + 1];
		if (y <= b.y) return b.y === a.y ? b.e : a.e + ((b.e - a.e) * (y - a.y)) / (b.y - a.y);
	}
	return lista[lista.length - 1].e;
}

/**
 * Caras de transición en el plano que una celda comparte con su vecina sólida de al lado, junto a
 * una esquina que no está llena. Cada celda pone las suyas (donde ella sobresale); si la vecina
 * es un cubo de otro material, la celda pone también las del cubo.
 */
function transicionLateral(s: Salida, q: Consulta, c: Celda, propio: Anillo[], conCubierta: boolean) {
	for (let e = 0; e < 4; e++) {
		if (c.tipos[e] === 'llena') continue;
		const [cx, cz] = ESQUINAS[e];
		const dx = cx ? -1 : 1;
		const dz = cz ? -1 : 1;
		// La ola de la esquina: la misma para la celda y para su vecina.
		const ola = onda(c.x + cx, c.z + cz);
		for (const eje of ['x', 'z'] as const) {
			const lado = eje === 'x' ? ladoX(e) : ladoZ(e);
			if (!c.lados[lado]) continue;
			const vx = c.x + (eje === 'x' ? (cx ? 1 : -1) : 0);
			const vz = c.z + (eje === 'z' ? (cz ? 1 : -1) : 0);
			const v = vecina(q, vx, c.y, vz);
			const mio = propio.map((a) => ({ y: c.y + a.y + (a.onda ? ola : 0), e: a.dentro }));
			const suyo = v.perfilada
				? perfilDe(q, vx, c.y, vz).map((a) => ({ y: c.y + a.y + (a.onda ? ola : 0), e: a.dentro }))
				: [
						{ y: c.y, e: 0 },
						{ y: c.y + 1, e: 0 }
					];
			const alturas = [...new Set([...mio, ...suyo].map((p) => p.y))].sort((a, b) => a - b);
			// En el plano compartido: s = distancia a la esquina a lo largo del lado.
			const en = (s: number, y: number): Vec =>
				eje === 'x' ? [c.x + cx, y, c.z + cz + dz * s] : [c.x + cx + dx * s, y, c.z + cz];
			const fuera: Vec = eje === 'x' ? [cx ? 1 : -1, 0, 0] : [0, 0, cz ? 1 : -1];
			const dentro: Vec = [-fuera[0], -fuera[1], -fuera[2]];
			const tramo = (y0: number, y1: number) => {
				const m0 = enAltura(mio, y0);
				const m1 = enAltura(mio, y1);
				const s0 = enAltura(suyo, y0);
				const s1 = enAltura(suyo, y1);
				const ym = (y0 + y1) / 2 - c.y;
				// Sobresale lo propio donde su retranqueo es menor.
				const t = 1e-9;
				if (m0 <= s0 + t && m1 <= s1 + t && (m0 < s0 - t || m1 < s1 - t)) {
					const sup = conCubierta && ym > 0.79 ? PASTO : TIERRA;
					cuadroPlano(s, sup, [en(m0, y0), en(m1, y1), en(s1, y1), en(s0, y0)], fuera);
				} else if (!v.perfilada && s0 <= m0 + t && s1 <= m1 + t && (s0 < m0 - t || s1 < m1 - t)) {
					cuadroPlano(s, q.superficie(v.valor, false), [en(s0, y0), en(s1, y1), en(m1, y1), en(m0, y0)], dentro);
				}
			};
			for (let k = 0; k + 1 < alturas.length; k++) {
				const y0 = alturas[k];
				const y1 = alturas[k + 1];
				const a = enAltura(mio, y0) - enAltura(suyo, y0);
				const b = enAltura(mio, y1) - enAltura(suyo, y1);
				if (a * b < 0) {
					// Los perfiles se cruzan: se parte el tramo en el cruce.
					const ym = y0 + ((y1 - y0) * a) / (a - b);
					tramo(y0, ym);
					tramo(ym, y1);
				} else tramo(y0, y1);
			}
		}
	}
}

/**
 * Cara de transición entre el techo (o el piso) de la celda y la vecina de arriba (o de abajo),
 * cuando las dos son sólidas pero sus contornos no coinciden.
 */
function transicionVertical(s: Salida, q: Consulta, c: Celda, d: Detalle, arriba: boolean) {
	const vy = c.y + (arriba ? 1 : -1);
	const v = vecina(q, c.x, vy, c.z);
	const mio = contorno(c, 0.045, d);
	const otra = v.perfilada ? contorno(celda(q.terreno, c.x, vy, c.z), 0.045, d) : contorno({ ...c, tipos: LLENO }, 0, d);
	const y = c.y + (arriba ? 1 : 0);
	const n = mio.pts.length;
	const cx = c.x + 0.5;
	const cz = c.z + 0.5;
	for (let j = 0; j < n; j++) {
		const j2 = (j + 1) % n;
		const a1 = mio.pts[j];
		const a2 = mio.pts[j2];
		const b1 = otra.pts[j];
		const b2 = otra.pts[j2];
		const quieto = (p: [number, number], r: [number, number]) => Math.abs(p[0] - r[0]) < 1e-9 && Math.abs(p[1] - r[1]) < 1e-9;
		if (quieto(a1, b1) && quieto(a2, b2)) continue;
		const hacia: [number, number] = [(a1[0] + a2[0]) / 2 - cx, (a1[1] + a2[1]) / 2 - cz];
		const dif = (b1[0] + b2[0] - a1[0] - a2[0]) * hacia[0] + (b1[1] + b2[1] - a1[1] - a2[1]) * hacia[1];
		const cuadro: Vec[] = [
			[a1[0], y, a1[1]],
			[a2[0], y, a2[1]],
			[b2[0], y, b2[1]],
			[b1[0], y, b1[1]]
		];
		if (dif < 0) {
			// Lo propio sobresale: se ve su techo (o su piso).
			cuadroPlano(s, arriba ? PASTO : TIERRA, cuadro, [0, arriba ? 1 : -1, 0]);
		} else if (!v.perfilada) {
			// El cubo vecino sobresale: se ve su piso (o su techo).
			cuadroPlano(s, q.superficie(v.valor, !arriba), cuadro, [0, arriba ? -1 : 1, 0]);
		}
	}
}

/** Malla de una celda de jade perfilada. */
export function mallarCesped(s: Salida, q: Consulta, x: number, y: number, z: number, d: Detalle) {
	const c = celda(q.terreno, x, y, z);
	const arriba = !solido(q.terreno.leer(x, y + 1, z));
	const abajo = !solido(q.terreno.leer(x, y - 1, z));
	const { tierra, pasto } = bandas(arriba, abajo);
	// La ola de cada punto sale de su contorno sin retranqueo: todos los anillos de un mismo punto
	// suben lo mismo y la celda vecina calcula igual el punto que comparten.
	const olas = contorno(c, 0, d).pts.map(([px, pz]) => onda(px, pz));
	banda(s, TIERRA, c, tierra, d, olas);
	banda(s, PASTO, c, pasto, d, olas);
	if (arriba) tapa(s, PASTO, c, pasto[pasto.length - 1], d, true);
	else transicionVertical(s, q, c, d, true);
	if (abajo) tapa(s, TIERRA, c, tierra[0], d, false);
	else transicionVertical(s, q, c, d, false);
	transicionLateral(s, q, c, [...tierra, ...pasto.slice(1)], arriba);
}

/** ¿El valor es el del jade con volumen? (lo usa malla.ts para elegir mallado). */
export const esCesped = (v: number) => v === JADE;
