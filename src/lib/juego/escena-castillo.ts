// La sala del Castillo de la Última Campana en pantalla (paquete 03 de Arais). Solo dibuja: lo que
// pasa lo decide `pasoCastillo` del núcleo.
//
// Carga al instante: con bloques de color ya se juega (piso, muro, héroe, duendes y guardián). Los
// GLB comprimidos bajan después, uno por uno, y cada modelo reemplaza a su bloque al llegar.
// Los avisos (anillos en el piso) no dependen del arte: se leen aunque nada haya bajado.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
	ALCANCE_DUENDE,
	avisoGuardian,
	BARRIDO,
	preparaDuende,
	TAJO,
	type Castillo,
	type Duende,
	type TipoDuende
} from '@myria/nucleo';
import { archivo } from '../rutas';
import { COLORES_AVATAR, crearAvatar } from './avatar';
import { PERFILES, type Calidad } from './calidad';
import { ARTE_CASTILLO, ataqueDuende, clipHeroe, ORDEN_DE_CARGA, RUTA_CASTILLO } from './castillo-arte';
import { huesosGuardian, poseBarrido, reposar, tiempoBarrido, type HuesosGuardian } from './guardian-barrido';

export type EscenaCastillo = {
	/** Dibuja el instante `c`. `moviendo`: el jugador empuja la palanca (para correr o quedarse). */
	dibujar(c: Castillo, moviendo: boolean, dt: number): void;
	tamaño(ancho: number, alto: number): void;
	/** De 0 a 1: cuánto del arte ya bajó. */
	progreso(): number;
	dispose(): void;
};

export const COLOR_AVISO = { prepara: '#f2b84b', golpe: '#ff6b5a', repone: '#7fe0b8', aturdido: '#7fe0b8' } as const;
const COLOR_DUENDE: Record<TipoDuende, string> = { musgo: '#5f8f4e', arcilla: '#c0704a', pizarra: '#5d6a80' };
const FONDO = '#251e35';

async function bajarGlb(nombre: string, señal: AbortSignal): Promise<GLTF> {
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

type Animado = { mixer: THREE.AnimationMixer; acciones: Map<string, THREE.AnimationAction>; actual: string | null };

function animado(raiz: THREE.Object3D, clips: THREE.AnimationClip[]): Animado {
	const mixer = new THREE.AnimationMixer(raiz);
	const acciones = new Map<string, THREE.AnimationAction>();
	for (const c of clips) acciones.set(c.name, mixer.clipAction(c));
	return { mixer, acciones, actual: null };
}

/** Pone un clip: en bucle (`fraccion` null) o en un punto fijo, ajustado al tiempo de la partida. */
function animar(a: Animado, clip: string, fraccion: number | null, dt: number) {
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

function liberar(o: THREE.Object3D) {
	o.traverse((x) => {
		const m = x as THREE.Mesh;
		if (!m.isMesh) return;
		m.geometry.dispose();
		for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
	});
}

function caja(ancho: number, alto: number, fondo: number, color: string, y: number, z = 0) {
	const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), new THREE.MeshLambertMaterial({ color }));
	m.position.set(0, y, z);
	return m;
}

function bloqueDuende(tipo: TipoDuende) {
	const g = new THREE.Group();
	g.add(caja(0.55, 0.6, 0.42, COLOR_DUENDE[tipo], 0.4));
	g.add(caja(0.46, 0.42, 0.42, COLOR_DUENDE[tipo], 0.92));
	g.add(caja(0.3, 0.08, 0.05, '#1b1626', 0.98, 0.23)); // ojos al frente (+Z, como los GLB)
	return g;
}

function bloqueGuardian() {
	const g = new THREE.Group();
	g.add(caja(1.1, 1.3, 0.7, '#4c4a63', 0.65));
	g.add(caja(1.3, 1.0, 0.8, '#6b6f8a', 1.75));
	g.add(caja(0.6, 0.6, 0.6, '#8f8099', 2.55));
	g.add(caja(0.12, 1.6, 0.12, '#b6a6b9', 1.4, 0.6));
	return g;
}

/** Sombra de mancha: barata y siempre debajo de los pies (dice dónde pisa cada quien). */
function texturaMancha() {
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

function anillo(interior: number, exterior: number, color: string, arco = Math.PI * 2, inicio = 0) {
	const m = new THREE.Mesh(
		new THREE.RingGeometry(interior, exterior, 64, 1, inicio, arco),
		new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide })
	);
	m.rotation.x = -Math.PI / 2;
	m.renderOrder = 2;
	return m;
}

type Visual = {
	/** Posición y rumbo. */
	base: THREE.Group;
	/** Inclinación (caer, levantarse) sin tocar el rumbo. */
	cuerpo: THREE.Group;
	/** El bloque de color o el GLB. */
	modelo: THREE.Object3D;
	anim: Animado | null;
	conArte: boolean;
};

function visual(modelo: THREE.Object3D, mancha: THREE.Texture, ancho: number): Visual {
	const base = new THREE.Group();
	const cuerpo = new THREE.Group();
	base.add(cuerpo);
	cuerpo.add(modelo);
	const sombra = new THREE.Mesh(
		new THREE.PlaneGeometry(ancho, ancho),
		new THREE.MeshBasicMaterial({ map: mancha, transparent: true, depthWrite: false })
	);
	sombra.rotation.x = -Math.PI / 2;
	sombra.position.y = 0.015;
	sombra.renderOrder = 1;
	base.add(sombra);
	return { base, cuerpo, modelo, anim: null, conArte: false };
}

function cambiarModelo(v: Visual, nuevo: THREE.Object3D, clips: THREE.AnimationClip[]) {
	v.cuerpo.remove(v.modelo);
	if (!v.conArte) liberar(v.modelo);
	v.modelo = nuevo;
	v.cuerpo.add(nuevo);
	v.anim = clips.length ? animado(nuevo, clips) : null;
	v.conArte = true;
}

const sat = (x: number) => Math.min(1, Math.max(0, x));

export function crearEscenaCastillo(lienzo: HTMLCanvasElement, calidad: Calidad, reducido: boolean): EscenaCastillo {
	const perfil = PERFILES[calidad];
	const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: perfil.antialias, powerPreference: 'high-performance' });
	render.setPixelRatio(Math.min(devicePixelRatio || 1, perfil.pixeles));
	render.outputColorSpace = THREE.SRGBColorSpace;
	render.toneMapping = THREE.ACESFilmicToneMapping;
	render.toneMappingExposure = 1.17;

	const escena = new THREE.Scene();
	escena.background = new THREE.Color(FONDO);
	escena.fog = new THREE.FogExp2(FONDO, 0.04);
	const camara = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

	// Luz de la vista de Arais: cielo lila, sol cálido de frente y relleno frío desde atrás.
	escena.add(new THREE.HemisphereLight('#d5dcff', '#472e47', 2.1));
	const sol = new THREE.DirectionalLight('#ffe0ad', 3);
	sol.position.set(3, 6, 5);
	escena.add(sol);
	const relleno = new THREE.DirectionalLight('#948fff', 2.5);
	relleno.position.set(-5, 5, -3);
	escena.add(relleno);

	// --- La sala de bloques, jugable desde el primer cuadro. ---
	const salaBloques = new THREE.Group();
	const piso = new THREE.Mesh(new THREE.PlaneGeometry(17, 18), new THREE.MeshLambertMaterial({ color: '#6b677d' }));
	piso.rotation.x = -Math.PI / 2;
	salaBloques.add(piso);
	const muro = caja(17, 6, 1.8, '#444258', 3, -4.6);
	salaBloques.add(muro);
	escena.add(salaBloques);

	const mancha = texturaMancha();
	const heroe = visual(crearAvatar(COLORES_AVATAR[0]).objeto, mancha, 1.1);
	// El avatar de bloques mira a −Z; los GLB miran a +Z: se compensa al llegar el modelo.
	escena.add(heroe.base);
	const guardian = visual(bloqueGuardian(), mancha, 2.4);
	escena.add(guardian.base);
	let huesos: HuesosGuardian | undefined;

	const plantillas = new Map<TipoDuende, GLTF>();
	const duendes = new Map<number, { v: Visual; tipo: TipoDuende; aviso: THREE.Mesh }>();

	// --- Avisos en el piso: se leen con o sin arte. ---
	const avisoBarrido = anillo(BARRIDO.alcance - 0.14, BARRIDO.alcance, COLOR_AVISO.prepara);
	const rellenoBarrido = new THREE.Mesh(
		new THREE.CircleGeometry(BARRIDO.alcance, 64),
		new THREE.MeshBasicMaterial({ color: COLOR_AVISO.prepara, transparent: true, opacity: 0.16, depthWrite: false })
	);
	rellenoBarrido.rotation.x = -Math.PI / 2;
	rellenoBarrido.renderOrder = 1;
	avisoBarrido.position.y = 0.03;
	rellenoBarrido.position.y = 0.025;
	escena.add(avisoBarrido, rellenoBarrido);

	// El arco del tajo: fino y bajo, para no tapar los anillos.
	const arcoTajo = anillo(TAJO.alcance - 0.35, TAJO.alcance, '#f6efe0', TAJO.angulo, Math.PI / 2 - TAJO.angulo / 2);
	arcoTajo.position.y = 0.06;
	escena.add(arcoTajo);

	// --- El arte baja por partes, sin bloquear. ---
	const corte = new AbortController();
	let bajados = 0;
	let vivo = true;

	async function cargar(nombre: string) {
		try {
			const gltf = await bajarGlb(nombre, corte.signal);
			if (!vivo) return;
			gltf.scene.traverse((o) => {
				const m = o as THREE.Mesh;
				if (m.isMesh) m.frustumCulled = !(m as THREE.SkinnedMesh).isSkinnedMesh;
			});
			if (nombre === ARTE_CASTILLO.heroe) cambiarModelo(heroe, girado(gltf.scene), gltf.animations);
			else if (nombre === ARTE_CASTILLO.guardian) {
				cambiarModelo(guardian, girado(gltf.scene), gltf.animations);
				huesos = huesosGuardian(gltf.scene);
			} else if (nombre === ARTE_CASTILLO.sala) {
				escena.remove(salaBloques);
				liberar(salaBloques);
				escena.add(gltf.scene);
			} else {
				const tipo = (Object.keys(ARTE_CASTILLO.duendes) as TipoDuende[]).find((t) => ARTE_CASTILLO.duendes[t] === nombre);
				if (tipo) plantillas.set(tipo, gltf);
			}
		} catch (e) {
			// Sin ese modelo se sigue jugando con su bloque de color.
			if ((e as Error).name !== 'AbortError') console.warn('castillo:', nombre, e);
		} finally {
			bajados += 1;
		}
	}

	/** Los GLB miran a +Z y la partida usa −Z como frente: se gira medio vuelta adentro. */
	function girado(o: THREE.Object3D) {
		const g = new THREE.Group();
		o.rotation.y = Math.PI;
		g.add(o);
		return g;
	}

	(async () => {
		for (const nombre of ORDEN_DE_CARGA) {
			if (!vivo) return;
			await cargar(nombre);
		}
	})();

	// --- Cámara de tercera persona: detrás y arriba del héroe, mirando hacia el guardián. ---
	const mira = new THREE.Vector3(0, 1, 0);
	const sitio = new THREE.Vector3(0, 5, 12);
	let vertical = false;
	let reloj = 0;

	function colocar(v: Visual, x: number, z: number, giro: number) {
		v.base.position.set(x, 0, z);
		v.base.rotation.y = giro;
	}

	function dibujarDuende(d: Duende, dt: number) {
		let e = duendes.get(d.id);
		if (!e) {
			const v = visual(bloqueDuende(d.tipo), mancha, 0.9);
			// Los bloques del duende también miran a +Z.
			v.cuerpo.rotation.y = Math.PI;
			const aviso = anillo(ALCANCE_DUENDE, ALCANCE_DUENDE + 0.1, COLOR_AVISO.prepara);
			aviso.position.y = 0.035;
			v.base.add(aviso);
			e = { v, tipo: d.tipo, aviso };
			duendes.set(d.id, e);
			escena.add(v.base);
		}
		const plantilla = plantillas.get(d.tipo);
		if (!e.v.conArte && plantilla) {
			e.v.cuerpo.rotation.y = 0;
			cambiarModelo(e.v, girado(plantilla.scene.clone(true)), plantilla.animations);
		}
		colocar(e.v, d.x, d.z, d.giro);
		const ataque = ataqueDuende(d.estado, d.en, preparaDuende(d.tipo));
		if (e.v.anim) {
			if (ataque !== null) animar(e.v.anim, 'Attack', ataque, dt);
			else if (d.estado === 'cae') animar(e.v.anim, 'Hit', sat(d.en / 0.33), dt);
			else animar(e.v.anim, d.estado === 'corre' ? 'Run' : 'Idle', null, dt);
		}
		// Al caer se hunde y se encoge (sin destello: se lee igual con movimiento reducido).
		const hundir = d.estado === 'cae' ? sat((d.en - 0.25) / 0.35) : 0;
		e.v.cuerpo.position.y = -0.5 * hundir;
		e.v.cuerpo.scale.setScalar(1 - 0.5 * hundir);
		const mat = e.aviso.material as THREE.MeshBasicMaterial;
		e.aviso.visible = d.estado === 'prepara' || d.estado === 'golpe';
		mat.color.set(d.estado === 'golpe' ? COLOR_AVISO.golpe : COLOR_AVISO.prepara);
		mat.opacity = d.estado === 'golpe' ? 0.95 : 0.45 + 0.5 * sat(d.en / preparaDuende(d.tipo));
	}

	return {
		dibujar(c, moviendo, dt) {
			reloj += dt;
			const h = c.heroe;

			// Héroe.
			colocar(heroe, h.x, h.z, h.giro);
			if (heroe.anim) {
				const elegido = clipHeroe(h, moviendo);
				animar(heroe.anim, elegido.clip, elegido.fraccion, dt);
			}
			const tendido = h.accion === 'caido' ? sat(h.en / 0.35) * (1 - sat((h.en - 1.25) / 0.35)) : 0;
			heroe.cuerpo.rotation.x = 1.3 * tendido;
			// Recién golpeado no le entra otro golpe: parpadea (fijo si se pidió menos movimiento).
			const intocable = c.t < h.intocable && h.accion !== 'esquiva' && h.accion !== 'caido';
			heroe.modelo.visible = !intocable || (reducido ? true : Math.floor(reloj * 12) % 2 === 0);

			const enArco = h.accion === 'tajo' && h.en >= TAJO.golpe - 0.05 && h.en <= TAJO.golpe + (reducido ? 0.06 : 0.14);
			arcoTajo.visible = enArco;
			if (enArco) {
				arcoTajo.position.set(h.x, 0.06, h.z);
				arcoTajo.rotation.z = h.giro;
				(arcoTajo.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - sat((h.en - TAJO.golpe) / 0.14));
			}

			// Duendes.
			const vistos = new Set<number>();
			for (const d of c.duendes) {
				vistos.add(d.id);
				dibujarDuende(d, dt);
			}
			for (const [id, e] of duendes) {
				if (vistos.has(id)) continue;
				escena.remove(e.v.base);
				if (!e.v.conArte) liberar(e.v.modelo);
				e.aviso.geometry.dispose();
				(e.aviso.material as THREE.Material).dispose();
				duendes.delete(id);
			}

			// Guardián.
			const g = c.guardian;
			colocar(guardian, g.x, g.z, g.giro);
			if (guardian.anim) {
				if (huesos) reposar(huesos);
				if (g.estado === 'aturdido') animar(guardian.anim, 'Stagger', sat(g.en / 1.71), dt);
				// Dormido es una estatua: quieto en el primer cuadro hasta que lo despiertan.
				else animar(guardian.anim, 'Idle', g.estado === 'dormido' ? 0 : null, dt);
				// Como en la vista de Arais, la postura anclada (cadera baja, botas en sus apoyos) se
				// aplica siempre, también quieto y aturdido: así no salta al empezar el barrido.
				if (huesos) poseBarrido(huesos, tiempoBarrido(g.estado, g.en) ?? (g.estado === 'aturdido' ? 2.6 : 0));
			}

			const aviso = c.fase === 'duelo' ? avisoGuardian(g) : null;
			avisoBarrido.visible = rellenoBarrido.visible = !!aviso;
			if (aviso) {
				avisoBarrido.position.set(g.x, 0.03, g.z);
				rellenoBarrido.position.set(g.x, 0.025, g.z);
				const color = COLOR_AVISO[aviso];
				(avisoBarrido.material as THREE.MeshBasicMaterial).color.set(color);
				(rellenoBarrido.material as THREE.MeshBasicMaterial).color.set(color);
				// Mientras se prepara, el relleno crece hasta el borde: cuando llega, pega.
				const lleno = aviso === 'prepara' ? sat(g.en / BARRIDO.prepara) : 1;
				rellenoBarrido.scale.setScalar(Math.max(0.02, lleno));
				(rellenoBarrido.material as THREE.MeshBasicMaterial).opacity = aviso === 'golpe' ? 0.32 : 0.16;
				const latido = reducido || aviso !== 'prepara' ? 1 : 0.75 + 0.25 * Math.sin(reloj * 14);
				(avisoBarrido.material as THREE.MeshBasicMaterial).opacity = 0.9 * latido;
			}

			// Cámara: más lejos y más alta en vertical; más alta si el guardián queda entre los dos.
			const tapa = c.fase === 'duelo' ? sat((g.z - h.z) / 1.5) * sat(1 - Math.abs(g.x - h.x) / 2.5) : 0;
			const lejos = vertical ? 1.45 : 1;
			const quiereSitio = new THREE.Vector3(h.x * 0.85, (3.9 + 2.6 * tapa) * lejos, h.z + (6.0 - 2.2 * tapa) * lejos);
			const quiereMira = new THREE.Vector3(h.x * 0.92, 0.9, h.z - 1.6 - (vertical ? 0.6 : 0));
			const k = 1 - Math.exp(-dt * (reducido ? 4 : 7));
			sitio.lerp(quiereSitio, k);
			mira.lerp(quiereMira, k);
			camara.position.copy(sitio);
			camara.lookAt(mira);
			render.render(escena, camara);
		},
		tamaño(ancho, alto) {
			render.setSize(ancho, alto, false);
			vertical = alto > ancho;
			camara.aspect = ancho / Math.max(1, alto);
			camara.fov = vertical ? 54 : 42;
			camara.updateProjectionMatrix();
		},
		progreso: () => bajados / ORDEN_DE_CARGA.length,
		dispose() {
			vivo = false;
			corte.abort();
			escena.traverse((o) => {
				const m = o as THREE.Mesh;
				if (!m.isMesh) return;
				m.geometry?.dispose();
				for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat?.dispose();
			});
			mancha.dispose();
			render.dispose();
		}
	};
}
