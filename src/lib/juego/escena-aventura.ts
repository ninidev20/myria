// Lo que la aventura suma a la escena del mundo (docs/specs/mundo-principal.md): el puente, el río,
// el puesto del comerciante, los cristales, el cartel del solar, la placa, el libro y la pelea con
// el guardián. Solo dibuja: lo que pasa lo decide `MundoAventura` del núcleo.
//
// Todo está hecho en código y listo desde el primer cuadro. Lo único que baja, después y sin
// bloquear, es el modelo del guardián (y solo si todavía está): mientras tanto se ve de bloques.
import * as THREE from 'three';
import {
	avisoDelGolpe,
	BARRANCO,
	BARRIDO,
	CAMPANA,
	CLARO,
	LUGARES,
	PELEA,
	PUENTE,
	puenteAbierto,
	QUIEBRASALA,
	TAJO,
	type Cercano,
	type EstadoAventura,
	type MapaAventura,
	type MundoAventura,
	type SucesoPelea,
	type Vec3
} from '@myria/nucleo';
import { archivo } from '../rutas';
import { crearAvatar } from './avatar';
import { ARTE_CASTILLO, poseGuardian } from './castillo-arte';
import { crearEfectos, TONOS } from './efectos-castillo';
import type { Montaje } from './escena';
import { pintar, POR_METRO, type NombreTextura } from './pixeles';
import { METROS, pasoDePixel, tenir, texturaPixel } from './texturas';
import { materialTriplanar } from './triplanar';
import { anillo, animado, animarEn, bajarGlb, bloqueGuardian, franja, liberar, texturaMancha, type Animado } from './figuras-castillo';
import { huesosGuardian, poseBarrido, reposar, type HuesosGuardian } from './guardian-barrido';

export type EscenaAventura = Montaje & {
	/** Vuelve a leer el estado: cristales, carteles, puente, placa. */
	refrescar(e: EstadoAventura, ahora: number): void;
	/** Lo que pasó en el último paso de la pelea. */
	sucesos(lista: readonly SucesoPelea[]): void;
	/** Adónde conviene ir (una luz sobre el lugar), o null. */
	guiar(a: Vec3 | null): void;
	/** Lo que se puede usar ahora, para resaltarlo. */
	enfocar(c: Cercano | null): void;
	/** Las tablas que faltaban caen en su sitio, una por una. */
	repararPuente(): void;
	/** Lleva la espada en la mano (cerca del guardián). */
	armar(si: boolean): void;
};

type Datos = {
	mundo: MundoAventura;
	mapa: MapaAventura;
	yo: string;
	reducido: boolean;
	/** Dónde está y hacia dónde mira quien juega aquí. */
	jugador: () => { pos: Vec3; giro: number };
	placa: (e: EstadoAventura) => string[];
	cartel: (e: EstadoAventura) => string[];
};

const AVISO = { prepara: '#f2b84b', golpe: '#ff6b5a' } as const;
const sat = (x: number) => Math.min(1, Math.max(0, x));
const suave = (x: number) => ((x = sat(x)), x * x * (3 - 2 * x));

/** Junta cajas por material: un puente de cien tablas son cuatro dibujos, no cien. */
function crearCajas(forma: THREE.BufferGeometry) {
	const lotes = new Map<THREE.Material, THREE.Matrix4[]>();
	const o = new THREE.Object3D();
	return {
		poner(m: THREE.Material, medidas: [number, number, number], pos: [number, number, number], giro: [number, number, number] = [0, 0, 0]) {
			o.position.set(...pos);
			o.rotation.set(...giro);
			o.scale.set(...medidas);
			o.updateMatrix();
			lotes.set(m, [...(lotes.get(m) ?? []), o.matrix.clone()]);
		},
		cerrar(): THREE.Group {
			const g = new THREE.Group();
			for (const [m, matrices] of lotes) {
				const malla = new THREE.InstancedMesh(forma, m, matrices.length);
				matrices.forEach((x, i) => malla.setMatrixAt(i, x));
				malla.castShadow = malla.receiveShadow = true;
				malla.computeBoundingSphere();
				g.add(malla);
			}
			return g;
		}
	};
}

export function crearEscenaAventura(padre: THREE.Scene, camara: THREE.PerspectiveCamera, d: Datos): EscenaAventura {
	const { reducido, mapa } = d;
	const desechables: { dispose(): void }[] = [];
	const g = <T extends { dispose(): void }>(x: T) => (desechables.push(x), x);
	const todo = new THREE.Group();
	todo.name = 'aventura';
	padre.add(todo);

	const mate = (color: string, mas: THREE.MeshStandardMaterialParameters = {}) => g(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...mas }));
	// Las cajas llevan el mismo pixel art que los bloques, pegado a la pieza y teñido con su color.
	const texturas = new Map<NombreTextura, THREE.Texture>();
	const textura = (n: NombreTextura) => texturas.get(n) ?? (texturas.set(n, g(texturaPixel(n, 2))), texturas.get(n)!);
	const deCaja = (n: NombreTextura, color: string, canto = 1, brillo?: { color: string; fuerza: number }) =>
		g(materialTriplanar({ mapa: textura(n), color: tenir(new THREE.Color(color), n), pieza: true, canto, brillo }).material);
	const madera = deCaja('madera', '#8a5a36');
	const tabla = deCaja('madera', '#b98350');
	const tablaClara = deCaja('madera', '#c9955f');
	const cajon = deCaja('tablas', '#8a5a36');
	const cajonClaro = deCaja('tablas', '#b98350');
	const hierro = deCaja('talla', '#4c4b58');
	const piedra = deCaja('talla', '#dccba9', 0.8);
	const dorado = deCaja('cristal', '#f0b03f', 0.6, { color: '#8a5208', fuerza: 0.6 });
	const luz = deCaja('talla', '#ffd98a', 1, { color: '#ffb84d', fuerza: 1.5 });
	const lona = deCaja('tela', '#efb637', 0);
	const lonaClara = deCaja('tela', '#f8e8bf', 0);
	const papel = mate('#fbf3dd');
	const cuero = deCaja('tela', '#7a3f3a', 0.5);

	const cubo = g(new THREE.BoxGeometry(1, 1, 1));
	const fijo = crearCajas(cubo);

	// --- El puente -------------------------------------------------------------------------------
	const { x0, x1, roto0, roto1, medio } = PUENTE;
	/** Las tablas asoman tres centímetros: al ras, pelearían con el suelo de las orillas. */
	const ALTO_TABLA = -0.03;
	const PASO = 0.5;
	type Cajas = ReturnType<typeof crearCajas>;
	const tablas = (c: Cajas, a: number, b: number) => {
		for (let x = a + PASO / 2, i = 0; x < b; x += PASO, i++) c.poner(i % 3 ? tabla : tablaClara, [PASO - 0.04, 0.12, medio * 2 + 0.1], [x, ALTO_TABLA, 0]);
	};
	const barandas = (c: Cajas, a: number, b: number) => {
		for (const s of [-1, 1]) {
			const z = s * (medio + 0.1);
			c.poner(madera, [b - a, 0.14, 0.16], [(a + b) / 2, 1.02, z]);
			c.poner(madera, [b - a, 0.1, 0.1], [(a + b) / 2, 0.55, z]);
			c.poner(madera, [b - a, 0.3, 0.24], [(a + b) / 2, -0.26, s * (medio - 0.15)]);
			const n = Math.max(1, Math.round((b - a) / 1.75));
			for (let i = 0; i <= n; i++) c.poner(madera, [0.2, 1.25, 0.2], [a + ((b - a) * i) / n, 0.5, z]);
		}
	};
	for (const [a, b, hacia] of [
		[x0, roto0, 1],
		[roto1, x1, -1]
	] as const) {
		tablas(fijo, a, b);
		barandas(fijo, a, b);
		// Estribo de piedra pegado al acantilado y puntales que cargan el tramo.
		const pie = hacia > 0 ? 9.45 : 19.55;
		fijo.poner(piedra, [0.9, 3.4, 3.7], [pie, -2.1, 0]);
		fijo.poner(piedra, [1.15, 0.5, 4], [pie, -0.68, 0]);
		for (const s of [-1, 1]) {
			fijo.poner(madera, [2.3, 0.2, 0.2], [pie + hacia * 1.15, -1.25, s * 1.2], [0, 0, hacia * 0.8]);
			fijo.poner(hierro, [0.3, 0.3, 0.3], [pie + hacia * 0.45, -2, s * 1.2]);
			// Farol: pilar de piedra, rombo dorado, palo y luz.
			const x = hacia > 0 ? x0 + 0.2 : x1 - 0.2;
			const z = s * 2.05;
			fijo.poner(piedra, [0.8, 1.3, 0.8], [x, 0.65, z]);
			fijo.poner(piedra, [0.95, 0.2, 0.95], [x, 1.4, z]);
			for (const cara of [-1, 1]) fijo.poner(dorado, [0.03, 0.3, 0.3], [x + cara * 0.405, 0.8, z], [Math.PI / 4, 0, 0]);
			fijo.poner(madera, [0.14, 1.5, 0.14], [x, 2.2, z]);
			fijo.poner(madera, [0.6, 0.12, 0.12], [x + hacia * 0.22, 2.9, z]);
			fijo.poner(luz, [0.22, 0.3, 0.22], [x + hacia * 0.44, 2.58, z]);
			fijo.poner(hierro, [0.32, 0.07, 0.32], [x + hacia * 0.44, 2.77, z]);
		}
	}

	// Tablas partidas en las dos puntas.
	const partido = crearCajas(cubo);
	for (const [x, hacia] of [
		[roto0, 1],
		[roto1, -1]
	] as const)
		for (let i = 0; i < 7; i++) {
			const largo = 0.5 + ((i * 37) % 10) / 9;
			partido.poner(i % 2 ? tabla : tablaClara, [largo, 0.1, 0.36], [x + (hacia * largo) / 2 - hacia * 0.1, -0.1 - ((i * 13) % 5) * 0.03, -1.3 + i * 0.43], [
				((i % 3) - 1) * 0.12,
				((i % 5) - 2) * 0.09,
				-hacia * (0.08 + ((i * 7) % 4) * 0.07)
			]);
		}
	const roto = partido.cerrar();
	todo.add(roto);

	// El tramo del medio: barandas de una vez y tablas que caen una por una al repararlo.
	const cajasMedio = crearCajas(cubo);
	barandas(cajasMedio, roto0, roto1);
	const centro = (x0 + x1) / 2;
	for (const s of [-1, 1]) {
		cajasMedio.poner(dorado, [0.62, 0.62, 0.14], [centro, -0.15, s * (medio + 0.12)], [0, 0, Math.PI / 4]);
		cajasMedio.poner(madera, [0.36, 0.36, 0.18], [centro, -0.15, s * (medio + 0.12)], [0, 0, Math.PI / 4]);
	}
	const entero = cajasMedio.cerrar();
	const nTablas = Math.round((roto1 - roto0) / PASO);
	const tablasNuevas = new THREE.InstancedMesh(cubo, tablaClara, nTablas);
	tablasNuevas.castShadow = tablasNuevas.receiveShadow = true;
	tablasNuevas.frustumCulled = false;
	const m4 = new THREE.Matrix4();
	const q4 = new THREE.Quaternion();
	/** De 0 (nada) a 1 (puesto). De las puntas hacia el centro. */
	function ponerTablas(k: number) {
		for (let i = 0; i < nTablas; i++) {
			const orden = Math.min(i, nTablas - 1 - i) / (nTablas / 2);
			const f = suave((k * 1.35 - orden) / 0.35);
			const p = new THREE.Vector3(roto0 + PASO * (i + 0.5), ALTO_TABLA + (1 - f) * 3, 0);
			q4.setFromEuler(new THREE.Euler((1 - f) * 0.7, (1 - f) * 0.5, 0));
			const e = f <= 0 ? 0 : 1;
			tablasNuevas.setMatrixAt(i, m4.compose(p, q4, new THREE.Vector3((PASO - 0.04) * e, 0.12 * e, (medio * 2 + 0.1) * e)));
		}
		tablasNuevas.instanceMatrix.needsUpdate = true;
	}
	ponerTablas(1);
	entero.add(tablasNuevas);
	todo.add(entero);
	let reparando = -1;

	// --- El río: sale de una cascada al norte y se va al vacío por el sur. ------------------------
	const largoRio = BARRANCO.z1 - BARRANCO.z0 - 2;
	/** Lámina de agua con el dibujo a 32 píxeles por metro. */
	const lamina = (ancho: number, alto: number) => {
		const p = g(new THREE.PlaneGeometry(ancho, alto));
		const uv = p.getAttribute('uv');
		for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * ancho) / METROS, (uv.getY(i) * alto) / METROS);
		return p;
	};
	const corriente = g(texturaPixel('agua', 2));
	const agua = g(new THREE.MeshLambertMaterial({ map: corriente, emissive: '#1b6e72', emissiveIntensity: 0.3 }));
	const rio = new THREE.Mesh(lamina(18, largoRio), agua);
	rio.rotation.x = -Math.PI / 2;
	rio.position.set(14.5, BARRANCO.agua, (BARRANCO.z0 + 2 + BARRANCO.z1) / 2);
	todo.add(rio);
	const chorro = g(texturaPixel('caida', 2));
	const caida = g(new THREE.MeshLambertMaterial({ map: chorro, emissive: '#1b6e72', emissiveIntensity: 0.35, side: THREE.DoubleSide }));
	const cascada = (alto: number, z: number, arriba: number) => {
		const c = new THREE.Mesh(lamina(14, alto), caida);
		c.position.set(14.5, arriba - alto / 2, z);
		todo.add(c);
	};
	cascada(BARRANCO.muro - BARRANCO.agua, BARRANCO.z0 + 2.05, BARRANCO.muro);
	cascada(14, BARRANCO.z1 + 0.05, BARRANCO.agua);
	const pena = g(new THREE.IcosahedronGeometry(1, 1));
	const gris = g(materialTriplanar({ mapa: textura('talla'), color: tenir(new THREE.Color('#7d7894'), 'talla'), plano: true }).material);
	for (const [x, z, r] of [
		[12.4, -9, 1.3],
		[16.8, -3.5, 0.9],
		[11.6, 5, 1],
		[17, 10, 1.5],
		[13.2, 15, 0.8],
		[15.6, -17, 1.2]
	]) {
		const p = new THREE.Mesh(pena, gris);
		p.position.set(x, BARRANCO.agua, z);
		p.scale.set(r, r * 0.8, r * 0.9);
		p.rotation.y = x * 3;
		todo.add(p);
	}

	// --- El puesto del comerciante ---------------------------------------------------------------
	{
		const cx = -11;
		const cz = -5.8;
		fijo.poner(cajon, [3.2, 0.9, 0.9], [cx, 0.45, cz]);
		fijo.poner(tablaClara, [3.5, 0.1, 1.1], [cx, 0.95, cz]);
		for (const sx of [-1.6, 1.6]) for (const sz of [0.45, -1.9]) fijo.poner(madera, [0.14, sz > 0 ? 2.5 : 2.9, 0.14], [cx + sx, sz > 0 ? 1.25 : 1.45, cz + sz]);
		// Toldo a franjas, inclinado hacia la plaza, con su caída al frente.
		for (let i = 0; i < 8; i++) {
			const x = cx - 1.75 + 0.25 + i * 0.5;
			const m = i % 2 ? lonaClara : lona;
			fijo.poner(m, [0.5, 0.05, 2.75], [x, 2.72, cz - 0.6], [0.15, 0, 0]);
			fijo.poner(m, [0.5, 0.32, 0.05], [x, 2.36, cz + 0.77]);
		}
		// Mercancía: cajas con frutas, cristales y un jarro.
		fijo.poner(cajon, [0.7, 0.28, 0.5], [cx - 1.1, 1.14, cz]);
		fijo.poner(cajon, [0.7, 0.28, 0.5], [cx + 1.1, 1.14, cz]);
		for (let i = 0; i < 5; i++) {
			fijo.poner(dorado, [0.16, 0.16, 0.16], [cx - 1.35 + i * 0.13, 1.32, cz + ((i % 2) - 0.5) * 0.2], [0.4, i, 0.3]);
			fijo.poner(cuero, [0.15, 0.15, 0.15], [cx + 0.85 + i * 0.13, 1.32, cz + ((i % 2) - 0.5) * 0.2], [0.2, i, 0.5]);
		}
		fijo.poner(piedra, [0.26, 0.4, 0.26], [cx + 0.1, 1.2, cz - 0.1], [0, 0.5, 0]);
		// Barriles y una caja a los lados.
		fijo.poner(cajon, [0.7, 0.8, 0.7], [cx + 2.4, 0.4, cz + 0.1], [0, 0.3, 0]);
		fijo.poner(cajonClaro, [0.6, 0.6, 0.6], [cx - 2.4, 0.3, cz + 0.2], [0, -0.25, 0]);
	}
	const comerciante = crearAvatar({ color: '#c8772e', url: archivo });
	comerciante.colocar({ x: -11, y: 0, z: -6.95 }, Math.PI, false);
	todo.add(comerciante.objeto);
	let saludo = 0;

	// --- Carteles con texto ----------------------------------------------------------------------
	const cartel = letrero(1.9, 1.15, '#f3e3bd', '#3a2a1c', 'madera');
	{
		const { x, z } = LUGARES.cartel;
		for (const s of [-0.75, 0.75]) fijo.poner(madera, [0.12, 1.75, 0.12], [x, 0.87, z + s]);
		fijo.poner(madera, [0.08, 1.25, 2], [x, 1.25, z]);
		// Mira al este, hacia el camino por donde se llega.
		cartel.malla.position.set(x + 0.06, 1.25, z);
		cartel.malla.rotation.y = Math.PI / 2;
	}
	const placa = letrero(1.5, 0.95, '#cdbb97', '#3b2d22', 'talla');
	const historia = new THREE.Group();
	{
		const c = crearCajas(cubo);
		const p = LUGARES.placa;
		c.poner(piedra, [0.5, 1.5, 1.8], [p.x, 0.75, p.z]);
		c.poner(piedra, [0.62, 0.18, 1.95], [p.x, 1.55, p.z]);
		c.poner(dorado, [0.06, 0.24, 0.24], [p.x - 0.26, 1.62, p.z], [Math.PI / 4, 0, 0]);
		placa.malla.position.set(p.x - 0.262, 0.86, p.z);
		placa.malla.rotation.y = -Math.PI / 2;
		// El libro, abierto sobre un atril.
		const l = LUGARES.libro;
		c.poner(madera, [0.24, 1, 0.24], [l.x, 0.5, l.z]);
		c.poner(madera, [0.7, 0.08, 1], [l.x, 1.06, l.z], [0, 0, 0.35]);
		c.poner(cuero, [0.52, 0.05, 0.84], [l.x - 0.02, 1.13, l.z], [0, 0, 0.35]);
		for (const s of [-1, 1]) c.poner(papel, [0.46, 0.07, 0.36], [l.x - 0.03, 1.17, l.z + s * 0.19], [s * 0.1, 0, 0.35]);
		historia.add(c.cerrar(), placa.malla);
	}
	todo.add(historia, cartel.malla);
	todo.add(fijo.cerrar());

	// --- Cristales -------------------------------------------------------------------------------
	const cristalGeo = g(geometriaCristal());
	const cristal = (fuerza: number) =>
		g(materialTriplanar({ mapa: textura('cristal'), color: tenir(new THREE.Color('#c3a0ff'), 'cristal'), brillo: { color: '#7d4df0', fuerza }, plano: true }).material);
	const cristalMat = cristal(0.95);
	const cristalVivo = cristal(1.9);
	const haloMat = g(new THREE.MeshBasicMaterial({ color: '#c9a8ff', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
	const haloGeo = g(new THREE.RingGeometry(0.55, 0.72, 28));
	type Cristal = { grupo: THREE.Group; malla: THREE.Mesh; halo: THREE.Mesh; listo: boolean; k: number };
	const cristales = new Map<string, Cristal>(
		mapa.recursos.map(({ id, pos }, i) => {
			const grupo = new THREE.Group();
			const malla = new THREE.Mesh(cristalGeo, cristalMat);
			malla.rotation.y = i * 1.7;
			malla.castShadow = true;
			const halo = new THREE.Mesh(haloGeo, haloMat);
			halo.rotation.x = -Math.PI / 2;
			halo.position.y = 0.06;
			grupo.add(malla, halo);
			grupo.position.set(pos.x, pos.y, pos.z);
			todo.add(grupo);
			return [id, { grupo, malla, halo, listo: true, k: 1 }] as const;
		})
	);

	// --- La luz que guía -------------------------------------------------------------------------
	const guia = new THREE.Group();
	const rombo = new THREE.Mesh(g(new THREE.OctahedronGeometry(0.32)), dorado);
	rombo.scale.y = 1.35;
	const haz = new THREE.Mesh(
		g(new THREE.CylinderGeometry(0.28, 0.28, 16, 16, 1, true)),
		g(new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }))
	);
	haz.position.y = 8;
	guia.add(rombo, haz);
	guia.visible = false;
	todo.add(guia);

	// --- El guardián -----------------------------------------------------------------------------
	const mancha = g(texturaMancha());
	const guardian = new THREE.Group();
	const cuerpo = new THREE.Group();
	let modelo: THREE.Object3D = bloqueGuardian();
	modelo.rotation.y = Math.PI;
	let conArte = false;
	let anim: Animado | null = null;
	let huesos: HuesosGuardian | undefined;
	cuerpo.add(modelo);
	const sombra = new THREE.Mesh(g(new THREE.PlaneGeometry(2.6, 2.6)), g(new THREE.MeshBasicMaterial({ map: mancha, transparent: true, depthWrite: false })));
	sombra.rotation.x = -Math.PI / 2;
	sombra.position.y = 0.02;
	guardian.add(cuerpo, sombra);
	guardian.visible = !!d.mundo.pelea;
	todo.add(guardian);
	const corte = new AbortController();
	let brillos: { m: THREE.MeshStandardMaterial; color: THREE.Color; fuerza: number }[] = [];
	const juntarBrillos = () => {
		brillos = [];
		modelo.traverse((o) => {
			if (!(o instanceof THREE.Mesh)) return;
			o.castShadow = true;
			for (const m of [o.material].flat() as THREE.MeshStandardMaterial[])
				if (m.emissive && !brillos.some((b) => b.m === m)) brillos.push({ m, color: m.emissive.clone(), fuerza: m.emissiveIntensity });
		});
	};
	juntarBrillos();
	let espera: ReturnType<typeof setTimeout> | undefined;
	if (d.mundo.pelea)
		// Después de lo del mundo: al empezar se está en la plaza, no en el claro.
		espera = setTimeout(async () => {
			try {
				const gltf = await bajarGlb(ARTE_CASTILLO.guardian, corte.signal);
				if (corte.signal.aborted) return liberar(gltf.scene);
				cuerpo.remove(modelo);
				liberar(modelo);
				const vuelta = new THREE.Group();
				gltf.scene.rotation.y = Math.PI;
				vuelta.add(gltf.scene);
				vuelta.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.frustumCulled = false) : undefined));
				modelo = vuelta;
				conArte = true;
				cuerpo.add(modelo);
				anim = animado(vuelta, gltf.animations);
				huesos = huesosGuardian(gltf.scene);
				juntarBrillos();
			} catch (e) {
				if ((e as Error).name !== 'AbortError') console.warn('Myria: el guardián se queda de bloques', e);
			}
		}, 1200);

	// Avisos en el piso del claro.
	const avisos = new THREE.Group();
	todo.add(avisos);
	const basico = (m: THREE.Mesh) => m.material as THREE.MeshBasicMaterial;
	const borde = anillo(0.94, 1, AVISO.prepara);
	const relleno = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: AVISO.prepara, transparent: true, depthWrite: false }));
	relleno.rotation.x = -Math.PI / 2;
	const cierran = [0, 1].map(() => anillo(0.95, 1, TONOS.brasa));
	const linea = franja(TONOS.rosa);
	const eje = franja(AVISO.golpe);
	borde.position.y = 0.05;
	relleno.position.y = 0.04;
	linea.position.y = 0.045;
	eje.position.y = 0.055;
	avisos.add(borde, relleno, ...cierran, linea, eje);
	const fx = crearEfectos(padre, reducido);

	// --- La espada -------------------------------------------------------------------------------
	const cajasEspada = crearCajas(cubo);
	const acero = mate('#e3ebf3', { roughness: 0.25, metalness: 0.5, emissive: '#5b6f86', emissiveIntensity: 0.25 });
	cajasEspada.poner(acero, [0.07, 0.78, 0.02], [0, 0.56, 0]);
	cajasEspada.poner(acero, [0.05, 0.05, 0.02], [0, 0.95, 0], [0, 0, Math.PI / 4]);
	cajasEspada.poner(dorado, [0.26, 0.05, 0.07], [0, 0.15, 0]);
	cajasEspada.poner(cuero, [0.05, 0.22, 0.05], [0, 0.03, 0]);
	const espada = cajasEspada.cerrar();
	espada.traverse((o) => (o.frustumCulled = false));
	const mano = new THREE.Group();
	mano.add(espada);
	mano.visible = false;
	let armado = false;
	const arco = anillo(TAJO.alcance - 0.45, TAJO.alcance + 0.1, '#fff4dc', TAJO.angulo, Math.PI / 2 - TAJO.angulo / 2);
	todo.add(arco);
	arco.visible = false;

	// La pieza: sale del guardián, sube y se va contigo.
	const pieza = new THREE.Mesh(g(new THREE.OctahedronGeometry(0.36)), dorado);
	pieza.visible = false;
	todo.add(pieza);
	let volando = -1;

	let foco: Cercano | null = null;
	let tiempo = 0;
	let abierto: boolean | null = null;
	let textos = '';
	let inclinado = 1;

	/** Un cartel plano con texto que se puede reescribir. */
	/** Cartel de 32 píxeles por metro, como los bloques; la letra va fina encima, para leerse. */
	function letrero(ancho: number, alto: number, fondo: string, tinta: string, dibujo: NombreTextura) {
		const veta = pintar(dibujo);
		const lienzo = document.createElement('canvas');
		lienzo.width = 512;
		lienzo.height = Math.round((512 * alto) / ancho);
		const t = g(new THREE.CanvasTexture(lienzo));
		t.colorSpace = THREE.SRGBColorSpace;
		t.anisotropy = 4;
		const malla = new THREE.Mesh(g(new THREE.PlaneGeometry(ancho, alto)), g(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })));
		return {
			malla,
			escribir(lineas: string[]) {
				const c = lienzo.getContext('2d')!;
				const [w, h] = [Math.round(ancho * POR_METRO), Math.round(alto * POR_METRO)];
				const [px, py] = [lienzo.width / w, lienzo.height / h];
				const base = new THREE.Color(fondo).getHex();
				for (let y = 0; y < h; y++)
					for (let x = 0; x < w; x++) {
						const i = (y * veta.w + x) * 4;
						const orilla = Math.min(x, y, w - 1 - x, h - 1 - y);
						// Marco de dos píxeles con esquinas mordidas, y dentro el dibujo muy suave.
						const marco = orilla === 2 || (orilla === 3 && (x < 5 || x > w - 6) && (y < 5 || y > h - 6));
						const luz = marco ? 0.45 : orilla === 0 ? 0.72 : 1 - (1 - veta.d[i] / 255) * 0.45;
						c.fillStyle = `rgb(${[16, 8, 0].map((q) => Math.round(((base >> q) & 255) * luz)).join()})`;
						c.fillRect(Math.floor(x * px), Math.floor(y * py), Math.ceil(px), Math.ceil(py));
					}
				c.fillStyle = tinta;
				c.textAlign = 'center';
				c.textBaseline = 'middle';
				const paso = (lienzo.height - 60) / lineas.length;
				lineas.forEach((texto, i) => {
					let tam = Math.min(i === 0 ? 62 : 50, paso * 0.72);
					const letra = () => (c.font = `${i === 0 ? 800 : 600} ${tam}px system-ui, sans-serif`);
					letra();
					while (tam > 18 && c.measureText(texto).width > lienzo.width - 64) (tam -= 2), letra();
					c.fillText(texto, lienzo.width / 2, 30 + paso * (i + 0.5));
				});
				t.needsUpdate = true;
			}
		};
	}

	function mostrarPuente(si: boolean) {
		roto.visible = !si || reparando >= 0;
		entero.visible = si;
		historia.visible = si;
	}

	return {
		refrescar(e, ahora) {
			for (const [id, c] of cristales) c.listo = !(id in e.agotados) || e.agotados[id] <= ahora;
			if (abierto !== puenteAbierto(e)) mostrarPuente((abierto = puenteAbierto(e)));
			const lineas = [d.cartel(e), d.placa(e)];
			if (JSON.stringify(lineas) !== textos) {
				textos = JSON.stringify(lineas);
				cartel.escribir(lineas[0]);
				if (lineas[1].length) placa.escribir(lineas[1]);
			}
		},
		repararPuente() {
			if (reducido) return;
			reparando = 0;
			ponerTablas(0);
			fx.onda(centro, 0, '#ffd27a', 7, 1.6);
		},
		guiar(a) {
			guia.visible = !!a;
			if (a) guia.position.set(a.x, a.y, a.z);
		},
		enfocar(c) {
			foco = c;
		},
		armar(si) {
			armado = si;
		},
		opciones({ sencillo }) {
			haz.visible = !sencillo || !reducido;
		},
		sucesos(lista) {
			const gu = d.mundo.pelea?.guardian;
			for (const s of lista) {
				if (s.t === 'impacto') {
					if (s.ataque === 'quiebrasala') {
						fx.grietas(s.x, s.z);
						fx.estallido(s.x, 0.25, s.z, TONOS.piedra, 60, 5, 4.6, 0.14);
						fx.onda(s.x, s.z, TONOS.brasaClara, QUIEBRASALA.radio * 1.6, 0.6);
						fx.sacudir(0.12);
					} else if (s.ataque === 'campana' && gu) {
						fx.raya(gu.x, gu.z, gu.blanco.x, gu.blanco.z, 0.35, TONOS.rosa, CAMPANA.ancho * 1.6, 0.5);
						fx.sacudir(0.08);
					} else {
						fx.onda(s.x, s.z, '#f6efe0', BARRIDO.alcance, 0.4, 0.8);
						fx.estallido(s.x, 0.3, s.z, TONOS.piedra, 22, 3.6, 5, 0.1);
						fx.sacudir(0.06);
					}
				} else if (s.t === 'acierto' && gu) {
					fx.estallido(gu.x, 1.4, gu.z, s.abierto ? [TONOS.brasaClara, '#fff1d6', TONOS.nucleo] : ['#f6efe0', '#c9c2d6'], s.abierto ? 18 : 9, 3.2, 6, 0.08);
				} else if (s.t === 'esquivo') {
					const { pos } = d.jugador();
					fx.onda(pos.x, pos.z, TONOS.menta, 1.4, 0.35);
				} else if (s.t === 'te-pegan') fx.sacudir(0.1);
				else if (s.t === 'despierta' && gu) fx.onda(gu.x, gu.z, TONOS.sello, CLARO.radio, 0.9);
				else if (s.t === 'vencido' && gu) {
					fx.estallido(gu.x, 1.5, gu.z, TONOS.vitral, 110, 5.5, 3.6, 0.1);
					fx.onda(gu.x, gu.z, '#ffd27a', 7, 1.2);
					volando = 0;
				}
			}
		},
		animar(t, dt, vista) {
			tiempo = t;
			const { pos, giro } = d.jugador();
			corriente.offset.y = pasoDePixel(t * 0.8);
			chorro.offset.y = pasoDePixel(t * 3);

			// Cristales: laten, y se encogen o vuelven a crecer.
			for (const [id, c] of cristales) {
				c.k += ((c.listo ? 1 : 0) - c.k) * Math.min(1, dt * (reducido ? 60 : 6));
				c.grupo.visible = c.k > 0.02;
				if (!c.grupo.visible) continue;
				const vivo = foco?.t === 'recurso' && foco.id === id;
				c.malla.material = vivo ? cristalVivo : cristalMat;
				c.malla.scale.setScalar(c.k * (vivo ? 1.15 : 1));
				c.halo.scale.setScalar(c.k * (reducido ? 1 : 1 + 0.08 * Math.sin(t * 2.4)));
			}

			if (guia.visible) {
				rombo.position.y = 2.7 + (reducido ? 0 : Math.sin(t * 2.2) * 0.16);
				rombo.rotation.y = reducido ? 0 : t * 1.3;
				// De cerca estorba: se apaga.
				const lejos = Math.hypot(guia.position.x - pos.x, guia.position.z - pos.z);
				// De cerca se achica: si no, tapa lo que está señalando.
				const talla = 0.45 + 0.55 * sat((lejos - 2) / 8);
				rombo.scale.set(talla, talla * 1.35, talla);
				(haz.material as THREE.MeshBasicMaterial).opacity = 0.24 * sat((lejos - 2.5) / 5);
			}

			comerciante.animar(dt, { velocidad: 0, enAire: false });
			const cerca = Math.hypot(pos.x + 11, pos.z + 5) < 4.5;
			if (cerca && t > saludo) {
				comerciante.saludar();
				saludo = t + 14;
			}

			if (reparando >= 0) {
				reparando += dt / 2.6;
				ponerTablas(Math.min(1, reparando));
				if (reparando >= 1) {
					reparando = -1;
					mostrarPuente(true);
				}
			}

			dibujarGuardian(dt);

			// La pieza que suelta: sube, brilla y vuela a quien juega aquí.
			if (volando >= 0) {
				volando += dt;
				pieza.visible = volando > 0.9;
				const k = suave((volando - 2.4) / 0.9);
				const { x, z } = CLARO.guardian;
				pieza.position.set(x + (pos.x - x) * k, 0.8 + suave((volando - 0.9) / 1) * 1.3 * (1 - k) + (pos.y + 0.9) * k, z + (pos.z - z) * k);
				pieza.rotation.y = t * 3;
				pieza.scale.setScalar(1 - 0.7 * k);
				if (volando > 3.4) (pieza.visible = false), (volando = -1);
			}

			// La espada: colgada de la cámara en primera persona, al costado en tercera.
			const l = d.mundo.pelea?.luchadores.get(d.yo);
			mano.visible = armado && l?.accion !== 'caido';
			if (mano.visible) {
				const primera = vista === 'primera';
				const donde = primera ? camara : todo;
				if (mano.parent !== donde) donde.add(mano);
				const k = l?.accion === 'tajo' ? sat(l.en / TAJO.dura) : 0;
				const lado = l && l.cadena % 2 ? -1 : 1;
				const barre = Math.sin(k * Math.PI) * lado;
				if (primera) {
					mano.position.set(0.34 - barre * 0.42, -0.42 + Math.abs(barre) * 0.12, -0.72);
					mano.rotation.set(-0.35 - Math.abs(barre) * 0.9, 0.1, -0.25 + barre * 1.25);
				} else {
					const c = Math.cos(giro);
					const s = Math.sin(giro);
					const dx = 0.38 - barre * 0.5;
					const dz = -0.28 - Math.abs(barre) * 0.35;
					mano.position.set(pos.x + dx * c + dz * s, pos.y + 0.85, pos.z - dx * s + dz * c);
					mano.rotation.set(-0.5 - Math.abs(barre) * 0.8, giro, barre * 1.2, 'YXZ');
				}
				arco.visible = k > 0.2 && k < 0.95;
				arco.position.set(pos.x, pos.y + (primera ? 0.95 : 0.8), pos.z);
				arco.rotation.z = giro;
				basico(arco).opacity = 0.55 * (1 - k);
			} else arco.visible = false;

			return fx.paso(dt);
		},
		dispose() {
			clearTimeout(espera);
			corte.abort();
			padre.remove(todo);
			mano.removeFromParent();
			comerciante.dispose();
			liberar(avisos);
			liberar(arco);
			if (!conArte) liberar(modelo);
			else liberar(cuerpo);
			tablasNuevas.dispose();
			fx.dispose();
			for (const x of desechables) x.dispose();
		}
	};

	function dibujarGuardian(dt: number) {
		const p = d.mundo.pelea;
		for (const x of avisos.children) x.visible = false;
		if (!p) return;
		const gu = p.guardian;
		const cae = gu.estado === 'cae' ? suave((gu.en - 0.4) / 1.2) : 0;
		// Al caer se hunde y se va; ya no vuelve a este mundo.
		guardian.visible = !(gu.estado === 'cae' && gu.en > 3.2);
		if (!guardian.visible) return;
		guardian.position.set(gu.x, 0, gu.z);
		guardian.rotation.y = gu.giro;
		if (anim) {
			// Sus poses están medidas con los tiempos del Castillo; el aviso de aquí es más largo.
			const en = gu.estado === 'prepara' ? gu.en / PELEA.aviso : gu.en;
			const pose = poseGuardian({ estado: gu.estado, en, ataque: gu.ataque });
			if (huesos) reposar(huesos);
			animarEn(anim, pose.clip, pose.tiempo, dt);
			if (huesos) {
				if (pose.barrido !== null) poseBarrido(huesos, pose.barrido);
				else poseBarrido(huesos, 2.6, true);
			}
		}
		const golpe = p.t >= gu.golpeado ? Math.exp(-(p.t - gu.golpeado) * (reducido ? 14 : 9)) : 0;
		for (const b of brillos) {
			b.m.emissive.copy(b.color).lerp(DESTELLO, golpe * 0.8);
			b.m.emissiveIntensity = b.fuerza + (1.2 - b.fuerza) * golpe;
		}
		// Dormido se inclina sobre su espada; despierto se yergue.
		const dormido = gu.estado === 'dormido' ? 1 : 0;
		inclinado += (dormido - inclinado) * Math.min(1, dt * 3);
		cuerpo.rotation.x = 0.12 * golpe - 0.22 * inclinado + 1.35 * cae;
		cuerpo.position.y = -0.5 * cae - 1.6 * suave((cae - 0.9) * 10) * sat((gu.en - 2) / 1.2);

		if (gu.estado !== 'prepara' && gu.estado !== 'golpe') return;
		const pega = gu.estado === 'golpe';
		const f = pega ? 1 : sat(gu.en / avisoDelGolpe(gu.ataque));
		const late = reducido || pega ? 1 : 0.78 + 0.22 * Math.sin(tiempo * 13);
		if (gu.ataque === 'campana') {
			const dx = gu.blanco.x - gu.x;
			const dz = gu.blanco.z - gu.z;
			const fija = pega || gu.en >= CAMPANA.fija * PELEA.aviso;
			for (const [m, ancho] of [
				[linea, (CAMPANA.ancho + 0.3) * 2],
				[eje, 0.14]
			] as const) {
				m.position.x = gu.x;
				m.position.z = gu.z;
				m.rotation.y = Math.atan2(dx, dz);
				m.scale.set(ancho, 1, CAMPANA.largo);
			}
			linea.visible = true;
			eje.visible = fija;
			basico(linea).color.set(pega ? AVISO.golpe : TONOS.rosa);
			basico(linea).opacity = pega ? 0.6 : (fija ? 0.36 : 0.18) + 0.16 * f;
			basico(eje).opacity = 0.9 * late;
			return;
		}
		const barrido = gu.ataque === 'barrido';
		const radio = barrido ? BARRIDO.alcance : QUIEBRASALA.radio;
		const c = barrido ? gu : gu.blanco;
		const color = pega ? AVISO.golpe : barrido ? AVISO.prepara : TONOS.brasa;
		borde.visible = relleno.visible = true;
		for (const m of [borde, relleno]) {
			m.position.x = c.x;
			m.position.z = c.z;
			basico(m).color.set(color);
		}
		// El relleno crece hasta el borde: cuando llega, pega.
		borde.scale.setScalar(radio);
		relleno.scale.setScalar(Math.max(0.02, f) * radio);
		basico(borde).opacity = 0.95 * late;
		basico(relleno).opacity = pega ? 0.45 : 0.3;
		if (!barrido && !pega)
			cierran.forEach((a, i) => {
				a.visible = true;
				a.position.set(c.x, 0.05, c.z);
				a.scale.setScalar(radio * (1 + Math.max(0, (1 - f) * 2 - i * 0.6)));
				basico(a).opacity = 0.35 + 0.5 * f;
			});
	}
}


const DESTELLO = new THREE.Color('#fff1d6');

/** Tres puntas de cristal que salen del suelo, en una sola geometría. */
function geometriaCristal() {
	const vertices: number[] = [];
	const p = new THREE.Vector3();
	const e = new THREE.Euler();
	for (const [x, z, alto, ancho, ix, iz] of [
		[0, 0, 1.15, 0.26, 0, 0],
		[0.26, 0.12, 0.75, 0.19, 0.12, -0.42],
		[-0.22, 0.16, 0.62, 0.17, 0.3, 0.42],
		[0.02, -0.26, 0.55, 0.16, -0.5, 0.05]
	]) {
		const g = new THREE.OctahedronGeometry(1).toNonIndexed();
		const pos = g.getAttribute('position');
		e.set(ix, 0, iz);
		for (let i = 0; i < pos.count; i++) {
			p.fromBufferAttribute(pos, i);
			// La punta de arriba es larga y la de abajo queda bajo tierra.
			p.set(p.x * ancho, p.y > 0 ? p.y * alto * 0.55 + alto * 0.45 : p.y < 0 ? p.y * 0.2 : alto * 0.45, p.z * ancho);
			p.applyEuler(e);
			vertices.push(p.x + x, p.y, p.z + z);
		}
		g.dispose();
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
	g.computeVertexNormals();
	return g;
}
