// Escena 3D en vivo de la portada, hecha con three.js a partir del mismo mundo de muestra
// que usa el render fijo. Se carga aparte para que los celulares no la descarguen.
import {
	AgXToneMapping,
	BufferGeometry,
	CylinderGeometry,
	DoubleSide,
	DirectionalLight,
	Float32BufferAttribute,
	Group,
	HemisphereLight,
	Mesh,
	MeshLambertMaterial,
	MeshStandardMaterial,
	PCFSoftShadowMap,
	PerspectiveCamera,
	Scene,
	SphereGeometry,
	Vector3,
	WebGLRenderer
} from 'three';
import { crearMundo, mallar, PALETA, type Prop } from './mundo';

// Mismo encuadre que el render de Blender: objetivo, distancia, azimut y elevación.
const OBJETIVO = new Vector3(-2, 3, -4);
const DISTANCIA = 88;
const AZIMUT = (15 * Math.PI) / 180;
const ELEVACION = (30 * Math.PI) / 180;
const FOV = (2 * Math.atan(11.25 / 50) * 180) / Math.PI; // lente de 50 mm con sensor vertical de 22,5 mm

const PISTA = { x: 11.5, z: 4.5, radio: 5.4 };

const lineal = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function material(color: number, brillo = false) {
	return new MeshStandardMaterial({ color: PALETA[color], roughness: brillo ? 0.45 : 0.8, side: DoubleSide });
}

function rampa(p: Extract<Prop, { tipo: 'rampa' }>) {
	const { x, y, z } = p;
	const v = [
		[x, y - 1, z],
		[x + 3, y - 1, z],
		[x + 3, y - 1, z + 1],
		[x, y - 1, z + 1],
		[x + 3, y + 0.5, z],
		[x + 3, y + 0.5, z + 1]
	];
	const tri = [
		[0, 2, 1], [0, 3, 2], // base
		[1, 2, 5], [1, 5, 4], // pared alta
		[0, 4, 5], [0, 5, 3], // subida
		[0, 1, 4], // lado
		[3, 5, 2] // lado
	];
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(tri.flat().flatMap((i) => v[i]), 3));
	g.computeVertexNormals();
	return g;
}

/** Monta la escena en el lienzo. Devuelve una función que la detiene y libera la memoria. */
export function montarEscena(lienzo: HTMLCanvasElement, listo: () => void): () => void {
	const render = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'low-power' });
	render.setPixelRatio(Math.min(devicePixelRatio, 2));
	render.toneMapping = AgXToneMapping;
	render.shadowMap.enabled = true;
	render.shadowMap.type = PCFSoftShadowMap;

	const escena = new Scene();
	const camara = new PerspectiveCamera(FOV, 1.3, 1, 400);
	const base = new Vector3(
		DISTANCIA * Math.cos(ELEVACION) * Math.sin(AZIMUT),
		DISTANCIA * Math.sin(ELEVACION),
		DISTANCIA * Math.cos(ELEVACION) * Math.cos(AZIMUT)
	);

	escena.add(new HemisphereLight('#a39cff', '#2a2450', 1.6));
	const sol = new DirectionalLight('#ffe6cc', 2.6);
	sol.position.set(OBJETIVO.x + 30, OBJETIVO.y + 50, OBJETIVO.z + 25);
	sol.target.position.copy(OBJETIVO);
	sol.castShadow = true;
	sol.shadow.mapSize.set(2048, 2048);
	Object.assign(sol.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 10, far: 140 });
	sol.shadow.bias = -0.0005;
	escena.add(sol, sol.target);

	// Mundo: una sola malla de vóxeles con color por vértice, más las formas redondas.
	const mundo = new Group();
	const datosMundo = crearMundo();
	const datos = mallar(datosMundo);
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(datos.posiciones, 3));
	geo.setAttribute('normal', new Float32BufferAttribute(datos.normales, 3));
	geo.setAttribute('color', new Float32BufferAttribute(datos.colores.map(lineal), 3));
	const voxeles = new Mesh(geo, new MeshLambertMaterial({ vertexColors: true }));
	voxeles.castShadow = voxeles.receiveShadow = true;
	mundo.add(voxeles);

	const corredores: { malla: Mesh; angulo: number; velocidad: number }[] = [];
	for (const p of datosMundo.props) {
		let m: Mesh;
		if (p.tipo === 'esfera') {
			m = new Mesh(new SphereGeometry(p.r, 32, 16), material(p.color, p.r < 1));
			m.position.set(p.x, p.y, p.z);
			if (p.r < 1) {
				const angulo = Math.atan2(p.z - PISTA.z, p.x - PISTA.x);
				corredores.push({ malla: m, angulo, velocidad: 0.5 + corredores.length * 0.12 });
			}
		} else if (p.tipo === 'cilindro') {
			m = new Mesh(new CylinderGeometry(p.r, p.r, p.h, 32), material(p.color, true));
			m.position.set(p.x, p.y + p.h / 2, p.z);
		} else {
			m = new Mesh(rampa(p), material(p.color, true));
		}
		m.castShadow = m.receiveShadow = true;
		mundo.add(m);
	}
	escena.add(mundo);

	// Movimiento: el mundo se mece despacio y la cámara sigue un poco al puntero.
	const puntero = { x: 0, y: 0 };
	const suave = { x: 0, y: 0 };
	const alMover = (e: PointerEvent) => {
		puntero.x = (e.clientX / innerWidth) * 2 - 1;
		puntero.y = (e.clientY / innerHeight) * 2 - 1;
	};
	addEventListener('pointermove', alMover, { passive: true });

	const ajustar = () => {
		const { clientWidth: w, clientHeight: h } = lienzo;
		if (!w || !h) return;
		render.setSize(w, h, false);
		camara.aspect = w / h;
		camara.updateProjectionMatrix();
	};
	const medidor = new ResizeObserver(ajustar);
	medidor.observe(lienzo);
	ajustar();

	let visible = true;
	let primero = true;
	let previo = performance.now();
	let t = 0;
	const cuadro = (ahora: number) => {
		const dt = Math.min((ahora - previo) / 1000, 0.1);
		previo = ahora;
		t += dt;
		suave.x += (puntero.x - suave.x) * Math.min(dt * 3, 1);
		suave.y += (puntero.y - suave.y) * Math.min(dt * 3, 1);

		mundo.position.y = Math.sin(t * 0.8) * 0.4;
		const giro = Math.sin(t * 0.12) * 0.12 + suave.x * 0.08;
		camara.position.copy(base).applyAxisAngle(new Vector3(0, 1, 0), giro).add(OBJETIVO);
		camara.position.y += suave.y * -4;
		camara.lookAt(OBJETIVO);

		for (const c of corredores) {
			c.angulo += dt * c.velocidad;
			c.malla.position.x = PISTA.x + Math.cos(c.angulo) * PISTA.radio;
			c.malla.position.z = PISTA.z + Math.sin(c.angulo) * PISTA.radio;
		}

		render.render(escena, camara);
		if (primero) {
			primero = false;
			listo();
		}
	};

	const actualizar = () => {
		const correr = visible && !document.hidden;
		if (correr) previo = performance.now();
		render.setAnimationLoop(correr ? cuadro : null);
	};
	const observador = new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
		actualizar();
	});
	observador.observe(lienzo);
	document.addEventListener('visibilitychange', actualizar);
	actualizar();

	return () => {
		render.setAnimationLoop(null);
		observador.disconnect();
		medidor.disconnect();
		removeEventListener('pointermove', alMover);
		document.removeEventListener('visibilitychange', actualizar);
		escena.traverse((o) => {
			if (o instanceof Mesh) {
				o.geometry.dispose();
				(o.material as MeshStandardMaterial).dispose();
			}
		});
		render.dispose();
	};
}
