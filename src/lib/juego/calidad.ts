// Perfiles de calidad del dibujo. Es TypeScript puro (se prueba con bun test).
//
// Regla de Myria: el juego carga al instante. Los tres perfiles arrancan igual (colores lisos y
// cielo de degradado, sin descargar nada del kit) y solo cambian lo que llega después, en segundo
// plano: qué tamaño de textura, si hay relieve (mapa normal), qué cielo y qué sombra.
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
	cielo: 2048 | 4096;
	plantas: boolean;
};

export const PERFILES: Record<Calidad, Perfil> = {
	bajo: { pixeles: 1, antialias: false, sombras: 0, sombraSuave: false, texturas: 512, relieve: false, cielo: 2048, plantas: true },
	medio: { pixeles: 1.5, antialias: false, sombras: 1024, sombraSuave: false, texturas: 512, relieve: true, cielo: 2048, plantas: true },
	alto: { pixeles: 2, antialias: true, sombras: 2048, sombraSuave: true, texturas: 1024, relieve: true, cielo: 4096, plantas: true }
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
