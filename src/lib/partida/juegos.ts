// Los juegos del catálogo que de verdad se pueden jugar. Cada uno llega aparte (su código, su
// arena y su pantalla) solo cuando se abre: la portada y Explorar no los descargan.
import { huellaDeTexto, NIVELES_BUSCAMINAS, type CualquierReglas } from '@myria/nucleo';
import type { Component } from 'svelte';
import type { Sesion } from './sesion';

export type Categoria = 'construccion' | 'estrategia' | 'carreras' | 'aventura';

export const CATEGORIAS: Record<Categoria, string> = {
	construccion: 'Creatividad',
	estrategia: 'Estrategia',
	carreras: 'Carreras',
	aventura: 'Aventura'
};

/** Qué tan probado está cada camino. Se dice la verdad: lo no verificado no sale como listo. */
export type EstadoCamino = 'listo' | 'en-prueba' | 'pronto';

export type PropsJuego = {
	sesion: Sesion;
	/** Link de invitación (null en modo solo). */
	enlace: string | null;
	/** Por dónde viaja la partida: otra red (señalización) o solo este dispositivo (otra pestaña). */
	modo: 'solo' | 'red' | 'local';
	salir: () => void;
};

export type ModuloJuego = {
	reglas: CualquierReglas;
	reglasSolo?: CualquierReglas;
	/** «Aprende a jugar»: un tablero guiado, solo en este dispositivo. */
	reglasTutorial?: CualquierReglas;
	Pantalla: Component<PropsJuego>;
};

/** Un nivel que elige quien crea la sala (se juega con estos datos si no hay variante). */
export type Nivel = { id: string; nombre: string; detalle: string; datos: Record<string, unknown> };

export type FichaJuego = {
	id: string;
	nombre: string;
	descripcion: string;
	categoria: Categoria;
	jugadores: { min: number; max: number };
	solo: EstadoCamino;
	enlace: EstadoCamino;
	cargar: () => Promise<ModuloJuego>;
	niveles?: { lista: Nivel[]; porDefecto: string };
	/** Tiene «Aprende a jugar». */
	tutorial?: boolean;
};

export const JUEGOS: FichaJuego[] = [
	{
		id: 'construye',
		nombre: 'Construye en 3 minutos',
		descripcion: 'Un tema, una parcela para cada quien y un reloj. Al final se visitan las obras y se vota.',
		categoria: 'construccion',
		jugadores: { min: 1, max: 4 },
		solo: 'listo',
		enlace: 'en-prueba',
		cargar: () => import('./juegos/construye').then((m) => m.modulo)
	},
	{
		id: 'buscaminas',
		nombre: 'Buscaminas cooperativo',
		descripcion: 'El tablero es el piso: caminen sin miedo, apunten a una casilla y revelen o marquen en equipo.',
		categoria: 'estrategia',
		jugadores: { min: 1, max: 4 },
		solo: 'listo',
		enlace: 'en-prueba',
		cargar: () => import('./juegos/buscaminas').then((m) => m.modulo),
		niveles: {
			lista: NIVELES_BUSCAMINAS.map((n) => ({
				id: n.id,
				nombre: n.nombre,
				detalle: `${n.lado} × ${n.lado} · ${n.minas} minas`,
				datos: { lado: n.lado, minas: n.minas }
			})),
			porDefecto: 'normal'
		},
		tutorial: true
	},
	{
		id: 'vuelta-al-faro',
		nombre: 'Vuelta al Faro',
		descripcion: 'Tres vueltas al faro: una recta de adelantamiento, eses y una horquilla. Corre contra tres pilotos o invita a tus amigos.',
		categoria: 'carreras',
		jugadores: { min: 1, max: 4 },
		solo: 'listo',
		enlace: 'en-prueba',
		cargar: () => import('./juegos/faro').then((m) => m.modulo)
	},
	{
		id: 'castillo',
		nombre: 'Castillo de la Última Campana',
		descripcion: 'Una sala, tres oleadas de duendes y el Guardián del Andén. Tajo, esquiva y parada: cada golpe se anuncia en el piso.',
		categoria: 'aventura',
		jugadores: { min: 1, max: 1 },
		solo: 'en-prueba',
		enlace: 'pronto',
		cargar: () => import('./juegos/castillo').then((m) => m.modulo)
	}
];

export const juegoDe = (id: string | null) => JUEGOS.find((j) => j.id === id);

/**
 * Revisión de una partida: la versión de las reglas y una huella de la configuración. Si el
 * anfitrión cambia la variante, los links viejos dejan de servir (versión incompatible).
 */
export function revisionDe(reglas: CualquierReglas, config: unknown): string {
	return `${reglas.version}-${huellaDeTexto(JSON.stringify(config))}`;
}

const TEXTO_CAMINO: Record<EstadoCamino, string> = {
	listo: 'listo',
	'en-prueba': 'en prueba',
	pronto: 'pronto'
};

/** Cómo se juega, en una línea y sin prometer de más. */
export function modosDe(f: FichaJuego): string {
	const partes: string[] = [];
	if (f.solo !== 'pronto') partes.push(f.solo === 'listo' ? 'Solo' : `Solo (${TEXTO_CAMINO[f.solo]})`);
	if (f.enlace !== 'pronto') partes.push(f.enlace === 'listo' ? 'Por enlace' : `Por enlace (${TEXTO_CAMINO[f.enlace]})`);
	return partes.join(' · ');
}

export const jugadoresDe = (f: FichaJuego) =>
	f.jugadores.min === f.jugadores.max ? `${f.jugadores.min}` : `${f.jugadores.min} a ${f.jugadores.max}`;
