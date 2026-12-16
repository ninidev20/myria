// Las poses de una partida: la propia sale unas 10 veces por segundo y las de los demás se
// dibujan con su color. Lo comparten todos los juegos que se recorren caminando.
import type { Jugador, Partida } from '@myria/nucleo';
import type { Escena, Otro } from '#lib/juego/escena.ts';
import type { Sesion } from './sesion';

const redondo = (n: number) => Math.round(n * 100) / 100;

export function crearPoses(sesion: Sesion, partida: Partida) {
	let ultima = 0;
	return (escena: Escena, jugadores: ReadonlyMap<string, Pick<Jugador, 'color'>>) => {
		const t = performance.now();
		if (t - ultima > 100) {
			ultima = t;
			const { x, y, z } = partida.jugador.pos;
			sesion.pose([redondo(x), redondo(y), redondo(z), redondo(partida.giro), partida.agachado ? 1 : 0]);
		}
		const otros: Otro[] = [];
		for (const [id, p] of sesion.poses()) {
			const j = jugadores.get(id);
			if (j) otros.push({ id, pos: { x: p[0], y: p[1], z: p[2] }, giro: p[3], agachado: p[4] === 1, color: j.color });
		}
		escena.otros(otros);
	};
}
