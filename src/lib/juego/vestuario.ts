// Arma el modelo de un atuendo con las piezas sueltas del armario. Baja solo las piezas que se
// pone (en paralelo, con caché: cambiar de chaqueta no vuelve a bajar la base). La figura viene en
// pose fija, mirando a +z y con los pies en y = 0; aquí se gira para mirar a -z como la cámara y
// se escala a la altura del jugador. Sin rig ni animación todavía: se mueve entera, como los bloques.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { JUGADOR } from '@myria/nucleo';
import { archivosDe, RUTA_ARMARIO, type Atuendo } from './armario';

/** Alto de la cabeza de la base (sin pelo) en el archivo original. */
export const ALTO_FIGURA = 1.916;
export const ESCALA_FIGURA = JUGADOR.alto / ALTO_FIGURA;

export type Url = (ruta: string) => string;

const cache = new Map<string, Promise<GLTF>>();

async function abrir(bytes: Uint8Array): Promise<GLTF> {
	// El servidor puede entregarlo ya descomprimido (Content-Encoding); si no, se abre aquí.
	const datos =
		bytes[0] === 0x1f && bytes[1] === 0x8b
			? await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
			: (bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
	const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
	return new GLTFLoader().parseAsync(datos, '');
}

function bajarPieza(url: Url, nombre: string): Promise<GLTF> {
	const ruta = url(`${RUTA_ARMARIO}/${nombre}`);
	let p = cache.get(ruta);
	if (!p) {
		p = fetch(ruta)
			.then((r) => {
				if (!r.ok) throw new Error(`${nombre}: ${r.status}`);
				return r.arrayBuffer();
			})
			.then((b) => abrir(new Uint8Array(b)));
		// Si falla, que el próximo intento vuelva a pedirla.
		p.catch(() => cache.delete(ruta));
		cache.set(ruta, p);
	}
	return p;
}

/** Junta las piezas en un grupo con pies en y = 0, mirando a -z y del alto del jugador. */
export function armarModelo(escenas: THREE.Object3D[]): THREE.Group {
	const figura = new THREE.Group();
	for (const e of escenas) figura.add(e.clone(true));
	figura.rotation.y = Math.PI;
	figura.scale.setScalar(ESCALA_FIGURA);
	const modelo = new THREE.Group();
	modelo.name = 'atuendo';
	modelo.add(figura);
	return modelo;
}

/** Baja y arma un atuendo. `url` convierte la ruta de static/ en la del sitio (rutas.archivo). */
export async function bajarAtuendo(atuendo: Atuendo, url: Url): Promise<THREE.Group> {
	const gltfs = await Promise.all(archivosDe(atuendo).map((n) => bajarPieza(url, n)));
	return armarModelo(gltfs.map((g) => g.scene));
}

/**
 * Materiales propios para una copia del modelo (las geometrías siguen compartidas con la caché),
 * así la transparencia del avatar en tercera persona no toca la vista del armario.
 */
export function materialesPropios(modelo: THREE.Object3D): THREE.Material[] {
	const copias = new Map<THREE.Material, THREE.Material>();
	modelo.traverse((o) => {
		const m = o as THREE.Mesh;
		if (!m.isMesh) return;
		const cambiar = (x: THREE.Material) => {
			let c = copias.get(x);
			if (!c) copias.set(x, (c = x.clone()));
			return c;
		};
		m.material = Array.isArray(m.material) ? m.material.map(cambiar) : cambiar(m.material);
	});
	return [...copias.values()];
}

/** Libera los materiales de una copia; las geometrías se quedan en la caché para volver a vestirse. */
export function soltarModelo(materiales: THREE.Material[]): void {
	for (const m of materiales) m.dispose();
}
