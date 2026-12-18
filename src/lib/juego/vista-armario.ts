// Vista del armario: el avatar v2 (respirando, con sus recambios) o un atuendo clásico, girando
// sobre un disco con luz suave. Se crea solo al abrir la página del armario (three se importa ahí
// mismo). Con movimiento reducido no gira ni respira: dibuja solo cuando algo cambia.
import * as THREE from 'three';
import { JUGADOR } from '@myria/nucleo';
import type { Atuendo } from './armario';
import { bajarAtuendo, materialesPropios, soltarModelo, type Url } from './vestuario';
import { ARCHIVO_FIGURA, bajarArchivoV2, crearFiguraV2, LISTA_RECAMBIOS, RECAMBIOS, SLOTS_DE, type FiguraV2, type OpcionesV2 } from './figura-v2';

export type VistaArmario = {
	/** Muestra un atuendo; si llega otro antes de que termine de bajar, gana el último. */
	mostrar(a: Atuendo): Promise<void>;
	/** Muestra el avatar v2 con esos recambios (lo mismo: gana el último pedido). */
	mostrarV2(o: OpcionesV2): Promise<void>;
	/** El avatar v2 saluda (si es lo que se ve). */
	saludar(): void;
	dispose(): void;
};

export function crearVistaArmario(lienzo: HTMLCanvasElement, url: Url, reducido: boolean): VistaArmario {
	const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
	render.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, 2));
	render.outputColorSpace = THREE.SRGBColorSpace;
	render.toneMapping = THREE.ACESFilmicToneMapping;

	const escena = new THREE.Scene();
	escena.add(new THREE.HemisphereLight('#dfe8ff', '#3a2f4a', 2.2));
	const sol = new THREE.DirectionalLight('#fff0d6', 2.6);
	sol.position.set(2, 4, 3);
	escena.add(sol);
	const contra = new THREE.DirectionalLight('#8fd6ff', 1.2);
	contra.position.set(-3, 2, -3);
	escena.add(contra);

	const disco = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), new THREE.MeshBasicMaterial({ color: '#2e8c86', transparent: true, opacity: 0.35 }));
	disco.rotation.x = -Math.PI / 2;
	escena.add(disco);

	const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
	camara.position.set(0, JUGADOR.alto * 0.62, 4.4);
	camara.lookAt(0, JUGADOR.alto * 0.5, 0);

	const giro = new THREE.Group();
	escena.add(giro);
	let puesto: { modelo: THREE.Object3D; materiales: THREE.Material[] } | null = null;
	let figura: FiguraV2 | null = null;
	let pedido = 0;
	let cerrada = false;
	let cuadro = 0;
	let antes = performance.now();

	const ajustar = () => {
		const ancho = lienzo.clientWidth || 300;
		const alto = lienzo.clientHeight || 400;
		render.setSize(ancho, alto, false);
		camara.aspect = ancho / alto;
		camara.updateProjectionMatrix();
	};
	const observador = new ResizeObserver(() => {
		ajustar();
		if (reducido) render.render(escena, camara);
	});
	observador.observe(lienzo);
	ajustar();

	const dibujar = (ahora: number) => {
		if (cerrada) return;
		const dt = Math.min(0.1, (ahora - antes) / 1000);
		antes = ahora;
		if (!reducido) giro.rotation.y += dt * 0.6;
		if (!reducido) figura?.animar(dt, { velocidad: 0, enAire: false });
		render.render(escena, camara);
		if (!reducido) cuadro = requestAnimationFrame(dibujar);
	};
	// De frente, un poco de tres cuartos, para que se vea la capa asimétrica.
	giro.rotation.y = -0.5;
	cuadro = requestAnimationFrame(dibujar);

	const quitar = () => {
		if (puesto) {
			giro.remove(puesto.modelo);
			soltarModelo(puesto.materiales);
			puesto = null;
		}
		if (figura) {
			giro.remove(figura.objeto);
			figura.dispose();
			figura = null;
		}
	};

	return {
		async mostrar(a) {
			const este = ++pedido;
			const modelo = await bajarAtuendo(a, url);
			if (cerrada || este !== pedido) return;
			quitar();
			puesto = { modelo, materiales: materialesPropios(modelo) };
			giro.add(modelo);
			if (reducido) render.render(escena, camara);
		},
		async mostrarV2(o) {
			const este = ++pedido;
			const [base, ...recambios] = await Promise.all([
				bajarArchivoV2(url, ARCHIVO_FIGURA),
				...LISTA_RECAMBIOS.map((r) => {
					const op = RECAMBIOS[r].opciones[o[r]] as { archivo?: string } | undefined;
					return op?.archivo ? bajarArchivoV2(url, op.archivo) : Promise.resolve(null);
				})
			]);
			if (cerrada || este !== pedido) return;
			quitar();
			const f = crearFiguraV2(base);
			LISTA_RECAMBIOS.forEach((r, i) => f.recambiar(SLOTS_DE[r], recambios[i]));
			figura = f;
			giro.add(f.objeto);
			if (reducido) render.render(escena, camara);
		},
		saludar() {
			figura?.saludar();
		},
		dispose() {
			cerrada = true;
			cancelAnimationFrame(cuadro);
			observador.disconnect();
			quitar();
			disco.geometry.dispose();
			(disco.material as THREE.Material).dispose();
			render.dispose();
		}
	};
}
