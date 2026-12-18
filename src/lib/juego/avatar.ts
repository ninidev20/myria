// Avatar sencillo de bloques: el propio en tercera persona y, en las salas, el de los demás.
// Se lee de lejos (cabeza, visera que marca hacia dónde mira, cuerpo con color propio) y no
// descarga nada. Solo dibuja: la posición la decide la partida.
import * as THREE from 'three';
import { JUGADOR, type Vec3 } from '@myria/nucleo';
import { materialesPropios, soltarModelo } from './vestuario';

export type Avatar = {
	objeto: THREE.Group;
	/** Pies en `pos`, mirando hacia `giro` (como la cámara), más bajo si va agachado. */
	colocar(pos: Vec3, giro: number, agachado: boolean): void;
	opacidad(o: number): void;
	/**
	 * Pone un modelo de atuendo en lugar de los bloques (null vuelve a los bloques). Solo cambia
	 * lo que se dibuja: el tamaño del jugador y lo que viaja por la red siguen iguales.
	 */
	vestir(modelo: THREE.Object3D | null): void;
	dispose(): void;
};

export const COLORES_AVATAR = ['#2E8C86', '#E07A5F', '#E8B23A', '#7B6CD9', '#4A9FD8', '#C85C9A'];

export function crearAvatar(color = COLORES_AVATAR[0]): Avatar {
	const grupo = new THREE.Group();
	const geometrias: THREE.BufferGeometry[] = [];
	const materiales: THREE.MeshLambertMaterial[] = [];
	const bloques = new THREE.Group();
	grupo.add(bloques);
	let puesto: { modelo: THREE.Object3D; materiales: THREE.Material[] } | null = null;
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
	pieza(0.62, alto * 0.36, 0.36, alto * 0.56, color);
	pieza(0.46, 0.46, 0.46, alto * 0.74 + 0.23, '#F2D6B3');
	// Visera al frente (-z es adelante, igual que la cámara).
	pieza(0.4, 0.1, 0.05, alto * 0.74 + 0.28, '#1B2433', -0.25);

	return {
		objeto: grupo,
		colocar(pos, giro, agachado) {
			grupo.position.set(pos.x, pos.y, pos.z);
			grupo.rotation.set(0, giro, 0);
			grupo.scale.set(1, agachado ? JUGADOR.altoAgachado / JUGADOR.alto : 1, 1);
		},
		opacidad(o) {
			opacidadActual = o;
			ponerOpacidad(materiales, o);
			if (puesto) ponerOpacidad(puesto.materiales, o);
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
			bloques.visible = !puesto;
		},
		dispose() {
			this.vestir(null);
			for (const g of geometrias) g.dispose();
			for (const m of materiales) m.dispose();
		}
	};
}
