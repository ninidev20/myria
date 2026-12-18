// Los efectos del Castillo (coreografía de referencia del paquete 03 de Arais): grietas del
// Quiebrasala, escombros y astillas de vitral, ondas en el piso, rayas del Filo y de la Tijera,
// la luz del impacto y la sacudida de cámara. Todo vive en piscinas fijas: nada se crea por cuadro.
//
// Con movimiento reducido hay menos piezas, no hay sacudida y las ondas duran menos.
import * as THREE from 'three';

const sat = (x: number) => Math.min(1, Math.max(0, x));

/** Colores de la vista de Arais. */
export const TONOS = {
	brasa: '#ff9268',
	brasaClara: '#ffb075',
	brasaOscura: '#ec845d',
	nucleo: '#f4a469',
	filo: '#8dfff4',
	rosa: '#ff9273',
	menta: '#7df8dc',
	sello: '#b98cff',
	vitral: ['#6658c9', '#cc63a6', '#8cecff', '#ffc06a', '#f5e7ff'],
	piedra: ['#6b677d', '#585468', '#8a8497', '#3f3b4f']
} as const;

const MAX_PIEZAS = 360;
const MAX_ONDAS = 10;
const MAX_RAYAS = 18;

type Pieza = { vivo: boolean; p: THREE.Vector3; v: THREE.Vector3; giro: THREE.Vector3; rot: THREE.Euler; vida: number; dura: number; tam: number; gravedad: number };
type Onda = { m: THREE.Mesh; vida: number; dura: number; desde: number; hasta: number };
type Raya = { m: THREE.Mesh; vida: number; dura: number };
type Grietas = { g: THREE.Group; vida: number; segmentos: THREE.Mesh[] };

export type Efectos = {
	/** Piezas que salen disparadas desde un punto. */
	estallido(x: number, y: number, z: number, colores: readonly string[], cuantas: number, fuerza?: number, gravedad?: number, tam?: number): void;
	/** Un anillo que se abre en el piso. */
	onda(x: number, z: number, color: string, hasta: number, dura?: number, desde?: number): void;
	/** Una raya brillante de (x1, z1) a (x2, z2) a la altura y. */
	raya(x1: number, z1: number, x2: number, z2: number, y: number, color: string, ancho?: number, dura?: number): void;
	/** Las doce grietas del Quiebrasala. */
	grietas(x: number, z: number): void;
	/** Luz del golpe en ese punto. */
	luz(x: number, y: number, z: number, color: string, fuerza?: number): void;
	sacudir(fuerza?: number): void;
	/** Avanza todo y devuelve cuánto mover la cámara este cuadro. */
	paso(dt: number): THREE.Vector3;
	dispose(): void;
};

export function crearEfectos(escena: THREE.Scene, reducido: boolean): Efectos {
	const menos = reducido ? 0.35 : 1;

	// --- Piezas: un solo InstancedMesh de cubitos con color por pieza. ---
	const geoPieza = new THREE.BoxGeometry(1, 1, 1);
	const matPieza = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25 });
	const piezasMesh = new THREE.InstancedMesh(geoPieza, matPieza, MAX_PIEZAS);
	piezasMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	piezasMesh.frustumCulled = false;
	piezasMesh.count = 0;
	escena.add(piezasMesh);
	const piezas: Pieza[] = Array.from({ length: MAX_PIEZAS }, () => ({
		vivo: false,
		p: new THREE.Vector3(),
		v: new THREE.Vector3(),
		giro: new THREE.Vector3(),
		rot: new THREE.Euler(),
		vida: 0,
		dura: 1,
		tam: 0.1,
		gravedad: 4.6
	}));
	const colorTmp = new THREE.Color();
	for (let i = 0; i < MAX_PIEZAS; i++) piezasMesh.setColorAt(i, colorTmp.set('#ffffff'));
	let siguientePieza = 0;

	// --- Ondas: anillos aditivos en el piso. ---
	const geoOnda = new THREE.RingGeometry(0.86, 1, 64);
	const ondas: Onda[] = Array.from({ length: MAX_ONDAS }, () => {
		const m = new THREE.Mesh(
			geoOnda,
			new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
		);
		m.rotation.x = -Math.PI / 2;
		m.renderOrder = 3;
		m.visible = false;
		escena.add(m);
		return { m, vida: 0, dura: 1, desde: 0.2, hasta: 2 };
	});
	let siguienteOnda = 0;

	// --- Rayas: tiras planas aditivas (Filo, Tijera, tajos fuertes). ---
	const geoRaya = new THREE.BoxGeometry(1, 0.04, 1);
	const rayas: Raya[] = Array.from({ length: MAX_RAYAS }, () => {
		const m = new THREE.Mesh(geoRaya, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
		m.renderOrder = 3;
		m.visible = false;
		escena.add(m);
		return { m, vida: 0, dura: 0.3 };
	});
	let siguienteRaya = 0;

	// --- Grietas: 12 radiales de 7 tramos, borde oscuro con núcleo encendido. ---
	const geoTramo = new THREE.BoxGeometry(1, 0.02, 1);
	const matOscuro = new THREE.MeshBasicMaterial({ color: '#1a1222', transparent: true, depthWrite: false });
	const matBrasa = new THREE.MeshBasicMaterial({ color: TONOS.nucleo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
	const grietas: Grietas = { g: new THREE.Group(), vida: 99, segmentos: [] };
	for (let r = 0; r < 12; r++) {
		let ang = (r / 12) * Math.PI * 2 + (Math.sin(r * 7.3) * 0.2);
		let x = 0;
		let z = 0;
		for (let s = 0; s < 7; s++) {
			const largo = 0.28 + 0.06 * Math.sin(r * 3 + s);
			ang += Math.sin(r * 11 + s * 5) * 0.32;
			const nx = x + Math.cos(ang) * largo;
			const nz = z + Math.sin(ang) * largo;
			const ancho = 0.11 * (1 - s / 8);
			for (const [mat, w, y] of [[matOscuro, ancho, 0.02], [matBrasa, ancho * 0.4, 0.03]] as const) {
				const m = new THREE.Mesh(geoTramo, mat);
				m.position.set((x + nx) / 2, y, (z + nz) / 2);
				m.scale.set(w, 1, largo + 0.02);
				m.rotation.y = -ang + Math.PI / 2;
				m.renderOrder = 2;
				m.userData.orden = s;
				grietas.g.add(m);
				grietas.segmentos.push(m);
			}
			x = nx;
			z = nz;
		}
	}
	grietas.g.visible = false;
	escena.add(grietas.g);

	// --- Luz del impacto: una sola, se apaga sola. ---
	const luzGolpe = new THREE.PointLight(TONOS.brasa, 0, 9, 1.6);
	escena.add(luzGolpe);
	let luzEdad = 99;
	let luzFuerza = 48;

	let sacudidaEdad = 99;
	let sacudidaFuerza = 0;
	const desvio = new THREE.Vector3();

	return {
		estallido(x, y, z, colores, cuantas, fuerza = 4, gravedad = 4.6, tam = 0.12) {
			const n = Math.max(1, Math.round(cuantas * menos));
			for (let i = 0; i < n; i++) {
				const k = siguientePieza;
				siguientePieza = (siguientePieza + 1) % MAX_PIEZAS;
				const p = piezas[k];
				const a = Math.random() * Math.PI * 2;
				const arriba = 0.35 + Math.random() * 0.9;
				const v = fuerza * (0.4 + Math.random() * 0.6);
				p.vivo = true;
				p.p.set(x, y, z);
				p.v.set(Math.cos(a) * v, arriba * v, Math.sin(a) * v);
				p.giro.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6);
				p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
				p.vida = 0;
				p.dura = 0.6 + Math.random() * 0.7;
				p.tam = tam * (0.6 + Math.random() * 0.8);
				p.gravedad = gravedad;
				piezasMesh.setColorAt(k, colorTmp.set(colores[i % colores.length]));
			}
			if (piezasMesh.instanceColor) piezasMesh.instanceColor.needsUpdate = true;
		},
		onda(x, z, color, hasta, dura = 0.55, desde = 0.2) {
			const o = ondas[siguienteOnda];
			siguienteOnda = (siguienteOnda + 1) % MAX_ONDAS;
			o.m.position.set(x, 0.05, z);
			(o.m.material as THREE.MeshBasicMaterial).color.set(color);
			o.vida = 0;
			o.dura = reducido ? dura * 0.6 : dura;
			o.desde = desde;
			o.hasta = hasta;
			o.m.visible = true;
		},
		raya(x1, z1, x2, z2, y, color, ancho = 0.14, dura = 0.32) {
			const r = rayas[siguienteRaya];
			siguienteRaya = (siguienteRaya + 1) % MAX_RAYAS;
			const largo = Math.hypot(x2 - x1, z2 - z1) || 0.01;
			r.m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
			r.m.rotation.set(0, Math.atan2(x2 - x1, z2 - z1), 0);
			r.m.scale.set(ancho, 1, largo);
			(r.m.material as THREE.MeshBasicMaterial).color.set(color);
			r.vida = 0;
			r.dura = dura;
			r.m.visible = true;
		},
		grietas(x, z) {
			grietas.g.position.set(x, 0, z);
			grietas.g.rotation.y = Math.random() * Math.PI;
			grietas.vida = 0;
			grietas.g.visible = true;
		},
		luz(x, y, z, color, fuerza = 48) {
			luzGolpe.position.set(x, y, z);
			luzGolpe.color.set(color);
			luzFuerza = fuerza;
			luzEdad = 0;
		},
		sacudir(fuerza = 0.12) {
			if (reducido) return;
			sacudidaEdad = 0;
			sacudidaFuerza = fuerza;
		},
		paso(dt) {
			// Piezas.
			let vivas = 0;
			const m = new THREE.Matrix4();
			const q = new THREE.Quaternion();
			const s = new THREE.Vector3();
			for (let i = 0; i < MAX_PIEZAS; i++) {
				const p = piezas[i];
				if (p.vivo) {
					p.vida += dt;
					if (p.vida >= p.dura) p.vivo = false;
				}
				if (!p.vivo) {
					s.setScalar(0);
					m.compose(p.p, q.identity(), s);
					piezasMesh.setMatrixAt(i, m);
					continue;
				}
				vivas++;
				p.v.y -= p.gravedad * dt;
				p.p.addScaledVector(p.v, dt);
				if (p.p.y < p.tam / 2) {
					// Rebote corto contra el piso, con roce.
					p.p.y = p.tam / 2;
					p.v.y = Math.abs(p.v.y) * 0.3;
					p.v.x *= 0.6;
					p.v.z *= 0.6;
				}
				p.rot.x += p.giro.x * dt;
				p.rot.y += p.giro.y * dt;
				p.rot.z += p.giro.z * dt;
				s.setScalar(p.tam * (1 - sat((p.vida - p.dura * 0.6) / (p.dura * 0.4))));
				m.compose(p.p, q.setFromEuler(p.rot), s);
				piezasMesh.setMatrixAt(i, m);
			}
			piezasMesh.count = vivas > 0 ? MAX_PIEZAS : 0;
			piezasMesh.instanceMatrix.needsUpdate = true;

			// Ondas.
			for (const o of ondas) {
				if (!o.m.visible) continue;
				o.vida += dt;
				const f = o.vida / o.dura;
				if (f >= 1) {
					o.m.visible = false;
					continue;
				}
				const r = o.desde + (o.hasta - o.desde) * (1 - (1 - f) * (1 - f));
				o.m.scale.setScalar(r);
				(o.m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - f);
			}

			// Rayas.
			for (const r of rayas) {
				if (!r.m.visible) continue;
				r.vida += dt;
				const f = r.vida / r.dura;
				if (f >= 1) {
					r.m.visible = false;
					continue;
				}
				(r.m.material as THREE.MeshBasicMaterial).opacity = 1 - f * f;
			}

			// Grietas: se abren de adentro hacia afuera y se apagan en 1,6 s.
			if (grietas.g.visible) {
				grietas.vida += dt;
				const abre = sat(grietas.vida / 0.18);
				for (const seg of grietas.segmentos) seg.visible = seg.userData.orden / 7 <= abre;
				const apaga = 1 - sat((grietas.vida - 0.9) / 0.7);
				matOscuro.opacity = 0.85 * apaga;
				matBrasa.opacity = apaga * (0.6 + 0.4 * Math.exp(-grietas.vida * 3));
				if (apaga <= 0) grietas.g.visible = false;
			}

			// Luz: 48·e^(−13d).
			luzEdad += dt;
			luzGolpe.intensity = luzEdad < 1 ? luzFuerza * Math.exp(-13 * luzEdad) : 0;

			// Sacudida: sin(d·39)·e^(−5d)·fuerza.
			sacudidaEdad += dt;
			if (sacudidaEdad < 1) {
				const a = Math.sin(sacudidaEdad * 39) * Math.exp(-5 * sacudidaEdad) * sacudidaFuerza;
				desvio.set(a, Math.sin(sacudidaEdad * 31 + 1) * Math.exp(-5 * sacudidaEdad) * sacudidaFuerza * 0.6, 0);
			} else desvio.set(0, 0, 0);
			return desvio;
		},
		dispose() {
			escena.remove(piezasMesh, grietas.g, luzGolpe);
			piezasMesh.dispose();
			geoPieza.dispose();
			matPieza.dispose();
			geoOnda.dispose();
			for (const o of ondas) {
				escena.remove(o.m);
				(o.m.material as THREE.Material).dispose();
			}
			geoRaya.dispose();
			for (const r of rayas) {
				escena.remove(r.m);
				(r.m.material as THREE.Material).dispose();
			}
			geoTramo.dispose();
			matOscuro.dispose();
			matBrasa.dispose();
		}
	};
}
