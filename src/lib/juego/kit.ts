// Datos y descargas del kit 3D de Isla Umbral (kit-3d-v1 de Arais). Los archivos están en
// `static/arte/umbral/` y los prepara `herramientas/kit-umbral.py`. Nada de esto se descarga en
// la portada ni en Mis mundos: solo /jugar, y después de que el jugador ya se puede mover.
import type { NombrePlanta, NombreTextura } from './pixeles';
import type { Superficie } from './malla';
import { archivo } from '../rutas';
import { RUTA_MODELOS_V2 } from './modelos-v2';

/** Carpeta del kit en static/; se pide con la base del sitio (raíz o /myria). */
export const RUTA_KIT = '/arte/umbral';
const urlKit = (nombre: string) => archivo(`${RUTA_KIT}/${nombre}`);

/** Qué dibujo de pixeles.ts lleva cada superficie y cuánto se marca el canto de sus bloques. */
export const MATERIALES_KIT: Record<Superficie, { textura: NombreTextura; canto: number }> = {
	'piedra-crema': { textura: 'marfil', canto: 0.9 },
	'pizarra-verde-azulada': { textura: 'pizarra', canto: 0.5 },
	'pasto-superior': { textura: 'pasto', canto: 0 },
	'tierra-lateral': { textura: 'tierra', canto: 0 },
	'arcilla-mostaza': { textura: 'ambar', canto: 0.5 },
	'piedra-lila': { textura: 'basalto', canto: 0.5 },
	'agua-turquesa': { textura: 'agua', canto: 0 }
};

/** Plantas del mapa: tamaño del plano en metros (32 píxeles por metro) y altura de la raíz. */
export const PLANTAS = {
	'roseta-jade': { ancho: 1.5, alto: 1.25, pivote: 0.12 },
	'mata-lanzas': { ancho: 1.25, alto: 1.25, pivote: 0.14 },
	'helecho-terraza': { ancho: 1.5, alto: 1.4375, pivote: 0.12 },
	'flores-marfil': { ancho: 1.4375, alto: 1.25, pivote: 0.14 }
} satisfies Partial<Record<NombrePlanta, { ancho: number; alto: number; pivote: number }>>;
export type Planta = keyof typeof PLANTAS;
export const esPlanta = (id: string | undefined): id is Planta => !!id && id in PLANTAS;

/** Alto de cada pieza en metros (catálogo del kit), para apoyarla en su cota. */
export const ALTO_PIEZA: Record<string, number> = {
	'losa-1x2': 0.16,
	'losa-2x2': 0.16,
	escalon: 0.33,
	'borde-recto': 0.72,
	'borde-exterior': 0.72,
	'borde-interior': 0.72,
	'borde-curvo': 0.72
};

/** Bytes del GLB de piezas. Viene con gzip; si el servidor ya lo descomprimió, se usa tal cual. */
export async function bajarPiezas(señal?: AbortSignal): Promise<ArrayBuffer> {
	const r = await fetch(urlKit('piezas.glb.gz'), { signal: señal });
	if (!r.ok) throw new Error(`piezas: ${r.status}`);
	const bytes = new Uint8Array(await r.arrayBuffer());
	if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.buffer;
	const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
	return new Response(flujo).arrayBuffer();
}

/** Bytes de un modelo v2 del árbol o del arco (nombres en `modelos-v2.ts`). */
export async function bajarModeloV2(nombre: string, señal?: AbortSignal): Promise<ArrayBuffer> {
	const r = await fetch(archivo(`${RUTA_MODELOS_V2}/${nombre}`), { signal: señal });
	if (!r.ok) throw new Error(`${nombre}: ${r.status}`);
	return r.arrayBuffer();
}
