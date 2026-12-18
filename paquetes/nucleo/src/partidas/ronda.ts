// Contrato pequeño de una ronda: abrir, recibir una acción, avanzar con el reloj, saber si
// terminó y mostrar a cada quien lo que puede ver. Lo usan igual el modo solo y la partida por
// enlace: el anfitrión aplica las reglas y los demás solo dibujan lo que reciben.

export type IdJugador = string;

export type Jugador = { id: IdJugador; apodo: string; color: number };

export type Reglas<C, E, A, V> = {
	/** Identificador estable del juego (va en el link de invitación). */
	readonly id: string;
	/** Sube cuando cambian las reglas o los datos: dos versiones distintas no juegan juntas. */
	readonly version: number;
	readonly minJugadores: number;
	readonly maxJugadores: number;
	/** Convierte datos de una variante (sin código) en una configuración válida y acotada. */
	configurar(datos: unknown): C;
	crear(config: C, jugadores: readonly Jugador[], semilla: number, ahora: number): E;
	/** Lee una acción que llega por la red; null si no tiene la forma esperada. */
	leerAccion(datos: unknown): A | null;
	/** El estado nuevo, o null si la acción no vale ahora (fuera de tiempo, ajena, repetida). */
	aplicar(estado: E, quien: IdJugador, accion: A, ahora: number): E | null;
	/** Cambios por el paso del tiempo (cuenta regresiva, reloj). Devuelve el mismo objeto si nada cambió. */
	avanzar(estado: E, ahora: number): E;
	/** Lo que ve un jugador (o un espectador): nunca los secretos, como las minas. */
	vista(estado: E, para: IdJugador, ahora: number): V;
	terminada(estado: E): boolean;
	/** Alguien de la ronda se desconectó (opcional): el juego decide qué hacer con su lugar. */
	salio?(estado: E, quien: IdJugador, ahora: number): E;
	/** Si cada quien ve a los demás (opcional; por defecto sí). Falso = a nadie le llegan las poses ajenas. */
	posesVisibles?(estado: E): boolean;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CualquierReglas = Reglas<any, any, any, any>;

/** Enteros pseudoaleatorios repetibles a partir de una semilla (mulberry32). */
export function azar(semilla: number): () => number {
	let s = semilla >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Un número dentro de [min, max], entero si se pide; si no es número, el valor por defecto. */
export function acotar(valor: unknown, min: number, max: number, porDefecto: number, entero = true): number {
	if (typeof valor !== 'number' || !Number.isFinite(valor)) return porDefecto;
	const v = Math.min(max, Math.max(min, valor));
	return entero ? Math.round(v) : v;
}

/** Texto limpio y corto (nombres, temas): sin saltos ni caracteres de control. */
export function textoCorto(valor: unknown, max: number, porDefecto: string): string {
	if (typeof valor !== 'string') return porDefecto;
	// eslint-disable-next-line no-control-regex
	const limpio = valor.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
	return limpio || porDefecto;
}

/** Huella corta y estable de un texto (FNV-1a de 32 bits, en base 36): dos datos iguales, la misma. */
export function huellaDeTexto(texto: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < texto.length; i++) {
		h ^= texto.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0).toString(36);
}
