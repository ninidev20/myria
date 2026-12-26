// Pasto, flores y brisa. Todo se genera en código: no se descarga nada.
//
// - El viento es un shader: cada vértice se mueve según su altura en la planta (la raíz quieta,
//   la punta se mece), con una ola suave y ráfagas que cruzan la isla. Al pasar el jugador, el
//   pasto se aparta.
// - Una mata son dos planos cruzados con su dibujo de píxeles; cada sector dibuja todas sus matas
//   con un InstancedMesh, y las flores con dos más (tallos y corolas).
// - Las hojas llevan la normal hacia arriba por las dos caras: así se iluminan como el pasto del
//   suelo y no se oscurecen al verlas por detrás.
import * as THREE from 'three';
import { CAMPOS, type Brotes } from './pasto';
import type { NombrePlanta } from './pixeles';
import { texturaPlanta } from './texturas';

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

/** Dos planos cruzados con el dibujo de una planta: `ancho` × `alto` metros, desde la altura `y`. */
export function geometriaCruz(ancho: number, alto: number, y = 0, alturas: [number, number] = [0, 1]): THREE.BufferGeometry {
	const pos: number[] = [];
	const uv: number[] = [];
	const alt: number[] = [];
	const idx: number[] = [];
	for (const [cx, cz] of [
		[1, 0],
		[0, 1]
	]) {
		const b = pos.length / 3;
		for (const [u, v] of [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		]) {
			pos.push((u - 0.5) * ancho * cx, y + v * alto, (u - 0.5) * ancho * cz);
			uv.push(u, v);
			alt.push(alturas[v]);
		}
		idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setAttribute('altura', new THREE.Float32BufferAttribute(alt, 1));
	const normales = new Float32Array(pos.length);
	for (let i = 1; i < normales.length; i += 3) normales[i] = 1;
	g.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
	g.setIndex(idx);
	g.computeBoundingSphere();
	return g;
}

/** Colores de flor de la paleta de Myria (marfil, mostaza, coral, lila, rosa, blanco). */
const FLORES = ['#F3E9D2', '#F4B81C', '#E9573F', '#B79BDB', '#F6C9D0', '#FFFFFF'].map((c) => new THREE.Color(c));

export type Moldes = {
	mata: THREE.BufferGeometry;
	tallo: THREE.BufferGeometry;
	corola: THREE.BufferGeometry;
	materialPasto: THREE.Material;
	materialTallo: THREE.Material;
	materialCorola: THREE.Material;
	/** Materiales y texturas, para liberarlos. */
	materiales: { dispose(): void }[];
};

export function crearMoldes(viento: Viento): Moldes {
	const materiales: { dispose(): void }[] = [];
	const material = (dibujo: NombrePlanta, fuerza: number) => {
		const map = texturaPlanta(dibujo);
		const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide });
		mecer(m, viento, fuerza);
		materiales.push(map, m);
		return m;
	};
	// Tamaños a 32 píxeles por metro: el píxel de una planta mide lo mismo que el de un bloque.
	return {
		mata: geometriaCruz(16 / 32, 18 / 32),
		tallo: geometriaCruz(9 / 32, 9 / 32),
		corola: geometriaCruz(5 / 32, 5 / 32, 7 / 32, [1, 1]),
		materialPasto: material('mata', 0.16),
		materialTallo: material('tallo', 0.1),
		materialCorola: material('corola', 0.1),
		materiales
	};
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
		const tallos = new THREE.InstancedMesh(moldes.tallo, moldes.materialTallo, nFlores);
		const corolas = new THREE.InstancedMesh(moldes.corola, moldes.materialCorola, nFlores);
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
