// Perfiles de calidad del dibujo. Es TypeScript puro (se prueba con bun test).
//
// Regla de Myria: el juego carga al instante. Los tres perfiles arrancan igual (colores lisos y
// el mismo cielo hecho en código, sin descargar nada del kit) y cambian lo que llega después: qué
// tamaño de textura, si hay relieve (mapa normal), qué sombra, cuánto pasto, flores y nubes.
export type Calidad = 'bajo' | 'medio' | 'alto';

export const CALIDADES: readonly Calidad[] = ['bajo', 'medio', 'alto'];

export type Perfil = {
	/** Tope de píxeles por píxel CSS. */
	pixeles: number;
	antialias: boolean;
	/** Lado del mapa de sombras; 0 = sin sombras. */
	sombras: 0 | 1024 | 2048;
	sombraSuave: boolean;
	/** Lado de las texturas del kit. */
	texturas: 512 | 1024;
	/** Mapas normales (relieve fino); en bajo no se descargan. */
	relieve: boolean;
	plantas: boolean;
	/** Matas de pasto (cinco hojas cada una) por metro cuadrado de jade. */
	pasto: number;
	/** Flores por metro cuadrado de jade. */
	flores: number;
	/** Cuántas nubes, de 0 a 1. */
	nubes: number;
	/** Qué tan redondos salen los cantos del césped con volumen (más curva, más triángulos). */
	cesped: Calidad;
};

export const PERFILES: Record<Calidad, Perfil> = {
	bajo: { pixeles: 1, antialias: false, sombras: 0, sombraSuave: false, texturas: 512, relieve: false, plantas: true, pasto: 5, flores: 0.3, nubes: 0.5, cesped: 'bajo' },
	medio: { pixeles: 1.5, antialias: false, sombras: 1024, sombraSuave: false, texturas: 512, relieve: true, plantas: true, pasto: 11, flores: 0.6, nubes: 0.8, cesped: 'medio' },
	alto: { pixeles: 2, antialias: true, sombras: 2048, sombraSuave: true, texturas: 1024, relieve: true, plantas: true, pasto: 22, flores: 1, nubes: 1, cesped: 'alto' }
};

export const esCalidad = (v: unknown): v is Calidad => typeof v === 'string' && (CALIDADES as readonly string[]).includes(v);

/**
 * Calidad al abrir: la del enlace (`?calidad=`), si no la que eligió el jugador, y si no según el
 * equipo: táctil (celular, tableta) en medio; con mouse, alto.
 */
export function calidadInicial(enlace: string | null, guardada: string | null, tactil: boolean): Calidad {
	if (esCalidad(enlace)) return enlace;
	if (esCalidad(guardada)) return guardada;
	return tactil ? 'medio' : 'alto';
}
