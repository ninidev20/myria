// Materiales de bloque de la fase 0 (paquete Isla Umbral de Arais, `materiales.json`).
// El id es el número que se guarda en cada celda; 0 es aire. El orden es el de la barra (1–6).

export type Material = {
	id: number;
	clave: string;
	nombre: string;
	/** Color sRGB antes de iluminar. */
	color: string;
	/** Color de la cara de arriba, si es distinto (la superficie jade). */
	superior?: string;
	aspereza: number;
	/** Solo el vidrio: deja ver a través. */
	opacidad?: number;
};

export const AIRE = 0;

export const MATERIALES: readonly Material[] = [
	{ id: 1, clave: 'ceramica-marfil', nombre: 'Cerámica marfil', color: '#DED1AD', aspereza: 0.52 },
	{ id: 2, clave: 'pizarra-azul', nombre: 'Pizarra azul', color: '#426B73', aspereza: 0.84 },
	{ id: 3, clave: 'superficie-jade', nombre: 'Superficie jade', color: '#788D6D', superior: '#559C71', aspereza: 0.9 },
	{ id: 4, clave: 'ceramica-ambar', nombre: 'Cerámica ámbar', color: '#C99543', aspereza: 0.48 },
	{ id: 5, clave: 'basalto-lila', nombre: 'Basalto lila', color: '#73678B', aspereza: 0.88 },
	{ id: 6, clave: 'vidrio-turquesa', nombre: 'Vidrio turquesa', color: '#38A9AD', aspereza: 0.19, opacidad: 0.45 }
];

export const MARFIL = 1;
export const PIZARRA = 2;
export const JADE = 3;
export const AMBAR = 4;
export const BASALTO = 5;
export const VIDRIO = 6;

export function material(id: number): Material | undefined {
	return MATERIALES[id - 1];
}

export const esMaterial = (id: number) => Number.isInteger(id) && id >= 1 && id <= MATERIALES.length;
export const esTransparente = (id: number) => material(id)?.opacidad !== undefined;
