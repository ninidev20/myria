// Avatar de cada jugador: el propio en tercera persona y, en las salas, el de los demás.
// Por defecto es el avatar modular v2 de Arais (figura-v2.ts), animado: respira quieto, camina al
// moverse y saluda. Mientras baja (o si no se puede bajar) se ve el avatar de bloques, que no
// descarga nada; un atuendo clásico del armario, si el jugador lo eligió, va por encima de los dos.
// Solo dibuja: la posición la decide la partida, y nada de esto viaja por la red.
import * as THREE from 'three';
import { JUGADOR, type Vec3 } from '@myria/nucleo';
import { materialesPropios, soltarModelo } from './vestuario';
import {
	ARCHIVO_FIGURA,
	archivosDeOpciones,
	bajarArchivoV2,
	crearFiguraV2,
	LISTA_RECAMBIOS,
	OPCIONES_ORIGINALES,
	RECAMBIOS,
	SLOTS_DE,
	tenirChaqueta,
	type FiguraV2,
	type Movimiento,
	type OpcionesV2,
	type Url
} from './figura-v2';

export type Avatar = {
	objeto: THREE.Group;
	/** Pies en `pos`, mirando hacia `giro` (como la cámara), más bajo si va agachado. */
	colocar(pos: Vec3, giro: number, agachado: boolean): void;
	opacidad(o: number): void;
	/**
	 * Pone un modelo de atuendo clásico en lugar del avatar v2 (null lo quita). Solo cambia lo que
	 * se dibuja: el tamaño del jugador y lo que viaja por la red siguen iguales.
	 */
	vestir(modelo: THREE.Object3D | null): void;
	/** Pelo y chaqueta del avatar v2 (los del armario; solo para el avatar propio). */
	recambios(o: OpcionesV2): void;
	/**
	 * Avanza la animación. Sin `movimiento`, se calcula con lo que se movió desde el cuadro
	 * anterior (los demás jugadores). La primera vez que se ve, empieza a bajar el avatar v2.
	 */
	animar(dt: number, movimiento?: Movimiento): void;
	/** Saluda una vez (solo el avatar v2; los bloques no tienen brazos). */
	saludar(): void;
	/** Qué se ve ahora, para pruebas y diagnóstico. */
	figura(): 'bloques' | 'v2' | 'atuendo';
	dispose(): void;
};

export const COLORES_AVATAR = ['#2E8C86', '#E07A5F', '#E8B23A', '#7B6CD9', '#4A9FD8', '#C85C9A'];

export type OpcionesAvatar = {
	/**
	 * Color del jugador. Sin color es el avatar propio: la figura con sus colores de la lámina y
	 * bloques en el primer color. Con color, la chaqueta del v2 se tiñe con él.
	 */
	color?: string;
	/** Convierte rutas de static/ en las del sitio (rutas.archivo). Sin ella no se baja el v2. */
	url?: Url;
};

/** Velocidad vertical (m/s) a partir de la cual se toma como salto o caída, sin dato del suelo. */
const VERTICAL_EN_AIRE = 2.5;

export function crearAvatar(opciones: OpcionesAvatar = {}): Avatar {
	const { color, url } = opciones;
	const grupo = new THREE.Group();
	const geometrias: THREE.BufferGeometry[] = [];
	const materiales: THREE.MeshLambertMaterial[] = [];
	const bloques = new THREE.Group();
	grupo.add(bloques);
	let puesto: { modelo: THREE.Object3D; materiales: THREE.Material[] } | null = null;
	let figura: FiguraV2 | null = null;
	let pedida = false;
	let cerrado = false;
	let recambiosQuerido: OpcionesV2 = { ...OPCIONES_ORIGINALES };
	let pedidoRecambio = 0;
	let opacidadActual = 1;
	const ponerOpacidad = (lista: THREE.Material[], o: number) => {
		const transparente = o < 0.999;
		for (const m of lista) {
			if (m.transparent !== transparente) {
				m.transparent = transparente;
				m.depthWrite = !transparente;
				m.needsUpdate = true;
			}
			m.opacity = o;
		}
	};
	const pieza = (ancho: number, alto: number, fondo: number, y: number, tinte: string, z = 0) => {
		const g = new THREE.BoxGeometry(ancho, alto, fondo);
		const m = new THREE.MeshLambertMaterial({ color: tinte });
		geometrias.push(g);
		materiales.push(m);
		const malla = new THREE.Mesh(g, m);
		malla.position.set(0, y, z);
		bloques.add(malla);
		return malla;
	};
	const alto = JUGADOR.alto;
	pieza(0.5, alto * 0.38, 0.3, alto * 0.19, '#1F3550');
	pieza(0.62, alto * 0.36, 0.36, alto * 0.56, color ?? COLORES_AVATAR[0]);
	pieza(0.46, 0.46, 0.46, alto * 0.74 + 0.23, '#F2D6B3');
	// Visera al frente (-z es adelante, igual que la cámara).
	pieza(0.4, 0.1, 0.05, alto * 0.74 + 0.28, '#1B2433', -0.25);

	const mostrar = () => {
		bloques.visible = !puesto && !figura;
		if (figura) figura.objeto.visible = !puesto;
	};

	const aplicarRecambios = () => {
		const f = figura;
		if (!f || !url) return;
		const este = ++pedidoRecambio;
		const querido = { ...recambiosQuerido };
		Promise.all(
			LISTA_RECAMBIOS.map((r) => {
				const op = RECAMBIOS[r].opciones[querido[r]] as { archivo?: string } | undefined;
				return op?.archivo ? bajarArchivoV2(url, op.archivo) : Promise.resolve(null);
			})
		)
			.then((gltfs) => {
				if (cerrado || este !== pedidoRecambio || f !== figura) return;
				LISTA_RECAMBIOS.forEach((r, i) => f.recambiar(SLOTS_DE[r], gltfs[i]));
				ponerOpacidad(f.materiales(), opacidadActual);
			})
			// Si un recambio no baja, queda la pieza original: mejor eso que un hueco.
			.catch(() => {});
	};

	const pedirFigura = () => {
		if (pedida || !url) return;
		pedida = true;
		bajarArchivoV2(url, ARCHIVO_FIGURA)
			.then((gltf) => {
				if (cerrado) return;
				const f = crearFiguraV2(gltf);
				if (color) tenirChaqueta(f, color);
				figura = f;
				grupo.add(f.objeto);
				ponerOpacidad(f.materiales(), opacidadActual);
				mostrar();
				if (archivosDeOpciones(recambiosQuerido).length) aplicarRecambios();
			})
			// Sin conexión o sin WebGL para el v2: se queda con los bloques, que ya se ven.
			.catch(() => {});
	};

	let antes: Vec3 | null = null;
	let ahora: Vec3 | null = null;
	let velocidad = 0;

	return {
		objeto: grupo,
		colocar(pos, giro, agachado) {
			ahora = { x: pos.x, y: pos.y, z: pos.z };
			grupo.position.set(pos.x, pos.y, pos.z);
			grupo.rotation.set(0, giro, 0);
			grupo.scale.set(1, agachado ? JUGADOR.altoAgachado / JUGADOR.alto : 1, 1);
		},
		opacidad(o) {
			if (o === opacidadActual) return;
			opacidadActual = o;
			ponerOpacidad(materiales, o);
			if (puesto) ponerOpacidad(puesto.materiales, o);
			if (figura) ponerOpacidad(figura.materiales(), o);
		},
		vestir(modelo) {
			if (puesto) {
				grupo.remove(puesto.modelo);
				soltarModelo(puesto.materiales);
				puesto = null;
			}
			if (modelo) {
				puesto = { modelo, materiales: materialesPropios(modelo) };
				ponerOpacidad(puesto.materiales, opacidadActual);
				grupo.add(modelo);
			}
			mostrar();
		},
		recambios(o) {
			if (LISTA_RECAMBIOS.every((r) => o[r] === recambiosQuerido[r])) return;
			recambiosQuerido = { ...o };
			aplicarRecambios();
		},
		animar(dt, movimiento) {
			if (!grupo.visible || dt <= 0) return;
			pedirFigura();
			let m = movimiento;
			if (!m) {
				// Los demás llegan por la red a saltos: se mide lo que se movieron y se suaviza.
				let vertical = 0;
				if (antes && ahora) {
					const d = Math.hypot(ahora.x - antes.x, ahora.z - antes.z) / dt;
					velocidad += (d - velocidad) * Math.min(1, dt * 8);
					vertical = (ahora.y - antes.y) / dt;
				}
				antes = ahora;
				m = { velocidad, enAire: Math.abs(vertical) > VERTICAL_EN_AIRE };
			}
			if (figura && !puesto) figura.animar(dt, m);
		},
		saludar() {
			figura?.saludar();
		},
		figura: () => (puesto ? 'atuendo' : figura ? 'v2' : 'bloques'),
		dispose() {
			cerrado = true;
			this.vestir(null);
			figura?.dispose();
			figura = null;
			for (const g of geometrias) g.dispose();
			for (const m of materiales) m.dispose();
		}
	};
}
