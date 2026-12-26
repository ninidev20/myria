// Pasto, flores y brisa. Todo se genera en código: no se descarga nada.
//
// - El viento es un shader: cada vértice se mueve según su altura en la planta (la raíz quieta,
//   la punta se mece), con una ola suave y ráfagas que cruzan la isla. Al pasar el jugador, el
//   pasto se aparta.
// - Una mata son cinco hojas curvas en una sola geometría; cada sector dibuja todas sus matas con
//   un InstancedMesh, y las flores con dos más (tallos y corolas).
// - Las hojas llevan la normal hacia arriba por las dos caras: así se iluminan como el pasto del
//   suelo y no se oscurecen al verlas por detrás.
import * as THREE from 'three';
import { CAMPOS, type Brotes } from './pasto';

export type Viento = {
	tiempo: { value: number };
	jugador: { value: THREE.Vector3 };
	direccion: { value: THREE.Vector2 };
};

export function crearViento(): Viento {
	return {
		tiempo: { value: 0 },
		jugador: { value: new THREE.Vector3(0, -999, 0) },
		direccion: { value: new THREE.Vector2(0.8, 0.6).normalize() }
	};
}

/**
 * Hace que un material se meza con el viento. Necesita el atributo `altura` (0 en la raíz,
 * 1 en la punta) en la geometría. `fuerza` es cuánto se dobla la punta, en metros.
 */
export function mecer(material: THREE.Material, viento: Viento, fuerza: number) {
	const anterior = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		anterior.call(material, shader, renderer);
		shader.uniforms.vTiempo = viento.tiempo;
		shader.uniforms.vJugador = viento.jugador;
		shader.uniforms.vDireccion = viento.direccion;
		shader.uniforms.vFuerza = { value: fuerza };
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute float altura;
				uniform float vTiempo; uniform vec3 vJugador; uniform vec2 vDireccion; uniform float vFuerza;`
			)
			.replace(
				'#include <project_vertex>',
				`vec4 mundo = vec4(transformed, 1.0);
				vec4 raiz = vec4(0.0, 0.0, 0.0, 1.0);
				#ifdef USE_INSTANCING
					mundo = instanceMatrix * mundo;
					raiz = instanceMatrix * raiz;
				#endif
				mundo = modelMatrix * mundo;
				raiz = modelMatrix * raiz;
				float f = altura * altura;
				float ola = sin(vTiempo * 1.7 + dot(raiz.xz, vec2(0.55, 0.37)));
				float rafaga = sin(vTiempo * 0.42 + dot(raiz.xz, vDireccion) * 0.11) * 0.5 + 0.5;
				rafaga *= rafaga;
				float temblor = sin(vTiempo * 3.3 + raiz.x * 2.1 + raiz.z * 1.3);
				vec2 empuje = vDireccion * (0.25 + 0.3 * ola + 0.9 * rafaga) + vec2(-vDireccion.y, vDireccion.x) * temblor * 0.12 * (0.3 + rafaga);
				empuje *= vFuerza * f;
				vec2 lejos = raiz.xz - vJugador.xz;
				float cerca = (1.0 - smoothstep(0.15, 0.85, length(lejos))) * (1.0 - smoothstep(0.4, 1.4, abs(raiz.y - vJugador.y)));
				empuje += normalize(lejos + vec2(1e-4)) * cerca * 0.45 * altura;
				mundo.xz += empuje;
				mundo.y -= dot(empuje, empuje) * 0.6;
				vec4 mvPosition = viewMatrix * mundo;
				gl_Position = projectionMatrix * mvPosition;`
			);
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_begin>',
			`#include <normal_fragment_begin>
			normal = normalize(vNormal);`
		);
	};
	const clave = material.customProgramCacheKey.bind(material);
	material.customProgramCacheKey = () => `${clave()}|mecer`;
}

/** Arma una geometría de hojas o planos a partir de vértices con altura y color. */
function geometriaDe(posiciones: number[], alturas: number[], colores: number[], indices: number[]) {
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
	g.setAttribute('altura', new THREE.Float32BufferAttribute(alturas, 1));
	g.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
	const normales = new Float32Array(posiciones.length);
	for (let i = 1; i < normales.length; i += 3) normales[i] = 1;
	g.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
	g.setIndex(indices);
	g.computeBoundingSphere();
	return g;
}

/** Una mata: cinco hojas curvas que salen de casi el mismo punto. */
export function geometriaMata(): THREE.BufferGeometry {
	const raiz = new THREE.Color('#2F5A24');
	const medio = new THREE.Color('#5E9640');
	const punta = new THREE.Color('#B8D676');
	const pos: number[] = [];
	const alt: number[] = [];
	const col: number[] = [];
	const idx: number[] = [];
	const HOJAS = 5;
	const TRAMOS = 3;
	let s = 11;
	const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647);
	for (let h = 0; h < HOJAS; h++) {
		const angulo = (h / HOJAS) * Math.PI * 2 + azar() * 0.9;
		const ox = Math.cos(angulo) * 0.04 * azar();
		const oz = Math.sin(angulo) * 0.04 * azar();
		const largo = 0.34 + azar() * 0.22;
		const curva = 0.1 + azar() * 0.12;
		const ancho = 0.035 + azar() * 0.02;
		// Cada hoja mira hacia un lado distinto y se inclina hacia afuera.
		const lado = angulo + Math.PI / 2 + (azar() - 0.5) * 0.8;
		const lx = Math.cos(lado);
		const lz = Math.sin(lado);
		const base = pos.length / 3;
		for (let t = 0; t <= TRAMOS; t++) {
			const k = t / TRAMOS;
			const cx = ox + Math.cos(angulo) * curva * k * k;
			const cz = oz + Math.sin(angulo) * curva * k * k;
			const cy = largo * k;
			const w = ancho * Math.pow(1 - k, 0.8) + 0.002;
			pos.push(cx - lx * w, cy, cz - lz * w, cx + lx * w, cy, cz + lz * w);
			alt.push(k, k);
			const c = k < 0.5 ? raiz.clone().lerp(medio, k * 2) : medio.clone().lerp(punta, (k - 0.5) * 2);
			col.push(c.r, c.g, c.b, c.r, c.g, c.b);
			if (t < TRAMOS) {
				const a = base + t * 2;
				idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
			}
		}
	}
	return geometriaDe(pos, alt, col, idx);
}

/** Tallo de flor: dos planos finos cruzados. */
export function geometriaTallo(): THREE.BufferGeometry {
	const c = new THREE.Color('#3F6E2E');
	const alto = 0.26;
	const w = 0.008;
	const pos: number[] = [];
	const alt: number[] = [];
	const col: number[] = [];
	const idx: number[] = [];
	for (const [lx, lz] of [
		[1, 0],
		[0, 1]
	]) {
		const b = pos.length / 3;
		pos.push(-lx * w, 0, -lz * w, lx * w, 0, lz * w, -lx * w * 0.6, alto, -lz * w * 0.6, lx * w * 0.6, alto, lz * w * 0.6);
		alt.push(0, 0, 1, 1);
		for (let i = 0; i < 4; i++) col.push(c.r, c.g, c.b);
		idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
	}
	return geometriaDe(pos, alt, col, idx);
}

/** Corola: cinco pétalos redondeados alrededor de un centro tibio, un poco en cuenco. */
export function geometriaCorola(): THREE.BufferGeometry {
	const alto = 0.27;
	const centro = new THREE.Color('#FFE08A');
	const petalo = new THREE.Color('#FFFFFF');
	const pos: number[] = [0, alto + 0.006, 0];
	const alt: number[] = [1];
	const col: number[] = [centro.r, centro.g, centro.b];
	const idx: number[] = [];
	const PUNTOS = 30;
	for (let i = 0; i < PUNTOS; i++) {
		const a = (i / PUNTOS) * Math.PI * 2;
		// Cinco lóbulos: el radio sube y baja como pétalos.
		const r = 0.03 + 0.045 * Math.pow(Math.abs(Math.cos((a * 5) / 2)), 0.7);
		pos.push(Math.cos(a) * r, alto + r * 0.25, Math.sin(a) * r);
		alt.push(1);
		col.push(petalo.r, petalo.g, petalo.b);
		idx.push(0, 1 + i, 1 + ((i + 1) % PUNTOS));
	}
	return geometriaDe(pos, alt, col, idx);
}

/** Colores de flor de la paleta de Myria (marfil, mostaza, coral, lila, rosa, blanco). */
const FLORES = ['#F3E9D2', '#F4B81C', '#E9573F', '#B79BDB', '#F6C9D0', '#FFFFFF'].map((c) => new THREE.Color(c));

export type Moldes = {
	mata: THREE.BufferGeometry;
	tallo: THREE.BufferGeometry;
	corola: THREE.BufferGeometry;
	materialPasto: THREE.Material;
	materialFlor: THREE.Material;
};

export function crearMoldes(viento: Viento): Moldes {
	const materialPasto = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
	mecer(materialPasto, viento, 0.16);
	const materialFlor = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
	mecer(materialFlor, viento, 0.1);
	return { mata: geometriaMata(), tallo: geometriaTallo(), corola: geometriaCorola(), materialPasto, materialFlor };
}

/** Las mallas de pasto y flores de un sector. Comparten geometría y material: solo se libera lo propio. */
export function mallasDeBrotes(brotes: Brotes, moldes: Moldes): THREE.InstancedMesh[] {
	const m = new THREE.Matrix4();
	const q = new THREE.Quaternion();
	const p = new THREE.Vector3();
	const e = new THREE.Vector3();
	const arriba = new THREE.Vector3(0, 1, 0);
	const c = new THREE.Color();
	const mallas: THREE.InstancedMesh[] = [];

	const nPasto = brotes.pasto.length / CAMPOS;
	if (nPasto) {
		const pasto = new THREE.InstancedMesh(moldes.mata, moldes.materialPasto, nPasto);
		for (let i = 0; i < nPasto; i++) {
			const b = brotes.pasto.subarray(i * CAMPOS, i * CAMPOS + CAMPOS);
			p.set(b[0], b[1] - 0.02, b[2]);
			q.setFromAxisAngle(arriba, b[3]);
			e.set(b[4], b[4] * (0.8 + b[5] * 0.5), b[4]);
			pasto.setMatrixAt(i, m.compose(p, q, e));
			// Un poco de variación: matas más amarillas y otras más verdes.
			const tono = b[5];
			pasto.setColorAt(i, c.setRGB(0.88 + tono * 0.22, 0.95 + tono * 0.08, 0.82 - tono * 0.12));
		}
		pasto.receiveShadow = true;
		mallas.push(pasto);
	}

	const nFlores = brotes.flores.length / CAMPOS;
	if (nFlores) {
		const tallos = new THREE.InstancedMesh(moldes.tallo, moldes.materialFlor, nFlores);
		const corolas = new THREE.InstancedMesh(moldes.corola, moldes.materialFlor, nFlores);
		for (let i = 0; i < nFlores; i++) {
			const b = brotes.flores.subarray(i * CAMPOS, i * CAMPOS + CAMPOS);
			p.set(b[0], b[1] - 0.02, b[2]);
			q.setFromAxisAngle(arriba, b[3]);
			e.setScalar(b[4]);
			m.compose(p, q, e);
			tallos.setMatrixAt(i, m);
			corolas.setMatrixAt(i, m);
			corolas.setColorAt(i, FLORES[Math.floor(b[5] * FLORES.length) % FLORES.length]);
		}
		tallos.receiveShadow = corolas.receiveShadow = true;
		mallas.push(tallos, corolas);
	}
	for (const malla of mallas) malla.computeBoundingSphere();
	return mallas;
}

/** Le pone a una geometría de planos (las plantas del kit) la altura que usa el viento, desde su UV. */
export function alturaDesdeUv(g: THREE.BufferGeometry) {
	const uv = g.getAttribute('uv');
	const alturas = new Float32Array(uv.count);
	for (let i = 0; i < uv.count; i++) alturas[i] = uv.getY(i);
	g.setAttribute('altura', new THREE.BufferAttribute(alturas, 1));
}
