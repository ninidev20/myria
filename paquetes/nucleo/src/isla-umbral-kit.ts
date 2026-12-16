// Isla Umbral armada con el kit 3D de Arais (`kit-3d-v1`, mapa en `mapa-umbral.ts`).
//
// Es una plantilla nueva: los mundos guardados con la primera isla siguen abriendo aquella.
// Ejes del kit: x al este, z al sur (el norte es −z), y arriba, 1 bloque = 1 m. El suelo del
// núcleo sigue siendo de bloques enteros: las cotas de tercio (los peldaños) son cajas fijas de
// colisión, y losas, bordes, arco, árbol, rocas y plantas son decorado que dibuja la web.
import { BASALTO, JADE, MARFIL, PIZARRA } from './bloques';
import { caja, type Caja } from './caja';
import type { DecoradoKit, Plantilla } from './isla-umbral';
import { AGUA, ALTURAS, COLOCACIONES, INICIO, X_MIN, Z_MIN, BASE_ACANTILADO, type Colocacion } from './mapa-umbral';
import { Terreno } from './terreno';

export const CLAVE_KIT = 'isla-umbral-kit';

/** Cota del suelo en la celda (x, z), o null si es aire. */
export function cota(x: number, z: number): number | null {
	return ALTURAS[z - Z_MIN]?.[x - X_MIN] ?? null;
}

/** Medidas de las piezas que el núcleo necesita (del catálogo del kit). */
const ARCO = { pasoLibre: 2.7, ancho: 4.4, fondo: 0.65, alto: 3.741 } as const;
const TRONCO = { radio: 0.49, alto: 3 } as const;
const ROCAS: Record<string, [number, number, number]> = {
	'roca-p': [0.55, 0.288, 0.42],
	'roca-m': [0.85, 0.451, 0.64],
	'roca-g': [1.3, 0.691, 0.95]
};

/** Celdas que cubre la huella de una losa o peldaño (ancho en x, fondo en z, antes de girar). */
function huellaDe(c: Colocacion): [number, number] {
	const medidas: Record<string, [number, number]> = { 'losa-2x2': [2, 2], 'losa-1x2': [1, 2], escalon: [2, 1] };
	const [a, f] = medidas[c.pieza];
	return c.giro % 180 === 0 ? [a, f] : [f, a];
}

function celdasBajo(c: Colocacion): [number, number][] {
	const [a, f] = huellaDe(c);
	const celdas: [number, number][] = [];
	for (let x = Math.round(c.x - a / 2); x < Math.round(c.x + a / 2); x++)
		for (let z = Math.round(c.z - f / 2); z < Math.round(c.z + f / 2); z++) celdas.push([x, z]);
	return celdas;
}

/** Cuántas celdas hay hasta el aire más cercano (para adelgazar la isla hacia abajo). */
function distanciasAlBorde(): Map<string, number> {
	const dist = new Map<string, number>();
	let frente: [number, number][] = [];
	for (let r = 0; r < ALTURAS.length; r++)
		for (let c = 0; c < ALTURAS[r].length; c++) {
			const x = c + X_MIN;
			const z = r + Z_MIN;
			if (cota(x, z) === null) continue;
			const borde = [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			].some(([dx, dz]) => cota(x + dx, z + dz) === null);
			if (borde) {
				dist.set(`${x},${z}`, 1);
				frente.push([x, z]);
			}
		}
	for (let d = 2; frente.length; d++) {
		const siguiente: [number, number][] = [];
		for (const [x, z] of frente)
			for (const [dx, dz] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			]) {
				const k = `${x + dx},${z + dz}`;
				if (dist.has(k) || cota(x + dx, z + dz) === null) continue;
				dist.set(k, d);
				siguiente.push([x + dx, z + dz]);
			}
		frente = siguiente;
	}
	return dist;
}

export function islaUmbralKit(): Plantilla {
	const terreno = new Terreno();
	const protegidas = new Set<string>();
	const tapadas = new Set<string>();
	const obstaculos: Caja[] = [];

	// Celdas del camino: bajo losas, juntas y peldaños. Su tope es cerámica marfil, fijo.
	const camino = new Set<string>();
	for (const c of COLOCACIONES) {
		if (c.pieza !== 'losa-2x2' && c.pieza !== 'losa-1x2' && c.pieza !== 'escalon') continue;
		for (const [x, z] of celdasBajo(c)) camino.add(`${x},${z}`);
	}

	const dist = distanciasAlBorde();
	for (let r = 0; r < ALTURAS.length; r++)
		for (let col = 0; col < ALTURAS[r].length; col++) {
			const x = col + X_MIN;
			const z = r + Z_MIN;
			const s = cota(x, z);
			if (s === null) continue;
			const arriba = Math.floor(s + 1e-6) - 1; // celda cuyo tope es el suelo entero
			const hondo = Math.min(4, (dist.get(`${x},${z}`) ?? 1) - 1);
			const abajo = BASE_ACANTILADO - hondo;
			const enCamino = camino.has(`${x},${z}`);
			for (let y = abajo; y <= arriba; y++) {
				let valor: number;
				if (y === arriba) valor = enCamino ? MARFIL : JADE;
				else if (y >= arriba - 2) valor = MARFIL;
				else if (y <= abajo + 1) valor = BASALTO;
				else valor = PIZARRA;
				terreno.poner(x, y, z, valor);
			}
			if (enCamino) {
				protegidas.add(`${x},${arriba},${z}`);
				tapadas.add(`${x},${arriba},${z}`);
			}
			// Peldaño de tercio: caja fija desde el suelo entero hasta la cota.
			if (s % 1 > 1e-6) obstaculos.push(caja(x, arriba + 1, z, x + 1, s, z + 1));
		}

	// Poza del labio de la cascada: su agua tapa el pasto.
	for (let x = AGUA.poza.x0; x < AGUA.poza.x1; x++)
		for (let z = AGUA.poza.z0; z < AGUA.poza.z1; z++) {
			const s = cota(x, z);
			if (s !== null) tapadas.add(`${x},${Math.floor(s) - 1},${z}`);
		}

	for (const c of COLOCACIONES) {
		if (c.pieza === 'arco') {
			// Dos pilares; el vano queda libre (sin caja encima del paso).
			const x0 = ARCO.pasoLibre / 2;
			const x1 = ARCO.ancho / 2;
			const z0 = c.z - ARCO.fondo / 2;
			const z1 = c.z + ARCO.fondo / 2;
			obstaculos.push(caja(c.x - x1, c.y, z0, c.x - x0, c.y + ARCO.alto, z1));
			obstaculos.push(caja(c.x + x0, c.y, z0, c.x + x1, c.y + ARCO.alto, z1));
		} else if (c.pieza === 'arbol') {
			// Solo el tronco; bajo la copa se camina.
			const r = TRONCO.radio;
			obstaculos.push(caja(c.x - r, c.y, c.z - r, c.x + r, c.y + TRONCO.alto, c.z + r));
		} else if (c.pieza in ROCAS) {
			// Envolvente un poco menor que la roca, para no chocar con el aire de sus curvas.
			const [a, h, f] = ROCAS[c.pieza];
			obstaculos.push(caja(c.x - a * 0.4, c.y, c.z - f * 0.4, c.x + a * 0.4, c.y + h * 0.9, c.z + f * 0.4));
		}
	}

	const decorado: DecoradoKit = { estilo: 'kit', colocaciones: COLOCACIONES, agua: AGUA, tapadas };

	return {
		clave: CLAVE_KIT,
		terreno,
		inicio: { x: INICIO.x, y: INICIO.y, z: INICIO.z },
		// giro 0 = norte (−z); la dirección es (−sen giro, −cos giro).
		mirada: Math.atan2(-INICIO.mirada[0], -INICIO.mirada[1]),
		obstaculos,
		protegidas,
		area: caja(X_MIN - 8, BASE_ACANTILADO - 10, Z_MIN - 8, X_MIN + 28 + 8, 20, Z_MIN + 24 + 8),
		limiteCaida: -24,
		decorado
	};
}
