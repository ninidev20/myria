// Las poses de una partida: la propia sale unas 15 veces por segundo (con el reloj de quien la
// manda) y las de los demás se dibujan suavizadas (suavizado.ts): interpoladas un poquito en el
// pasado en lugar de saltar a cada pose que llega. Lo comparten todos los juegos que se recorren.
import type { Jugador, Partida } from '@myria/nucleo';
import type { Escena, Otro } from '#lib/juego/escena.ts';
import type { Sesion } from './sesion';
import { relojDePose, Suavizador, type Vista } from './suavizado';

/** Milisegundos entre dos poses propias. */
export const CADA_POSE = 66;

const redondo = (n: number) => Math.round(n * 100) / 100;

export function crearPoses(sesion: Sesion, partida: Partida) {
	let ultima = 0;
	const suave = new Suavizador();
	/** Dibuja a los demás y devuelve dónde quedó cada uno (suavizado), por si el juego lo usa. */
	return (escena: Escena, jugadores: ReadonlyMap<string, Pick<Jugador, 'color'>>): Map<string, Vista> => {
		const t = performance.now();
		if (t - ultima >= CADA_POSE) {
			ultima = t;
			const { x, y, z } = partida.jugador.pos;
			sesion.pose([redondo(x), redondo(y), redondo(z), redondo(partida.giro), partida.agachado ? 1 : 0, relojDePose(t)]);
		}
		const crudas = sesion.poses();
		for (const [id, p] of crudas) suave.recibir(id, p, t);
		const vistas = suave.muestrear(t, crudas.keys());
		const otros: Otro[] = [];
		for (const [id, v] of vistas) {
			const j = jugadores.get(id);
			if (j) otros.push({ id, pos: v.pos, giro: v.giro, agachado: v.agachado, color: j.color });
		}
		escena.otros(otros);
		return vistas;
	};
}
