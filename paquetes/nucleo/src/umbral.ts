// «Despierta el Umbral»: tres manzanitas doradas escondidas en Isla Umbral abren el portal del arco.
//
// Parte de `umbral.ts` del paquete de Arais (Myria-Klarihel-v2). Es lógica pura: la web solo dibuja
// y pregunta. El progreso se guarda por mundo como un dato pequeño y versionado ({ v: 1, ... });
// un dato ausente o dañado es el estado inicial, y uno de una versión futura no se toca.
import type { Caja, Vec3 } from './caja';
import type { Terreno } from './terreno';

export const MANZANAS = ['escalera', 'arbol', 'agua'] as const;
export type Lugar = (typeof MANZANAS)[number];
export type IdUmbral = Lugar | 'arco';
export const VERSION_UMBRAL = 1;
export type EstadoUmbral = { v: 1; tomadas: Lugar[]; activo: boolean };

export const UMBRAL_INICIAL: EstadoUmbral = Object.freeze({ v: 1, tomadas: [], activo: false }) as EstadoUmbral;

const esLugar = (v: unknown): v is Lugar => (MANZANAS as readonly unknown[]).includes(v);

/** Lee el dato guardado. Lo ausente, dañado o de otra versión da el estado inicial. */
export function leerUmbral(dato: unknown): EstadoUmbral {
	const d = dato as Partial<EstadoUmbral> | null | undefined;
	if (d?.v !== VERSION_UMBRAL) return { v: 1, tomadas: [], activo: false };
	const lista = Array.isArray(d.tomadas) ? d.tomadas : [];
	const tomadas = MANZANAS.filter((m) => lista.includes(m));
	return { v: 1, tomadas, activo: tomadas.length === MANZANAS.length && d.activo === true };
}

/** Un dato de una versión más nueva de Myria: no se lee ni se sobrescribe. */
export function esUmbralFuturo(dato: unknown): boolean {
	const v = (dato as { v?: unknown } | null | undefined)?.v;
	return typeof v === 'number' && v > VERSION_UMBRAL;
}

/**
 * Aplica una acción. Devuelve el mismo objeto si no cambia nada (repetir no suma, el arco antes de
 * tiempo solo se examina). Llamar solo tras validar alcance y visibilidad con `elegirUmbral`.
 */
export function usarUmbral(e: EstadoUmbral, id: IdUmbral): EstadoUmbral {
	if (e.activo) return e;
	if (id === 'arco') return e.tomadas.length === MANZANAS.length ? { ...e, activo: true } : e;
	if (!esLugar(id) || e.tomadas.includes(id)) return e;
	return { ...e, tomadas: MANZANAS.filter((m) => m === id || e.tomadas.includes(m)) };
}

export const faltan = (e: EstadoUmbral) => MANZANAS.filter((m) => !e.tomadas.includes(m));

/** Un solo sitio pendiente para la pista del arco, en el orden del recorrido. */
export const pista = (e: EstadoUmbral): Lugar | null => faltan(e)[0] ?? null;

// --- Dónde están (coordenadas del kit: 1 bloque = 1 m, y = cota del suelo) ---

/** Manzanitas: punto del suelo donde descansan. La fruta flota un poco sobre el pasto. */
export const ANCLAS: Record<Lugar, Vec3> = {
	// Entre flores, a un lado del primer peldaño, visible desde el camino.
	escalera: { x: 1.7, y: 0, z: 4.45 },
	// Detrás del tronco del árbol guía (-7.5, 2, -7.5) visto desde el camino: se ve al rodearlo.
	arbol: { x: -8.65, y: 2, z: -7.6 },
	// En tierra firme junto a la poza de la caída de agua, visible desde arriba.
	agua: { x: 8.45, y: 1, z: -0.4 }
};

/** Altura del centro de la fruta sobre el suelo (por encima del pasto). */
export const ALTURA_FRUTA = 0.32;

/** El arco principal: su vano y el punto con el que se interactúa (los huecos del frente). */
export const ARCO_UMBRAL = { x: 0, y: 2, z: -9, mitad: 1.35, alto: 2.7, frente: { x: 0, y: 3.1, z: -8.55 } };

/** Distancia máxima, desde los ojos, para recoger o activar. */
export const ALCANCE_UMBRAL = 2.4;
/** Qué tan centrado debe estar el objetivo en la mirada (coseno del ángulo). */
const ALINEADO = 0.8;

function libre(terreno: Terreno, obstaculos: readonly Caja[], p: Vec3) {
	const [x, y, z] = [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)];
	if (terreno.esSolido(x, y, z) || terreno.esSolido(x, y + 1, z)) return false;
	if (!terreno.esSolido(x, y - 1, z)) return false;
	return !obstaculos.some(
		(o) => p.x > o.min.x && p.x < o.max.x && p.y > o.min.y - 0.01 && p.y < o.max.y && p.z > o.min.z && p.z < o.max.z
	);
}

/**
 * Dónde está la fruta ahora. Si una edición la enterró o le quitó el suelo, se mueve al sitio libre
 * más cercano (hasta 3 bloques). Si no hay ninguno, da null: se recupera desde la mochila.
 * Nunca toca bloques.
 */
export function posicionManzana(lugar: Lugar, terreno: Terreno, obstaculos: readonly Caja[] = []): Vec3 | null {
	const a = ANCLAS[lugar];
	const fruta = (x: number, y: number, z: number) => ({ x, y: y + ALTURA_FRUTA, z });
	if (libre(terreno, obstaculos, fruta(a.x, a.y, a.z))) return fruta(a.x, a.y, a.z);
	let mejor: Vec3 | null = null;
	let mejorD = Infinity;
	const cx = Math.floor(a.x);
	const cz = Math.floor(a.z);
	for (let dx = -3; dx <= 3; dx++)
		for (let dz = -3; dz <= 3; dz++)
			for (let dy = -2; dy <= 3; dy++) {
				const p = fruta(cx + dx + 0.5, Math.floor(a.y) + dy, cz + dz + 0.5);
				const d = Math.hypot(p.x - a.x, (p.y - ALTURA_FRUTA - a.y) * 1.5, p.z - a.z);
				if (d < mejorD && d <= 3.5 && libre(terreno, obstaculos, p)) {
					mejor = p;
					mejorD = d;
				}
			}
	return mejor;
}

/** Línea de visión de los ojos al punto: sin bloques ni cajas sólidas en medio. */
function seVe(ojo: Vec3, p: Vec3, terreno: Terreno, obstaculos: readonly Caja[]) {
	const d = Math.hypot(p.x - ojo.x, p.y - ojo.y, p.z - ojo.z);
	const pasos = Math.ceil(d / 0.05);
	for (let i = 1; i < pasos; i++) {
		const t = i / pasos;
		if (d * (1 - t) < 0.2) break; // el último tramo es la fruta misma
		const x = ojo.x + (p.x - ojo.x) * t;
		const y = ojo.y + (p.y - ojo.y) * t;
		const z = ojo.z + (p.z - ojo.z) * t;
		if (terreno.esSolido(Math.floor(x), Math.floor(y), Math.floor(z))) return false;
		if (obstaculos.some((o) => x > o.min.x && x < o.max.x && y > o.min.y && y < o.max.y && z > o.min.z && z < o.max.z))
			return false;
	}
	return true;
}

export type Interaccion = { id: IdUmbral; punto: Vec3; distancia: number };

/**
 * Lo que el jugador puede tocar ahora: dentro del alcance, a la vista y en la mirada. Gana el más
 * alineado con la cámara y, si empatan, el más cercano.
 */
export function elegirUmbral(
	ojo: Vec3,
	dir: Vec3,
	estado: EstadoUmbral,
	terreno: Terreno,
	obstaculos: readonly Caja[] = []
): Interaccion | null {
	const largo = Math.hypot(dir.x, dir.y, dir.z);
	if (!largo) return null;
	const candidatos: { id: IdUmbral; punto: Vec3 }[] = [];
	for (const m of faltan(estado)) {
		const p = posicionManzana(m, terreno, obstaculos);
		if (p) candidatos.push({ id: m, punto: p });
	}
	candidatos.push({ id: 'arco', punto: ARCO_UMBRAL.frente });

	let mejor: (Interaccion & { alineado: number }) | null = null;
	for (const c of candidatos) {
		const v = { x: c.punto.x - ojo.x, y: c.punto.y - ojo.y, z: c.punto.z - ojo.z };
		const distancia = Math.hypot(v.x, v.y, v.z);
		if (distancia > ALCANCE_UMBRAL || distancia < 1e-6) continue;
		const alineado = (v.x * dir.x + v.y * dir.y + v.z * dir.z) / (distancia * largo);
		if (alineado < ALINEADO) continue;
		if (!seVe(ojo, c.punto, terreno, obstaculos)) continue;
		const gana = !mejor || alineado > mejor.alineado + 0.02 || (alineado > mejor.alineado - 0.02 && distancia < mejor.distancia);
		if (gana) mejor = { id: c.id, punto: c.punto, distancia, alineado };
	}
	return mejor && { id: mejor.id, punto: mejor.punto, distancia: mejor.distancia };
}

/** Cerca del arco: para activar desde la mochila si su frente quedó tapado. */
export const cercaDelArco = (pies: Vec3) => Math.hypot(pies.x - ARCO_UMBRAL.x, pies.z - ARCO_UMBRAL.z) <= 4;

/** El jugador cruzó el vano del arco entre dos posiciones de los pies (cambio de lado del plano). */
export function cruzaArco(antes: Vec3, despues: Vec3): boolean {
	const a = antes.z - ARCO_UMBRAL.z;
	const b = despues.z - ARCO_UMBRAL.z;
	if (a === 0 || b === 0 || a > 0 === b > 0) return false;
	const t = a / (a - b);
	const x = antes.x + (despues.x - antes.x) * t;
	const y = antes.y + (despues.y - antes.y) * t;
	return Math.abs(x - ARCO_UMBRAL.x) < ARCO_UMBRAL.mitad && y >= ARCO_UMBRAL.y - 0.5 && y < ARCO_UMBRAL.y + ARCO_UMBRAL.alto;
}
