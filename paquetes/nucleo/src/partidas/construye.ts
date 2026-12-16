// Construye en 3 minutos: cada quien construye un tema en su parcela, con reloj. Al terminar se
// visitan las obras y, si hay más de una persona, se vota (sin votarse a sí mismo). En solo es un
// ensayo: no hay votos. Las reglas no saben de pantallas ni de red: las usa igual el anfitrión de
// una partida por enlace y el modo solo.
import { esMaterial, MARFIL, PIZARRA } from '../bloques';
import { caja } from '../caja';
import type { Plantilla } from '../isla-umbral';
import { Terreno } from '../terreno';
import { acotar, azar, textoCorto, type IdJugador, type Jugador, type Reglas } from './ronda';

export type ConfigConstruye = {
	/** Nombre que ven todos (el de la variante). */
	titulo: string;
	/** Tema fijo; vacío = uno al azar de la lista en cada ronda. */
	tema: string;
	/** Segundos para construir. */
	duracion: number;
};

export const CONSTRUYE_POR_DEFECTO: ConfigConstruye = { titulo: 'Construye en 3 minutos', tema: '', duracion: 180 };
export const DURACION = { min: 60, max: 300 } as const;

export const TEMAS = [
	'Una casa en un árbol',
	'Un barco',
	'Un puente',
	'Una torre con reloj',
	'Un castillo pequeño',
	'Un animal',
	'Un faro',
	'Una nave espacial',
	'Un jardín',
	'Tu comida favorita',
	'Un monstruo amable',
	'Una fuente'
] as const;

/** Segundos de la cuenta 3, 2, 1 y de la visita con votos. */
export const CUENTA = 3;
export const VISITA = 45;
/** Bloques por parcela: así la mesa entera cabe holgada en un mensaje. */
export const MAX_BLOQUES = 300;

// Arena: cuatro parcelas de 7 × 7 en dos filas, con pasillos de 3 entre ellas y un borde de 3.
export const PARCELA = 7;
export const ALTO_PARCELA = 8;
const PASILLO = 3;
const BORDE = 3;
export const LADO_ARENA = BORDE * 2 + PARCELA * 2 + PASILLO;

export type Parcela = { x0: number; z0: number };

export function parcela(i: number): Parcela {
	return { x0: BORDE + (i % 2) * (PARCELA + PASILLO), z0: BORDE + Math.floor(i / 2) * (PARCELA + PASILLO) };
}

/** Si la celda está en el espacio para construir de la parcela i (el piso no cuenta). */
export function enParcela(i: number, x: number, y: number, z: number): boolean {
	const p = parcela(i);
	return x >= p.x0 && x < p.x0 + PARCELA && z >= p.z0 && z < p.z0 + PARCELA && y >= 1 && y <= ALTO_PARCELA;
}

/** Dónde aparece quien construye en la parcela i: en el pasillo de enfrente, mirándola. */
export function frenteDeParcela(i: number): { x: number; y: number; z: number; giro: number } {
	const p = parcela(i);
	const abajo = i >= 2;
	// La fila de arriba se mira hacia el norte (giro 0) desde el pasillo central; la de abajo, al sur.
	return {
		x: p.x0 + PARCELA / 2,
		y: 1,
		z: abajo ? p.z0 - 1.5 : p.z0 + PARCELA + 1.5,
		giro: abajo ? Math.PI : 0
	};
}

export const CLAVE_ARENA = 'arena-construye';

/** El piso de la arena: pasillos de pizarra y parcelas de marfil. No se quita. */
export function arenaConstruye(): Plantilla {
	const terreno = new Terreno();
	const protegidas = new Set<string>();
	for (let x = 0; x < LADO_ARENA; x++)
		for (let z = 0; z < LADO_ARENA; z++) {
			const propia = [0, 1, 2, 3].some((i) => enParcela(i, x, 1, z));
			terreno.poner(x, 0, z, propia ? MARFIL : PIZARRA);
			protegidas.add(`${x},0,${z}`);
		}
	const centro = LADO_ARENA / 2;
	return {
		clave: CLAVE_ARENA,
		terreno,
		inicio: { x: centro, y: 1, z: centro },
		mirada: 0,
		obstaculos: [],
		protegidas,
		area: caja(0, 1, 0, LADO_ARENA, ALTO_PARCELA + 1, LADO_ARENA),
		limiteCaida: -8,
		decorado: { estilo: 'arena' }
	};
}

export type FaseConstruye = 'cuenta' | 'juego' | 'visita' | 'fin';

export type EstadoConstruye = {
	fase: FaseConstruye;
	/** Cuándo termina la fase (reloj del anfitrión, ms). En 'fin' no se usa. */
	hasta: number;
	tema: string;
	duracion: number;
	jugadores: Jugador[];
	/** Parcela (0 a 3) de cada jugador. */
	parcelas: Record<IdJugador, number>;
	/** Bloques puestos en la ronda: "x,y,z" → material. */
	bloques: Record<string, number>;
	/** Quién votó por quién (una vez, nunca por sí mismo). */
	votos: Record<IdJugador, IdJugador>;
	/** Al terminar: votos de cada obra y las más votadas (puede haber empate o ninguna). */
	resultado: { votos: Record<IdJugador, number>; masVotadas: IdJugador[] } | null;
};

export type AccionConstruye =
	| { t: 'poner'; x: number; y: number; z: number; m: number }
	| { t: 'quitar'; x: number; y: number; z: number }
	| { t: 'votar'; por: IdJugador };

const entero = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e4;

export function configurarConstruye(datos: unknown): ConfigConstruye {
	const d = (datos && typeof datos === 'object' ? datos : {}) as Record<string, unknown>;
	return {
		titulo: textoCorto(d.titulo, 40, CONSTRUYE_POR_DEFECTO.titulo),
		tema: textoCorto(d.tema, 60, ''),
		duracion: acotar(d.duracion, DURACION.min, DURACION.max, CONSTRUYE_POR_DEFECTO.duracion)
	};
}

function cerrarVisita(e: EstadoConstruye): EstadoConstruye {
	const votos: Record<IdJugador, number> = {};
	for (const j of e.jugadores) votos[j.id] = 0;
	for (const por of Object.values(e.votos)) votos[por] = (votos[por] ?? 0) + 1;
	const max = Math.max(0, ...Object.values(votos));
	const masVotadas = max > 0 ? e.jugadores.filter((j) => votos[j.id] === max).map((j) => j.id) : [];
	return { ...e, fase: 'fin', hasta: 0, resultado: { votos, masVotadas } };
}

/** Si ya votaron todos los que pueden votar. */
const votaronTodos = (e: EstadoConstruye) => e.jugadores.every((j) => e.votos[j.id] !== undefined);

export const construye: Reglas<ConfigConstruye, EstadoConstruye, AccionConstruye, EstadoConstruye> = {
	id: 'construye',
	version: 1,
	minJugadores: 1,
	maxJugadores: 4,
	configurar: configurarConstruye,

	crear(config, jugadores, semilla, ahora) {
		const tema = config.tema || TEMAS[Math.floor(azar(semilla)() * TEMAS.length)];
		const lista = jugadores.slice(0, 4);
		return {
			fase: 'cuenta',
			hasta: ahora + CUENTA * 1000,
			tema,
			duracion: config.duracion,
			jugadores: lista,
			parcelas: Object.fromEntries(lista.map((j, i) => [j.id, i])),
			bloques: {},
			votos: {},
			resultado: null
		};
	},

	leerAccion(datos) {
		if (!datos || typeof datos !== 'object') return null;
		const d = datos as Record<string, unknown>;
		if (d.t === 'votar') return typeof d.por === 'string' && d.por.length <= 40 ? { t: 'votar', por: d.por } : null;
		if (d.t !== 'poner' && d.t !== 'quitar') return null;
		if (!entero(d.x) || !entero(d.y) || !entero(d.z)) return null;
		if (d.t === 'quitar') return { t: 'quitar', x: d.x, y: d.y, z: d.z };
		return entero(d.m) && esMaterial(d.m) ? { t: 'poner', x: d.x, y: d.y, z: d.z, m: d.m } : null;
	},

	aplicar(e, quien, a, ahora) {
		const mia = e.parcelas[quien];
		if (mia === undefined) return null;
		if (a.t === 'votar') {
			if (e.fase !== 'visita' || e.jugadores.length < 2) return null;
			if (a.por === quien || e.parcelas[a.por] === undefined || e.votos[quien] !== undefined) return null;
			const sig = { ...e, votos: { ...e.votos, [quien]: a.por } };
			return votaronTodos(sig) ? cerrarVisita(sig) : sig;
		}
		// Construir: solo durante el reloj y solo en la parcela propia.
		if (e.fase !== 'juego' || ahora >= e.hasta || !enParcela(mia, a.x, a.y, a.z)) return null;
		const clave = `${a.x},${a.y},${a.z}`;
		if (a.t === 'quitar') {
			if (e.bloques[clave] === undefined) return null;
			const bloques = { ...e.bloques };
			delete bloques[clave];
			return { ...e, bloques };
		}
		if (e.bloques[clave] !== undefined) return null;
		const propios = Object.keys(e.bloques).filter((k) => {
			const [x, y, z] = k.split(',').map(Number);
			return enParcela(mia, x, y, z);
		}).length;
		if (propios >= MAX_BLOQUES) return null;
		return { ...e, bloques: { ...e.bloques, [clave]: a.m } };
	},

	avanzar(e, ahora) {
		if (e.fase === 'fin' || ahora < e.hasta) return e;
		if (e.fase === 'cuenta') return { ...e, fase: 'juego', hasta: e.hasta + e.duracion * 1000 };
		if (e.fase === 'juego') {
			// En solo no hay a quién votar: se pasa directo al final, con la obra a la vista.
			if (e.jugadores.length < 2) return cerrarVisita(e);
			return { ...e, fase: 'visita', hasta: ahora + VISITA * 1000 };
		}
		return cerrarVisita(e);
	},

	vista: (e) => e,
	terminada: (e) => e.fase === 'fin'
};

/** Si un jugador puede editar esa celda ahora mismo (para el bloque fantasma del cliente). */
export function puedeEditar(e: EstadoConstruye | null, quien: IdJugador, x: number, y: number, z: number, ahora: number): boolean {
	if (!e || e.fase !== 'juego' || ahora >= e.hasta) return false;
	const mia = e.parcelas[quien];
	return mia !== undefined && enParcela(mia, x, y, z);
}
