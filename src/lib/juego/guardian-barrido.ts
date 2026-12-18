// El barrido del Guardián del Andén con las suelas fijas (vista dirigida `preview.js` del paquete
// 03 de Arais, «Guardian-vigente»). El clip Sweep del GLB no se usa: tiene el giro con los pies
// flotando. Aquí la cadera y el pecho se enroscan y sueltan, las dos botas quedan clavadas en el
// piso (rodilla y tobillo resueltos hacia dos apoyos) y la espada sigue al brazo derecho.
//
// `t` es el tiempo de esa vista: carga de 0,3 a 0,94 s, suelta de 1,04 a 1,6 s (el filo pasa de
// 1,16 a 1,61 s) y se asienta hasta 2,43 s.
import * as THREE from 'three';

const sat = (x: number) => Math.min(1, Math.max(0, x));
const suave = (x: number) => {
	x = sat(x);
	return x * x * (3 - 2 * x);
};
const mezcla = (a: number, b: number, t: number) => a + (b - a) * sat(t);
const Y = new THREE.Vector3(0, 1, 0);

/** En la vista, el guardián estaba en (0, 0, −0,14) girado 0,13 rad: los apoyos pasan a su espacio. */
const GIRO_VISTA = 0.13;
const aLocal = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z + 0.14).applyAxisAngle(Y, -GIRO_VISTA);
const dirLocal = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(Y, -GIRO_VISTA);
const APOYOS = {
	L: { meta: aLocal(-0.51, 0.208, 0.37), doblez: dirLocal(-0.28, 0, 1), giro: -0.23 },
	R: { meta: aLocal(0.51, 0.208, -0.29), doblez: dirLocal(0.34, 0, 1), giro: 0.24 }
} as const;
const DOBLEZ_BRAZO = dirLocal(0.86, -0.44, 0.22);

const v = () => new THREE.Vector3();
const q = () => new THREE.Quaternion();

/** Gira `hueso` para que su hijo `siguiente` apunte a `meta` (en el mundo). */
function apuntar(hueso: THREE.Object3D, siguiente: THREE.Object3D, meta: THREE.Vector3) {
	if (!hueso.parent) return;
	hueso.updateWorldMatrix(true, true);
	const p = hueso.getWorldPosition(v());
	const d1 = siguiente.getWorldPosition(v()).sub(p).normalize();
	const d2 = meta.clone().sub(p).normalize();
	if (d1.lengthSq() < 0.5 || d2.lengthSq() < 0.5) return;
	const delta = q().setFromUnitVectors(d1, d2);
	const padre = hueso.parent.getWorldQuaternion(q()).invert();
	hueso.quaternion.copy(padre.multiply(delta).multiply(hueso.getWorldQuaternion(q())));
	hueso.updateWorldMatrix(true, true);
}

/** Dos huesos (brazo o pierna) que llevan la punta a `meta`, doblando hacia `doblez`. */
function alcanzar(arriba: THREE.Object3D, abajo: THREE.Object3D, punta: THREE.Object3D, meta: THREE.Vector3, doblez: THREE.Vector3) {
	const s = arriba.getWorldPosition(v());
	const e = abajo.getWorldPosition(v());
	const w = punta.getWorldPosition(v());
	const a = s.distanceTo(e);
	const b = e.distanceTo(w);
	if (a < 0.01 || b < 0.01) return;
	const d = meta.clone().sub(s);
	const largo = THREE.MathUtils.clamp(d.length(), 0.06, a + b - 0.014);
	d.normalize();
	const lado = doblez.clone().addScaledVector(d, -doblez.dot(d)).normalize();
	let r = (a * a - b * b + largo * largo) / (2 * largo);
	r = THREE.MathUtils.clamp(r, 0, a - 0.005);
	const codo = s.clone().addScaledVector(d, r).addScaledVector(lado, Math.sqrt(Math.max(0, a * a - r * r)));
	apuntar(arriba, abajo, codo);
	apuntar(abajo, punta, meta);
}

export type HuesosGuardian = {
	raiz: THREE.Object3D;
	cadera: THREE.Object3D;
	pecho: THREE.Object3D;
	cabeza?: THREE.Object3D;
	piernas: Record<'L' | 'R', { pierna: THREE.Object3D; rodilla: THREE.Object3D; pie: THREE.Object3D }>;
	hombroL?: THREE.Object3D;
	codoL?: THREE.Object3D;
	hombroR?: THREE.Object3D;
	codoR?: THREE.Object3D;
	manoR?: THREE.Object3D;
	filo?: THREE.Object3D;
	/** Pose de reposo de todo lo que se toca, para volver a ella antes de cada cuadro. */
	reposo: Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion }>;
};

/** Busca los huesos por nombre; undefined si al modelo le falta algo de lo básico. */
export function huesosGuardian(raiz: THREE.Object3D): HuesosGuardian | undefined {
	const n = (nombre: string) => raiz.getObjectByName(nombre);
	const cadera = n('Cadera');
	const pecho = n('Pecho');
	const piernas = {} as HuesosGuardian['piernas'];
	for (const lado of ['L', 'R'] as const) {
		const pierna = n(`Pierna_${lado}`);
		const rodilla = n(`Rodilla_${lado}`);
		const pie = n(`Pie_${lado}`);
		if (!pierna || !rodilla || !pie) return undefined;
		piernas[lado] = { pierna, rodilla, pie };
	}
	if (!cadera || !pecho) return undefined;
	const h: HuesosGuardian = {
		raiz,
		cadera,
		pecho,
		cabeza: n('Cabeza'),
		piernas,
		hombroL: n('Hombro_L'),
		codoL: n('Codo_L'),
		hombroR: n('Hombro_R'),
		codoR: n('Codo_R'),
		manoR: n('Mano_R'),
		filo: n('Filo_Anden'),
		reposo: new Map()
	};
	const tocados = [cadera, pecho, h.cabeza, h.hombroL, h.codoL, h.hombroR, h.codoR, h.manoR, h.filo, ...Object.values(piernas).flatMap((p) => [p.pierna, p.rodilla, p.pie])];
	for (const o of tocados) if (o) h.reposo.set(o, { p: o.position.clone(), q: o.quaternion.clone() });
	return h;
}

/** Vuelve todo lo que el barrido toca a su reposo (antes de que el clip ponga su pose). */
export function reposar(h: HuesosGuardian) {
	for (const [o, r] of h.reposo) {
		o.position.copy(r.p);
		o.quaternion.copy(r.q);
	}
}

/**
 * Pone el barrido en el instante `t` (sobre la pose del clip de quietud) y deja las suelas
 * clavadas. `pies` solo: mantiene las botas en sus apoyos sin el giro de la espada (aturdido).
 */
export function poseBarrido(h: HuesosGuardian, t: number, soloPies = false) {
	const G = h.raiz;
	G.updateMatrixWorld(true);
	const qRaiz = G.getWorldQuaternion(q());
	if (!soloPies) {
		const carga = suave((t - 0.3) / 0.64);
		const suelta = suave((t - 1.04) / 0.56);
		const asienta = suave((t - 1.68) / 0.75);
		const enrosca = carga * (1 - suelta);
		const empuja = suelta * (1 - asienta);
		h.cadera.position.set(0.19 * enrosca - 0.18 * empuja, 1.125 - 0.061 * enrosca - 0.09 * empuja, -0.17 * enrosca + 0.15 * empuja);
		h.cadera.rotation.set(-0.05 * enrosca + 0.08 * empuja, 0.31 * enrosca - 0.43 * empuja, 0.033 * enrosca + 0.049 * empuja);
		h.pecho.rotation.set(-0.09 * enrosca + 0.16 * empuja, 0.33 * enrosca - 0.31 * empuja, -0.1 * enrosca + 0.1 * empuja);
		h.cabeza?.rotation.set(0.1 * enrosca - 0.11 * empuja, -0.22 * enrosca + 0.32 * empuja, 0);
		if (h.hombroL && h.codoL) {
			h.hombroL.rotation.x += 0.37 * enrosca - 0.47 * empuja;
			h.hombroL.rotation.z += 0.31 * enrosca + 0.39 * empuja;
			h.codoL.rotation.x -= 0.25 * enrosca + 0.33 * empuja;
		}
		G.updateMatrixWorld(true);
	}

	// Las dos suelas en sus apoyos, planas y paralelas al piso.
	for (const lado of ['L', 'R'] as const) {
		const { pierna, rodilla, pie } = h.piernas[lado];
		const apoyo = APOYOS[lado];
		pierna.rotation.set(0, 0, 0);
		rodilla.rotation.set(0, 0, 0);
		G.updateMatrixWorld(true);
		const meta = G.localToWorld(apoyo.meta.clone());
		alcanzar(pierna, rodilla, pie, meta, apoyo.doblez.clone().applyQuaternion(qRaiz));
		const orientacion = qRaiz.clone().multiply(q().setFromAxisAngle(Y, apoyo.giro - GIRO_VISTA));
		pie.quaternion.copy(rodilla.getWorldQuaternion(q()).invert().multiply(orientacion));
		pie.updateWorldMatrix(true, true);
	}

	if (soloPies || !h.hombroR || !h.codoR || !h.manoR || !h.filo) return;
	if (t <= 0.35 || t >= 2.18) return;
	// El brazo de la espada: lleva la muñeca por el arco y alinea el filo con él.
	const peso = t < 1.12 ? suave((t - 0.35) / 0.6) : 1 - suave((t - 1.67) / 0.51);
	const giro = suave((t - 1.16) / 0.45);
	const a = mezcla(2.12, -1.32, giro);
	const dir = new THREE.Vector3(Math.sin(a), mezcla(0.85, -0.35, giro), Math.cos(a)).normalize().applyAxisAngle(Y, -GIRO_VISTA).applyQuaternion(qRaiz);
	const deseo = h.hombroR.getWorldPosition(v()).addScaledVector(dir, 0.79);
	const muneca = h.manoR.getWorldPosition(v()).lerp(deseo, peso);
	alcanzar(h.hombroR, h.codoR, h.manoR, muneca, DOBLEZ_BRAZO.clone().applyQuaternion(qRaiz));
	h.filo.updateWorldMatrix(true, true);
	const qFilo = h.filo.getWorldQuaternion(q());
	const ahora = new THREE.Vector3(0, -1, 0).applyQuaternion(qFilo);
	const quiere = ahora.clone().lerp(dir, peso).normalize();
	const delta = q().setFromUnitVectors(ahora, quiere);
	const padre = h.filo.parent!.getWorldQuaternion(q()).invert();
	h.filo.quaternion.copy(padre.multiply(delta).multiply(qFilo));
	h.filo.updateWorldMatrix(true, true);
}

/** Dónde queda cada suela respecto al piso (para la prueba de apoyo real). */
export function alturaSuelas(raiz: THREE.Object3D): number[] {
	const alturas: number[] = [];
	for (const lado of ['L', 'R'])
		for (const k of ['heel', 'toe', 'side']) {
			const o = raiz.getObjectByName(`Apoyo_${lado}_${k}`);
			if (o) alturas.push(o.getWorldPosition(v()).y - raiz.getWorldPosition(v()).y);
		}
	return alturas;
}

/** Tiempo de la vista para cada fase del guardián (segundos dentro de la fase). */
export function tiempoBarrido(estado: string, en: number): number | null {
	if (estado === 'prepara') return 0.25 + en;
	if (estado === 'golpe') return 1.15 + en;
	if (estado === 'repone') return Math.min(2.6, 1.6 + en);
	return null;
}
