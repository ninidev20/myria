// Qué se baja para el Castillo de la Última Campana y qué clip pone cada acción. Es TypeScript puro
// (sin rutas de la app) para probarlo con bun test.
//
// Los GLB del paquete 03 de Arais van comprimidos (.glb.gz) y solo bajan al entrar al castillo: la
// sala se puede jugar antes con bloques de color, y el arte llega por partes sin bloquear.
import { ESQUIVA, PARADA, TAJO, type Heroe, type TipoDuende } from '@myria/nucleo';

export const RUTA_CASTILLO = '/arte/castillo';

export const ARTE_CASTILLO = {
	heroe: 'explorador-castillo.glb.gz',
	guardian: 'guardian-anden.glb.gz',
	duendes: {
		musgo: 'duende-musgo.glb.gz',
		arcilla: 'duende-arcilla.glb.gz',
		pizarra: 'duende-pizarra.glb.gz'
	} satisfies Record<TipoDuende, string>,
	sala: 'sala-ultima-campana.glb.gz'
} as const;

/** En el orden en que bajan: primero los que se mueven (se notan más), la sala al final. */
export const ORDEN_DE_CARGA: readonly string[] = [
	ARTE_CASTILLO.heroe,
	...Object.values(ARTE_CASTILLO.duendes),
	ARTE_CASTILLO.guardian,
	ARTE_CASTILLO.sala
];

/** Ya en el aire o golpeado: cuánto dura cada cosa en la partida (para estirar el clip). */
const AL_SER_GOLPEADO = 0.45;

export type ClipElegido = {
	clip: 'Idle' | 'Run' | 'Slash' | 'Dodge' | 'Parry' | 'Hit';
	/** Fracción del clip (0 a 1) que toca ahora; null = el clip corre solo, en bucle. */
	fraccion: number | null;
};

const sat = (x: number) => Math.min(1, Math.max(0, x));

/**
 * El clip del explorador según lo que hace en la partida. Los golpes y defensas se ajustan al
 * tiempo de la partida (no al del clip): lo que se ve coincide con cuándo pega o protege.
 */
export function clipHeroe(h: Pick<Heroe, 'accion' | 'en'>, moviendo: boolean): ClipElegido {
	switch (h.accion) {
		case 'tajo':
			return { clip: 'Slash', fraccion: sat(h.en / TAJO.dura) };
		case 'esquiva':
			return { clip: 'Dodge', fraccion: sat(h.en / ESQUIVA.dura) };
		case 'parada':
			return { clip: 'Parry', fraccion: sat(h.en / PARADA.dura) };
		case 'golpeado':
			return { clip: 'Hit', fraccion: sat(h.en / AL_SER_GOLPEADO) };
		case 'caido':
			return { clip: 'Hit', fraccion: 1 };
		default:
			return { clip: moviendo ? 'Run' : 'Idle', fraccion: null };
	}
}

/** Duración de cada estado del duende en la partida (copia de los del núcleo, para estirar Attack). */
const GOLPE_DUENDE = 0.25;

/**
 * Fracción del clip Attack del duende: se queda en la carga mientras anuncia (más lento que el
 * golpe, para que se lea) y suelta en el golpe.
 */
export function ataqueDuende(estado: string, en: number, prepara: number): number | null {
	if (estado === 'prepara') return 0.4 * sat(en / prepara);
	if (estado === 'golpe') return 0.4 + 0.6 * sat(en / GOLPE_DUENDE);
	return null;
}
