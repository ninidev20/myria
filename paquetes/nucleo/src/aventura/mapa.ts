// El mundo de la aventura, `aventura-v1`: un pueblo, un claro con su guardián, un barranco con el
// puente roto y la orilla nueva del otro lado (lámina de Arais en docs/specs/). Son bloques del
// núcleo y piezas del kit de Isla Umbral: no hay nada que descargar para empezar a caminar.
//
// Ejes del kit: x al este, z al sur, y arriba, 1 bloque = 1 m. El suelo del pueblo es la cota 0.
//   oeste: solar · plaza · casas · claro del guardián al norte     este: arco y mirador
import { AMBAR, BASALTO, JADE, MARFIL, PIZARRA, VIDRIO } from '../bloques';
import { caja, type Caja, type Vec3 } from '../caja';
import type { Plantilla } from '../isla-umbral';
import type { Colocacion } from '../mapa-umbral';
import { Terreno } from '../terreno';
import { puenteAbierto, type EstadoAventura, type MapaAventura } from './reglas';
import { ECONOMIA, SOLAR } from './valores';

export const CLAVE_AVENTURA = 'aventura-v1';

/** El barranco: el puente cruza por z = 0, donde las dos orillas son rectas. */
export const BARRANCO = { z0: -28, z1: 22, fondo: -10, agua: -8.7, muro: -4 } as const;

/** El puente: de orilla a orilla, con un tramo que falta en el medio. */
export const PUENTE = { x0: 8, x1: 21, roto0: 11.5, roto1: 17.5, medio: 1.5, baranda: 1.3 } as const;

/** El claro del guardián. */
export const CLARO = { x: -14, z: -18, radio: 6.5, guardian: { x: -14, z: -20 } } as const;

const orillaOeste = (z: number) => 9 + (Math.abs(z + 0.5) < 6 ? 0 : Math.round(Math.sin(z * 0.45) * 1.3));
const orillaEste = (z: number) => 20 + (Math.abs(z + 0.5) < 6 ? 0 : Math.round(Math.sin(z * 0.38 + 2) * 1.4));

const enCirculo = (x: number, z: number, cx: number, cz: number, r: number) => Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < r;

/** Cota del suelo (donde pisan los pies) en la celda, o null si ahí no hay tierra firme. */
export function cotaAventura(x: number, z: number): number | null {
	if (x < orillaOeste(z)) {
		const dz = Math.abs((z + 0.5 + 3) / 25.5) ** 3;
		const dx = x < -8 ? Math.abs((x + 0.5 + 8) / 27) ** 3 : 0;
		if (dz + dx > 1) return null;
		// Dos lomas suaves para que no todo sea plano, cada una con su cristal arriba.
		if (enCirculo(x, z, -28, -16, 3.2) || enCirculo(x, z, 1, 15, 3.2)) return 2;
		if (enCirculo(x, z, -28, -16, 5.8) || enCirculo(x, z, 1, 15, 5.8)) return 1;
		return 0;
	}
	if (x >= orillaEste(z)) {
		if (Math.abs((z + 0.5) / 22) ** 3 + Math.abs((x + 0.5 - 20) / 23) ** 3 > 1) return null;
		return x >= 36 ? 2 : x >= 30 ? 1 : 0;
	}
	return null;
}

type Losa = [x: number, z: number];
const LOSAS: readonly Losa[] = [
	// Plaza.
	...[-17, -15, -13, -11].flatMap((x) => [-3, -1, 1, 3].map((z): Losa => [x, z])),
	// Camino al puente, al claro y al solar.
	...[-9, -7, -5, -3, -1, 1, 3, 5, 7].map((x): Losa => [x, 0]),
	...[-5, -7, -9].map((z): Losa => [-14, z]),
	...[5, 7, 9, 11].map((z): Losa => [-13, z]),
	// Del otro lado, hasta el mirador.
	...[22, 24, 26, 28, 31, 33, 35, 37, 39].map((x): Losa => [x, 0])
];

const suelo = (x: number, z: number) => cotaAventura(Math.floor(x), Math.floor(z)) ?? 0;

const pieza = (id: string, nombre: string, x: number, z: number, mas: Partial<Colocacion> = {}): Colocacion => ({
	id,
	pieza: nombre,
	x,
	y: suelo(x, z),
	z,
	giro: 0,
	...mas
});

const ARBOLES: readonly Losa[] = [
	[-31.5, -3.5],
	[-20.5, -12.5],
	[-6.5, 14.5],
	[4.5, -17.5],
	[4.5, 8.5],
	[-3.5, -22.5],
	[24.5, -7.5],
	[23.5, 9.5],
	[32.5, -12.5],
	[32.5, 11.5],
	[38.5, -7.5]
];
const ROCAS: readonly [string, number, number][] = [
	['roca-g', 6.6, 4.2],
	['roca-m', 5.4, -5.6],
	['roca-m', -32.2, 1.6],
	['roca-p', -9.2, 5.6],
	['roca-g', -22.4, -21.4],
	['roca-m', 3.4, 19.2],
	['roca-m', 23.4, 3.4],
	['roca-g', 28.6, -4.6],
	['roca-p', 32.4, 3.2],
	['roca-m', 35.2, -3.4]
];
const PLANTAS: readonly [string, number, number][] = [
	['roseta-jade', -19.2, 4.2],
	['flores-marfil', -9.3, -4.6],
	['mata-lanzas', 6.4, -3.4],
	['helecho-terraza', 5.6, 3.2],
	['flores-marfil', -19.4, -6.6],
	['roseta-jade', 2.6, 2.4],
	['mata-lanzas', -16.8, -7.4],
	['helecho-terraza', -11.4, -8.6],
	['flores-marfil', -10.6, 10.4],
	['roseta-jade', -31.2, 9.4],
	['helecho-terraza', 22.6, -3.2],
	['flores-marfil', 25.4, 3],
	['mata-lanzas', 29.2, 4.4],
	['roseta-jade', 31.4, -2.8],
	['flores-marfil', 37.4, 3.4]
];

export const COLOCACIONES_AVENTURA: readonly Colocacion[] = [
	...LOSAS.map(([x, z], i) => pieza(`losa-${i}`, 'losa-2x2', x, z)),
	...ARBOLES.map(([x, z], i) => pieza(`arbol-${i}`, 'arbol', x, z, { giro: (i * 77) % 360 })),
	...ROCAS.map(([p, x, z], i) => pieza(`roca-${i}`, p, x, z, { giro: (i * 53) % 360 })),
	...PLANTAS.map(([sprite, x, z], i) => pieza(`planta-${i}`, 'planta', x, z, { sprite })),
	pieza('arco-nuevo', 'arco', 34, 0, { giro: 90 })
];

type Casa = { x: number; z: number; ancho: number; fondo: number; puerta: 'este' | 'sur' | 'norte'; chimenea: Losa };
/** Paredes por fuera, en celdas. El techo a dos aguas corre de este a oeste. */
const CASAS: readonly Casa[] = [
	{ x: -27, z: -7, ancho: 6, fondo: 6, puerta: 'este', chimenea: [-26, -3] },
	{ x: -6, z: -12, ancho: 7, fondo: 6, puerta: 'sur', chimenea: [-1, -8] },
	{ x: -5, z: 4, ancho: 5, fondo: 5, puerta: 'norte', chimenea: [-4, 7] }
];

function levantarCasa(t: Terreno, c: Casa) {
	const x1 = c.x + c.ancho - 1;
	const z1 = c.z + c.fondo - 1;
	const mx = c.x + (c.ancho >> 1);
	const mz = c.z + (c.fondo >> 1);
	const enPuerta = (x: number, z: number) =>
		c.puerta === 'este' ? x === x1 && z === mz : x === mx && z === (c.puerta === 'sur' ? z1 : c.z);
	for (let x = c.x; x <= x1; x++)
		for (let z = c.z; z <= z1; z++) {
			t.poner(x, -1, z, MARFIL);
			const pared = x === c.x || x === x1 || z === c.z || z === z1;
			if (!pared) continue;
			const esquina = (x === c.x || x === x1) && (z === c.z || z === z1);
			for (let y = 0; y < 3; y++) {
				if (enPuerta(x, z) && y < 2) continue;
				const ventana = y === 1 && !esquina && (x === mx || z === mz) && !enPuerta(x, z);
				t.poner(x, y, z, esquina ? AMBAR : ventana ? VIDRIO : MARFIL);
			}
		}
	// Techo escalonado con alero; el hastial (los dos lados) se cierra con pared.
	for (let k = 0; c.z - 1 + k <= z1 + 1 - k; k++)
		for (let x = c.x - 1; x <= x1 + 1; x++)
			for (let z = c.z - 1 + k; z <= z1 + 1 - k; z++) {
				const borde = z === c.z - 1 + k || z === z1 + 1 - k;
				const cumbre = c.z + k >= z1 - k;
				if (borde || cumbre) t.poner(x, 3 + k, z, PIZARRA);
				else if (x === c.x || x === x1) t.poner(x, 3 + k, z, MARFIL);
			}
	const [cx, cz] = c.chimenea;
	for (let y = 3; y < 7; y++) t.poner(cx, y, cz, y === 6 ? BASALTO : MARFIL);
}

const caraSolar = { x: -28, z: 5 };

/** Lo que las reglas necesitan saber de este mundo. */
export const MAPA_AVENTURA: MapaAventura = {
	recursos: (
		[
			// En el lado del pueblo, siempre fuera de la plaza.
			[-28, -16],
			[-31, 3],
			[-24.5, -23.5],
			[-3.5, -18.5],
			[4, -10.5],
			[1, 15],
			[-9.5, 18.5],
			[6.6, 11.5],
			// En la orilla nueva: el premio de cruzar.
			[27, 8],
			[29, -12],
			[38, 6],
			[24, -13]
		] as Losa[]
	).map(([x, z], i) => ({ id: `cristal-${i + 1}`, pos: { x, y: suelo(x, z), z } })),
	comerciante: { x: -11, y: 0, z: -5 },
	solares: [
		{
			id: 'solar-1',
			caja: caja(caraSolar.x, 0, caraSolar.z, caraSolar.x + SOLAR.lado, SOLAR.alto, caraSolar.z + SOLAR.lado),
			precio: ECONOMIA.precioSolar
		}
	],
	puente: { x: 8.5, y: 0, z: 0 },
	precioRecurso: ECONOMIA.precioRecurso,
	reaparicion: ECONOMIA.reaparicion,
	alcance: ECONOMIA.alcance,
	textoLibre: true
};

/** Los demás lugares con nombre: el cartel del solar, la placa y el libro junto al puente. */
export const LUGARES = {
	cartel: { x: -15.2, y: 0, z: 8 },
	placa: { x: 7.4, y: 0, z: 2.7 },
	libro: { x: 7.4, y: 0, z: -2.7 },
	mirador: { x: 39.5, y: 2, z: 0 }
} as const satisfies Record<string, Vec3>;

const ROCA: Record<string, [number, number, number]> = {
	'roca-p': [0.55, 0.288, 0.42],
	'roca-m': [0.85, 0.451, 0.64],
	'roca-g': [1.3, 0.691, 0.95]
};

/** Lo sólido que no son bloques y nunca cambia. */
function obstaculosFijos(): Caja[] {
	const lista: Caja[] = [];
	for (const c of COLOCACIONES_AVENTURA) {
		if (c.pieza === 'arbol') lista.push(caja(c.x - 0.49, c.y, c.z - 0.49, c.x + 0.49, c.y + 3, c.z + 0.49));
		else if (c.pieza in ROCA) {
			const [a, h] = ROCA[c.pieza];
			lista.push(caja(c.x - a * 0.36, c.y, c.z - a * 0.36, c.x + a * 0.36, c.y + h * 0.9, c.z + a * 0.36));
		} else if (c.pieza === 'arco') {
			// Girado: los pilares quedan al norte y al sur del camino.
			for (const s of [-1, 1]) lista.push(caja(c.x - 0.33, c.y, c.z + s * 1.775 - 0.43, c.x + 0.33, c.y + 3.7, c.z + s * 1.775 + 0.43));
		}
	}
	// El mostrador del comerciante, los dos faroles del puente, la placa y el atril.
	lista.push(caja(-12.6, 0, -6.3, -9.4, 1.4, -5.3));
	for (const x of [PUENTE.x0 + 0.2, PUENTE.x1 - 0.2])
		for (const s of [-1, 1]) lista.push(caja(x - 0.45, 0, s * 2.05 - 0.4, x + 0.45, 1.5, s * 2.05 + 0.4));
	return lista;
}

/** El puente: los dos tramos que quedaron, o entero. */
export function obstaculosPuente(abierto: boolean): Caja[] {
	const { x0, x1, roto0, roto1, medio, baranda } = PUENTE;
	const tramos: [number, number][] = abierto ? [[x0, x1]] : [[x0, roto0], [roto1, x1]];
	return tramos.flatMap(([a, b]) => [
		caja(a, -0.35, -medio, b, 0, medio),
		caja(a, 0, -medio - 0.2, b, baranda, -medio),
		caja(a, 0, medio, b, baranda, medio + 0.2)
	]);
}

const CUERPO_GUARDIAN = 1.15;

/** Todo lo sólido según cómo va el mundo: el puente reparado se pisa y el guardián vencido no estorba. */
export function obstaculosAventura(e: Pick<EstadoAventura, 'pieza'>): Caja[] {
	const { x, z } = CLARO.guardian;
	const guardian = e.pieza === 'guardian' ? [caja(x - CUERPO_GUARDIAN, 0, z - CUERPO_GUARDIAN, x + CUERPO_GUARDIAN, 2.6, z + CUERPO_GUARDIAN)] : [];
	return [...obstaculosFijos(), ...obstaculosPuente(puenteAbierto(e as EstadoAventura)), ...guardian];
}

export function aventuraV1(): Plantilla {
	const terreno = new Terreno();
	const tapadas = new Set<string>();
	for (const [lx, lz] of LOSAS)
		for (let x = lx - 1; x <= lx; x++)
			for (let z = lz - 1; z <= lz; z++) tapadas.add(`${x},${suelo(x, z) - 1},${z}`);

	// Bajo las puntas del puente no crece pasto: saldría entre las tablas.
	for (const x of [PUENTE.x0 - 1, PUENTE.x0, PUENTE.x1 - 1, PUENTE.x1])
		for (let z = -2; z < 2; z++) tapadas.add(`${x},${suelo(x, z) - 1},${z}`);

	for (let x = -36; x < 44; x++)
		for (let z = BARRANCO.z0; z < BARRANCO.z1; z++) {
			const s = cotaAventura(x, z);
			if (s === null) {
				// El lecho del río, y al norte el muro por donde cae la cascada.
				if (x < orillaOeste(z) || x >= orillaEste(z)) continue;
				const tope = z < BARRANCO.z0 + 2 ? BARRANCO.muro : BARRANCO.fondo;
				for (let y = BARRANCO.fondo - 1; y < tope; y++) terreno.poner(x, y, z, y === tope - 1 ? PIZARRA : BASALTO);
				continue;
			}
			const orilla = x < orillaOeste(z) ? orillaOeste(z) - 1 - x : x - orillaEste(z);
			// Los acantilados bajan hasta el río; tierra adentro la isla es más delgada.
			const abajo = orilla < 2 ? BARRANCO.fondo - 1 : orilla < 5 ? -7 : -4;
			for (let y = abajo; y < s; y++) {
				let valor: number;
				if (y === s - 1) valor = tapadas.has(`${x},${y},${z}`) ? MARFIL : JADE;
				else if (y >= s - 2) valor = MARFIL;
				else if (y <= abajo + 1) valor = BASALTO;
				else valor = PIZARRA;
				terreno.poner(x, y, z, valor);
			}
		}

	// El claro: piso de pizarra con borde lila, un rombo ámbar en el centro y piedras paradas alrededor.
	for (let x = -22; x < -6; x++)
		for (let z = -27; z < -10; z++) {
			const d = Math.hypot(x + 0.5 - CLARO.x, z + 0.5 - CLARO.z);
			if (d >= CLARO.radio) continue;
			const rombo = Math.abs(x + 0.5 - CLARO.x) + Math.abs(z + 0.5 - CLARO.z);
			terreno.poner(x, -1, z, d > CLARO.radio - 1 ? BASALTO : rombo > 2 && rombo < 3.1 ? AMBAR : PIZARRA);
		}
	for (let i = 0; i < 8; i++) {
		if (i === 2) continue; // por el sur se entra
		const a = (i / 8) * Math.PI * 2;
		const x = Math.floor(CLARO.x + Math.cos(a) * 8);
		const z = Math.floor(CLARO.z + Math.sin(a) * 8);
		for (let y = 0; y < 2 + (i % 3); y++) terreno.poner(x, y, z, BASALTO);
	}

	for (const c of CASAS) levantarCasa(terreno, c);

	return {
		clave: CLAVE_AVENTURA,
		terreno,
		inicio: { x: -16.5, y: 0, z: 1.5 },
		// Hacia el este, un poco al norte: el puesto a la izquierda y el puente roto al fondo.
		mirada: -Math.PI / 2 + 0.18,
		obstaculos: obstaculosAventura({ pieza: 'guardian' }),
		protegidas: new Set(),
		area: caja(-60, -12, -50, 60, 40, 50),
		// Quien cae al río vuelve al pueblo.
		limiteCaida: BARRANCO.agua + 1,
		decorado: { estilo: 'kit', colocaciones: COLOCACIONES_AVENTURA, tapadas }
	};
}
