// Avatar modular v2 de Arais: la figura por defecto de Myria. Un GLB con 24 módulos rígidos sobre
// 16 huesos y tres ciclos (Respirar, Caminar, Saludo). Lo prepara herramientas/avatar-v2.ts.
//
// - Se baja una sola vez (con caché) y cada jugador es un clon (SkeletonUtils.clone) con su propio
//   AnimationMixer y sus propios materiales, así teñir o hacer transparente a uno no toca a otro.
// - Los módulos se buscan por userData.slot (three.js cambia los puntos de los nombres).
// - Un recambio (pelo, chaqueta) trae sus módulos con el mismo slot y el mismo esqueleto; se
//   enganchan a los huesos de cada clon por nombre.
// - Los clips se eligen por nombre. Faltan carrera, salto, esquiva y pose de kart: ver
//   `elegirClip`, que dice qué se usa en su lugar.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as clonarConEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import { JUGADOR } from '@myria/nucleo';
import type { Recambio } from './recambios-v2';

export const RUTA_AVATAR = '/arte/avatar';
export const ARCHIVO_FIGURA = 'avatar-v2.glb.gz';

/** Del avatar.json del paquete. */
export const CLIPS = { reposo: 'Respirar', caminar: 'Caminar', saludo: 'Saludo' } as const;
export const DURACION = { Respirar: 3.2, Caminar: 1.2, Saludo: 3 } as const;
export const SLOTS = [
	'Antebrazo.L', 'Antebrazo.R', 'Bota.L', 'Bota.R', 'Brazo.L', 'Brazo.R', 'Cabeza', 'Camiseta', 'Chaqueta', 'Cintura', 'Cuello', 'Expresión',
	'Manga.L', 'Manga.R', 'Mano.L', 'Mano.R', 'Pantalón.L', 'Pantalón.R', 'Pañuelo', 'Pelo', 'Pierna.L', 'Pierna.R', 'Puño.L', 'Puño.R'
] as const;
export type Slot = (typeof SLOTS)[number];

/** Alto del archivo (pies en 0, punta del pelo) y escala para que mida lo que el jugador. */
export const ALTO_FIGURA_V2 = 1.658;
export const ESCALA_FIGURA_V2 = JUGADOR.alto / ALTO_FIGURA_V2;

export { archivosDeOpciones, LISTA_RECAMBIOS, OPCIONES_ORIGINALES, RECAMBIOS, type OpcionesV2, type Recambio } from './recambios-v2';

/** Lo que el juego sabe del movimiento de un jugador en este cuadro. */
export type Movimiento = { velocidad: number; enAire: boolean };

export type ClipElegido = { clip: string; ritmo: number };

/** Por debajo de esto se considera quieto (m/s). */
export const QUIETO = 0.35;

/**
 * Qué ciclo poner según el movimiento. Respaldos donde el paquete no trae clip:
 * - Carrera: Caminar más rápido (el ritmo sube con la velocidad).
 * - Salto y caída: se congela la pose del momento (ritmo 0) hasta tocar suelo.
 * - Agacharse: la figura se achica en alto, como el avatar de bloques (lo hace avatar.ts).
 * - Esquiva y kart: no aplican aquí (el Castillo y la Vuelta al Faro tienen su propio arte).
 * El saludo se ve solo quieto: si el jugador echa a andar, se corta y vuelve a Caminar.
 */
export function elegirClip(m: Movimiento, saludando: boolean, actual: string | null): ClipElegido {
	if (m.enAire) return { clip: actual ?? CLIPS.reposo, ritmo: 0 };
	if (m.velocidad > QUIETO) return { clip: CLIPS.caminar, ritmo: Math.min(1.8, Math.max(0.7, 0.55 + m.velocidad * 0.25)) };
	if (saludando) return { clip: CLIPS.saludo, ritmo: 1 };
	return { clip: CLIPS.reposo, ritmo: 1 };
}

export type Url = (ruta: string) => string;

/** Los módulos que forman la chaqueta (tela y puños): se tiñen y se cambian juntos. */
export const SLOTS_CHAQUETA = ['Chaqueta', 'Manga.L', 'Manga.R', 'Antebrazo.L', 'Antebrazo.R', 'Puño.L', 'Puño.R'] as const satisfies readonly Slot[];
/** Qué módulos cambia cada recambio. */
export const SLOTS_DE: Record<Recambio, readonly Slot[]> = { pelo: ['Pelo'], chaqueta: SLOTS_CHAQUETA };

/**
 * Tiñe la chaqueta de un clon con el color de su jugador (en las salas los demás se distinguen
 * así, como con el avatar de bloques). Los puños van un poco más oscuros.
 */
export function tenirChaqueta(f: FiguraV2, color: THREE.ColorRepresentation): void {
	for (const s of SLOTS_CHAQUETA) if (!s.startsWith('Puño')) f.tenir(s, color);
	const oscuro = new THREE.Color(color).multiplyScalar(0.55);
	f.tenir('Puño.L', oscuro);
	f.tenir('Puño.R', oscuro);
}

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

/** Baja (una vez) un archivo de la carpeta del avatar. `url` es rutas.archivo. */
export function bajarArchivoV2(url: Url, nombre: string): Promise<GLTF> {
	const ruta = url(`${RUTA_AVATAR}/${nombre}`);
	let p = cache.get(ruta);
	if (!p) {
		p = fetch(ruta)
			.then((r) => {
				if (!r.ok) throw new Error(`${nombre}: ${r.status}`);
				return r.arrayBuffer();
			})
			.then((b) => abrir(new Uint8Array(b)));
		// Si falla, que el próximo intento vuelva a pedirlo.
		p.catch(() => cache.delete(ruta));
		cache.set(ruta, p);
	}
	return p;
}

/** Para pruebas y herramientas: abre bytes ya leídos y los deja en la caché con ese nombre. */
export function cargarDesdeBytes(url: Url, nombre: string, bytes: Uint8Array): Promise<GLTF> {
	const p = abrir(bytes);
	cache.set(url(`${RUTA_AVATAR}/${nombre}`), p);
	return p;
}

export type FiguraV2 = {
	/** Pies en 0, mirando a −z (como la cámara) y del alto del jugador. */
	objeto: THREE.Group;
	/** El módulo con ese slot (Group o SkinnedMesh), o undefined. */
	modulo(slot: Slot): THREE.Object3D | undefined;
	/** Materiales propios de este clon (para opacidad y color). */
	materiales(): THREE.Material[];
	/** Tiñe los materiales de un módulo (solo este clon). */
	tenir(slot: Slot, color: THREE.ColorRepresentation): void;
	/** Cambia los módulos de un recambio por los de otro GLTF (null vuelve al original). */
	recambiar(slots: readonly Slot[], gltf: GLTF | null): void;
	/** Avanza la animación. */
	animar(dt: number, m: Movimiento): void;
	/** Saluda una vez y vuelve a lo que estaba haciendo. */
	saludar(): void;
	/** Para pruebas: el clip que suena ahora y si está saludando. */
	estado(): { clip: string | null; saludando: boolean };
	dispose(): void;
};

const slotDe = (o: THREE.Object3D) => (o.userData as { slot?: string }).slot;

/** Los nodos de módulo de una escena, por slot (el de más arriba si hay varios con el mismo). */
export function modulosDe(raiz: THREE.Object3D): Map<string, THREE.Object3D> {
	const mapa = new Map<string, THREE.Object3D>();
	raiz.traverse((o) => {
		const s = slotDe(o);
		if (s && !mapa.has(s)) mapa.set(s, o);
	});
	return mapa;
}

/** Copia los materiales de un subárbol (uno por material original) y devuelve las copias. */
function materialesPropios(raiz: THREE.Object3D): THREE.Material[] {
	const copias = new Map<THREE.Material, THREE.Material>();
	raiz.traverse((o) => {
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

function mallasDe(raiz: THREE.Object3D): THREE.Mesh[] {
	const lista: THREE.Mesh[] = [];
	raiz.traverse((o) => {
		if ((o as THREE.Mesh).isMesh) lista.push(o as THREE.Mesh);
	});
	return lista;
}

/** Un clon animado de la figura. `gltf` es la figura de bajarArchivoV2(ARCHIVO_FIGURA). */
export function crearFiguraV2(gltf: GLTF): FiguraV2 {
	const raiz = clonarConEsqueleto(gltf.scene) as THREE.Group;
	let propios = materialesPropios(raiz);
	const huesos = new Map<string, THREE.Bone>();
	raiz.traverse((o) => {
		if ((o as THREE.Bone).isBone) huesos.set(o.name, o as THREE.Bone);
	});
	const originales = modulosDe(raiz);
	/** Lo que está puesto en cada slot: el módulo original o el del recambio. */
	const puestos = new Map(originales);
	/** Materiales y geometrías de los recambios puestos (se sueltan al quitarlos). */
	const deRecambio = new Map<string, { materiales: THREE.Material[] }>();

	for (const m of mallasDe(raiz)) m.frustumCulled = false;

	const objeto = new THREE.Group();
	objeto.name = 'figura-v2';
	const girada = new THREE.Group();
	// El archivo mira a +z; el jugador, a −z.
	girada.rotation.y = Math.PI;
	girada.scale.setScalar(ESCALA_FIGURA_V2);
	girada.add(raiz);
	objeto.add(girada);

	const mixer = new THREE.AnimationMixer(raiz);
	const acciones = new Map<string, THREE.AnimationAction>();
	for (const clip of gltf.animations) acciones.set(clip.name, mixer.clipAction(clip));
	const saludo = acciones.get(CLIPS.saludo);
	saludo?.setLoop(THREE.LoopOnce, 1);
	if (saludo) saludo.clampWhenFinished = true;

	let actual: string | null = null;
	let saludando = false;
	mixer.addEventListener('finished', (e) => {
		if ((e as unknown as { action: THREE.AnimationAction }).action === saludo) saludando = false;
	});

	const poner = (clip: string, ritmo: number) => {
		const nueva = acciones.get(clip);
		if (!nueva) return;
		nueva.timeScale = ritmo;
		if (clip === actual) return;
		const vieja = actual ? acciones.get(actual) : undefined;
		nueva.reset();
		nueva.enabled = true;
		nueva.setEffectiveWeight(1);
		nueva.play();
		if (vieja) nueva.crossFadeFrom(vieja, 0.2, false);
		actual = clip;
	};
	poner(CLIPS.reposo, 1);
	mixer.update(0);

	const quitarRecambio = (slot: string) => {
		const viejo = deRecambio.get(slot);
		const puesto = puestos.get(slot);
		if (!viejo || !puesto) return;
		puesto.parent?.remove(puesto);
		for (const m of viejo.materiales) m.dispose();
		deRecambio.delete(slot);
	};

	return {
		objeto,
		modulo: (slot) => puestos.get(slot),
		materiales: () => [...propios, ...[...deRecambio.values()].flatMap((r) => r.materiales)],
		tenir(slot, color) {
			const m = puestos.get(slot);
			if (!m) return;
			for (const malla of mallasDe(m))
				for (const x of Array.isArray(malla.material) ? malla.material : [malla.material])
					(x as THREE.MeshStandardMaterial).color?.set(color);
		},
		recambiar(slots, otro) {
			const nuevos = otro ? modulosDe(otro.scene) : new Map<string, THREE.Object3D>();
			for (const slot of slots) {
				const original = originales.get(slot);
				if (!original) continue;
				quitarRecambio(slot);
				const fuente = nuevos.get(slot);
				if (!fuente) {
					original.visible = true;
					puestos.set(slot, original);
					continue;
				}
				// Un grupo igual al módulo original, con mallas nuevas enganchadas a los huesos de este clon.
				const grupo = new THREE.Group();
				grupo.name = fuente.name;
				grupo.userData = { ...fuente.userData };
				grupo.position.copy(original.position);
				grupo.quaternion.copy(original.quaternion);
				grupo.scale.copy(original.scale);
				const materiales: THREE.Material[] = [];
				for (const m of mallasDe(fuente)) {
					const sm = m as THREE.SkinnedMesh;
					const mats = (Array.isArray(sm.material) ? sm.material : [sm.material]).map((x) => x.clone());
					materiales.push(...mats);
					const nueva = new THREE.SkinnedMesh(sm.geometry, Array.isArray(sm.material) ? mats : mats[0]);
					nueva.name = sm.name;
					nueva.frustumCulled = false;
					if (sm.isSkinnedMesh) {
						const propiosHuesos = sm.skeleton.bones.map((b) => huesos.get(b.name));
						if (propiosHuesos.some((b) => !b)) throw new Error(`${slot}: el recambio trae huesos que la figura no tiene`);
						nueva.bind(new THREE.Skeleton(propiosHuesos as THREE.Bone[], sm.skeleton.boneInverses), sm.bindMatrix.clone());
					}
					grupo.add(nueva);
				}
				original.visible = false;
				original.parent?.add(grupo);
				puestos.set(slot, grupo);
				deRecambio.set(slot, { materiales });
			}
		},
		animar(dt, m) {
			if (saludando && (m.enAire || m.velocidad > QUIETO)) saludando = false;
			const e = elegirClip(m, saludando, actual);
			poner(e.clip, e.ritmo);
			mixer.update(dt);
		},
		saludar() {
			if (!saludo) return;
			saludando = true;
			// Que vuelva a empezar aunque ya estuviera saludando.
			if (actual === CLIPS.saludo) actual = null;
		},
		estado: () => ({ clip: actual, saludando }),
		dispose() {
			mixer.stopAllAction();
			mixer.uncacheRoot(raiz);
			for (const s of [...deRecambio.keys()]) quitarRecambio(s);
			for (const m of propios) m.dispose();
			propios = [];
		}
	};
}
