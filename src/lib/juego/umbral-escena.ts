// Lo que se ve de «Despierta el Umbral»: manzanitas doradas, los tres huecos del arco, la cortina
// del portal, una mariposa que da la pista y una bandada al cruzar. Todo hecho en código, sin
// descargas, con geometrías y materiales compartidos, y sin luces dinámicas. La escena solo dibuja
// lo que dice el núcleo (Partida); nunca decide reglas.
import * as THREE from 'three';
import { ARCO_UMBRAL, MANZANAS, pista, type EstadoUmbral, type IdUmbral, type Lugar, type Partida } from '@myria/nucleo';

export type OpcionesUmbral = {
	/** Movimiento reducido: sin vuelos ni destellos; los cambios se ven como colores quietos. */
	reducido: boolean;
	/** Calidad baja: portal quieto y sin bandada. */
	sencillo: boolean;
};

export type EscenaUmbral = {
	/** Vuelve a mirar el progreso y dónde está cada fruta (tras recoger, activar o editar). */
	refrescar(): void;
	/** Lo que se está mirando, para resaltarlo. */
	enfocar(id: IdUmbral | null): void;
	/** La fruta tomada se encoge (180 ms) antes de desaparecer. */
	recoger(lugar: Lugar): void;
	/** Los tres huecos se encienden en secuencia y la cortina se abre en 1,2 s. */
	activar(): void;
	/** Primera vez que cruza el portal: una bandada lo sigue unos segundos. */
	cruzar(): void;
	animar(t: number, dt: number, camara: THREE.Camera): void;
	opciones(o: OpcionesUmbral): void;
	dispose(): void;
};

const DORADO = '#E9B23C';
const MENTA = '#9FF2D4';
const AMBAR = '#F0A23B';

/** Fruta facetada de 0,26 de ancho, tallo oscuro y dos hojas. */
function moldeFruta() {
	const cuerpo = new THREE.IcosahedronGeometry(0.13, 0);
	cuerpo.scale(1, 0.92, 1);
	const tallo = new THREE.CylinderGeometry(0.012, 0.016, 0.07, 5);
	tallo.translate(0, 0.14, 0);
	const hoja = new THREE.PlaneGeometry(0.09, 0.045);
	hoja.translate(0.05, 0, 0);
	const hoja1 = hoja.clone().rotateZ(0.5).translate(0.005, 0.16, 0);
	const hoja2 = hoja.clone().rotateZ(0.5).rotateY(Math.PI * 0.85).translate(-0.005, 0.155, 0);
	hoja.dispose();
	const halo = new THREE.RingGeometry(0.17, 0.26, 24);
	return { cuerpo, tallo, hojas: [hoja1, hoja2], halo };
}

export function crearUmbralEscena(padre: THREE.Object3D, partida: Partida, inicial: OpcionesUmbral): EscenaUmbral {
	let op = inicial;
	const grupo = new THREE.Group();
	grupo.name = 'umbral';
	padre.add(grupo);
	const desechables: { dispose(): void }[] = [];
	const g = <T extends { dispose(): void }>(x: T) => (desechables.push(x), x);

	const molde = moldeFruta();
	g(molde.cuerpo);
	g(molde.tallo);
	molde.hojas.forEach(g);
	g(molde.halo);
	const matFruta = g(
		new THREE.MeshStandardMaterial({ color: DORADO, emissive: '#7A4A08', emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.25, flatShading: true })
	);
	const matTallo = g(new THREE.MeshStandardMaterial({ color: '#3B2A1E', roughness: 0.9 }));
	const matHoja = g(new THREE.MeshStandardMaterial({ color: '#4E9A4B', roughness: 0.8, side: THREE.DoubleSide }));
	const matHalo = g(
		new THREE.MeshBasicMaterial({ color: '#FFE2A0', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false })
	);

	// --- Manzanitas ---
	const frutas = new Map<Lugar, { objeto: THREE.Group; halo: THREE.Mesh; encoger: number }>();
	for (const lugar of MANZANAS) {
		const objeto = new THREE.Group();
		const cuerpo = new THREE.Mesh(molde.cuerpo, matFruta);
		cuerpo.castShadow = true;
		objeto.add(cuerpo, new THREE.Mesh(molde.tallo, matTallo));
		for (const h of molde.hojas) objeto.add(new THREE.Mesh(h, matHoja));
		const halo = new THREE.Mesh(molde.halo, matHalo);
		halo.renderOrder = 2;
		halo.visible = false;
		objeto.visible = false;
		grupo.add(objeto, halo);
		frutas.set(lugar, { objeto, halo, encoger: -1 });
	}

	// --- Huecos del arco: tres cavidades en el frente que se llenan con lo que llevas ---
	const huecoGeo = g(new THREE.SphereGeometry(0.11, 12, 8));
	const marcoGeo = g(new THREE.TorusGeometry(0.13, 0.025, 6, 16));
	const matHuecoVacio = g(new THREE.MeshStandardMaterial({ color: '#4A3F52', roughness: 0.95 }));
	const matHuecoLleno = g(new THREE.MeshStandardMaterial({ color: DORADO, emissive: '#C98A1E', emissiveIntensity: 0.9, roughness: 0.4, flatShading: true }));
	const matHuecoVivo = g(new THREE.MeshStandardMaterial({ color: MENTA, emissive: '#5FD8B0', emissiveIntensity: 1.3, roughness: 0.4 }));
	const matMarco = g(new THREE.MeshStandardMaterial({ color: '#D9C7A3', roughness: 0.8 }));
	const frente = ARCO_UMBRAL.frente;
	const huecos = [-0.42, 0, 0.42].map((dx) => {
		const m = new THREE.Mesh(huecoGeo, matHuecoVacio);
		m.position.set(frente.x + dx, ARCO_UMBRAL.y + 3.2, frente.z - 0.08);
		const marco = new THREE.Mesh(marcoGeo, matMarco);
		marco.position.copy(m.position).add(new THREE.Vector3(0, 0, 0.05));
		grupo.add(m, marco);
		return m;
	});

	// --- Cortina del portal: verde menta translúcida, con el paso libre (no choca) ---
	const forma = new THREE.Shape();
	const ancho = ARCO_UMBRAL.mitad * 2 - 0.1;
	const recto = 1.5;
	forma.moveTo(-ancho / 2, 0);
	forma.lineTo(ancho / 2, 0);
	forma.lineTo(ancho / 2, recto);
	forma.absellipse(0, recto, ancho / 2, 1.05, 0, Math.PI, false);
	forma.lineTo(-ancho / 2, 0);
	const cortinaGeo = g(new THREE.ShapeGeometry(forma, 16));
	const cortinaUniforms = { tiempo: { value: 0 }, apertura: { value: 0 }, quieto: { value: 0 } };
	const matCortina = g(
		new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
			uniforms: cortinaUniforms,
			vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
			fragmentShader: `uniform float tiempo; uniform float apertura; uniform float quieto; varying vec2 vP;
				void main(){
					// Se abre de abajo arriba; ondas suaves que suben (quietas en calidad baja o movimiento reducido).
					float alto = apertura * 2.6;
					if (vP.y > alto) discard;
					float onda = quieto > 0.5 ? 0.0 : 0.5 + 0.5 * sin(vP.y * 7.0 - tiempo * 2.2 + sin(vP.x * 3.0 + tiempo) * 1.2);
					float borde = smoothstep(0.0, 0.25, alto - vP.y);
					vec3 c = mix(vec3(0.62, 0.95, 0.83), vec3(0.85, 1.0, 0.95), onda * 0.5);
					gl_FragColor = vec4(c, (0.32 + onda * 0.14) * (0.6 + 0.4 * borde));
					#include <colorspace_fragment>
				}`
		})
	);
	const cortina = new THREE.Mesh(cortinaGeo, matCortina);
	cortina.position.set(ARCO_UMBRAL.x, ARCO_UMBRAL.y, ARCO_UMBRAL.z);
	cortina.renderOrder = 3;
	cortina.visible = false;
	grupo.add(cortina);

	// --- Mariposa ámbar: dos alas planas que aletean, en un vuelo corto junto a la pista ---
	const alaGeo = g(new THREE.PlaneGeometry(0.11, 0.08));
	alaGeo.translate(0.055, 0, 0);
	const matAla = g(new THREE.MeshBasicMaterial({ color: AMBAR, side: THREE.DoubleSide }));
	const mariposa = new THREE.Group();
	const alaI = new THREE.Mesh(alaGeo, matAla);
	const alaD = new THREE.Mesh(alaGeo, matAla);
	alaD.scale.x = -1;
	mariposa.add(alaI, alaD);
	mariposa.visible = false;
	grupo.add(mariposa);

	// --- Bandada: siluetas en V que siguen al jugador unos segundos tras cruzar ---
	const aveGeo = g(new THREE.BufferGeometry());
	aveGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.06, -0.16, 0.02, -0.04, 0, 0, -0.01, 0, 0, 0.06, 0.16, 0.02, -0.04, 0, 0, -0.01], 3));
	aveGeo.computeVertexNormals();
	const matAve = g(new THREE.MeshBasicMaterial({ color: '#3E3550', side: THREE.DoubleSide }));
	const bandada = new THREE.Group();
	const aves = Array.from({ length: 7 }, (_, i) => {
		const a = new THREE.Mesh(aveGeo, matAve);
		a.userData.desfase = i * 0.9;
		bandada.add(a);
		return a;
	});
	bandada.visible = false;
	grupo.add(bandada);

	let foco: IdUmbral | null = null;
	let estado: EstadoUmbral | null = partida.umbral;
	let encendido = 0; // 0..1, secuencia de huecos y cortina
	let activando = false;
	let vuelo = -1; // segundos desde el cruce
	let tiempo = 0;

	function refrescar() {
		estado = partida.umbral;
		const visibles = new Map(partida.manzanas().map((m) => [m.lugar, m.posicion]));
		for (const [lugar, f] of frutas) {
			const p = visibles.get(lugar);
			if (f.encoger >= 0) continue; // termina su animación
			f.objeto.visible = !!p;
			if (p) f.objeto.position.set(p.x, p.y, p.z);
		}
		const n = estado?.tomadas.length ?? 0;
		huecos.forEach((h, i) => (h.material = estado?.activo && !activando ? matHuecoVivo : i < n ? matHuecoLleno : matHuecoVacio));
		if (estado?.activo && !activando) {
			encendido = 1;
			cortina.visible = true;
			cortinaUniforms.apertura.value = 1;
		}
	}

	function opciones(o: OpcionesUmbral) {
		op = o;
		cortinaUniforms.quieto.value = o.reducido || o.sencillo ? 1 : 0;
		if (o.reducido || o.sencillo) {
			bandada.visible = false;
			vuelo = -1;
		}
	}

	refrescar();
	opciones(op);

	return {
		refrescar,
		opciones,
		enfocar(id) {
			foco = id;
		},
		recoger(lugar) {
			const f = frutas.get(lugar);
			if (!f) return;
			if (op.reducido) {
				f.objeto.visible = false;
				f.encoger = -1;
			} else f.encoger = 0;
			refrescar();
		},
		activar() {
			if (op.reducido) {
				activando = false;
				refrescar();
				return;
			}
			activando = true;
			encendido = 0;
			cortina.visible = true;
			cortinaUniforms.apertura.value = 0;
		},
		cruzar() {
			if (op.reducido || op.sencillo) return;
			vuelo = 0;
			bandada.visible = true;
		},
		animar(t, dt, camara) {
			tiempo = t;
			cortinaUniforms.tiempo.value = t;

			// Frutas: flotan un poco y giran despacio; la enfocada crece y brilla más.
			for (const [lugar, f] of frutas) {
				f.halo.visible = f.objeto.visible && f.encoger < 0;
				if (!f.objeto.visible) continue;
				if (f.encoger >= 0) {
					f.encoger += dt;
					const k = Math.max(0, 1 - f.encoger / 0.18);
					f.objeto.scale.setScalar(k);
					if (k === 0) {
						f.objeto.visible = false;
						f.encoger = -1;
						f.objeto.scale.setScalar(1);
					}
					continue;
				}
				const enfocada = foco === lugar;
				f.objeto.scale.setScalar(enfocada ? 1.14 : 1);
				f.halo.scale.setScalar(enfocada ? 1.3 : 1);
				if (!op.reducido) {
					f.objeto.rotation.y = t * 0.6;
					f.objeto.children[0].position.y = Math.sin(t * 1.7 + lugar.length) * 0.025;
				}
				// El halo siempre de frente a la cámara, detrás de la fruta.
				f.halo.position.copy(f.objeto.position);
				f.halo.quaternion.copy(camara.quaternion);
			}

			// Activación: huecos uno por uno (0–0,6 s) y cortina en 1,2 s.
			if (activando) {
				encendido = Math.min(1, encendido + dt / 1.8);
				const s = encendido * 1.8;
				huecos.forEach((h, i) => (h.material = s > i * 0.2 ? matHuecoVivo : matHuecoLleno));
				cortinaUniforms.apertura.value = Math.min(1, Math.max(0, (s - 0.6) / 1.2));
				if (encendido >= 1) activando = false;
			}

			// Mariposa: solo antes de reunir las tres, junto al primer sitio pendiente, y si estás cerca.
			const destino = estado && !estado.activo ? pista(estado) : null;
			const pos = destino ? frutas.get(destino)?.objeto : undefined;
			const pies = partida.jugador.pos;
			const cerca = pos?.visible && Math.hypot(pos.position.x - pies.x, pos.position.z - pies.z) < 12;
			mariposa.visible = !!(cerca && !op.reducido);
			if (mariposa.visible && pos) {
				const r = 0.45;
				mariposa.position.set(pos.position.x + Math.cos(t * 0.8) * r, pos.position.y + 0.55 + Math.sin(t * 2.1) * 0.08, pos.position.z + Math.sin(t * 0.8) * r);
				mariposa.rotation.y = -t * 0.8;
				const aleteo = Math.sin(t * 16) * 0.9;
				alaI.rotation.y = aleteo;
				alaD.rotation.y = -aleteo;
			}

			// Bandada: 5 s detrás y arriba del jugador, luego se va hacia el norte.
			if (vuelo >= 0) {
				vuelo += dt;
				const sale = Math.max(0, vuelo - 4);
				aves.forEach((a, i) => {
					const d = a.userData.desfase as number;
					const lado = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55;
					a.position.set(pies.x + lado + Math.sin(tiempo * 1.3 + d) * 0.2, pies.y + 3.2 + Math.sin(tiempo * 2 + d) * 0.15 + sale * 1.5, pies.z + 1.5 + Math.abs(lado) * 0.6 - sale * 6);
					a.rotation.z = Math.sin(tiempo * 9 + d) * 0.5;
				});
				if (vuelo > 7) {
					bandada.visible = false;
					vuelo = -1;
				}
			}
		},
		dispose() {
			padre.remove(grupo);
			for (const d of desechables) d.dispose();
		}
	};
}
