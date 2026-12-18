// Qué se baja para el Castillo de la Última Campana y qué clip pone cada acción. Es TypeScript puro
// (sin rutas de la app) para probarlo con bun test.
//
// Los GLB del paquete 03 de Arais van comprimidos (.glb.gz) y solo bajan al entrar al castillo: la
// sala se puede jugar antes con bloques de color, y el arte llega por partes sin bloquear.
import { CAMPANA, ESQUIVA, FILO, PARADA, QUIEBRASALA, REMOLINO, TAJO, type Guardian, type Heroe, type Remate, type TipoDuende } from '@myria/nucleo';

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
	clip: 'Idle' | 'Run' | 'Sprint' | 'Slash' | 'Dodge' | 'Parry' | 'Guard' | 'Hit';
	/** Fracción del clip (0 a 1) que toca ahora; null = el clip corre solo, en bucle. */
	fraccion: number | null;
};

const sat = (x: number) => Math.min(1, Math.max(0, x));

/**
 * El clip del explorador según lo que hace en la partida. Los golpes y defensas se ajustan al
 * tiempo de la partida (no al del clip): lo que se ve coincide con cuándo pega o protege.
 */
export function clipHeroe(
	h: Pick<Heroe, 'accion' | 'en'> & Partial<Pick<Heroe, 'corriendo'>>,
	moviendo: boolean,
	remate: Pick<Remate, 'ultimo' | 'desde'> | null = null
): ClipElegido {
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
		case 'remolino': {
			// Dos tajos seguidos mientras gira: uno por vuelta.
			const vuelta = REMOLINO.dura / 2;
			return { clip: 'Slash', fraccion: sat((h.en % vuelta) / vuelta) };
		}
		case 'filo': {
			if (h.en < FILO.salto) return { clip: 'Dodge', fraccion: 0.5 * sat(h.en / FILO.salto) };
			// Un tajo por cruce, ajustado para que el filo pase justo al cruzar.
			let desde: number = FILO.salto;
			for (const cruce of FILO.cruces) {
				if (h.en <= cruce) return { clip: 'Slash', fraccion: sat((h.en - desde) / (cruce - desde)) * 0.6 };
				desde = cruce;
			}
			return { clip: 'Slash', fraccion: 0.6 + 0.4 * sat((h.en - desde) / (FILO.dura - desde)) };
		}
		case 'remate':
			if (remate?.ultimo === 'esquiva' && remate.desde < ESQUIVA.dura) return { clip: 'Dodge', fraccion: sat(remate.desde / ESQUIVA.dura) };
			if (remate?.ultimo === 'tajo' && remate.desde < TAJO.dura) return { clip: 'Slash', fraccion: sat(remate.desde / TAJO.dura) };
			return { clip: 'Guard', fraccion: null };
		default:
			if (!moviendo) return { clip: 'Idle', fraccion: null };
			return { clip: h.corriendo ? 'Sprint' : 'Run', fraccion: null };
	}
}

/** Duración del clip Slam del guardián y en qué segundo cae el puño (validación de Arais). */
export const SLAM = { dura: 2.458, impacto: 1.29 } as const;

export type PoseGuardian =
	/** Un clip del GLB en un segundo fijo (o en bucle si `tiempo` es null). */
	| { clip: 'Idle' | 'Slam' | 'Stagger'; tiempo: number | null; barrido: null }
	/** Idle de fondo con la postura anclada del barrido en el segundo `barrido` de la vista de Arais. */
	| { clip: 'Idle'; tiempo: number | null; barrido: number };

/**
 * Qué hace el cuerpo del guardián. El Barrido y la Campana usan el barrido con suelas fijas
 * (Guardian-vigente); el Quiebrasala, el clip Slam con el puño cayendo al final del aviso.
 */
export function poseGuardian(g: Pick<Guardian, 'estado' | 'en' | 'ataque'>): PoseGuardian {
	const ataque = g.estado === 'prepara' || g.estado === 'golpe' || g.estado === 'repone' ? g.ataque : null;
	if (g.estado === 'quebrado' || g.estado === 'cae') return { clip: 'Stagger', tiempo: Math.min(1.7, g.en * 0.8), barrido: null };
	if (ataque === 'quiebrasala') {
		const t =
			g.estado === 'prepara'
				? (g.en / QUIEBRASALA.prepara) * SLAM.impacto
				: g.estado === 'golpe'
					? SLAM.impacto + g.en * 0.6
					: Math.min(SLAM.dura - 0.01, SLAM.impacto + QUIEBRASALA.golpe * 0.6 + g.en * 0.5);
		return { clip: 'Slam', tiempo: t, barrido: null };
	}
	if (ataque === 'campana') return { clip: 'Idle', tiempo: null, barrido: tiempoCampana(g.estado, g.en) };
	if (ataque === 'barrido') {
		const t = g.estado === 'prepara' ? 0.25 + g.en : g.estado === 'golpe' ? 1.15 + g.en : Math.min(2.6, 1.6 + g.en);
		return { clip: 'Idle', tiempo: null, barrido: t };
	}
	return { clip: 'Idle', tiempo: g.estado === 'dormido' ? 0 : null, barrido: 0 };
}

/**
 * La Campana partida sobre el mismo barrido: carga, amaga (suelta un poco y vuelve a cargar),
 * sostiene la carga hasta el golpe y entonces suelta de una.
 */
export function tiempoCampana(estado: string, en: number): number {
	const cargado = 0.94;
	if (estado === 'prepara') {
		const [a, b] = CAMPANA.amago;
		if (en < a) return 0.25 + (cargado - 0.25) * sat(en / a);
		if (en < b) return cargado - 0.3 * Math.sin(((en - a) / (b - a)) * Math.PI);
		return cargado;
	}
	if (estado === 'golpe') return 1.04 + 0.57 * sat(en / CAMPANA.golpe);
	return Math.min(2.6, 1.61 + en);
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
