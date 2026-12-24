// Isla Umbral: el primer mundo de prueba de Myria (paquete de Arais, mapa en `ui/mapa.svg`).
//
// Zona jugable de 28 × 24 bloques con tres alturas. Desde la aparición (abajo, mirando al norte)
// se ven el arco de piedra enfrente, el árbol curvo a la izquierda y la cascada a la derecha.
// Un camino ancho de cerámica sube por escalones de un bloque: se recorre sin saltar.
// Ejes: x crece al este (derecha), z crece al sur (hacia la cámara al aparecer), y hacia arriba.
import { AMBAR, BASALTO, JADE, MARFIL, PIZARRA, VIDRIO } from './bloques';
import { caja, type Caja, type Vec3 } from './caja';
import type { AGUA, Colocacion } from './mapa-umbral';
import { Terreno } from './terreno';

export const ANCHO = 28;
export const FONDO = 24;

/** Altura de la última celda con bloque en cada terraza. El jugador se para una más arriba. */
export const NIVEL = { bajo: 0, medio: 2, alto: 4 } as const;

/** Camino central, de x = 12 a 16. */
export const CAMINO = { desde: 12, hasta: 16 } as const;

export type Plantilla = {
	clave: string;
	terreno: Terreno;
	/** Pies del jugador al aparecer y hacia dónde mira (radianes; 0 = norte). */
	inicio: Vec3;
	mirada: number;
	/** Cosas sólidas que no son bloques: el tronco del árbol. */
	obstaculos: Caja[];
	/** Celdas que no se pueden quitar (la plataforma de aparición), como "x,y,z". */
	protegidas: Set<string>;
	/** Dónde se puede construir. */
	area: Caja;
	/** Si los pies bajan de aquí, el jugador vuelve al inicio. */
	limiteCaida: number;
	decorado: Decorado;
};

export type Decorado = DecoradoClasico | DecoradoKit | DecoradoArena;

/** Arena de un juego del catálogo: solo bloques, sin árbol ni cascada. */
export type DecoradoArena = { estilo: 'arena' };

/** Decorado de la primera isla: árbol y cascada hechos con figuras simples. */
export type DecoradoClasico = {
	estilo: 'clasico';
	arbol: { base: Vec3; altura: number };
	cascada: { x: number; z0: number; z1: number; arriba: number; abajo: number };
};

/** Decorado de la isla del kit 3D: piezas instanciadas según la planta de montaje. */
export type DecoradoKit = {
	estilo: 'kit';
	colocaciones: readonly Colocacion[];
	/** Cascada (plano vertical que mira al sur) y la poza de su labio, si las hay. */
	agua?: typeof AGUA;
	/** Celdas cuya cara de arriba queda tapada por una losa, un peldaño o la poza ("x,y,z"). */
	tapadas: ReadonlySet<string>;
};

const INICIO = { x: 14.5, z: 20.5 };
const RADIO_PLATAFORMA = 2.2;

/** Dentro de la silueta redondeada de la isla (superelipse). */
export function dentroDeLaIsla(x: number, z: number): boolean {
	return radio(x, z) <= 1;
}

function radio(x: number, z: number) {
	const dx = (x + 0.5 - ANCHO / 2) / (ANCHO / 2);
	const dz = (z + 0.5 - FONDO / 2) / (FONDO / 2);
	return Math.pow(Math.abs(dx), 3.2) + Math.pow(Math.abs(dz), 3.2);
}

const enCamino = (x: number) => x >= CAMINO.desde && x <= CAMINO.hasta;

/** Borde ondulado entre terrazas, recto junto al camino para que los escalones encajen. */
function ondula(x: number, fase: number) {
	if (x >= CAMINO.desde - 1 && x <= CAMINO.hasta + 1) return 0;
	return Math.round(Math.sin(x * 0.55 + fase) * 1.2);
}

/** Celda superior de la columna (x, z) y su material. */
function superficie(x: number, z: number): { y: number; material: number } {
	const finMedio = 15 + ondula(x, 0.6); // la terraza media llega hasta aquí (hacia el sur)
	const finAlto = 8 + ondula(x, 2.1);

	if (enCamino(x)) {
		// Camino de cerámica marfil, un bloque sobre la pradera, con un escalón de un bloque en
		// cada subida: se recorre entero sin saltar.
		if (z >= 16) return { y: NIVEL.bajo + 1, material: MARFIL };
		if (z === 9) return { y: 3, material: MARFIL };
		const y = z >= 10 ? NIVEL.medio : NIVEL.alto;
		return { y, material: MARFIL };
	}

	const y = z > finMedio ? NIVEL.bajo : z > finAlto ? NIVEL.medio : NIVEL.alto;

	// Explanada para construir: piso de cerámica ámbar en la terraza alta, al este.
	if (y === NIVEL.alto && x >= 19 && x <= 25 && z >= 2 && z <= 7) return { y, material: AMBAR };
	// Canal de la cascada: agua (vidrio turquesa) en la terraza media, hacia el borde este.
	if (y === NIVEL.medio && x >= 22 && z >= 10 && z <= 11) return { y, material: VIDRIO };
	return { y, material: JADE };
}

export function islaUmbral(): Plantilla {
	const terreno = new Terreno();

	for (let x = 0; x < ANCHO; x++) {
		for (let z = 0; z < FONDO; z++) {
			if (!dentroDeLaIsla(x, z)) continue;
			const { y: arriba, material } = superficie(x, z);
			// La isla se adelgaza hacia abajo: más honda en el centro que en el borde.
			const abajo = -3 - Math.round(7 * Math.max(0, 1 - radio(x, z)));
			for (let y = abajo; y <= arriba; y++) {
				let valor: number;
				if (y === arriba) valor = material;
				else if (y >= arriba - 2) valor = MARFIL;
				else if (y <= abajo + 1) valor = BASALTO;
				else valor = PIZARRA;
				terreno.poner(x, y, z, valor);
			}
		}
	}

	// Plataforma redonda de aparición, de cerámica marfil y fija, a la altura del camino: desde
	// ahí se ve por encima de la terraza media (el árbol, el arco y el agua turquesa del canal).
	const protegidas = new Set<string>();
	for (let x = 11; x <= 18; x++) {
		for (let z = 17; z <= 23; z++) {
			if (Math.hypot(x + 0.5 - INICIO.x, z + 0.5 - INICIO.z) > RADIO_PLATAFORMA || !dentroDeLaIsla(x, z)) continue;
			const y = NIVEL.bajo + 1;
			terreno.poner(x, y - 1, z, MARFIL);
			terreno.poner(x, y, z, MARFIL);
			protegidas.add(`${x},${y},${z}`);
		}
	}

	// Arco de piedra al fondo del camino, en la terraza alta.
	const base = NIVEL.alto + 1;
	const zArco = 3;
	for (let y = base; y < base + 4; y++) {
		terreno.poner(CAMINO.desde, y, zArco, MARFIL);
		terreno.poner(CAMINO.hasta, y, zArco, MARFIL);
	}
	for (let x = CAMINO.desde; x <= CAMINO.hasta; x++) terreno.poner(x, base + 4, zArco, MARFIL);
	terreno.poner(CAMINO.desde + 1, base + 3, zArco, MARFIL);
	terreno.poner(CAMINO.hasta - 1, base + 3, zArco, MARFIL);
	terreno.poner(CAMINO.desde - 1, base, zArco, MARFIL);
	terreno.poner(CAMINO.hasta + 1, base, zArco, MARFIL);

	const arbol = { base: { x: 4.5, y: NIVEL.medio + 1, z: 11.5 }, altura: 6 };

	return {
		clave: 'isla-umbral',
		terreno,
		inicio: { x: INICIO.x, y: NIVEL.bajo + 2, z: INICIO.z },
		mirada: 0,
		// Colisión simple del tronco: una columna de un bloque.
		obstaculos: [caja(4, arbol.base.y, 11, 5, arbol.base.y + 4, 12)],
		protegidas,
		area: caja(-8, -14, -8, ANCHO + 8, 24, FONDO + 8),
		limiteCaida: -24,
		decorado: {
			estilo: 'clasico',
			arbol,
			cascada: { x: ANCHO, z0: 10, z1: 12, arriba: NIVEL.medio + 1, abajo: -16 }
		}
	};
}
