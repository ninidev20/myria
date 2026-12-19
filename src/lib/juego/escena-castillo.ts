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
	alturaFilo,
	alturaSalto,
	avisoGuardian,
	BARRIDO,
	CAMPANA,
	preparaDuende,
	QUIEBRASALA,
	REMOLINO,
	SALTO,
	SELLO_GUARDIAN,
	TAJO,
	TIJERA,
	type Castillo,
	type Duende,
	type Suceso,
	type TipoDuende
} from '@myria/nucleo';
import { archivo } from '../rutas';
import { COLORES_AVATAR, crearAvatar } from './avatar';
import { PERFILES, resolucion, type Calidad } from './calidad';
import { ARTE_CASTILLO, ataqueDuende, clipHeroe, ORDEN_DE_CARGA, poseGuardian, RUTA_CASTILLO } from './castillo-arte';
import { crearEfectos, TONOS } from './efectos-castillo';
import { huesosGuardian, poseBarrido, reposar, type HuesosGuardian } from './guardian-barrido';

export type EscenaCastillo = {
	/** Dibuja el instante `c`. `moviendo`: el jugador empuja la palanca (para correr o quedarse). */
	dibujar(c: Castillo, moviendo: boolean, dt: number): void;
	/** Lo que pasó en el último paso de la partida: grietas, astillas, ondas y sacudidas. */
	efectos(sucesos: Suceso[], c: Castillo): void;
	tamaño(ancho: number, alto: number): void;
	/** De 0 a 1: cuánto del arte ya bajó. */
	progreso(): number;
	dispose(): void;
};

export const COLOR_AVISO = { prepara: '#f2b84b', golpe: '#ff6b5a', repone: '#7fe0b8', quebrado: '#b98cff' } as const;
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

/** Igual que `animar`, pero en un segundo fijo del clip (null = en bucle). */
function animarEn(a: Animado, clip: string, segundo: number | null, dt: number) {
	const dur = a.acciones.get(clip)?.getClip().duration ?? 1;
	animar(a, clip, segundo === null ? null : segundo / dur, dt);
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

/** El sello de vitral del pecho del guardián: rombos de colores alrededor de un núcleo. */
function selloDeVitral() {
	const g = new THREE.Group();
	const geo = new THREE.BoxGeometry(0.13, 0.13, 0.04);
	const piezas: THREE.Mesh[] = [];
	const lugares = [[0, 0], [0.13, 0.13], [-0.13, 0.13], [0.13, -0.13], [-0.13, -0.13], [0, 0.26], [0, -0.26], [0.26, 0], [-0.26, 0]];
	lugares.forEach(([x, y], i) => {
		const m = new THREE.Mesh(
			geo,
			new THREE.MeshBasicMaterial({ color: i === 0 ? '#f5e7ff' : TONOS.vitral[i % TONOS.vitral.length], transparent: true })
		);
		m.position.set(x, y, 0);
		m.rotation.z = Math.PI / 4;
		piezas.push(m);
		g.add(m);
	});
	const halo = new THREE.Mesh(
		new THREE.RingGeometry(0.34, 0.42, 40),
		new THREE.MeshBasicMaterial({ color: TONOS.sello, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
	);
	g.add(halo);
	return { g, piezas, halo };
}

/** Una franja plana en el piso, de largo 1 hacia +Z desde su origen (se escala). */
function franja(color: string) {
	const geo = new THREE.PlaneGeometry(1, 1);
	geo.translate(0, 0.5, 0);
	geo.rotateX(-Math.PI / 2);
	geo.scale(1, 1, -1);
	const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
	m.renderOrder = 1;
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

const suave = (x: number) => {
	x = sat(x);
	return x * x * (3 - 2 * x);
};
const DESTELLO = new THREE.Color('#fff1d6');

type MaterialConBrillo = THREE.Material & { emissive?: THREE.Color; emissiveIntensity?: number };

export function crearEscenaCastillo(lienzo: HTMLCanvasElement, calidad: Calidad, reducido: boolean, escala = 1): EscenaCastillo {
	const perfil = PERFILES[calidad];
	const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: perfil.antialias, powerPreference: 'high-performance' });
	render.setPixelRatio(resolucion(devicePixelRatio || 1, innerWidth, innerHeight, perfil, escala));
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
	const heroe = visual(crearAvatar({ color: COLORES_AVATAR[0] }).objeto, mancha, 1.1);
	// El avatar de bloques mira a −Z; los GLB miran a +Z: se compensa al llegar el modelo.
	escena.add(heroe.base);
	const guardian = visual(bloqueGuardian(), mancha, 2.4);
	escena.add(guardian.base);
	let huesos: HuesosGuardian | undefined;

	// El sello del pecho: el punto débil, visible siempre; crece en el remate y estalla.
	const sello = selloDeVitral();
	sello.g.position.set(0, 1.72, -0.5);
	sello.g.rotation.y = Math.PI;
	guardian.cuerpo.add(sello.g);
	let selloRoto = -99;

	// Materiales del guardián para el destello al pegarle (con su brillo original guardado).
	let materialesGuardian: { m: MaterialConBrillo; color: THREE.Color; fuerza: number }[] = [];
	let modeloConBrillo: THREE.Object3D | null = null;
	function recogerMateriales() {
		modeloConBrillo = guardian.modelo;
		materialesGuardian = [];
		guardian.modelo.traverse((o) => {
			const malla = o as THREE.Mesh;
			if (!malla.isMesh) return;
			for (const m of (Array.isArray(malla.material) ? malla.material : [malla.material]) as MaterialConBrillo[])
				if (m.emissive && !materialesGuardian.some((x) => x.m === m))
					materialesGuardian.push({ m, color: m.emissive.clone(), fuerza: m.emissiveIntensity ?? 1 });
		});
	}

	const plantillas = new Map<TipoDuende, GLTF>();
	type DuendeEnPantalla = { v: Visual; tipo: TipoDuende; aviso: THREE.Mesh; caida: THREE.Mesh | null; linea: THREE.Mesh | null };
	const duendes = new Map<number, DuendeEnPantalla>();

	// --- Avisos en el piso: se leen con o sin arte. ---
	// Barrido: todo alrededor del guardián (anillo + relleno que crece hasta el borde).
	const avisoBarrido = anillo(BARRIDO.alcance - 0.14, BARRIDO.alcance, COLOR_AVISO.prepara);
	const rellenoBarrido = new THREE.Mesh(
		new THREE.CircleGeometry(1, 64),
		new THREE.MeshBasicMaterial({ color: COLOR_AVISO.prepara, transparent: true, opacity: 0.16, depthWrite: false })
	);
	rellenoBarrido.rotation.x = -Math.PI / 2;
	rellenoBarrido.renderOrder = 1;
	avisoBarrido.position.y = 0.03;
	rellenoBarrido.position.y = 0.025;
	escena.add(avisoBarrido, rellenoBarrido);
	// Quiebrasala: tres anillos de brasa que se cierran sobre donde cae el puño.
	const anillosPuño = [0, 1, 2].map(() => {
		const a = anillo(0.9, 1, TONOS.brasa);
		a.position.y = 0.04;
		escena.add(a);
		return a;
	});
	// Campana: la franja rosa por donde pasa la línea.
	const franjaCampana = franja(TONOS.rosa);
	franjaCampana.position.y = 0.028;
	escena.add(franjaCampana);
	const bordeCampana = franja(COLOR_AVISO.golpe);
	bordeCampana.position.y = 0.032;
	escena.add(bordeCampana);
	// Guardia rota: anillo lila que late a sus pies mientras dura la apertura.
	const avisoQuebrado = anillo(1.05, 1.3, COLOR_AVISO.quebrado);
	avisoQuebrado.position.y = 0.035;
	escena.add(avisoQuebrado);

	// El arco del tajo: fino y bajo, para no tapar los anillos.
	const arcoTajo = anillo(TAJO.alcance - 0.35, TAJO.alcance, '#f6efe0', TAJO.angulo, Math.PI / 2 - TAJO.angulo / 2);
	arcoTajo.position.y = 0.06;
	escena.add(arcoTajo);
	// El Remolino: un círculo de rayas menta que gira con el héroe.
	const anilloRemolino = anillo(REMOLINO.alcance - 0.18, REMOLINO.alcance, TONOS.menta, Math.PI * 1.6);
	(anilloRemolino.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
	anilloRemolino.position.y = 0.07;
	escena.add(anilloRemolino);

	const fx = crearEfectos(escena, reducido);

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
	/** Por dónde va el Filo relámpago (de cruce en cruce). */
	const filoDesde = new THREE.Vector3();

	function colocar(v: Visual, x: number, z: number, giro: number, y = 0) {
		v.base.position.set(x, y, z);
		v.base.rotation.y = giro;
	}

	function quitarDuende(id: number, e: DuendeEnPantalla) {
		escena.remove(e.v.base);
		if (!e.v.conArte) liberar(e.v.modelo);
		for (const m of [e.aviso, e.caida, e.linea]) {
			if (!m) continue;
			escena.remove(m);
			m.geometry.dispose();
			(m.material as THREE.Material).dispose();
		}
		duendes.delete(id);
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
			e = { v, tipo: d.tipo, aviso, caida: null, linea: null };
			duendes.set(d.id, e);
			escena.add(v.base);
		}
		const plantilla = plantillas.get(d.tipo);
		if (!e.v.conArte && plantilla) {
			e.v.cuerpo.rotation.y = 0;
			cambiarModelo(e.v, girado(plantilla.scene.clone(true)), plantilla.animations);
		}
		colocar(e.v, d.x, d.z, d.giro, alturaSalto(d.estado, d.en));
		const ataque = ataqueDuende(d.estado, d.en, preparaDuende(d.tipo));
		if (e.v.anim) {
			if (ataque !== null) animar(e.v.anim, 'Attack', ataque, dt);
			else if (d.estado === 'cae') animar(e.v.anim, 'Hit', sat(d.en / 0.33), dt);
			else if (d.estado === 'salta') animar(e.v.anim, 'Attack', d.en < SALTO.aviso ? 0.35 : 0.35 + 0.65 * sat((d.en - SALTO.aviso) / SALTO.vuelo), dt);
			else if (d.estado === 'embiste') {
				if (d.en < TIJERA.aviso) animar(e.v.anim, 'Attack', 0.35, dt);
				else animar(e.v.anim, 'Run', null, dt * 2.5);
			} else animar(e.v.anim, d.estado === 'corre' ? 'Run' : 'Idle', null, dt);
		}
		// Al caer se hunde y se encoge (sin destello: se lee igual con movimiento reducido).
		const hundir = d.estado === 'cae' ? sat((d.en - 0.25) / 0.35) : 0;
		e.v.cuerpo.position.y = -0.5 * hundir;
		e.v.cuerpo.scale.setScalar(1 - 0.5 * hundir);
		const mat = e.aviso.material as THREE.MeshBasicMaterial;
		e.aviso.visible = d.estado === 'prepara' || d.estado === 'golpe';
		mat.color.set(d.estado === 'golpe' ? COLOR_AVISO.golpe : COLOR_AVISO.prepara);
		mat.opacity = d.estado === 'golpe' ? 0.95 : 0.45 + 0.5 * sat(d.en / preparaDuende(d.tipo));

		// Asalto: un anillo de brasa late donde va a caer.
		const cae = d.estado === 'salta' && d.destino && d.en > -0.35 && d.en < SALTO.aviso + SALTO.vuelo;
		if (cae && !e.caida) {
			e.caida = anillo(SALTO.radio - 0.16, SALTO.radio, TONOS.brasa);
			escena.add(e.caida);
		}
		if (e.caida) {
			e.caida.visible = !!cae;
			if (cae && d.destino) {
				const f = sat((d.en + 0.35) / (SALTO.aviso + SALTO.vuelo + 0.35));
				e.caida.position.set(d.destino.x, 0.045, d.destino.z);
				e.caida.scale.setScalar(1.6 - 0.6 * f);
				const latido = reducido ? 1 : 0.7 + 0.3 * Math.sin(reloj * 16);
				(e.caida.material as THREE.MeshBasicMaterial).opacity = (0.45 + 0.5 * f) * latido;
			}
		}
		// Tijera: la línea rosa por donde va a pasar, de un lado al otro.
		const corta = d.estado === 'embiste' && d.origen && d.destino && d.en < TIJERA.aviso + TIJERA.carrera;
		if (corta && !e.linea) {
			e.linea = franja(TONOS.rosa);
			escena.add(e.linea);
		}
		if (e.linea) {
			e.linea.visible = !!corta;
			if (corta && d.origen && d.destino) {
				const dx = d.destino.x - d.origen.x;
				const dz = d.destino.z - d.origen.z;
				e.linea.position.set(d.origen.x, 0.03, d.origen.z);
				e.linea.rotation.y = Math.atan2(dx, dz);
				e.linea.scale.set((TIJERA.ancho + 0.25) * 2, 1, Math.hypot(dx, dz));
				const pega = d.en >= TIJERA.aviso;
				(e.linea.material as THREE.MeshBasicMaterial).color.set(pega ? COLOR_AVISO.golpe : TONOS.rosa);
				(e.linea.material as THREE.MeshBasicMaterial).opacity = pega ? 0.6 : 0.18 + 0.32 * sat(d.en / TIJERA.aviso);
			}
		}
	}

	/** Dónde está el sello en el mundo (para que las astillas salgan de él). */
	const puntoSello = () => sello.g.getWorldPosition(new THREE.Vector3());

	return {
		efectos(sucesos, c) {
			const h = c.heroe;
			const g = c.guardian;
			for (const s of sucesos) {
				switch (s.t) {
					case 'golpe-guardian':
						fx.estallido(s.x, 1.4, s.z, s.abierto ? [TONOS.brasaClara, '#fff1d6', TONOS.nucleo] : ['#f6efe0', '#c9c2d6'], s.abierto ? 16 : 10, 3.2, 6, 0.08);
						fx.onda(s.x, s.z, s.abierto ? TONOS.brasaClara : '#f6efe0', 1.2, 0.3);
						fx.luz(s.x, 1.5, s.z, '#ffe0ad', s.abierto ? 22 : 12);
						break;
					case 'rebota':
						fx.estallido(s.x, 1.3, s.z, ['#ffe9a8', '#fff6d6'], 8, 3.5, 7, 0.05);
						break;
					case 'sello': {
						const p = puntoSello();
						fx.estallido(p.x, p.y, p.z, TONOS.vitral, 18, 3.4, 5, 0.09);
						break;
					}
					case 'duende-cae':
						fx.estallido(s.x, 0.6, s.z, TONOS.piedra, 10, 2.6, 6, 0.1);
						break;
					case 'aviso-guardian':
						if (s.ataque === 'campana') fx.onda(g.x, g.z, TONOS.rosa, 2.6, 0.5, 0.6);
						else if (s.ataque === 'quiebrasala') fx.onda(g.blanco.x, g.blanco.z, TONOS.brasa, QUIEBRASALA.radio, 0.4, 0.3);
						break;
					case 'impacto-guardian':
						if (s.ataque === 'quiebrasala') {
							fx.grietas(s.x, s.z);
							fx.estallido(s.x, 0.25, s.z, TONOS.piedra, 105, 5, 4.6, 0.14);
							fx.estallido(s.x, 0.3, s.z, [TONOS.brasa, TONOS.brasaClara], 24, 4, 3, 0.07);
							fx.onda(s.x, s.z, TONOS.brasaClara, QUIEBRASALA.radio * 1.7, 0.6);
							fx.onda(s.x, s.z, TONOS.brasaOscura, QUIEBRASALA.radio * 2.4, 0.9);
							fx.luz(s.x, 1, s.z, TONOS.brasa, 48);
							fx.sacudir(0.12);
						} else if (s.ataque === 'campana') {
							const dx = g.blanco.x - g.x;
							const dz = g.blanco.z - g.z;
							const largo = Math.hypot(dx, dz) || 1;
							const fx2 = g.x + (dx / largo) * CAMPANA.largo;
							const fz2 = g.z + (dz / largo) * CAMPANA.largo;
							fx.raya(g.x, g.z, fx2, fz2, 0.35, TONOS.rosa, CAMPANA.ancho * 1.6, 0.5);
							fx.raya(g.x, g.z, fx2, fz2, 0.9, '#ffd6c8', 0.18, 0.35);
							for (let i = 1; i <= 5; i++) {
								const k = (i / 5) * CAMPANA.largo;
								fx.estallido(g.x + (dx / largo) * k, 0.5, g.z + (dz / largo) * k, TONOS.vitral, 8, 3, 5, 0.08);
							}
							fx.luz((g.x + fx2) / 2, 1, (g.z + fz2) / 2, TONOS.rosa, 30);
							fx.sacudir(0.08);
						} else {
							fx.onda(g.x, g.z, '#f6efe0', BARRIDO.alcance, 0.4, 0.8);
							fx.estallido(g.x, 0.3, g.z, TONOS.piedra, 22, 3.6, 5, 0.1);
							fx.sacudir(0.05);
						}
						break;
					case 'aterriza':
						fx.onda(s.x, s.z, TONOS.brasa, SALTO.radio * 1.4, 0.4);
						fx.estallido(s.x, 0.2, s.z, TONOS.piedra, 10, 2.4, 6, 0.09);
						fx.sacudir(0.03);
						break;
					case 'parada': {
						const fuerte = s.contra === 'guardian';
						fx.onda(h.x, h.z, '#fff6d6', fuerte ? 2.2 : 1.3, 0.35);
						fx.estallido(h.x, 1.2, h.z, ['#ffe9a8', '#fff6d6', '#ffc06a'], fuerte ? 22 : 10, 4, 6, 0.06);
						fx.luz(h.x, 1.4, h.z, '#fff6d6', fuerte ? 34 : 16);
						if (fuerte) fx.sacudir(0.06);
						break;
					}
					case 'esquivaste':
						fx.onda(h.x, h.z, TONOS.menta, 1.2, 0.3);
						break;
					case 'guardia-rota': {
						const p = puntoSello();
						fx.onda(g.x, g.z, TONOS.sello, 3.6, 0.7);
						fx.estallido(p.x, p.y, p.z, TONOS.vitral, 30, 3.5, 4, 0.1);
						fx.luz(p.x, p.y, p.z, TONOS.sello, 40);
						fx.sacudir(0.1);
						break;
					}
					case 'remolino-golpe':
						fx.onda(h.x, h.z, TONOS.menta, REMOLINO.alcance + 0.3, 0.35, 0.6);
						fx.estallido(h.x, 1, h.z, [TONOS.menta, '#e6fff8'], 12, 4, 5, 0.06);
						break;
					case 'filo':
						filoDesde.set(h.x, 1.2, h.z);
						fx.onda(h.x, h.z, TONOS.filo, 1.8, 0.35);
						break;
					case 'filo-cruce': {
						// Cinco rayas juntas, astillas de hielo y un anillo frío en cada cruce.
						for (let i = 0; i < 5; i++) {
							const off = (i - 2) * 0.09;
							fx.raya(filoDesde.x + off, filoDesde.z - off, s.x + off, s.z - off, 0.9 + i * 0.12, TONOS.filo, 0.08, 0.38 + i * 0.03);
						}
						fx.estallido(s.x, 1, s.z, [TONOS.filo, '#e8fffd', '#5fd6ff'], 18, 3.8, 5, 0.08);
						fx.onda(s.x, s.z, TONOS.filo, 1.6, 0.4);
						fx.luz(s.x, 1.2, s.z, TONOS.filo, 20);
						filoDesde.set(s.x, 1.2, s.z);
						break;
					}
					case 'carga-llena':
						fx.onda(h.x, h.z, s.nivel === 2 ? TONOS.filo : TONOS.menta, 1.6, 0.5);
						break;
					case 'remate-toque': {
						const p = puntoSello();
						fx.estallido(p.x, p.y, p.z, TONOS.vitral, 6, 2.4, 3, 0.06);
						fx.luz(p.x, p.y, p.z, TONOS.sello, 10);
						break;
					}
					case 'sello-estalla': {
						const p = puntoSello();
						fx.estallido(p.x, p.y, p.z, TONOS.vitral, 120, 5.5, 3.6, 0.1);
						fx.onda(g.x, g.z, TONOS.sello, 4.8, 0.9);
						fx.onda(g.x, g.z, '#f5e7ff', 3.2, 0.6);
						fx.luz(p.x, p.y, p.z, TONOS.sello, 60);
						fx.sacudir(0.14);
						selloRoto = reloj;
						break;
					}
					case 'te-pegan':
						if (!s.sinDaño) fx.sacudir(0.05);
						break;
				}
			}
		},
		dibujar(c, moviendo, dt) {
			reloj += dt;
			const h = c.heroe;

			// Héroe (salta en el Filo relámpago y gira en el Remolino).
			colocar(heroe, h.x, h.z, h.giro, h.accion === 'filo' ? alturaFilo(h.en) : 0);
			if (heroe.anim) {
				const elegido = clipHeroe(h, moviendo, c.remate);
				animar(heroe.anim, elegido.clip, elegido.fraccion, dt);
			}
			const tendido = h.accion === 'caido' ? sat(h.en / 0.35) * (1 - sat((h.en - 1.25) / 0.35)) : 0;
			heroe.cuerpo.rotation.x = 1.3 * tendido;
			heroe.cuerpo.rotation.y = h.accion === 'remolino' ? (h.en / REMOLINO.dura) * Math.PI * 4 : 0;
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
			anilloRemolino.visible = h.accion === 'remolino';
			if (anilloRemolino.visible) {
				anilloRemolino.position.set(h.x, 0.07, h.z);
				anilloRemolino.rotation.z = -h.en * 14;
				(anilloRemolino.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - sat((h.en - REMOLINO.dura + 0.2) / 0.2));
			}

			// Duendes.
			const vistos = new Set<number>();
			for (const d of c.duendes) {
				vistos.add(d.id);
				dibujarDuende(d, dt);
			}
			for (const [id, e] of duendes) if (!vistos.has(id)) quitarDuende(id, e);

			// Guardián: su cuerpo según el ataque.
			const g = c.guardian;
			colocar(guardian, g.x, g.z, g.giro);
			const pose = poseGuardian(g);
			if (guardian.anim) {
				if (huesos) reposar(huesos);
				animarEn(guardian.anim, pose.clip, pose.tiempo, dt);
				// La postura anclada (cadera baja, botas en sus apoyos) va siempre, como en la vista de
				// Arais; con Slam y Stagger solo se clavan las botas.
				if (huesos) {
					if (pose.barrido !== null) poseBarrido(huesos, pose.barrido);
					else poseBarrido(huesos, 2.6, true);
				}
			}
			// Cada golpe se nota: destello, retroceso corto e inclinación hacia atrás.
			const golpe = c.t >= g.golpeado ? Math.exp(-(c.t - g.golpeado) * (reducido ? 14 : 9)) : 0;
			if (guardian.modelo !== modeloConBrillo) recogerMateriales();
			for (const x of materialesGuardian) {
				x.m.emissive!.copy(x.color).lerp(DESTELLO, golpe);
				x.m.emissiveIntensity = x.fuerza + (1.4 - x.fuerza) * golpe;
			}
			const cae = g.estado === 'cae' ? suave((g.en - 0.5) / 1.1) : 0;
			guardian.cuerpo.position.z = (reducido ? 0.15 : 0.32) * golpe;
			guardian.cuerpo.position.y = -0.4 * cae;
			guardian.cuerpo.rotation.x = 0.13 * golpe + 1.35 * cae;

			// El sello: brilla según lo que le queda, late con la guardia rota y crece en el remate.
			const tras = reloj - selloRoto;
			const vuelve = c.fase === 'fin' ? 0 : suave((tras - 1.2) / 0.6);
			const r = c.remate;
			const crece = r ? 1 + 0.22 * r.paso + (r.paso === 3 ? 0.04 * r.toques : 0) : 1;
			const late = g.estado === 'quebrado' || r ? 1 + (reducido ? 0 : 0.07 * Math.sin(reloj * 12)) : 1;
			sello.g.visible = (selloRoto < 0 || tras > 1.2) && g.estado !== 'cae';
			sello.g.scale.setScalar(crece * late * (selloRoto < 0 ? 1 : Math.max(0.05, vuelve)));
			const vida = sat(g.sello / SELLO_GUARDIAN);
			sello.piezas.forEach((m, i) => {
				(m.material as THREE.MeshBasicMaterial).opacity = i === 0 ? 1 : i / sello.piezas.length < vida + 0.12 ? 1 : 0.18;
			});
			(sello.halo.material as THREE.MeshBasicMaterial).opacity = g.estado === 'quebrado' || r ? 0.9 : 0.25 + 0.5 * golpe;

			// Avisos del guardián en el piso.
			const aviso = c.fase === 'duelo' ? avisoGuardian(g) : null;
			const ataque = aviso === 'prepara' || aviso === 'golpe' ? g.ataque : null;
			avisoBarrido.visible = rellenoBarrido.visible = ataque === 'barrido' || ataque === 'quiebrasala';
			for (const a of anillosPuño) a.visible = ataque === 'quiebrasala' && aviso === 'prepara';
			franjaCampana.visible = bordeCampana.visible = ataque === 'campana';
			avisoQuebrado.visible = aviso === 'quebrado' || !!r;
			if (ataque === 'barrido' || ataque === 'quiebrasala') {
				const centro = ataque === 'barrido' ? g : g.blanco;
				const radio = ataque === 'barrido' ? BARRIDO.alcance : QUIEBRASALA.radio;
				const prepara = ataque === 'barrido' ? BARRIDO.prepara : QUIEBRASALA.prepara;
				const color = aviso === 'golpe' ? COLOR_AVISO.golpe : ataque === 'quiebrasala' ? TONOS.brasa : COLOR_AVISO.prepara;
				avisoBarrido.position.set(centro.x, 0.03, centro.z);
				rellenoBarrido.position.set(centro.x, 0.025, centro.z);
				avisoBarrido.scale.setScalar(radio / BARRIDO.alcance);
				(avisoBarrido.material as THREE.MeshBasicMaterial).color.set(color);
				(rellenoBarrido.material as THREE.MeshBasicMaterial).color.set(color);
				// Mientras se prepara, el relleno crece hasta el borde: cuando llega, pega.
				const lleno = aviso === 'prepara' ? sat(g.en / prepara) : 1;
				rellenoBarrido.scale.setScalar(Math.max(0.02, lleno) * radio);
				(rellenoBarrido.material as THREE.MeshBasicMaterial).opacity = aviso === 'golpe' ? 0.34 : 0.18;
				const latido = reducido || aviso !== 'prepara' ? 1 : 0.75 + 0.25 * Math.sin(reloj * 14);
				(avisoBarrido.material as THREE.MeshBasicMaterial).opacity = 0.9 * latido;
				if (ataque === 'quiebrasala' && aviso === 'prepara') {
					const f = sat(g.en / QUIEBRASALA.prepara);
					anillosPuño.forEach((a, i) => {
						const rr = radio * (1 + Math.max(0, (1 - f) * 2.4 - i * 0.55));
						a.position.set(centro.x, 0.04, centro.z);
						a.scale.setScalar(rr);
						(a.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.55 * f;
					});
				}
			}
			if (ataque === 'campana') {
				const dx = g.blanco.x - g.x;
				const dz = g.blanco.z - g.z;
				const ang = Math.atan2(dx, dz);
				const fija = aviso === 'golpe' || g.en >= CAMPANA.fija;
				const ancho = (CAMPANA.ancho + 0.3) * 2;
				franjaCampana.position.set(g.x, 0.028, g.z);
				franjaCampana.rotation.y = ang;
				franjaCampana.scale.set(ancho, 1, CAMPANA.largo);
				const f = aviso === 'golpe' ? 1 : sat(g.en / CAMPANA.prepara);
				(franjaCampana.material as THREE.MeshBasicMaterial).color.set(aviso === 'golpe' ? COLOR_AVISO.golpe : TONOS.rosa);
				(franjaCampana.material as THREE.MeshBasicMaterial).opacity = aviso === 'golpe' ? 0.5 : (fija ? 0.28 : 0.12) + 0.14 * f;
				// La línea del centro aparece cuando el blanco queda fijo: ahí hay que salir de costado.
				bordeCampana.visible = fija;
				bordeCampana.position.set(g.x, 0.032, g.z);
				bordeCampana.rotation.y = ang;
				bordeCampana.scale.set(0.12, 1, CAMPANA.largo);
				(bordeCampana.material as THREE.MeshBasicMaterial).opacity = reducido ? 0.9 : 0.6 + 0.4 * Math.sin(reloj * 18);
			}
			if (avisoQuebrado.visible) {
				avisoQuebrado.position.set(g.x, 0.035, g.z);
				avisoQuebrado.scale.setScalar(reducido ? 1 : 1 + 0.08 * Math.sin(reloj * 8));
				(avisoQuebrado.material as THREE.MeshBasicMaterial).opacity = 0.85;
			}

			const sacude = fx.paso(dt);

			// Cámara: en el remate se acerca de lado y mira el sello; si no, detrás del héroe.
			let quiereSitio: THREE.Vector3;
			let quiereMira: THREE.Vector3;
			if (r) {
				const dx = g.x - h.x;
				const dz = g.z - h.z;
				const largo = Math.hypot(dx, dz) || 1;
				const ux = dx / largo;
				const uz = dz / largo;
				const acerca = 3.4 - 0.35 * r.paso;
				quiereSitio = new THREE.Vector3(h.x - ux * acerca - uz * 1.6, 2.3 + (vertical ? 0.8 : 0), h.z - uz * acerca + ux * 1.6);
				quiereMira = new THREE.Vector3(g.x - ux * 0.4, 1.55, g.z - uz * 0.4);
			} else {
				// Más lejos y más alta en vertical; más alta si el guardián queda entre los dos.
				const tapa = c.fase === 'duelo' ? sat((g.z - h.z) / 1.5) * sat(1 - Math.abs(g.x - h.x) / 2.5) : 0;
				const lejos = vertical ? 1.45 : 1;
				quiereSitio = new THREE.Vector3(h.x * 0.85, (3.9 + 2.6 * tapa) * lejos, h.z + (6.0 - 2.2 * tapa) * lejos);
				quiereMira = new THREE.Vector3(h.x * 0.92, 0.9, h.z - 1.6 - (vertical ? 0.6 : 0));
			}
			const k = 1 - Math.exp(-dt * (reducido ? 4 : r ? 5 : 7));
			sitio.lerp(quiereSitio, k);
			mira.lerp(quiereMira, k);
			camara.position.copy(sitio).add(sacude);
			camara.lookAt(mira);
			render.render(escena, camara);
		},
		tamaño(ancho, alto) {
			render.setPixelRatio(resolucion(devicePixelRatio || 1, ancho, alto, perfil, escala));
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
			fx.dispose();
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
