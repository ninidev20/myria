// Tutorial del Buscaminas (paquete de Arais, 18 dic): un tablero fijo de 5 × 5 con 3 minas, en
// este dispositivo, sin reloj ni castigo. Enseña en orden: revelar la casilla marcada, leer un
// número contando las vecinas (también las diagonales), poner bandera en la mina que se deduce y
// abrir la casilla que queda segura. Si algo sale mal, se explica y se repite solo ese paso: una
// mina tocada en el tutorial no estalla. Las minas siguen sin salir en la vista.
import { buscaminas, TAPADA, vecinas, type ConfigBuscaminas, type EstadoBuscaminas } from './buscaminas';
import type { IdJugador, Jugador, Reglas } from './ronda';

export type PasoTutorial = 'revelar' | 'leer' | 'marcar' | 'segura' | 'fin';

export const PASOS_TUTORIAL: readonly PasoTutorial[] = ['revelar', 'leer', 'marcar', 'segura', 'fin'];

/**
 * El tablero (fila por fila, la fila 4 es la del borde por donde se entra):
 *
 *     M . . M .      M = mina
 *     . . . . .
 *     . . . M x      x = la segura del último paso
 *     . . L S .      L = el número que se lee · S = el que deja segura a x
 *     . . P . .      P = la primera casilla
 */
export const TABLERO_TUTORIAL = {
	lado: 5,
	minas: [0, 3, 13],
	primera: 22,
	lectura: 17,
	mina: 13,
	pista: 18,
	segura: 14
} as const;

export type EstadoTutorial = {
	paso: PasoTutorial;
	/** La casilla que se resalta en este paso. */
	objetivo: number;
	/** La explicación del último error, o null. Se borra al acertar. */
	error: string | null;
	/** Errores en este paso (para variar la explicación). */
	fallos: number;
};

export type EstadoBuscaminasTutorial = EstadoBuscaminas & { tutorial: EstadoTutorial };

export type AccionTutorial =
	| { t: 'revelar'; i: number }
	| { t: 'bandera'; i: number }
	| { t: 'contar'; n: number }
	| { t: 'repetir' };

const T = TABLERO_TUTORIAL;

/** Cuántas casillas siguen tapadas alrededor de i (la respuesta del paso «leer»). */
export const tapadasAlrededor = (e: EstadoBuscaminas, i: number) => vecinas(i, e.lado).filter((v) => e.casillas[v] === TAPADA).length;

function inicial(jugadores: readonly Jugador[], ahora: number): EstadoBuscaminasTutorial {
	const config: ConfigBuscaminas = { titulo: 'Aprende a jugar', lado: T.lado, minas: T.minas.length };
	const base = buscaminas.crear(config, jugadores, 0, ahora);
	return { ...base, minas: [...T.minas], tutorial: { paso: 'revelar', objetivo: T.primera, error: null, fallos: 0 } };
}

const paso = (e: EstadoBuscaminasTutorial, siguiente: PasoTutorial, objetivo: number): EstadoBuscaminasTutorial => ({
	...e,
	tutorial: { paso: siguiente, objetivo, error: null, fallos: 0 }
});

const fallo = (e: EstadoBuscaminasTutorial, error: string): EstadoBuscaminasTutorial => ({
	...e,
	tutorial: { ...e.tutorial, error, fallos: e.tutorial.fallos + 1 }
});

/** Revela de verdad con las reglas del juego (las minas ya están puestas). */
function abrirDeVerdad(e: EstadoBuscaminasTutorial, quien: IdJugador, i: number, ahora: number): EstadoBuscaminasTutorial {
	const r = buscaminas.aplicar(e, quien, { t: 'revelar', i }, ahora);
	return r ? { ...(r as EstadoBuscaminas), tutorial: e.tutorial } : e;
}

export const tutorialBuscaminas: Reglas<ConfigBuscaminas, EstadoBuscaminasTutorial, AccionTutorial, EstadoBuscaminasTutorial> = {
	id: 'buscaminas-tutorial',
	version: 1,
	minJugadores: 1,
	maxJugadores: 1,
	configurar: () => ({ titulo: 'Aprende a jugar', lado: T.lado, minas: T.minas.length }),
	crear: (_config, jugadores, _semilla, ahora) => inicial(jugadores, ahora),

	leerAccion(datos) {
		if (!datos || typeof datos !== 'object') return null;
		const d = datos as Record<string, unknown>;
		if (d.t === 'repetir') return { t: 'repetir' };
		if (d.t === 'contar') return typeof d.n === 'number' && Number.isInteger(d.n) && d.n >= 0 && d.n <= 8 ? { t: 'contar', n: d.n } : null;
		if ((d.t === 'revelar' || d.t === 'bandera') && typeof d.i === 'number' && Number.isInteger(d.i) && d.i >= 0 && d.i < T.lado * T.lado)
			return { t: d.t, i: d.i };
		return null;
	},

	aplicar(e, quien, a, ahora) {
		if (!e.jugadores.some((j) => j.id === quien)) return null;
		if (a.t === 'repetir') return inicial(e.jugadores, ahora);
		const { paso: actual } = e.tutorial;

		if (actual === 'revelar') {
			if (a.t === 'revelar' && a.i === T.primera) return paso(abrirDeVerdad(e, quien, a.i, ahora), 'leer', T.lectura);
			return fallo(
				e,
				a.t === 'bandera'
					? 'Todavía no hace falta bandera. Primero revela la casilla del marco dorado.'
					: 'Esa no. Acércate a la casilla con el marco dorado, apúntala y revélala.'
			);
		}

		if (actual === 'leer') {
			if (a.t !== 'contar') return fallo(e, 'Antes de tocar el tablero, cuenta: ¿cuántas casillas tapadas tocan al número del marco?');
			if (a.n === tapadasAlrededor(e, T.lectura)) return paso(e, 'marcar', T.mina);
			return fallo(
				e,
				a.n === 0
					? 'Mira también las esquinas: las diagonales cuentan. Hay una casilla tapada pegada en diagonal.'
					: 'Cuenta solo las tapadas (verdes) de las 8 de alrededor, también las diagonales. Las abiertas no cuentan.'
			);
		}

		if (actual === 'marcar') {
			if (a.t === 'bandera' && a.i === T.mina) {
				const banderas = { ...e.banderas, [T.mina]: quien };
				return paso({ ...e, banderas }, 'segura', T.pista);
			}
			if (a.t === 'revelar' && a.i === T.mina)
				return fallo(e, '¡Ojo! Esa es justo la mina. Aquí no estalla, pero en el juego sí. Ponle Bandera, no la reveles.');
			return fallo(e, 'El número dice 1 y solo toca una casilla tapada: la de la diagonal. Ponle Bandera a esa.');
		}

		if (actual === 'segura') {
			if (a.t === 'revelar' && a.i === T.segura) return paso(abrirDeVerdad(e, quien, a.i, ahora), 'fin', T.segura);
			if (a.t === 'bandera' && a.i === T.mina) return fallo(e, 'Deja esa bandera puesta: esa casilla sí es la mina.');
			return fallo(
				e,
				'Mira el número del marco: dice 1 y su mina ya tiene bandera. Su otra casilla tapada no puede tener mina: revélala.'
			);
		}

		return null;
	},

	avanzar: (e) => e,
	vista: (e) => ({ ...e, minas: null }),
	terminada: () => false
};
