// Nubes de fantasía que cruzan el cielo y un mar de nubes bajo la isla. Todo en código: no se
// descarga nada.
//
// Cada nube es un racimo de bolas suaves (cuadros que siempre miran a la cámara). El shader las
// sombrea como esferas: claras del lado del sol, lila por debajo. Avanzan con el viento y, al
// salir por un lado, vuelven a entrar por el otro desvaneciéndose. Como son transparentes, se
// ordenan de lejos a cerca unas cuantas veces por segundo.
import * as THREE from 'three';

export type Nubes = {
	objeto: THREE.Mesh;
	animar(tiempo: number, camara: THREE.Camera): void;
	dispose(): void;
};

type Nube = { x: number; y: number; z: number; v: number; bolas: number[] };

const ALCANCE = 190;

export function crearNubes(centro: THREE.Vector3, solHacia: THREE.Vector3, cantidad: number, horizonte: THREE.Color): Nubes {
	let semilla = 4242;
	const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
	const nubes: Nube[] = [];

	const racimo = (n: Nube, bolas: number, largo: number, radio: number, plana: number) => {
		for (let i = 0; i < bolas; i++) {
			const k = (i / Math.max(1, bolas - 1)) * 2 - 1;
			const dx = k * largo * 0.5 + (azar() - 0.5) * radio * 0.6;
			const r = radio * (0.55 + 0.45 * (1 - k * k)) * (0.8 + azar() * 0.4);
			const dz = (azar() - 0.5) * largo * 0.35;
			// Base casi plana y copa abombada: la bola sube más cuanto más grande.
			const dy = r * plana + azar() * r * 0.25;
			n.bolas.push(dx, dy, dz, r);
		}
		// Una o dos bolas de copa encima del centro.
		for (let i = 0; i < 2; i++) {
			const r = radio * (0.7 + azar() * 0.3);
			n.bolas.push((azar() - 0.5) * largo * 0.3, radio * (0.9 + azar() * 0.4), (azar() - 0.5) * largo * 0.15, r);
		}
	};

	// Nubes altas, en un anillo alrededor de la isla (ninguna justo encima: taparían la luz).
	const altas = Math.round(26 * cantidad);
	for (let i = 0; i < altas; i++) {
		const angulo = azar() * Math.PI * 2;
		const dist = 50 + azar() * 130;
		const n: Nube = { x: centro.x + Math.cos(angulo) * dist, y: 26 + azar() * 22 + dist * 0.06, z: centro.z + Math.sin(angulo) * dist, v: 0.6 + azar() * 0.7, bolas: [] };
		racimo(n, 6 + Math.floor(azar() * 6), 12 + azar() * 16, 3.5 + azar() * 3.5, 0.2);
		nubes.push(n);
	}
	// Mar de nubes bajo la isla: más grandes, más planas y más lentas.
	const bajas = Math.round(18 * cantidad);
	for (let i = 0; i < bajas; i++) {
		const angulo = azar() * Math.PI * 2;
		const dist = Math.sqrt(azar()) * 150;
		const n: Nube = { x: centro.x + Math.cos(angulo) * dist, y: -11 - azar() * 10, z: centro.z + Math.sin(angulo) * dist, v: 0.25 + azar() * 0.25, bolas: [] };
		racimo(n, 7 + Math.floor(azar() * 5), 22 + azar() * 22, 6 + azar() * 5, 0.05);
		nubes.push(n);
	}

	const total = nubes.reduce((s, n) => s + n.bolas.length / 4, 0);
	const base = new THREE.PlaneGeometry(1, 1);
	const g = new THREE.InstancedBufferGeometry();
	g.index = base.index;
	g.setAttribute('position', base.getAttribute('position'));
	const aNube = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4);
	const aBola = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4);
	aNube.setUsage(THREE.DynamicDrawUsage);
	aBola.setUsage(THREE.DynamicDrawUsage);
	g.setAttribute('aNube', aNube);
	g.setAttribute('aBola', aBola);
	g.instanceCount = total;

	const uniforms = {
		uTiempo: { value: 0 },
		uCentro: { value: centro.clone() },
		uAlcance: { value: ALCANCE },
		uSolVista: { value: new THREE.Vector3() },
		uLuz: { value: new THREE.Color('#FFF7EC') },
		uSombra: { value: new THREE.Color('#A894CF') },
		uHorizonte: { value: horizonte.clone() }
	};
	const material = new THREE.ShaderMaterial({
		uniforms,
		transparent: true,
		depthWrite: false,
		fog: false,
		vertexShader: `
			uniform float uTiempo; uniform vec3 uCentro; uniform float uAlcance;
			attribute vec4 aNube; attribute vec4 aBola;
			varying vec2 vUv; varying float vAlto; varying float vBorde; varying float vDist;
			void main(){
				float x = mod(aNube.x - uCentro.x + aNube.w * uTiempo + uAlcance, 2.0 * uAlcance) - uAlcance;
				vBorde = 1.0 - smoothstep(uAlcance * 0.7, uAlcance, abs(x));
				vec3 c = vec3(uCentro.x + x, aNube.y, aNube.z) + aBola.xyz;
				vAlto = clamp(aBola.y / (aBola.w * 1.6) + 0.35, 0.0, 1.0);
				vec4 mv = viewMatrix * vec4(c, 1.0);
				vDist = -mv.z;
				mv.xy += position.xy * aBola.w * 2.0;
				vUv = position.xy * 2.0;
				gl_Position = projectionMatrix * mv;
			}`,
		fragmentShader: `
			uniform vec3 uSolVista; uniform vec3 uLuz; uniform vec3 uSombra; uniform vec3 uHorizonte;
			varying vec2 vUv; varying float vAlto; varying float vBorde; varying float vDist;
			void main(){
				float r2 = dot(vUv, vUv);
				if (r2 > 1.0) discard;
				vec3 n = vec3(vUv, sqrt(1.0 - r2));
				float luz = clamp(dot(n, uSolVista) * 0.5 + 0.5, 0.0, 1.0);
				float k = clamp(luz * 0.6 + vAlto * 0.55 - 0.1, 0.0, 1.0);
				vec3 c = mix(uSombra, uLuz, smoothstep(0.0, 1.0, k));
				// Borde encendido del lado del sol.
				c += uLuz * pow(1.0 - n.z, 2.0) * max(dot(normalize(vUv + vec2(1e-4)), normalize(uSolVista.xy + vec2(1e-4))), 0.0) * 0.35;
				c = mix(c, uHorizonte, smoothstep(90.0, 280.0, vDist) * 0.5);
				float a = (1.0 - smoothstep(0.55, 1.0, sqrt(r2))) * vBorde;
				if (a < 0.01) discard;
				gl_FragColor = vec4(c, a * 0.97);
				#include <colorspace_fragment>
			}`
	});
	const objeto = new THREE.Mesh(g, material);
	objeto.frustumCulled = false;
	objeto.renderOrder = 2;

	// Orden de dibujo: nubes de lejos a cerca, y dentro de cada nube de abajo hacia arriba.
	const orden = nubes.map((_, i) => i);
	for (const n of nubes) {
		const bolas: number[][] = [];
		for (let i = 0; i < n.bolas.length; i += 4) bolas.push(n.bolas.slice(i, i + 4));
		bolas.sort((a, b) => a[1] - b[1]);
		n.bolas = bolas.flat();
	}
	const xAhora = (n: Nube, t: number) => {
		const x = n.x - centro.x + n.v * t + ALCANCE;
		return centro.x + (((x % (2 * ALCANCE)) + 2 * ALCANCE) % (2 * ALCANCE)) - ALCANCE;
	};
	function ordenar(t: number, camara: THREE.Camera) {
		const p = camara.position;
		const dist = nubes.map((n) => (xAhora(n, t) - p.x) ** 2 + (n.y - p.y) ** 2 + (n.z - p.z) ** 2);
		orden.sort((a, b) => dist[b] - dist[a]);
		let j = 0;
		for (const i of orden) {
			const n = nubes[i];
			for (let b = 0; b < n.bolas.length; b += 4, j++) {
				aNube.setXYZW(j, n.x, n.y, n.z, n.v);
				aBola.setXYZW(j, n.bolas[b], n.bolas[b + 1], n.bolas[b + 2], n.bolas[b + 3]);
			}
		}
		aNube.needsUpdate = true;
		aBola.needsUpdate = true;
	}

	let ultimoOrden = -1;
	return {
		objeto,
		animar(tiempo, camara) {
			uniforms.uTiempo.value = tiempo;
			uniforms.uSolVista.value.copy(solHacia).transformDirection(camara.matrixWorldInverse);
			if (ultimoOrden < 0 || tiempo - ultimoOrden > 0.25) {
				ordenar(tiempo, camara);
				ultimoOrden = tiempo;
			}
		},
		dispose() {
			g.dispose();
			base.dispose();
			material.dispose();
		}
	};
}
