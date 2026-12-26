// Dibujo de una partida con three.js. Es el único módulo que conoce el motor 3D (junto a sus
// ayudantes de esta carpeta): la elección es provisional hasta la comparación three.js /
// Babylon.js del ticket #6. Solo lee el estado de la partida; nunca decide reglas.
//
// Carga por etapas (regla de Myria: el juego carga al instante):
// 1. Al crear la escena no se descarga nada: las texturas son pixel art pintado en código
//    (pixeles.ts), el cielo es un degradado y hay siluetas simples de arco, árbol, losas y rocas.
//    Ya se puede jugar, y los bloques se ven como van a quedar desde el primer cuadro.
// 2. En segundo plano, sin bloquear: piezas del kit (GLB cuantizado y comprimido), árbol y arco.
// Kit 3D v1 de Arais: luz de atardecer con sol a la derecha (39° al este del norte, 19° de
// altura), relleno lila, niebla lineal solo en la geometría y sombras suaves cercanas.
import * as THREE from 'three';
import {
	claveSector,
	CLAVE_ARENA_FARO, FARO, LADO,
	type Colocacion,
	type DecoradoClasico,
	type DecoradoKit,
	type IdUmbral,
	type Partida,
	type Previa,
	type Vec3
} from '@myria/nucleo';
import { COLORES_AVATAR, crearAvatar, type Avatar } from './avatar';
import { atuendoActivo, leerArmario } from './armario';
import { bajarAtuendo } from './vestuario';
import { archivo } from '../rutas';
import { distanciaMeta, opacidadAvatar, pasoPersecucion, pivote, posicionDeCamara, suavizarDistancia, TERCERA, type Persecucion, type Rumbo } from './camara';
import type { Vista } from './preferencias';
import { PERFILES, resolucion, type Calidad, type Perfil } from './calidad';
import { ARCO_V2, arbolPara } from './modelos-v2';
import { ALTO_PIEZA, bajarModeloV2, bajarPiezas, esPlanta, MATERIALES_KIT, PLANTAS } from './kit';
import { crearNubes, type Nubes } from './nubes';
import { abrirArteFaro } from './arte-faro';
import { crearRotulos, type Pieza, type Rotulo } from './rotulos';
import { brotesDeSector } from './pasto';
import { alturaDesdeUv, crearMoldes, crearViento, mallasDeBrotes, mecer, type Viento } from './vegetacion';
import { DETALLES } from './cesped';
import { crearUmbralEscena, type EscenaUmbral } from './umbral-escena';
import { mallaDeSector, SUPERFICIES, type Malla, type Superficie } from './malla';
import { LADO_TEXTURA, POR_METRO, type NombreTextura } from './pixeles';
import { METROS, tenir, texturaPixel, texturaPlanta } from './texturas';
import { materialTriplanar, type Triplanar } from './triplanar';

export type { Calidad };

export type Escena = {
	/** Vuelve a dibujar los sectores que cambiaron. */
	actualizar(sectores: string[]): void;
	dibujar(dt: number): void;
	tamano(ancho: number, alto: number): void;
	/**
	 * Cambia el perfil en vivo (el suavizado de bordes se aplica al volver a abrir). `escala`
	 * multiplica la resolución (la calidad automática la baja si ni en bajo alcanza).
	 */
	cambiarCalidad(calidad: Calidad, escala?: number): void;
	/** Se cumple cuando terminó la carga en segundo plano, aunque alguna etapa haya fallado. */
	completa: Promise<void>;
	/** Manzanitas, huecos y portal (solo en la isla del kit). */
	umbral?: EscenaUmbral;
	/** Lo del Umbral que se mira, y si se está construyendo (muestra el contorno del bloque). */
	enfocar(id: IdUmbral | null, construir: boolean): void;
	/** Primera persona (cámara en los ojos) o tercera (detrás del avatar). No mueve al jugador. */
	vista(v: Vista): void;
	/**
	 * Por dónde apunta el cursor libre, en coordenadas de pantalla normalizadas (-1 a 1), o null
	 * para la mira fija del centro. La partida recibe el rayo de la cámara por ese punto.
	 */
	apuntar(cursor: { x: number; y: number } | null): void;
	/** Cámara detrás de un coche que se mueve por su cuenta (no del avatar); null la suelta. */
	seguir(coche: Rumbo | null): void;
	/** Lo que muestra el bloque fantasma ahora (la misma elección que usará poner). */
	seleccion(): Previa | null;
	/** Los demás jugadores de una partida (los que no se nombran se quitan). */
	otros(lista: readonly Otro[]): void;
	/** Rectángulos de color sobre el piso (las parcelas de un juego). */
	marcas(lista: readonly Marca[]): void;
	/** Números y letras pintados en el piso (un tablero). */
	rotulos(lista: readonly Rotulo[]): void;
	/** Banderas y minas paradas en el piso. */
	piezas(lista: readonly Pieza[]): void;
	/**
	 * Suma lo propio de un mundo (el puente, el guardián, los cristales de la aventura) a esta misma
	 * escena. Se dibuja con ella y se libera con ella.
	 */
	montar(crear: (padre: THREE.Scene, camara: THREE.PerspectiveCamera) => Montaje): void;
	/** El avatar propio saluda (se ve en tercera persona; no viaja por la red). */
	saludar(): void;
	destruir(): void;
};

export type Montaje = {
	/** Cada cuadro, con la cámara ya en su sitio. Puede devolver cuánto sacudirla. */
	animar(t: number, dt: number, vista: Vista): THREE.Vector3 | void;
	/** La calidad cambió: con `sencillo`, menos adorno. */
	opciones?(o: { sencillo: boolean }): void;
	dispose(): void;
};

export type Otro = { id: string; pos: Vec3; giro: number; agachado: boolean; color: number };
export type Marca = {
	x0: number;
	z0: number;
	ancho: number;
	fondo: number;
	y: number;
	/** Color de jugador (índice), salvo que se dé un tono propio. */
	color: number;
	tono?: string;
	grueso?: boolean;
};
export type { Pieza, Rotulo };

const LUZ = {
	sol: { color: '#FFE0A3', hacia: new THREE.Vector3(0.59503, 0.32557, -0.73481), intensidad: 3 },
	cielo: { arriba: '#DBD0FF', abajo: '#A78BB2', intensidad: 1.9 },
	relleno: { color: '#FFE7C7', hacia: new THREE.Vector3(-0.24, 0.48, 0.84).normalize(), intensidad: 0.55 },
	niebla: { color: '#B2A0CF', inicio: 23, fin: 77 },
	seleccion: '#F8F0DC'
};

/** Color base (sRGB) de las piedras de las piezas, para teñir la textura de piedra crema. */
const PIEDRAS: Record<string, string> = { 'piedra-crema': '#E1CAA4', 'piedra-calida': '#D3BE9B', 'piedra-natural': '#C6B590' };

/** Material de los modelos (por cómo empieza su nombre) → textura que lleva encima de su color. */
const TEXTURA_DE: [string, NombreTextura][] = [
	['Madera', 'corteza'],
	['corteza', 'corteza'],
	['Copa', 'hojas'],
	['hojas', 'hojas'],
	['Arenisca', 'talla']
];

const RAIZ_TRONCO = 0.102;

/** Hasta tantos sectores se mallan todos al abrir (la isla tiene ocho). */
const SECTORES_DE_UNA = 16;
/** En un mundo más grande, al abrir se mallan los que tienen su centro a esta distancia o menos. */
const CERCA_AL_ABRIR = 16;
/** El pasto más allá de estos metros no se dibuja: ya casi no se distingue y es lo que más pesa. */
const PASTO_HASTA = { bajo: 20, medio: 32, alto: 40 } as const;

export function crearEscena(canvas: HTMLCanvasElement, partida: Partida, calidadInicial: Calidad, reducido = false, escalaInicial = 1): Escena {
	let perfil: Perfil = PERFILES[calidadInicial];
	let escala = escalaInicial;
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: perfil.antialias, powerPreference: 'high-performance' });
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NeutralToneMapping;
	const anisotropia = () => Math.min(perfil.anisotropia, renderer.capabilities.getMaxAnisotropy());

	const escena = new THREE.Scene();
	escena.fog = new THREE.Fog(LUZ.niebla.color, LUZ.niebla.inicio, LUZ.niebla.fin);
	const camara = new THREE.PerspectiveCamera(62, 1, 0.05, 400);
	camara.rotation.order = 'YXZ';

	const desechables: { dispose(): void }[] = [];
	const guardar = <T extends { dispose(): void }>(x: T) => (desechables.push(x), x);
	let cerrada = false;

	// --- Cielo de fantasía, todo en código y listo desde el primer cuadro: degradado de atardecer y
	// un sol grande con halo y rayos que giran despacio. Las nubes son objetos aparte (nubes.ts).
	const horizonte = new THREE.Color('#F2C4AE');
	const cieloUniforms = {
		arriba: { value: new THREE.Color('#7F72C6') },
		medio: { value: new THREE.Color('#C9A6CF') },
		horizonte: { value: horizonte },
		abajo: { value: new THREE.Color(LUZ.niebla.color) },
		sol: { value: LUZ.sol.hacia.clone() },
		tiempo: { value: 0 }
	};
	const cielo = new THREE.Mesh(
		guardar(new THREE.SphereGeometry(300, 32, 16)),
		guardar(
			new THREE.ShaderMaterial({
				side: THREE.BackSide,
				depthWrite: false,
				fog: false,
				uniforms: cieloUniforms,
				vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
				fragmentShader: `uniform vec3 arriba; uniform vec3 medio; uniform vec3 horizonte; uniform vec3 abajo; uniform vec3 sol;
					uniform float tiempo; varying vec3 vDir;
					void main(){
						vec3 d = normalize(vDir);
						float h = d.y;
						vec3 c = h > 0.0
							? mix(mix(horizonte, medio, smoothstep(0.0, 0.28, h)), arriba, smoothstep(0.22, 0.85, h))
							: mix(horizonte, abajo, smoothstep(0.0, 0.2, -h));
						float ang = acos(clamp(dot(d, sol), -1.0, 1.0));
						// Resplandor que tiñe el cielo alrededor del sol.
						c += vec3(1.0, 0.72, 0.45) * (exp(-ang * 2.2) * 0.32 + exp(-ang * 8.0) * 0.45);
						// Rayos suaves: dos coronas que giran en sentidos opuestos.
						vec3 t1 = normalize(cross(sol, vec3(0.0, 1.0, 0.0)));
						vec3 t2 = cross(t1, sol);
						float phi = atan(dot(d, t2), dot(d, t1));
						float rayos = pow(0.5 + 0.5 * sin(phi * 9.0 + tiempo * 0.05), 8.0) + 0.6 * pow(0.5 + 0.5 * sin(phi * 14.0 - tiempo * 0.03), 10.0);
						c += vec3(1.0, 0.86, 0.6) * rayos * (1.0 - smoothstep(0.08, 0.55, ang)) * smoothstep(0.06, 0.11, ang) * 0.22;
						// Disco grande con borde suave y un anillo claro: un sol de cuento, no de foto.
						float disco = 1.0 - smoothstep(0.072, 0.08, ang);
						float da = (ang - 0.1) * 55.0;
						float anillo = exp(-da * da) * 0.25;
						c += vec3(1.0, 0.9, 0.7) * anillo;
						c = mix(c, mix(vec3(1.0, 0.99, 0.93), vec3(1.0, 0.86, 0.55), smoothstep(0.0, 0.075, ang)) * 1.35, disco);
						gl_FragColor = vec4(c, 1.0);
						#include <colorspace_fragment>
					}`
			})
		)
	);
	cielo.frustumCulled = false;
	cielo.renderOrder = -1;
	escena.add(cielo);

	// --- Luz ---
	escena.add(new THREE.HemisphereLight(LUZ.cielo.arriba, LUZ.cielo.abajo, LUZ.cielo.intensidad));
	const sol = new THREE.DirectionalLight(LUZ.sol.color, LUZ.sol.intensidad);
	sol.shadow.bias = -0.0004;
	sol.shadow.normalBias = 0.03;
	escena.add(sol, sol.target);
	const relleno = new THREE.DirectionalLight(LUZ.relleno.color, LUZ.relleno.intensidad);
	escena.add(relleno, relleno.target);

	// La sombra cubre la isla entera y no se mueve con el jugador: así no tiembla.
	const limites = partida.terreno.limites();
	const centro = limites
		? new THREE.Vector3((limites[0][0] + limites[1][0] + 1) / 2, 1, (limites[0][2] + limites[1][2] + 1) / 2)
		: new THREE.Vector3();
	const radio = limites ? Math.hypot(limites[1][0] - limites[0][0], limites[1][2] - limites[0][2]) / 2 + 2 : 20;
	sol.target.position.copy(centro);
	sol.position.copy(centro).addScaledVector(LUZ.sol.hacia, 80);
	Object.assign(sol.shadow.camera, { left: -radio, right: radio, top: radio, bottom: -radio, near: 1, far: 180 });
	relleno.target.position.copy(centro);
	relleno.position.copy(centro).addScaledVector(LUZ.relleno.hacia, 40);

	// --- Materiales: uno por superficie del kit, compartidos por todos los sectores, y su copia
	// «cubierta» para el piso bajo losas, peldaños y poza (se dibuja un poco hacia atrás). ---
	const mapas = new Map<NombreTextura, THREE.Texture>();
	const mapa = (nombre: NombreTextura) => {
		let t = mapas.get(nombre);
		if (!t) mapas.set(nombre, (t = guardar(texturaPixel(nombre, anisotropia()))));
		return t;
	};
	const superficies = new Map<Superficie, Triplanar[]>();
	for (const s of SUPERFICIES) {
		const m = MATERIALES_KIT[s];
		const par = [false, true].map((atras) => materialTriplanar({ mapa: mapa(m.textura), canto: m.canto, ao: true, atras }));
		for (const t of par) guardar(t.material);
		superficies.set(s, par);
	}
	const listaOpaca = [0, 1].flatMap((i) => SUPERFICIES.map((s) => superficies.get(s)![i].material));
	// El vidrio trae su transparencia en la textura: marco firme y centro casi limpio.
	const vidrioBloque = materialTriplanar({ mapa: mapa('vidrio'), canto: 0, ao: true });
	Object.assign(vidrioBloque.material, { transparent: true, depthWrite: false });
	guardar(vidrioBloque.material);
	const listaVidrio = listaOpaca.map(() => vidrioBloque.material);

	// Piedra de las piezas (losas, bordes, arco, rocas): una textura clara que tiñe cada color.
	const piedras = new Map<string, Triplanar>();
	for (const [nombre, color] of Object.entries(PIEDRAS)) {
		const t = materialTriplanar({ mapa: mapa('talla'), color: tenir(new THREE.Color(color), 'talla') });
		piedras.set(nombre, t);
		guardar(t.material);
	}

	// --- Bloques ---
	const arteFaro = partida.plantilla.clave === CLAVE_ARENA_FARO ? abrirArteFaro() : undefined;
	let ocultaFaro: ((x: number, y: number, z: number) => boolean) | undefined;
	let motorFaro: THREE.AnimationMixer | undefined;
	const sectores = new Map<string, THREE.Mesh[]>();
	const grupo = new THREE.Group();
	escena.add(grupo);
	const kit: DecoradoKit | undefined = partida.plantilla.decorado.estilo === 'kit' ? partida.plantilla.decorado : undefined;

	function geometria(m: Malla) {
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(m.posiciones, 3));
		g.setAttribute('normal', new THREE.BufferAttribute(m.normales, 3));
		g.setAttribute('color', new THREE.BufferAttribute(m.colores, 3));
		g.setAttribute('bisel', new THREE.BufferAttribute(m.bisel, 3));
		g.setIndex(new THREE.BufferAttribute(m.indices, 1));
		for (const gr of m.grupos) g.addGroup(gr.inicio, gr.cuenta, gr.superficie + (gr.cubierta ? SUPERFICIES.length : 0));
		g.computeBoundingSphere();
		return g;
	}

	function dibujarSector(clave: string) {
		for (const viejo of sectores.get(clave) ?? []) {
			grupo.remove(viejo);
			viejo.geometry.dispose();
		}
		sectores.delete(clave);
		const [sx, sy, sz] = clave.split(',').map(Number);
		const { opaca, vidrio } = mallaDeSector(partida.terreno, sx, sy, sz, kit?.tapadas, DETALLES[perfil.cesped], ocultaFaro);
		const mallas: THREE.Mesh[] = [];
		if (opaca.caras) {
			const m = new THREE.Mesh(geometria(opaca), listaOpaca);
			m.castShadow = m.receiveShadow = true;
			mallas.push(m);
		}
		if (vidrio.caras) {
			const m = new THREE.Mesh(geometria(vidrio), listaVidrio);
			m.receiveShadow = true;
			m.renderOrder = 1;
			mallas.push(m);
		}
		for (const m of mallas) grupo.add(m);
		if (mallas.length) sectores.set(clave, mallas);
	}

	// Un mundo grande no se malla de una vez: lo que rodea al jugador ya, y el resto en los cuadros
	// siguientes, de cerca a lejos. Así se camina al instante aunque el pueblo tenga 80 m de largo.
	const lejosDe = (clave: string) => {
		const [sx, , sz] = clave.split(',').map(Number);
		const { x, z } = partida.jugador.pos;
		return Math.hypot((sx + 0.5) * LADO - x, (sz + 0.5) * LADO - z);
	};
	const deCercaALejos = (claves: string[]) => claves.map((c) => [lejosDe(c), c] as const).sort((a, b) => a[0] - b[0]);
	let porMallar: string[] = [];
	let porBrotar: string[] = [];
	{
		const orden = deCercaALejos(partida.terreno.claves());
		const grande = orden.length > SECTORES_DE_UNA;
		for (const [d, clave] of orden) if (!grande || d < CERCA_AL_ABRIR) dibujarSector(clave);
		if (grande) porMallar = orden.filter(([d]) => d >= CERCA_AL_ABRIR).map(([, c]) => c);
	}

	/** Adelanta lo pendiente sin pasarse de unos milisegundos por cuadro (al menos uno, para terminar). */
	function adelantar() {
		const hasta = performance.now() + 5;
		do {
			const clave = porMallar.shift();
			if (clave) dibujarSector(clave);
			else {
				const otra = porBrotar.shift();
				if (!otra) return;
				brotarSector(otra);
			}
		} while (performance.now() < hasta);
	}

	// --- Decorado ---
	const decorado = new THREE.Group();
	escena.add(decorado);
	const animar: ((t: number) => void)[] = [];
	let sustitutos: THREE.Group | undefined;
	let agua: ReturnType<typeof agregarAgua> | undefined;

	if (kit) {
		sustitutos = agregarSustitutos(decorado, kit, piedras, guardar);
		agua = kit.agua && agregarAgua(decorado, kit.agua, mapa('agua'), guardar);
		if (agua) animar.push(agua.animar);
	} else if (partida.plantilla.decorado.estilo === 'clasico') {
		const clasico: DecoradoClasico = partida.plantilla.decorado;
		agregarArbol(decorado, clasico, guardar);
		const cascada = agregarCascada(decorado, clasico, guardar);
		animar.push((t) => (cascada.offset.y = (Math.floor(t * 70) / LADO_TEXTURA) % 1));
	}
	agregarIslasLejanas(decorado, centro, guardar);

	// --- Despierta el Umbral: en código, listo desde el primer cuadro. ---
	const umbral = kit && partida.umbral ? crearUmbralEscena(escena, partida, { reducido, sencillo: perfil.cesped === 'bajo' }) : undefined;
	let construir = true;
	let enfoque: IdUmbral | null = null;

	// --- Pasto, flores y nubes: en código, sin descargas; su cantidad depende de la calidad. ---
	const viento: Viento = crearViento();
	const moldes = crearMoldes(viento);
	guardar(moldes.mata);
	guardar(moldes.tallo);
	guardar(moldes.corola);
	for (const d of moldes.materiales) guardar(d);
	const vegetacion = new Map<string, THREE.InstancedMesh[]>();
	const brotes = new THREE.Group();
	escena.add(brotes);
	let pastoDe: Perfil | undefined;
	let nubes: Nubes | undefined;

	function brotarSector(clave: string) {
		for (const vieja of vegetacion.get(clave) ?? []) {
			brotes.remove(vieja);
			vieja.dispose();
		}
		vegetacion.delete(clave);
		if (!pastoDe) return;
		const [sx, sy, sz] = clave.split(',').map(Number);
		const mallas = mallasDeBrotes(brotesDeSector(partida.terreno, sx, sy, sz, pastoDe, kit?.tapadas), moldes);
		for (const m of mallas) brotes.add(m);
		if (mallas.length) vegetacion.set(clave, mallas);
	}

	function sembrar() {
		if (pastoDe === perfil) return;
		pastoDe = perfil;
		const todos = [...new Set([...vegetacion.keys(), ...partida.terreno.claves()])];
		if (todos.length <= SECTORES_DE_UNA) for (const clave of todos) brotarSector(clave);
		else porBrotar = deCercaALejos(todos).map(([, c]) => c);
		if (nubes) {
			escena.remove(nubes.objeto);
			nubes.dispose();
		}
		nubes = crearNubes(centro, LUZ.sol.hacia, perfil.nubes, horizonte);
		escena.add(nubes.objeto);
	}

	// Contorno del bloque apuntado.
	const contorno = new THREE.LineSegments(
		guardar(new THREE.EdgesGeometry(guardar(new THREE.BoxGeometry(1.004, 1.004, 1.004)))),
		guardar(new THREE.LineBasicMaterial({ color: LUZ.seleccion, transparent: true, opacity: 0.95, fog: false }))
	);
	contorno.visible = false;
	escena.add(contorno);

	// Cara apuntada: un marco sobre la cara real que se toca (por ahí sale el bloque nuevo).
	const marcoCara = new THREE.LineSegments(
		guardar(new THREE.EdgesGeometry(guardar(new THREE.PlaneGeometry(0.86, 0.86)))),
		guardar(new THREE.LineBasicMaterial({ color: LUZ.seleccion, fog: false }))
	);
	marcoCara.visible = false;
	escena.add(marcoCara);

	// Bloque fantasma: válido con relleno suave y borde continuo; no válido con borde a rayas y
	// una cruz (se distingue sin color, también en el celular).
	const cajaFantasma = guardar(new THREE.BoxGeometry(0.98, 0.98, 0.98));
	const fantasma = new THREE.Group();
	const rellenoFantasma = new THREE.Mesh(
		cajaFantasma,
		guardar(new THREE.MeshBasicMaterial({ color: LUZ.seleccion, transparent: true, opacity: 0.22, depthWrite: false, fog: false }))
	);
	const bordeValido = new THREE.LineSegments(
		guardar(new THREE.EdgesGeometry(cajaFantasma)),
		guardar(new THREE.LineBasicMaterial({ color: LUZ.seleccion, fog: false }))
	);
	const bordeNoValido = new THREE.LineSegments(
		guardar(new THREE.EdgesGeometry(cajaFantasma)),
		guardar(new THREE.LineDashedMaterial({ color: '#FF8A7A', dashSize: 0.12, gapSize: 0.1, fog: false }))
	);
	bordeNoValido.computeLineDistances();
	const cruz = new THREE.LineSegments(
		guardar(
			new THREE.BufferGeometry().setFromPoints([
				new THREE.Vector3(-0.49, -0.49, -0.49),
				new THREE.Vector3(0.49, 0.49, 0.49),
				new THREE.Vector3(0.49, -0.49, -0.49),
				new THREE.Vector3(-0.49, 0.49, 0.49)
			])
		),
		guardar(new THREE.LineBasicMaterial({ color: '#FF8A7A', fog: false }))
	);
	fantasma.add(rellenoFantasma, bordeValido, bordeNoValido, cruz);
	fantasma.visible = false;
	escena.add(fantasma);
	let previaActual: Previa | null = null;

	// Avatar propio (solo en tercera persona) y estado de la cámara.
	const avatar = crearAvatar({ url: archivo });
	avatar.objeto.visible = false;
	escena.add(avatar.objeto);
	// Lo que dice el armario local: se lee y se baja la primera vez que se ve el avatar (tercera
	// persona), no antes, así nunca demora el arranque. Por defecto es el avatar v2 con los recambios
	// elegidos; si el jugador se puso un atuendo clásico, ese. Si algo falla, quedan los bloques.
	let vestidoPedido = false;
	const vestirPropio = () => {
		if (vestidoPedido) return;
		vestidoPedido = true;
		let armario = null;
		try {
			armario = leerArmario(globalThis.localStorage);
		} catch {
			armario = null;
		}
		if (!armario) return;
		avatar.recambios(armario.v2);
		const atuendo = atuendoActivo(armario);
		if (!atuendo) return;
		bajarAtuendo(atuendo, archivo)
			.then((modelo) => {
				if (!cerrada) avatar.vestir(modelo);
			})
			.catch(() => {});
	};
	// Los demás, con su color, y las marcas del piso.
	const ajenos = new Map<string, Avatar>();
	const grupoMarcas = new THREE.Group();
	escena.add(grupoMarcas);
	const tablero = crearRotulos(arteFaro?.kart, reducido);
	escena.add(tablero.objeto);
	let vistaActual: Vista = 'primera';
	let distanciaCamara: number = TERCERA.minima;
	/** Coche al que sigue la cámara (Vuelta al Faro); null con los controles de caminar. */
	let seguido: Rumbo | null = null;
	const persecucion: Persecucion = { giro: 0, distancia: 0, ultimo: null };
	let cursor: { x: number; y: number } | null = null;
	const lanzador = new THREE.Raycaster();
	const centro0 = new THREE.Vector2();

	// --- Perfil de calidad: lo que no hay que descargar se aplica ya. ---
	let ancho = 1;
	let alto = 1;
	function aplicarPerfil() {
		renderer.setPixelRatio(resolucion(window.devicePixelRatio || 1, ancho, alto, perfil, escala));
		renderer.setSize(ancho, alto, false);
		const conSombra = perfil.sombras > 0;
		const cambiaSombra = renderer.shadowMap.enabled !== conSombra;
		renderer.shadowMap.enabled = conSombra;
		renderer.shadowMap.type = perfil.sombraSuave ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
		sol.castShadow = conSombra;
		for (const t of mapas.values())
			if (t.anisotropy !== anisotropia()) {
				t.anisotropy = anisotropia();
				t.needsUpdate = true;
			}
		if (conSombra && sol.shadow.mapSize.x !== perfil.sombras) {
			sol.shadow.mapSize.set(perfil.sombras, perfil.sombras);
			sol.shadow.map?.dispose();
			sol.shadow.map = null;
		}
		if (cambiaSombra)
			escena.traverse((o) => {
				if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) m.needsUpdate = true;
			});
	}
	aplicarPerfil();

	// --- Carga en segundo plano ---
	let piezasListas: Promise<void> | undefined;
	let plantas: THREE.Group | undefined;
	let modelosListos: Promise<void> | undefined;
	let piezasMontadas: THREE.Group | undefined;

	/** Pide lo que el perfil actual necesita y que todavía no llegó. Se puede llamar varias veces. */
	async function asegurar(): Promise<void> {
		const p = perfil;
		const etapa = async (nombre: string, hacer: () => Promise<unknown>) => {
			if (cerrada) return;
			try {
				await hacer();
			} catch (e) {
				// Sin esa etapa el juego sigue igual de jugable; solo se ve más simple.
				console.warn(`Myria: no cargó «${nombre}» del kit`, e);
			}
		};
		// Lo que no se descarga va primero: el pasto y las nubes aparecen al instante.
		await etapa('pasto y nubes', async () => sembrar());
		if (kit && p.plantas) await etapa('plantas', async () => montarPlantas());
		if (plantas) plantas.visible = p.plantas;
		if (kit)
			await etapa('piezas', () => {
				piezasListas ??= montarPiezas();
				return piezasListas;
			});
		// El árbol y el arco nuevos llegan al final: solo cambian lo que se ve, no dónde chocas.
		if (kit && piezasMontadas)
			await etapa('árbol y arco', () => {
				modelosListos ??= montarModelosV2(arbolPara(p.cesped));
				return modelosListos;
			});
		if (!cerrada && p === perfil) canvas.dataset.kit = 'listo';
	}

	/** Le pone textura de píxeles a una pieza que venía de un solo color, según el nombre de su material. */
	const pixelados = new Map<string, THREE.Material>();
	function pixelar(o: THREE.Mesh) {
		const uno = (viejo: THREE.Material) => {
			const m = viejo as THREE.MeshStandardMaterial;
			const nombre = TEXTURA_DE.find(([empieza]) => m.name.startsWith(empieza))?.[1];
			if (!nombre) return guardar(m);
			const clave = `${nombre}|${m.color.getHexString()}`;
			let nuevo = pixelados.get(clave);
			if (!nuevo) pixelados.set(clave, (nuevo = guardar(materialTriplanar({ mapa: mapa(nombre), color: tenir(m.color, nombre) }).material)));
			m.dispose();
			return nuevo;
		};
		o.material = Array.isArray(o.material) ? o.material.map(uno) : uno(o.material);
	}

	async function montarPiezas() {
		const bytes = await bajarPiezas();
		const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
		const gltf = await new GLTFLoader().parseAsync(bytes, '');
		if (cerrada || !kit) return;
		const moldes = new Map<string, THREE.Object3D>();
		for (const pieza of gltf.scene.children) {
			pieza.traverse((o) => {
				if (!(o instanceof THREE.Mesh)) return;
				const viejo = o.material as THREE.MeshStandardMaterial;
				const piedra = piedras.get(viejo.name);
				if (piedra) {
					o.material = piedra.material;
					viejo.dispose();
				} else pixelar(o);
				guardar(o.geometry);
				o.castShadow = true;
				o.receiveShadow = true;
			});
			moldes.set(pieza.name, pieza);
		}
		const piezas = new THREE.Group();
		piezas.name = 'piezas';
		const sueltas = kit.colocaciones.flatMap((c) => instancias(c, moldes));
		// Muchas losas iguales se dibujan de una vez; el árbol y el arco van sueltos porque después
		// se cambian por sus modelos v2.
		const juntas = sueltas.length > 60 ? sueltas.filter((o) => !['arbol', 'arco'].includes(o.userData.pieza as string)) : [];
		for (const o of sueltas) if (!juntas.includes(o)) piezas.add(o);
		for (const m of enInstancias(juntas)) piezas.add(m), guardar(m);
		decorado.add(piezas);
		piezasMontadas = piezas;
		if (sustitutos) {
			decorado.remove(sustitutos);
			sustitutos = undefined;
		}
	}

	/**
	 * Cambia la malla del árbol y del arco por los modelos v2 (paquete 02 de Arais). Misma posición,
	 * giro y escala que la pieza vieja; la colisión vive en el núcleo y no se toca. Se baja un solo
	 * árbol: el liviano en celular, el completo con calidad alta.
	 */
	async function montarModelosV2(arbol: string) {
		const piezas = piezasMontadas;
		if (!piezas) return;
		const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
		const cargador = new GLTFLoader();
		const [gArbol, gArco] = await Promise.all(
			[arbol, ARCO_V2].map(async (nombre) => cargador.parseAsync(await bajarModeloV2(nombre), ''))
		);
		if (cerrada) return;
		const nuevos: Record<string, THREE.Object3D> = { arbol: gArbol.scene, arco: gArco.scene };
		for (const molde of Object.values(nuevos))
			molde.traverse((o) => {
				if (!(o instanceof THREE.Mesh)) return;
				guardar(o.geometry);
				pixelar(o);
				o.castShadow = true;
				o.receiveShadow = true;
			});
		for (const viejo of [...piezas.children]) {
			const molde = nuevos[viejo.userData.pieza as string];
			if (!molde) continue;
			const o = molde.clone();
			o.userData.pieza = viejo.userData.pieza;
			o.position.copy(viejo.position);
			o.quaternion.copy(viejo.quaternion);
			o.scale.copy(viejo.scale);
			piezas.remove(viejo);
			piezas.add(o);
		}
	}

	function montarPlantas() {
		if (!kit || plantas) return;
		plantas = new THREE.Group();
		const materiales = new Map<string, THREE.Material>();
		for (const c of kit.colocaciones) {
			if (c.pieza !== 'planta' || !esPlanta(c.sprite)) continue;
			let m = materiales.get(c.sprite);
			if (!m) {
				m = guardar(new THREE.MeshLambertMaterial({ map: guardar(texturaPlanta(c.sprite)), alphaTest: 0.4, side: THREE.DoubleSide }));
				mecer(m, viento, 0.12);
				materiales.set(c.sprite, m);
			}
			plantas.add(planta(c, PLANTAS[c.sprite], m, guardar));
		}
		decorado.add(plantas);
	}

	if (arteFaro) {
		requestAnimationFrame(() => setTimeout(() => {
			if (cerrada) return;
			void arteFaro.faro().then(g => {
				if (!g || cerrada) return;
				g.scene.position.set(FARO.x,1,FARO.z);
				g.scene.scale.setScalar(2);
				escena.add(g.scene);
				if (!reducido && g.animations.length) {
					motorFaro = new THREE.AnimationMixer(g.scene);
					motorFaro.clipAction(g.animations[0]).play();
				}
				const x0=Math.floor(FARO.x)-1, z0=Math.floor(FARO.z)-1;
				ocultaFaro=(x,y,z) => y>=1 && y<=FARO.alto && x>=x0 && x<=x0+2 && z>=z0 && z<=z0+2;
				for (let sx=Math.floor((x0-1)/LADO);sx<=Math.floor((x0+3)/LADO);sx++)
					for (let sz=Math.floor((z0-1)/LADO);sz<=Math.floor((z0+3)/LADO);sz++)
						for (let sy=0;sy<=Math.floor((FARO.alto+1)/LADO);sy++) dibujarSector(claveSector(sx,sy,sz));
				canvas.dataset.faroArte='listo';
			});
		}, 0));
	}
	canvas.dataset.kit = 'cargando';
	const completa = new Promise<void>((resolver) => {
		// Primero se dibuja y se juega; lo del kit empieza después del primer cuadro.
		requestAnimationFrame(() => setTimeout(() => void asegurar().finally(resolver), 0));
	});

	// Los ojos siguen al cuerpo, pero suben suave al trepar un escalón.
	let ojosY = partida.ojos().y;
	let tiempo = 0;
	let revisarPasto = 0;
	const montajes: Montaje[] = [];

	return {
		completa,
		umbral,
		enfocar(id, enConstruir) {
			enfoque = id;
			construir = enConstruir;
			umbral?.enfocar(id);
		},
		vista(v) {
			if (v === vistaActual) return;
			vistaActual = v;
			// Al pasar a tercera, la cámara sale de la cabeza y se aleja suave.
			distanciaCamara = TERCERA.minima;
		},
		apuntar(c) {
			cursor = c;
		},
		seguir(coche) {
			seguido = coche;
			if (!coche) persecucion.ultimo = null;
		},
		seleccion() {
			return previaActual;
		},
		otros(lista) {
			const vivos = new Set<string>();
			for (const o of arteFaro ? [] : lista) {
				vivos.add(o.id);
				let a = ajenos.get(o.id);
				if (!a) {
					a = crearAvatar({ color: COLORES_AVATAR[o.color % COLORES_AVATAR.length], url: archivo });
					ajenos.set(o.id, a);
					escena.add(a.objeto);
				}
				a.colocar(o.pos, o.giro, o.agachado);
			}
			for (const [id, a] of ajenos)
				if (!vivos.has(id)) {
					escena.remove(a.objeto);
					a.dispose();
					ajenos.delete(id);
				}
		},
		marcas(lista) {
			for (const hijo of [...grupoMarcas.children]) {
				grupoMarcas.remove(hijo);
				if (hijo instanceof THREE.Line || hijo instanceof THREE.Mesh) {
					hijo.geometry.dispose();
					(hijo.material as THREE.Material).dispose();
				}
			}
			for (const m of lista) {
				const color = new THREE.Color(m.tono ?? COLORES_AVATAR[m.color % COLORES_AVATAR.length]);
				// Un marco plano y un poco ancho, sobre el piso: se lee de lejos y no tapa los bloques.
				const borde = m.grueso ? 0.22 : 0.12;
				const forma = new THREE.Shape();
				forma.moveTo(0, 0).lineTo(m.ancho, 0).lineTo(m.ancho, m.fondo).lineTo(0, m.fondo).lineTo(0, 0);
				const hueco = new THREE.Path();
				hueco.moveTo(borde, borde).lineTo(borde, m.fondo - borde).lineTo(m.ancho - borde, m.fondo - borde).lineTo(m.ancho - borde, borde).lineTo(borde, borde);
				forma.holes.push(hueco);
				const malla = new THREE.Mesh(new THREE.ShapeGeometry(forma), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
				malla.rotation.x = Math.PI / 2;
				malla.position.set(m.x0, m.y + 0.012, m.z0);
				grupoMarcas.add(malla);
			}
		},
		rotulos(lista) {
			tablero.rotulos(lista);
		},
		piezas(lista) {
			tablero.piezas(lista);
		},
		montar(crear) {
			// La cámara entra a la escena para poder colgarle cosas (lo que se lleva en la mano).
			if (!camara.parent) escena.add(camara);
			const m = crear(escena, camara);
			m.opciones?.({ sencillo: perfil.cesped === 'bajo' });
			montajes.push(m);
		},
		saludar() {
			avatar.saludar();
		},
		actualizar(lista) {
			if (lista.length) umbral?.refrescar();
			for (const clave of lista) {
				const [sx, sy, sz] = clave.split(',').map(Number);
				dibujarSector(claveSector(sx, sy, sz));
				brotarSector(claveSector(sx, sy, sz));
			}
		},
		dibujar(dt) {
			tiempo += dt;
			if (porMallar.length || porBrotar.length) adelantar();
			if (vegetacion.size > SECTORES_DE_UNA && (revisarPasto -= dt) <= 0) {
				revisarPasto = 0.4;
				for (const [clave, mallas] of vegetacion) {
					const ver = lejosDe(clave) < PASTO_HASTA[perfil.cesped];
					for (const m of mallas) m.visible = ver;
				}
			}
			const ojos = partida.ojos();
			ojosY = ojos.y - ojosY > 2 || ojosY - ojos.y > 0.01 ? ojos.y : ojosY + (ojos.y - ojosY) * Math.min(1, dt * 14);
			camara.rotation.set(partida.inclinacion, partida.giro, 0);
			const tercera = vistaActual === 'tercera' && !seguido;
			if (seguido) {
				const solidos = { terreno: partida.terreno, obstaculos: partida.plantilla.obstaculos };
				const { posicion: c, mira } = pasoPersecucion(persecucion, seguido, solidos, dt);
				camara.position.set(c.x, c.y, c.z);
				camara.lookAt(mira.x, mira.y, mira.z);
			} else if (tercera) {
				const solidos = { terreno: partida.terreno, obstaculos: partida.plantilla.obstaculos };
				const dir = partida.direccion();
				const desde = pivote({ x: ojos.x, y: ojosY, z: ojos.z }, solidos);
				distanciaCamara = suavizarDistancia(distanciaCamara, distanciaMeta(desde, dir, solidos), dt);
				const c = posicionDeCamara(desde, dir, distanciaCamara);
				camara.position.set(c.x, c.y, c.z);
				avatar.colocar(partida.jugador.pos, partida.giro, partida.agachado);
				avatar.opacidad(opacidadAvatar(distanciaCamara));
			} else {
				camara.position.set(ojos.x, ojosY, ojos.z);
			}
			avatar.objeto.visible = tercera && !arteFaro;
			if (avatar.objeto.visible) {
				vestirPropio();
				const { vel, enSuelo } = partida.jugador;
				avatar.animar(dt, { velocidad: Math.hypot(vel.x, vel.z), enAire: !enSuelo });
			}
			for (const a of ajenos.values()) a.animar(dt);
			camara.updateMatrixWorld();

			// Apuntar: en primera con mira fija, desde los ojos (lo de siempre); si no, el rayo de
			// la cámara por la mira o por el cursor. La partida valida alcance y vista desde los ojos.
			if (seguido || (!tercera && !cursor)) partida.apuntarCon(null);
			else {
				lanzador.setFromCamera(cursor ? centro0.set(cursor.x, cursor.y) : centro0.set(0, 0), camara);
				const { origin: o, direction: d } = lanzador.ray;
				partida.apuntarCon({ origen: { x: o.x, y: o.y, z: o.z }, dir: { x: d.x, y: d.y, z: d.z } });
			}

			previaActual = construir && !enfoque ? partida.previa() : null;
			const obj = previaActual?.objetivo ?? null;
			contorno.visible = !!obj;
			marcoCara.visible = !!obj;
			fantasma.visible = !!previaActual && previaActual.motivo !== 'fuera';
			if (obj) {
				contorno.position.set(obj.celda[0] + 0.5, obj.celda[1] + 0.5, obj.celda[2] + 0.5);
				const [nx, ny, nz] = obj.normal;
				marcoCara.position.set(obj.celda[0] + 0.5 + nx * 0.505, obj.celda[1] + 0.5 + ny * 0.505, obj.celda[2] + 0.5 + nz * 0.505);
				marcoCara.lookAt(marcoCara.position.x + nx, marcoCara.position.y + ny, marcoCara.position.z + nz);
			}
			if (previaActual) {
				const [x, y, z] = previaActual.celda;
				fantasma.position.set(x + 0.5, y + 0.5, z + 0.5);
				rellenoFantasma.visible = previaActual.valido;
				bordeValido.visible = previaActual.valido;
				bordeNoValido.visible = !previaActual.valido;
				cruz.visible = !previaActual.valido;
			}

			cielo.position.copy(camara.position);
			cieloUniforms.tiempo.value = tiempo;
			viento.tiempo.value = tiempo;
			viento.jugador.value.set(ojos.x, partida.jugador.pos.y, ojos.z);
			nubes?.animar(tiempo, camara);
			for (const a of animar) a(tiempo);
			umbral?.animar(tiempo, dt, camara);
			for (const m of montajes) {
				const sacude = m.animar(tiempo, dt, vistaActual);
				if (sacude) camara.position.add(sacude);
			}
			if (motorFaro && !document.hidden) motorFaro.update(dt);
			renderer.render(escena, camara);
		},
		tamano(nuevoAncho, nuevoAlto) {
			ancho = nuevoAncho;
			alto = nuevoAlto;
			// La resolución depende del tamaño (tope de megapíxeles): se recalcula con él.
			renderer.setPixelRatio(resolucion(window.devicePixelRatio || 1, ancho, alto, perfil, escala));
			renderer.setSize(ancho, alto, false);
			camara.aspect = ancho / Math.max(1, alto);
			// Vista parecida a la del arte desde la aparición; en vertical se abre un poco más.
			camara.fov = ancho < alto ? 74 : 62;
			camara.updateProjectionMatrix();
		},
		cambiarCalidad(calidad, nuevaEscala = 1) {
			if (PERFILES[calidad] === perfil) {
				if (nuevaEscala !== escala) {
					escala = nuevaEscala;
					aplicarPerfil();
				}
				return;
			}
			const antes = perfil.cesped;
			perfil = PERFILES[calidad];
			escala = nuevaEscala;
			aplicarPerfil();
			umbral?.opciones({ reducido, sencillo: perfil.cesped === 'bajo' });
			for (const m of montajes) m.opciones?.({ sencillo: perfil.cesped === 'bajo' });
			// El césped cambia de redondez: se vuelven a mallar los sectores (es rápido, unos 60 ms la isla).
			if (perfil.cesped !== antes) {
				const todos = deCercaALejos([...sectores.keys(), ...porMallar]).map(([, c]) => c);
				if (todos.length <= SECTORES_DE_UNA) for (const clave of todos) dibujarSector(clave);
				else porMallar = todos;
			}
			canvas.dataset.kit = 'cargando';
			void asegurar();
		},
		destruir() {
			cerrada = true;
			for (const m of montajes) m.dispose();
			umbral?.dispose();
			avatar.dispose();
			for (const a of ajenos.values()) a.dispose();
			this.marcas([]);
			tablero.dispose();
			motorFaro?.stopAllAction();
			arteFaro?.dispose();
			for (const mallas of sectores.values()) for (const m of mallas) m.geometry.dispose();
			for (const mallas of vegetacion.values()) for (const m of mallas) m.dispose();
			nubes?.dispose();
			decorado.traverse((o) => {
				if (o instanceof THREE.Mesh) o.geometry.dispose();
			});
			for (const d of desechables) d.dispose();
			renderer.dispose();
		}
	};
}

type Guardar = <T extends { dispose(): void }>(x: T) => T;

/** Copias de una pieza del kit en su sitio. Las losas y peldaños se apoyan con la cara de arriba en su cota. */
function instancias(c: Colocacion, moldes: Map<string, THREE.Object3D>): THREE.Object3D[] {
	const molde = moldes.get(c.pieza);
	if (!molde) return [];
	const giro = THREE.MathUtils.degToRad(c.giro);
	const copia = (y: number, escalaY = 1, ajuste = 1) => {
		const o = molde.clone();
		o.userData.pieza = c.pieza;
		o.position.set(c.x, y, c.z);
		o.rotation.y = giro;
		o.scale.set(ajuste, escalaY, ajuste);
		return o;
	};
	const alto = ALTO_PIEZA[c.pieza] ?? 0;
	// 2 mm sobre el piso lógico: la losa nunca parpadea contra el terreno (cuya cara de arriba,
	// además, no se dibuja). El piso del núcleo no cambia.
	const SOBRE = 0.002;
	if (c.pieza === 'losa-2x2' || c.pieza === 'losa-1x2') return [copia(c.y - alto + SOBRE)];
	if (c.pieza === 'escalon') {
		// Un peldaño de ⅓ m por cada tercio hasta el suelo de abajo: el de ⅔ lleva dos.
		const escala = c.escalaY ?? 1;
		const h = alto * escala;
		const lista: THREE.Object3D[] = [];
		const suelo = Math.floor(c.y - 1e-3);
		for (let tope = c.y, i = 0; tope > suelo + 1e-3; tope -= h, i++) lista.push(copia(tope - h + (i === 0 ? SOBRE : 0), escala));
		return lista;
	}
	// Los remates de borde bajan desde su cota y se abren un poco para no coincidir con el terreno.
	if (c.pieza.startsWith('borde-')) return [copia(c.y - alto + 0.004, 1, 1.006)];
	// Arco, rocas y árbol se apoyan en su cota (las raíces del árbol ya entran en el suelo).
	return [copia(c.y)];
}

/** Junta piezas iguales en una sola malla por geometría y material: cincuenta losas, un dibujo. */
function enInstancias(objetos: readonly THREE.Object3D[]): THREE.InstancedMesh[] {
	const grupos = new Map<string, { malla: THREE.Mesh; matrices: THREE.Matrix4[] }>();
	for (const o of objetos) {
		o.updateMatrixWorld(true);
		o.traverse((x) => {
			if (!(x instanceof THREE.Mesh)) return;
			const clave = `${x.geometry.uuid}|${[x.material].flat().map((m: THREE.Material) => m.uuid)}`;
			const g = grupos.get(clave) ?? { malla: x, matrices: [] as THREE.Matrix4[] };
			g.matrices.push(x.matrixWorld.clone());
			grupos.set(clave, g);
		});
	}
	return [...grupos.values()].map(({ malla, matrices }) => {
		const m = new THREE.InstancedMesh(malla.geometry, malla.material, matrices.length);
		matrices.forEach((x, i) => m.setMatrixAt(i, x));
		m.castShadow = malla.castShadow;
		m.receiveShadow = malla.receiveShadow;
		m.computeBoundingSphere();
		return m;
	});
}

/** Planta: dos planos cruzados con alpha test (también en la sombra) y normales hacia arriba. */
function planta(c: Colocacion, medidas: { ancho: number; alto: number; pivote: number }, material: THREE.Material, guardar: Guardar) {
	const g = guardar(new THREE.PlaneGeometry(medidas.ancho, medidas.alto));
	g.translate(0, medidas.alto * (0.5 - medidas.pivote), 0);
	alturaDesdeUv(g);
	const normales = g.getAttribute('normal');
	for (let i = 0; i < normales.count; i++) normales.setXYZ(i, 0, 1, 0);
	const grupo = new THREE.Group();
	// Giro fijo por planta (sale de su posición), para que no se vean todas iguales.
	const giro = Math.abs((Math.sin(c.x * 12.9898 + c.z * 78.233) * 43758.5453) % 1) * Math.PI;
	for (const angulo of [0, Math.PI / 2]) {
		const m = new THREE.Mesh(g, material);
		m.rotation.y = giro + angulo;
		m.castShadow = true;
		m.receiveShadow = true;
		grupo.add(m);
	}
	grupo.position.set(c.x, c.y, c.z);
	return grupo;
}

/** Siluetas simples mientras llegan las piezas del kit: la isla se lee desde el primer cuadro. */
function agregarSustitutos(destino: THREE.Group, kit: DecoradoKit, piedras: Map<string, Triplanar>, guardar: Guardar) {
	const grupo = new THREE.Group();
	grupo.name = 'sustitutos';
	const crema = piedras.get('piedra-crema')!.material;
	const calida = piedras.get('piedra-calida')!.material;
	const natural = piedras.get('piedra-natural')!.material;
	const caja = (a: number, h: number, f: number, m: THREE.Material, x: number, y: number, z: number, giro = 0) => {
		const o = new THREE.Mesh(guardar(new THREE.BoxGeometry(a, h, f)), m);
		o.position.set(x, y + h / 2, z);
		o.rotation.y = THREE.MathUtils.degToRad(giro);
		o.castShadow = o.receiveShadow = true;
		grupo.add(o);
	};
	for (const c of kit.colocaciones) {
		if (c.pieza === 'losa-2x2') caja(2, 0.16, 2, crema, c.x, c.y - 0.158, c.z);
		else if (c.pieza === 'losa-1x2') caja(1, 0.16, 2, crema, c.x, c.y - 0.158, c.z, c.giro);
		else if (c.pieza === 'escalon') {
			const suelo = Math.floor(c.y - 1e-3);
			caja(2, c.y - suelo + 0.002, 1, crema, c.x, suelo, c.z);
		} else if (c.pieza === 'arco') {
			caja(0.85, 1.69, 0.65, calida, c.x - 1.775, c.y, c.z);
			caja(0.85, 1.69, 0.65, calida, c.x + 1.775, c.y, c.z);
			const boveda = new THREE.Mesh(guardar(new THREE.TorusGeometry(1.765, 0.315, 8, 24, Math.PI)), crema);
			boveda.position.set(c.x, c.y + 1.69, c.z);
			boveda.castShadow = boveda.receiveShadow = true;
			grupo.add(boveda);
		} else if (c.pieza === 'arbol') {
			const corteza = guardar(new THREE.MeshStandardMaterial({ color: '#6E4A2C', roughness: 0.9 }));
			const hojas = guardar(new THREE.MeshStandardMaterial({ color: '#3E7A3A', roughness: 0.9 }));
			const tronco = new THREE.Mesh(guardar(new THREE.CylinderGeometry(0.32, 0.49, 3.4, 10)), corteza);
			tronco.position.set(c.x, c.y + 1.7 - RAIZ_TRONCO, c.z);
			tronco.castShadow = true;
			grupo.add(tronco);
			for (const [dx, dy, dz, r] of [
				[0, 4.4, 0, 1.9],
				[1.4, 4, 0.5, 1.4],
				[-1.3, 4.1, -0.4, 1.5]
			]) {
				const copa = new THREE.Mesh(guardar(new THREE.IcosahedronGeometry(r, 1)), hojas);
				copa.position.set(c.x + dx, c.y + dy, c.z + dz);
				copa.scale.y = 0.8;
				copa.castShadow = true;
				grupo.add(copa);
			}
		} else if (c.pieza.startsWith('roca-')) {
			const r = ({ 'roca-p': 0.27, 'roca-m': 0.42, 'roca-g': 0.65 } as Record<string, number>)[c.pieza] ?? 0.4;
			const roca = new THREE.Mesh(guardar(new THREE.IcosahedronGeometry(r, 1)), natural);
			roca.position.set(c.x, c.y + r * 0.35, c.z);
			roca.scale.set(1, 0.55, 0.75);
			roca.castShadow = roca.receiveShadow = true;
			grupo.add(roca);
		}
	}
	destino.add(grupo);
	return grupo;
}

/** Cascada (plano vertical con la textura corriendo, sin simular fluidos) y la poza de su labio. */
function agregarAgua(destino: THREE.Group, agua: NonNullable<DecoradoKit['agua']>, mapa: THREE.Texture, guardar: Guardar) {
	const ancho = agua.x1 - agua.x0;
	const alto = agua.arriba - agua.abajo;
	const vetas = guardar(texturaPixel('caida'));
	vetas.repeat.set(ancho / METROS, alto / METROS);
	const caida = guardar(
		new THREE.MeshLambertMaterial({ map: vetas, transparent: true, opacity: 0.94, emissive: '#1B6E72', emissiveIntensity: 0.35, depthWrite: false })
	);
	const lamina = new THREE.Mesh(guardar(new THREE.PlaneGeometry(ancho, alto)), caida);
	lamina.position.set((agua.x0 + agua.x1) / 2, (agua.arriba + agua.abajo) / 2, agua.z + 0.01);
	lamina.renderOrder = 2;
	destino.add(lamina);

	const { poza } = agua;
	const onda = guardar(mapa.clone());
	onda.repeat.set((poza.x1 - poza.x0) / METROS, (poza.z1 - poza.z0) / METROS);
	const superficie = guardar(new THREE.MeshLambertMaterial({ map: onda, transparent: true, opacity: 0.94 }));
	const lamPoza = new THREE.Mesh(guardar(new THREE.PlaneGeometry(poza.x1 - poza.x0, poza.z1 - poza.z0)), superficie);
	lamPoza.rotation.x = -Math.PI / 2;
	lamPoza.position.set((poza.x0 + poza.x1) / 2, poza.y, (poza.z0 + poza.z1) / 2);
	lamPoza.receiveShadow = true;
	destino.add(lamPoza);

	// El agua avanza de píxel en píxel, como el resto del dibujo.
	const paso = (metros: number) => (Math.floor(metros * POR_METRO) / LADO_TEXTURA) % 1;
	return {
		animar(t: number) {
			vetas.offset.y = paso(t * 2.2);
			onda.offset.set(paso(t * 0.12), paso(t * 0.2));
		}
	};
}

// --- Decorado de la primera isla (mundos guardados antes del kit) ---

/** Árbol curvo, no voxel: tronco de cilindros que siguen una curva y copa redondeada. */
function agregarArbol(destino: THREE.Group, decorado: DecoradoClasico, guardar: Guardar) {
	const { base, altura } = decorado.arbol;
	const corteza = guardar(new THREE.MeshStandardMaterial({ color: '#8A5A36', roughness: 0.85 }));
	const curva = new THREE.CatmullRomCurve3([
		new THREE.Vector3(base.x, base.y - 0.2, base.z),
		new THREE.Vector3(base.x + 0.15, base.y + altura * 0.3, base.z + 0.1),
		new THREE.Vector3(base.x - 0.35, base.y + altura * 0.55, base.z - 0.15),
		new THREE.Vector3(base.x + 0.4, base.y + altura * 0.8, base.z - 0.1)
	]);
	const tramos = 8;
	const puntos = curva.getPoints(tramos);
	for (let i = 0; i < tramos; i++) {
		const a = puntos[i];
		const b = puntos[i + 1];
		const r0 = 0.5 - (i / tramos) * 0.3;
		const r1 = 0.5 - ((i + 1) / tramos) * 0.3;
		const largo = a.distanceTo(b);
		const cil = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, largo * 1.08, 10), corteza);
		cil.position.copy(a).add(b).multiplyScalar(0.5);
		cil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
		cil.castShadow = cil.receiveShadow = true;
		destino.add(cil);
	}
	const hojas = guardar(new THREE.MeshStandardMaterial({ color: '#4F9A5C', roughness: 0.9 }));
	const hojasClaras = guardar(new THREE.MeshStandardMaterial({ color: '#68B06A', roughness: 0.9 }));
	const copa = puntos[tramos];
	const bolas: [number, number, number, number][] = [
		[0, 0.6, 0, 2.1],
		[1.5, 0.2, 0.4, 1.5],
		[-1.5, 0.3, -0.2, 1.6],
		[0.4, 0.4, 1.5, 1.5],
		[-0.3, 0.5, -1.5, 1.5],
		[0.6, 1.5, -0.3, 1.4],
		[-0.9, 1.2, 0.8, 1.2]
	];
	for (const [i, [x, y, z, r]] of bolas.entries()) {
		const bola = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), i % 2 ? hojasClaras : hojas);
		bola.position.set(copa.x + x, copa.y + y, copa.z + z);
		bola.scale.y = 0.78;
		bola.castShadow = bola.receiveShadow = true;
		destino.add(bola);
	}
}

/** Cascada decorativa: una lámina de agua que corre, sin simular fluidos. */
function agregarCascada(destino: THREE.Group, decorado: DecoradoClasico, guardar: Guardar): THREE.Texture {
	const { x, z0, z1, arriba, abajo } = decorado.cascada;
	const textura = guardar(texturaPixel('caida'));
	textura.repeat.set((z1 - z0) / METROS, (arriba - abajo) / METROS);
	const agua = guardar(
		new THREE.MeshStandardMaterial({
			map: textura,
			transparent: true,
			opacity: 0.88,
			roughness: 0.2,
			emissive: new THREE.Color('#1B6E72'),
			emissiveIntensity: 0.6,
			side: THREE.DoubleSide,
			depthWrite: false
		})
	);
	const ancho = z1 - z0;
	const lamina = new THREE.Mesh(new THREE.PlaneGeometry(ancho, arriba - abajo), agua);
	lamina.rotation.y = Math.PI / 2;
	lamina.position.set(x + 0.08, (arriba + abajo) / 2, (z0 + z1) / 2);
	destino.add(lamina);
	const espuma = new THREE.Mesh(
		new THREE.SphereGeometry(1.6, 16, 10),
		guardar(new THREE.MeshStandardMaterial({ color: '#F4ECFB', transparent: true, opacity: 0.55, roughness: 1 }))
	);
	espuma.scale.set(1.2, 0.6, 1.4);
	espuma.position.set(x + 0.4, abajo + 0.5, (z0 + z1) / 2);
	destino.add(espuma);
	return textura;
}

/** Islas lejanas flotando: decorado sin colisión que la niebla funde. */
function agregarIslasLejanas(destino: THREE.Group, centro: THREE.Vector3, guardar: Guardar) {
	const roca = guardar(new THREE.MeshStandardMaterial({ color: '#8C7FA6', roughness: 1 }));
	const pasto = guardar(new THREE.MeshStandardMaterial({ color: '#559C71', roughness: 1 }));
	const lejanas: [number, number, number, number][] = [
		[-60, 6, -52, 4],
		[64, 10, -42, 5],
		[46, -2, 58, 3.5],
		[-44, 2, 48, 3]
	];
	for (const [x, y, z, r] of lejanas) {
		const base = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.6, 7), roca);
		base.rotation.x = Math.PI;
		base.position.set(centro.x + x, y - r * 0.8, centro.z + z);
		const tapa = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.95, 0.6, 7), pasto);
		tapa.position.set(centro.x + x, y + 0.3, centro.z + z);
		destino.add(base, tapa);
	}
}
