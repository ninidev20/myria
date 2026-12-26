// Ajustes de controles de este dispositivo: perspectiva y puntero. Van aparte de los mundos
// (localStorage, no IndexedDB), así cambiar la vista nunca toca una partida guardada.

/** Primera persona (la de siempre) o tercera, con la cámara detrás del avatar. */
export type Vista = 'primera' | 'tercera';
/** Mira fija en el centro (se captura el ratón) o cursor libre sobre el lienzo. */
export type Puntero = 'fija' | 'libre';
export type Preferencias = { v: 1; vista: Vista; puntero: Puntero };

export const CLAVE_PREFERENCIAS = 'myria.controles';
export const PREFERENCIAS_INICIALES: Preferencias = { v: 1, vista: 'primera', puntero: 'fija' };

type Guardar = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Firefox en Linux tiene una falla abierta con el ratón capturado en Wayland: el giro sale lento,
 * rápido o se desliza solo, según el ratón (bugzilla.mozilla.org, bug 1739598). Ahí la mira fija
 * no se juega bien y el cursor libre sí, así que se empieza con el cursor libre.
 */
export function fallaMiraFija(agente: string): boolean {
	return /Firefox\//.test(agente) && /Linux/.test(agente) && !/Android/.test(agente);
}

/** Con qué puntero se empieza si la persona todavía no eligió uno en este dispositivo. */
export function punteroInicial(agente: string): Puntero {
	return fallaMiraFija(agente) ? 'libre' : PREFERENCIAS_INICIALES.puntero;
}

/** Lee los ajustes; lo que falte, esté dañado o venga de otra versión vuelve al valor inicial. */
export function leerPreferencias(almacen: Guardar | undefined, punteroSiNoHay: Puntero = PREFERENCIAS_INICIALES.puntero): Preferencias {
	let crudo: unknown;
	try {
		crudo = JSON.parse(almacen?.getItem(CLAVE_PREFERENCIAS) ?? 'null');
	} catch {
		crudo = null;
	}
	const p = (crudo && typeof crudo === 'object' ? crudo : {}) as Partial<Record<keyof Preferencias, unknown>>;
	return {
		v: 1,
		vista: p.vista === 'tercera' ? 'tercera' : 'primera',
		puntero: p.puntero === 'libre' || p.puntero === 'fija' ? p.puntero : punteroSiNoHay
	};
}

export function guardarPreferencias(almacen: Guardar | undefined, p: Preferencias): void {
	try {
		almacen?.setItem(CLAVE_PREFERENCIAS, JSON.stringify({ v: 1, vista: p.vista, puntero: p.puntero }));
	} catch {
		// Sin espacio o en modo privado: el ajuste vale solo esta vez.
	}
}

export const otraVista = (v: Vista): Vista => (v === 'primera' ? 'tercera' : 'primera');
export const otroPuntero = (p: Puntero): Puntero => (p === 'fija' ? 'libre' : 'fija');
