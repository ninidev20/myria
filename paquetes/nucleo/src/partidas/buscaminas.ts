// Buscaminas cooperativo: el tablero es el piso. Caminar no revela nada; se revela o se marca a
// propósito, y se gana o se pierde en equipo. Las minas solo las conoce el anfitrión: a los demás
// les llega lo revelado. Las minas se esconden en la primera casilla que alguien abre, lejos de
// ella, así el primer clic siempre es seguro.
import { AMBAR, JADE, MARFIL, PIZARRA } from '../bloques';
import { caja } from '../caja';
import type { Plantilla } from '../isla-umbral';
import { Terreno } from '../terreno';
import { acotar, azar, textoCorto, type IdJugador, type Jugador, type Reglas } from './ronda';

export type ConfigBuscaminas = {
	titulo: string;
	/** Casillas por lado del tablero cuadrado. */
	lado: number;
	minas: number;
};

export const BUSCAMINAS_POR_DEFECTO: ConfigBuscaminas = { titulo: 'Buscaminas cooperativo', lado: 8, minas: 8 };
export const LADO_TABLERO = { min: 5, max: 12 } as const;

/** Niveles aprobados (paquete de Arais, 18 dic): el anfitrión elige uno al crear la sala. */
export const NIVELES_BUSCAMINAS = [
	{ id: 'facil', nombre: 'Fácil', lado: 5, minas: 3 },
	{ id: 'normal', nombre: 'Normal', lado: 8, minas: 8 },
	{ id: 'dificil', nombre: 'Difícil', lado: 12, minas: 26 }
] as const;

/** Lo más que cabe sin quitarle espacio al primer clic (él y sus vecinas quedan libres). */
export const maxMinas = (lado: number) => lado * lado - 9;

/** Cada casilla mide 2 × 2 bloques: se apunta con calma, también en el celular. */
export const TAM = 2;
/** Piso de pizarra alrededor del tablero, para entrar y mirar. */
export const MARGEN = 3;

/** Valor de una casilla en la vista: tapada, o abierta con el número de minas vecinas. */
export const TAPADA = -1;
/** Solo al terminar: casilla con mina (la que estalló se dice aparte). */
export const MINA = -2;

export type FaseBuscaminas = 'juego' | 'fin';

export type EstadoBuscaminas = {
	fase: FaseBuscaminas;
	lado: number;
	totalMinas: number;
	semilla: number;
	/** Cuándo empezó (para el reloj) y cuándo terminó. */
	inicio: number;
	final: number;
	jugadores: Jugador[];
	/** Índices con mina. Null hasta la primera casilla abierta. SECRETO: nunca va en la vista. */
	minas: number[] | null;
	/** Una por casilla (fila por fila): TAPADA, MINA (solo al final) o de 0 a 8. */
	casillas: number[];
	/** Banderas: casilla → quién la puso. Marcar no revela ni cambia secretos. */
	banderas: Record<number, IdJugador>;
	resultado: 'gano' | 'perdio' | null;
	/** La casilla que estalló y quién la abrió. */
	estallo: { i: number; quien: IdJugador } | null;
};

export type AccionBuscaminas = { t: 'revelar'; i: number } | { t: 'bandera'; i: number };

export function configurarBuscaminas(datos: unknown): ConfigBuscaminas {
	const d = (datos && typeof datos === 'object' ? datos : {}) as Record<string, unknown>;
	const lado = acotar(d.lado, LADO_TABLERO.min, LADO_TABLERO.max, BUSCAMINAS_POR_DEFECTO.lado);
	return {
		titulo: textoCorto(d.titulo, 40, BUSCAMINAS_POR_DEFECTO.titulo),
		lado,
		minas: acotar(d.minas, 1, maxMinas(lado), Math.min(BUSCAMINAS_POR_DEFECTO.minas, maxMinas(lado)))
	};
}

/** Las casillas alrededor de i (sin ella). */
export function vecinas(i: number, lado: number): number[] {
	const f = Math.floor(i / lado);
	const c = i % lado;
	const lista: number[] = [];
	for (let df = -1; df <= 1; df++)
		for (let dc = -1; dc <= 1; dc++) {
			if (!df && !dc) continue;
			const nf = f + df;
			const nc = c + dc;
			if (nf >= 0 && nf < lado && nc >= 0 && nc < lado) lista.push(nf * lado + nc);
		}
	return lista;
}

/** Esconde las minas al azar (repetible por la semilla), lejos de la primera casilla. */
export function esconderMinas(lado: number, total: number, semilla: number, primera: number): number[] {
	const libres = new Set([primera, ...vecinas(primera, lado)]);
	const candidatas: number[] = [];
	for (let i = 0; i < lado * lado; i++) if (!libres.has(i)) candidatas.push(i);
	const r = azar(semilla);
	// Fisher-Yates parcial.
	for (let k = 0; k < Math.min(total, candidatas.length); k++) {
		const j = k + Math.floor(r() * (candidatas.length - k));
		[candidatas[k], candidatas[j]] = [candidatas[j], candidatas[k]];
	}
	return candidatas.slice(0, total).sort((a, b) => a - b);
}

/** Abre i y, si no tiene minas cerca, todo el claro alrededor (sin abrir banderas). */
function abrir(e: EstadoBuscaminas, minas: Set<number>, i: number): number[] {
	const casillas = e.casillas.slice();
	const pila = [i];
	while (pila.length) {
		const k = pila.pop()!;
		if (casillas[k] !== TAPADA || (k !== i && e.banderas[k] !== undefined)) continue;
		const cerca = vecinas(k, e.lado);
		const n = cerca.filter((v) => minas.has(v)).length;
		casillas[k] = n;
		if (n === 0) pila.push(...cerca);
	}
	return casillas;
}

const indice = (v: unknown, lado: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < lado * lado;

export const buscaminas: Reglas<ConfigBuscaminas, EstadoBuscaminas, AccionBuscaminas, EstadoBuscaminas> = {
	id: 'buscaminas',
	version: 1,
	minJugadores: 1,
	maxJugadores: 4,
	configurar: configurarBuscaminas,

	crear(config, jugadores, semilla, ahora) {
		return {
			fase: 'juego',
			lado: config.lado,
			totalMinas: config.minas,
			semilla,
			inicio: ahora,
			final: 0,
			jugadores: jugadores.slice(0, 4),
			minas: null,
			casillas: new Array(config.lado * config.lado).fill(TAPADA),
			banderas: {},
			resultado: null,
			estallo: null
		};
	},

	leerAccion(datos) {
		if (!datos || typeof datos !== 'object') return null;
		const d = datos as Record<string, unknown>;
		if (d.t !== 'revelar' && d.t !== 'bandera') return null;
		return indice(d.i, LADO_TABLERO.max) ? { t: d.t, i: d.i } : null;
	},

	aplicar(e, quien, a, ahora) {
		if (e.fase !== 'juego' || !e.jugadores.some((j) => j.id === quien)) return null;
		if (!indice(a.i, e.lado) || e.casillas[a.i] !== TAPADA) return null;

		if (a.t === 'bandera') {
			const banderas = { ...e.banderas };
			if (banderas[a.i] !== undefined) delete banderas[a.i];
			else banderas[a.i] = quien;
			return { ...e, banderas };
		}

		// Una casilla con bandera no se abre por accidente: primero hay que quitarla.
		if (e.banderas[a.i] !== undefined) return null;
		const lista = e.minas ?? esconderMinas(e.lado, e.totalMinas, e.semilla, a.i);
		const minas = new Set(lista);
		if (minas.has(a.i)) {
			const casillas = e.casillas.map((v, k) => (minas.has(k) ? MINA : v));
			return { ...e, minas: lista, casillas, fase: 'fin', final: ahora, resultado: 'perdio', estallo: { i: a.i, quien } };
		}
		const casillas = abrir(e, minas, a.i);
		// Las banderas que quedaron sobre casillas abiertas ya no tienen sentido.
		const banderas = Object.fromEntries(Object.entries(e.banderas).filter(([k]) => casillas[Number(k)] === TAPADA));
		const tapadas = casillas.filter((v) => v === TAPADA).length;
		if (tapadas === lista.length)
			return { ...e, minas: lista, casillas, banderas, fase: 'fin', final: ahora, resultado: 'gano' };
		return { ...e, minas: lista, casillas, banderas };
	},

	avanzar: (e) => e,

	// Las minas no salen del anfitrión. Al terminar ya van dibujadas en las casillas.
	vista: (e) => (e.minas === null ? e : { ...e, minas: null }),
	terminada: (e) => e.fase === 'fin'
};

/** Banderas que faltan por poner (puede ser negativo si sobran). */
export const minasSinMarcar = (e: EstadoBuscaminas) => e.totalMinas - Object.keys(e.banderas).length;

// --- La arena: el tablero en el piso, con un borde de pizarra para entrar. ---

export const ladoArena = (lado: number) => MARGEN * 2 + lado * TAM;

/** Qué casilla pisa o apunta un bloque del piso, o null si queda fuera del tablero. */
export function casillaDeBloque(lado: number, x: number, z: number): number | null {
	const cx = Math.floor((x - MARGEN) / TAM);
	const cz = Math.floor((z - MARGEN) / TAM);
	if (x < MARGEN || z < MARGEN || cx >= lado || cz >= lado) return null;
	return cz * lado + cx;
}

/** Esquina (en bloques) de la casilla i. */
export function esquinaDeCasilla(lado: number, i: number): { x: number; z: number } {
	return { x: MARGEN + (i % lado) * TAM, z: MARGEN + Math.floor(i / lado) * TAM };
}

export const claveArenaBuscaminas = (lado: number) => `arena-buscaminas-${lado}`;

/** El material del piso de una casilla: jade si está tapada, marfil abierta, ámbar con mina. */
export function materialDeCasilla(v: number): number {
	return v === TAPADA ? JADE : v === MINA ? AMBAR : MARFIL;
}

export function arenaBuscaminas(lado: number): Plantilla {
	const terreno = new Terreno();
	const protegidas = new Set<string>();
	const n = ladoArena(lado);
	for (let x = 0; x < n; x++)
		for (let z = 0; z < n; z++) {
			terreno.poner(x, 0, z, casillaDeBloque(lado, x, z) === null ? PIZARRA : JADE);
			protegidas.add(`${x},0,${z}`);
		}
	return {
		clave: claveArenaBuscaminas(lado),
		terreno,
		// Se entra por el borde de abajo, mirando el tablero.
		inicio: { x: n / 2, y: 1, z: n - 1.5 },
		mirada: 0,
		obstaculos: [],
		protegidas,
		area: caja(0, 1, 0, n, 4, n),
		limiteCaida: -8,
		decorado: { estilo: 'arena' }
	};
}
