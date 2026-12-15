// Dibujo de una partida con three.js. Es el único módulo que conoce el motor 3D: la elección
// es provisional hasta la comparación three.js / Babylon.js del ticket #6, y cambiar de motor
// solo toca este archivo. Solo lee el estado de la partida; nunca decide reglas.
//
// Dirección 3D del paquete Isla Umbral: colores lisos, cerámica con microbisel sugerido en el
// sombreado, atardecer con sol cálido lateral y cielo lila, niebla por distancia, sombra cercana.
// En celular baja primero la resolución y el alcance de la sombra; colores y niebla se quedan.
import * as THREE from 'three';
import { claveSector, MATERIALES, type Partida } from '@myria/nucleo';
import { mallaDeSector, type Malla } from './malla';

export type Calidad = 'alta' | 'baja';

export type Escena = {
	/** Vuelve a dibujar los sectores que cambiaron. */
	actualizar(sectores: string[]): void;
	dibujar(dt: number): void;
	tamano(ancho: number, alto: number): void;
	destruir(): void;
};

const AMBIENTE = { sol: '#FFE0A3', niebla: '#B2A0CF', seleccion: '#F8F0DC' };
// El disco del sol se ve adelante a la derecha desde el inicio (como en el arte), pero la luz
// entra desde el este y un poco desde el sur: así las caras que mira el jugador quedan cálidas
// y las terrazas no tapan el camino con su sombra. Es una licencia de estilo, no física.
const SOL_EN_EL_CIELO = new THREE.Vector3(0.75, 0.38, -0.55).normalize();
const DIR_SOL = new THREE.Vector3(0.7, 0.62, 0.36).normalize();

export function crearEscena(canvas: HTMLCanvasElement, partida: Partida, calidad: Calidad): Escena {
	const baja = calidad === 'baja';
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: !baja, powerPreference: 'high-performance' });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, baja ? 1.25 : 2));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NeutralToneMapping;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = baja ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

	const escena = new THREE.Scene();
	escena.fog = new THREE.Fog(AMBIENTE.niebla, baja ? 26 : 34, baja ? 90 : 120);
	const camara = new THREE.PerspectiveCamera(72, 1, 0.05, 260);
	camara.rotation.order = 'YXZ';

	const desechables: { dispose(): void }[] = [];
	const guardar = <T extends { dispose(): void }>(x: T) => (desechables.push(x), x);

	// Cielo: degradado lila arriba y durazno en el horizonte, y el sol.
	const cielo = new THREE.Mesh(
		guardar(new THREE.SphereGeometry(240, 32, 16)),
		guardar(
			new THREE.ShaderMaterial({
				side: THREE.BackSide,
				depthWrite: false,
				fog: false,
				uniforms: {
					arriba: { value: new THREE.Color('#8E80C4') },
					horizonte: { value: new THREE.Color('#F3C2A6') },
					abajo: { value: new THREE.Color(AMBIENTE.niebla) },
					sol: { value: SOL_EN_EL_CIELO }
				},
				vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
				fragmentShader: `uniform vec3 arriba; uniform vec3 horizonte; uniform vec3 abajo; uniform vec3 sol; varying vec3 vDir;
					void main(){
						float h = vDir.y;
						vec3 c = h > 0.0 ? mix(horizonte, arriba, pow(smoothstep(0.0, 0.75, h), 0.8)) : mix(horizonte, abajo, smoothstep(0.0, 0.25, -h));
						float s = max(dot(normalize(vDir), sol), 0.0);
						c += vec3(1.0, 0.82, 0.55) * (pow(s, 600.0) * 1.6 + pow(s, 12.0) * 0.25);
						gl_FragColor = vec4(c, 1.0);
						#include <colorspace_fragment>
					}`
			})
		)
	);
	cielo.frustumCulled = false;
	cielo.renderOrder = -1;
	escena.add(cielo);

	// Luz: sol cálido de lado y relleno suave del cielo.
	escena.add(new THREE.HemisphereLight('#EEE6FF', '#A89A8E', 2.6));
	const sol = new THREE.DirectionalLight(AMBIENTE.sol, 3.2);
	sol.castShadow = true;
	const alcanceSombra = baja ? 14 : 22;
	sol.shadow.mapSize.set(baja ? 1024 : 2048, baja ? 1024 : 2048);
	Object.assign(sol.shadow.camera, { left: -alcanceSombra, right: alcanceSombra, top: alcanceSombra, bottom: -alcanceSombra, near: 1, far: 120 });
	sol.shadow.bias = -0.0004;
	sol.shadow.normalBias = 0.03;
	escena.add(sol, sol.target);

	// Materiales de los bloques: color por vértice, aspereza por vértice y bisel en el sombreado.
	const opaco = guardar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
	opaco.onBeforeCompile = (s) => conBisel(s);
	const vidrioMat = MATERIALES.find((m) => m.opacidad !== undefined)!;
	const vidrio = guardar(
		new THREE.MeshStandardMaterial({
			vertexColors: true,
			transparent: true,
			opacity: vidrioMat.opacidad,
			roughness: vidrioMat.aspereza,
			metalness: 0,
			depthWrite: false,
			emissive: new THREE.Color('#0E3B40')
		})
	);

	const sectores = new Map<string, THREE.Mesh[]>();
	const grupo = new THREE.Group();
	escena.add(grupo);

	function geometria(m: Malla) {
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(m.posiciones, 3));
		g.setAttribute('normal', new THREE.BufferAttribute(m.normales, 3));
		g.setAttribute('color', new THREE.BufferAttribute(m.colores, 3));
		g.setAttribute('bisel', new THREE.BufferAttribute(m.bisel, 3));
		g.setAttribute('aspereza', new THREE.BufferAttribute(m.aspereza, 1));
		g.setIndex(new THREE.BufferAttribute(m.indices, 1));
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
		const { opaca, vidrio: agua } = mallaDeSector(partida.terreno, sx, sy, sz);
		const mallas: THREE.Mesh[] = [];
		if (opaca.caras) {
			const m = new THREE.Mesh(geometria(opaca), opaco);
			m.castShadow = m.receiveShadow = true;
			mallas.push(m);
		}
		if (agua.caras) {
			const m = new THREE.Mesh(geometria(agua), vidrio);
			m.receiveShadow = true;
			m.renderOrder = 1;
			mallas.push(m);
		}
		for (const m of mallas) grupo.add(m);
		if (mallas.length) sectores.set(clave, mallas);
	}

	for (const clave of partida.terreno.claves()) dibujarSector(clave);

	const decorado = new THREE.Group();
	escena.add(decorado);
	agregarArbol(decorado, partida, guardar);
	const cascada = agregarCascada(decorado, partida, guardar);
	agregarNubes(decorado, guardar);

	// Contorno del bloque apuntado.
	const contorno = new THREE.LineSegments(
		guardar(new THREE.EdgesGeometry(guardar(new THREE.BoxGeometry(1.004, 1.004, 1.004)))),
		guardar(new THREE.LineBasicMaterial({ color: AMBIENTE.seleccion, transparent: true, opacity: 0.95, fog: false }))
	);
	contorno.visible = false;
	escena.add(contorno);

	// Los ojos siguen al cuerpo, pero suben suave al trepar un escalón.
	let ojosY = partida.ojos().y;
	let tiempo = 0;

	return {
		actualizar(lista) {
			for (const clave of lista) {
				const [sx, sy, sz] = clave.split(',').map(Number);
				dibujarSector(claveSector(sx, sy, sz));
			}
		},
		dibujar(dt) {
			tiempo += dt;
			const ojos = partida.ojos();
			ojosY = ojos.y - ojosY > 2 || ojosY - ojos.y > 0.01 ? ojos.y : ojosY + (ojos.y - ojosY) * Math.min(1, dt * 14);
			camara.position.set(ojos.x, ojosY, ojos.z);
			camara.rotation.set(partida.inclinacion, partida.giro, 0);

			const obj = partida.objetivo();
			contorno.visible = !!obj;
			if (obj) contorno.position.set(obj.celda[0] + 0.5, obj.celda[1] + 0.5, obj.celda[2] + 0.5);

			// La sombra sigue al jugador (encajada a la cuadrícula para que no tiemble).
			const centro = new THREE.Vector3(Math.round(ojos.x), Math.round(ojos.y), Math.round(ojos.z));
			sol.target.position.copy(centro);
			sol.position.copy(centro).addScaledVector(DIR_SOL, 60);
			cielo.position.copy(camara.position);

			cascada.offset.y = (tiempo * 0.9) % 1;
			renderer.render(escena, camara);
		},
		tamano(ancho, alto) {
			renderer.setSize(ancho, alto, false);
			camara.aspect = ancho / Math.max(1, alto);
			camara.fov = ancho < alto ? 78 : 75;
			camara.updateProjectionMatrix();
		},
		destruir() {
			for (const mallas of sectores.values()) for (const m of mallas) m.geometry.dispose();
			decorado.traverse((o) => {
				if (o instanceof THREE.Mesh) o.geometry.dispose();
			});
			for (const d of desechables) d.dispose();
			renderer.dispose();
		}
	};
}

/** Microbisel y aspereza por vértice sobre el material estándar. */
function conBisel(s: { vertexShader: string; fragmentShader: string }) {
	s.vertexShader = s.vertexShader
		.replace('#include <common>', '#include <common>\nattribute vec3 bisel;\nattribute float aspereza;\nvarying vec3 vBisel;\nvarying float vAspereza;')
		.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBisel = bisel;\nvAspereza = aspereza;');
	s.fragmentShader = s.fragmentShader
		.replace('#include <common>', '#include <common>\nvarying vec3 vBisel;\nvarying float vAspereza;')
		.replace(
			'#include <color_fragment>',
			`#include <color_fragment>
			vec2 bq = min(vBisel.xy, 1.0 - vBisel.xy);
			float borde = min(bq.x, bq.y);
			float canto = 1.0 - smoothstep(0.0, 0.06, borde);
			float luz = smoothstep(0.03, 0.08, borde) * (1.0 - smoothstep(0.08, 0.13, borde));
			diffuseColor.rgb *= mix(1.0, 0.8, canto * vBisel.z);
			diffuseColor.rgb += diffuseColor.rgb * 0.06 * luz * vBisel.z;`
		)
		.replace('float roughnessFactor = roughness;', 'float roughnessFactor = vAspereza;');
}

type Guardar = <T extends { dispose(): void }>(x: T) => T;

/** Árbol curvo, no voxel: tronco de cilindros que siguen una curva y copa redondeada. */
function agregarArbol(destino: THREE.Group, partida: Partida, guardar: Guardar) {
	const { base, altura } = partida.plantilla.decorado.arbol;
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
function agregarCascada(destino: THREE.Group, partida: Partida, guardar: Guardar): THREE.Texture {
	const { x, z0, z1, arriba, abajo } = partida.plantilla.decorado.cascada;
	const lienzo = document.createElement('canvas');
	lienzo.width = 64;
	lienzo.height = 128;
	const ctx = lienzo.getContext('2d')!;
	ctx.fillStyle = '#38A9AD';
	ctx.fillRect(0, 0, 64, 128);
	for (let i = 0; i < 26; i++) {
		ctx.fillStyle = `rgba(230, 255, 252, ${0.15 + ((i * 37) % 10) / 30})`;
		ctx.fillRect((i * 23) % 64, (i * 53) % 128, 2 + (i % 3), 18 + (i % 5) * 8);
	}
	const textura = guardar(new THREE.CanvasTexture(lienzo));
	textura.colorSpace = THREE.SRGBColorSpace;
	textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
	textura.repeat.set(1, (arriba - abajo) / 6);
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

/** Nubes bajo la isla e islas lejanas: decorado sin colisión que la niebla funde. */
function agregarNubes(destino: THREE.Group, guardar: Guardar) {
	const nube = guardar(new THREE.MeshStandardMaterial({ color: '#EDE3F7', roughness: 1, transparent: true, opacity: 0.9 }));
	const roca = guardar(new THREE.MeshStandardMaterial({ color: '#8C7FA6', roughness: 1 }));
	const pasto = guardar(new THREE.MeshStandardMaterial({ color: '#559C71', roughness: 1 }));
	let semilla = 7;
	const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
	for (let i = 0; i < 26; i++) {
		const angulo = azar() * Math.PI * 2;
		const dist = 18 + azar() * 70;
		const bola = new THREE.Mesh(new THREE.SphereGeometry(3 + azar() * 5, 14, 8), nube);
		bola.scale.y = 0.38;
		bola.position.set(14 + Math.cos(angulo) * dist, -14 - azar() * 10, 12 + Math.sin(angulo) * dist);
		destino.add(bola);
	}
	const lejanas: [number, number, number, number][] = [
		[-46, 6, -40, 4],
		[78, 10, -30, 5],
		[60, -2, 70, 3.5],
		[-30, 2, 60, 3]
	];
	for (const [x, y, z, r] of lejanas) {
		const base = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.6, 7), roca);
		base.rotation.x = Math.PI;
		base.position.set(x, y - r * 0.8, z);
		const tapa = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.95, 0.6, 7), pasto);
		tapa.position.set(x, y + 0.3, z);
		destino.add(base, tapa);
	}
}
