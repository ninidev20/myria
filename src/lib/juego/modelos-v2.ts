// Modelos v2 del árbol y el arco de Isla Umbral (paquete 02 de Arais). Van aparte del kit, en
// `static/arte/umbral-v2/`: se piden solo al jugar y fuera del precache.

export const RUTA_MODELOS_V2 = '/arte/umbral-v2';
export const ARCO_V2 = 'arco-umbral.glb';
export const ARBOL_V2 = 'arbol-umbral.glb';
/** Versión liviana del árbol (1690 triángulos, 39 KiB): la de celular. */
export const ARBOL_V2_LIVIANO = 'arbol-umbral-lod1.glb';

/** Qué árbol bajar: el completo solo con calidad alta (PC); en medio y bajo, el liviano. Nunca los dos. */
export function arbolPara(cesped: 'bajo' | 'medio' | 'alto'): string {
	return cesped === 'alto' ? ARBOL_V2 : ARBOL_V2_LIVIANO;
}
