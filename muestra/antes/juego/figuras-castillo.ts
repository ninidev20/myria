// Lo que comparten las dos peleas con el Guardián del Andén (el Castillo y el claro de la aventura):
// bajar sus GLB comprimidos, poner un clip en el instante que manda la partida, los bloques de color
// que hacen de él mientras baja, y las formas planas con que se avisa un golpe en el piso.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { archivo } from '../../rutas';
import { RUTA_CASTILLO } from './castillo-arte';

export async function bajarGlb(nombre: string, señal: AbortSignal): Promise<GLTF> {
	const r = await fetch(archivo(`${RUTA_CASTILLO}/${nombre}`), { signal: señal });
	if (!r.ok) throw new Error(`${nombre}: ${r.status}`);
	const bytes = new Uint8Array(await r.arrayBuffer());
	// El servidor puede entregarlo ya descomprimido (Content-Encoding); si no, se abre aquí.
	const datos =
		bytes[0] === 0x1f && bytes[1] === 0x8b
			? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
			: bytes.buffer;
	const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
	return new GLTFLoader().parseAsync(datos, '');
}

export type Animado = { mixer: THREE.AnimationMixer; acciones: Map<string, THREE.AnimationAction>; actual: string | null };

export function animado(raiz: THREE.Object3D, clips: THREE.AnimationClip[]): Animado {
	const mixer = new THREE.AnimationMixer(raiz);
	const acciones = new Map<string, THREE.AnimationAction>();
	for (const c of clips) acciones.set(c.name, mixer.clipAction(c));
	return { mixer, acciones, actual: null };
}

/** Pone un clip: en bucle (`fraccion` null) o en un punto fijo, ajustado al tiempo de la partida. */
export function animar(a: Animado, clip: string, fraccion: number | null, dt: number) {
	const accion = a.acciones.get(clip);
	if (!accion) return;
	const clave = clip + (fraccion === null ? '~' : '#');
	if (a.actual !== clave) {
		for (const [n, x] of a.acciones) if (n !== clip) x.stop();
		accion.reset();
		accion.setLoop(fraccion === null ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
		accion.clampWhenFinished = true;
		accion.play();
		a.actual = clave;
	}
	if (fraccion === null) a.mixer.update(dt);
	else {
		accion.time = Math.min(fraccion, 0.999) * accion.getClip().duration;
		a.mixer.update(0);
	}
}

/** Igual que `animar`, pero en un segundo fijo del clip (null = en bucle). */
export function animarEn(a: Animado, clip: string, segundo: number | null, dt: number) {
	const dur = a.acciones.get(clip)?.getClip().duration ?? 1;
	animar(a, clip, segundo === null ? null : segundo / dur, dt);
}

export function liberar(o: THREE.Object3D) {
	o.traverse((x) => {
		const m = x as THREE.Mesh;
		if (!m.isMesh) return;
		m.geometry.dispose();
		for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
	});
}

export function caja(ancho: number, alto: number, fondo: number, color: string, y: number, z = 0) {
	const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), new THREE.MeshLambertMaterial({ color }));
	m.position.set(0, y, z);
	return m;
}

export function bloqueGuardian() {
	const g = new THREE.Group();
	g.add(caja(1.1, 1.3, 0.7, '#4c4a63', 0.65));
	g.add(caja(1.3, 1.0, 0.8, '#6b6f8a', 1.75));
	g.add(caja(0.6, 0.6, 0.6, '#8f8099', 2.55));
	g.add(caja(0.12, 1.6, 0.12, '#b6a6b9', 1.4, 0.6));
	return g;
}

/** Sombra de mancha: barata y siempre debajo de los pies (dice dónde pisa cada quien). */
export function texturaMancha() {
	const c = document.createElement('canvas');
	c.width = c.height = 64;
	const x = c.getContext('2d')!;
	const g = x.createRadialGradient(32, 32, 4, 32, 32, 31);
	g.addColorStop(0, 'rgba(10,6,20,0.55)');
	g.addColorStop(1, 'rgba(10,6,20,0)');
	x.fillStyle = g;
	x.fillRect(0, 0, 64, 64);
	return new THREE.CanvasTexture(c);
}

export function anillo(interior: number, exterior: number, color: string, arco = Math.PI * 2, inicio = 0) {
	const m = new THREE.Mesh(
		new THREE.RingGeometry(interior, exterior, 64, 1, inicio, arco),
		new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide })
	);
	m.rotation.x = -Math.PI / 2;
	m.renderOrder = 2;
	return m;
}

/** Una franja plana en el piso, de largo 1 hacia +Z desde su origen (se escala). */
export function franja(color: string) {
	const geo = new THREE.PlaneGeometry(1, 1);
	geo.translate(0, 0.5, 0);
	geo.rotateX(-Math.PI / 2);
	geo.scale(1, 1, -1);
	const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
	m.renderOrder = 1;
	return m;
}
