// Datos y descargas del kit 3D de Isla Umbral (kit-3d-v1 de Arais). Los archivos están en
// `static/arte/umbral/` y los prepara `herramientas/kit-umbral.py`. Nada de esto se descarga en
// la portada ni en Mis mundos: solo /jugar, y después de que el jugador ya se puede mover.
import * as THREE from 'three';
import type { Superficie } from './malla';
import { archivo, imagenDe } from '../../rutas';
import { RUTA_MODELOS_V2 } from './modelos-v2';

/** Carpeta del kit en static/; se pide con la base del sitio (raíz o /myria). */
export const RUTA_KIT = '/arte/umbral';
const urlKit = (nombre: string) => archivo(`${RUTA_KIT}/${nombre}`);

/** Del `texturas/materiales.json` del kit: color base (sRGB), aspereza y escala del relieve. */
export const MATERIALES_KIT: Record<Superficie, { color: string; aspereza: number; relieve: number }> = {
	'piedra-crema': { color: '#E1CAA4', aspereza: 0.79, relieve: 0.7 },
	'pizarra-verde-azulada': { color: '#486F71', aspereza: 0.85, relieve: 0.7 },
	'pasto-superior': { color: '#609445', aspereza: 0.93, relieve: 0.7 },
	'tierra-lateral': { color: '#80674D', aspereza: 0.93, relieve: 0.7 },
	'arcilla-mostaza': { color: '#C99A5E', aspereza: 0.83, relieve: 0.7 },
	'piedra-lila': { color: '#81758C', aspereza: 0.88, relieve: 0.7 },
	'agua-turquesa': { color: '#4EA49F', aspereza: 0.28, relieve: 0.5 }
};

/** Del `vegetacion/plantas.json`: tamaño del plano en metros y altura del pivote (desde abajo). */
export const PLANTAS: Record<string, { ancho: number; alto: number; pivote: number }> = {
	'roseta-jade': { ancho: 1.5254, alto: 1.2116, pivote: 0.189453 },
	'mata-lanzas': { ancho: 1.2394, alto: 1.2442, pivote: 0.183594 },
	'helecho-terraza': { ancho: 1.5273, alto: 1.4317, pivote: 0.177734 },
	'flores-marfil': { ancho: 1.4357, alto: 1.2162, pivote: 0.173828 }
};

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

const cargador = new THREE.TextureLoader();

/** Textura del kit que se repite por metro (albedo en sRGB, normal lineal). */
export async function texturaKit(archivo: string, color: boolean, anisotropia: number): Promise<THREE.Texture> {
	const t = await cargador.loadAsync(await imagenDe(urlKit(archivo)));
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
	t.anisotropy = anisotropia;
	t.needsUpdate = true;
	return t;
}

/** Imagen sin repetir (plantas). */
export async function imagenKit(archivo: string, mipmaps: boolean): Promise<THREE.Texture> {
	const t = await cargador.loadAsync(await imagenDe(urlKit(archivo)));
	t.colorSpace = THREE.SRGBColorSpace;
	if (!mipmaps) {
		// Sin mipmaps el panorama no muestra la línea de la unión al dar la vuelta completa.
		t.generateMipmaps = false;
		t.minFilter = THREE.LinearFilter;
	}
	t.needsUpdate = true;
	return t;
}

/** Bytes de un modelo v2 del árbol o del arco (nombres en `modelos-v2.ts`). */
export async function bajarModeloV2(nombre: string, señal?: AbortSignal): Promise<ArrayBuffer> {
	const r = await fetch(archivo(`${RUTA_MODELOS_V2}/${nombre}`), { signal: señal });
	if (!r.ok) throw new Error(`${nombre}: ${r.status}`);
	return r.arrayBuffer();
}
