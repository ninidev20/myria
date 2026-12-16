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

/** Lee los ajustes; lo que falte, esté dañado o venga de otra versión vuelve al valor inicial. */
export function leerPreferencias(almacen: Guardar | undefined): Preferencias {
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
		puntero: p.puntero === 'libre' ? 'libre' : 'fija'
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
