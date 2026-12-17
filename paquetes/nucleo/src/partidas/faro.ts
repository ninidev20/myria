// Vuelta al Faro: carrera arcade alrededor de un faro. Salida común con cuenta 3, 2, 1, puertas
// en orden y tres vueltas. Cada quien conduce su coche en su pantalla y avisa al anfitrión cuando
// cruza una puerta hacia adelante; el anfitrión solo acepta la que sigue, así que saltarse una,
// ir en reversa o volver a la pista no suma vueltas. La carrera no escribe bloques.
import { AMBAR, JADE, MARFIL, PIZARRA, VIDRIO } from '../bloques';
import { caja } from '../caja';
import type { Plantilla } from '../isla-umbral';
import { Terreno } from '../terreno';
import { acotar, textoCorto, type IdJugador, type Jugador, type Reglas } from './ronda';

export type ConfigFaro = { titulo: string; vueltas: number };
export const FARO_POR_DEFECTO: ConfigFaro = { titulo: 'Vuelta al Faro', vueltas: 3 };
export const VUELTAS = { min: 1, max: 5 } as const;

/** Segundos de la cuenta 3, 2, 1; tras la primera llegada, lo que esperan los demás. */
export const CUENTA_FARO = 3;
export const ESPERA_LLEGADA = 45;
export const LIMITE_CARRERA = 10 * 60;
/** Lo mínimo entre dos puertas: dos avisos seguidos de la misma no cuentan doble. */
export const ENTRE_PUERTAS = 700;

// --- La pista: un estadio (dos rectas y dos curvas) con el faro en medio. ---

export const PISTA = { recta: 36, radio: 12, ancho: 7, margen: 6, puertas: 8 } as const;
const MEDIO = PISTA.ancho / 2;
const C1X = PISTA.margen + MEDIO + PISTA.radio;
const C2X = C1X + PISTA.recta;
const CZ = PISTA.margen + MEDIO + PISTA.radio;
export const ARENA_FARO = { ancho: C1X + C2X, fondo: CZ * 2 };
export const FARO = { x: (C1X + C2X) / 2, z: CZ, radio: 2.4, alto: 12 };
const TRAMO_CURVA = Math.PI * PISTA.radio;
export const LARGO_PISTA = 2 * PISTA.recta + 2 * TRAMO_CURVA;

export type PuntoPista = { x: number; z: number; tx: number; tz: number };

/** El punto del centro de la pista a s metros de la salida (gira a la derecha, como el reloj visto desde arriba en el mapa). */
export function puntoDePista(s: number): PuntoPista {
	const L = LARGO_PISTA;
	let d = ((s % L) + L) % L;
	const R = PISTA.radio;
	if (d < PISTA.recta) return { x: C1X + d, z: CZ + R, tx: 1, tz: 0 };
	d -= PISTA.recta;
	if (d < TRAMO_CURVA) {
		const a = d / R;
		return { x: C2X + R * Math.sin(a), z: CZ + R * Math.cos(a), tx: Math.cos(a), tz: -Math.sin(a) };
	}
	d -= TRAMO_CURVA;
	if (d < PISTA.recta) return { x: C2X - d, z: CZ - R, tx: -1, tz: 0 };
	d -= PISTA.recta;
	const a = d / R;
	return { x: C1X - R * Math.sin(a), z: CZ - R * Math.cos(a), tx: -Math.cos(a), tz: Math.sin(a) };
}

/** Distancia de un punto al centro de la pista (0 = en medio; más de la mitad del ancho = fuera). */
export function distanciaAPista(x: number, z: number): number {
	if (x >= C1X && x <= C2X) return Math.abs(Math.abs(z - CZ) - PISTA.radio);
	const cx = x < C1X ? C1X : C2X;
	return Math.abs(Math.hypot(x - cx, z - CZ) - PISTA.radio);
}

export const enPista = (x: number, z: number) => distanciaAPista(x, z) <= MEDIO;

/** La puerta n (0 es la salida y la meta, en medio de la recta de abajo). */
export function puerta(n: number): PuntoPista {
	return puntoDePista(PISTA.recta / 2 + (n * LARGO_PISTA) / PISTA.puertas);
}

/** El giro (de la cámara) que mira a lo largo de una tangente. Adelante es (−sen giro, −cos giro). */
export const giroDe = (tx: number, tz: number) => Math.atan2(-tx, -tz);

/**
 * Si al ir de (x0, z0) a (x1, z1) se cruzó la puerta n hacia adelante. En reversa no cuenta, y
 * cruzar lejos de la puerta (por el otro lado de la pista) tampoco.
 */
export function cruzaPuerta(n: number, x0: number, z0: number, x1: number, z1: number): boolean {
	const p = puerta(n);
	const antes = (x0 - p.x) * p.tx + (z0 - p.z) * p.tz;
	const despues = (x1 - p.x) * p.tx + (z1 - p.z) * p.tz;
	if (!(antes < 0 && despues >= 0)) return false;
	const lado = Math.abs((x1 - p.x) * -p.tz + (z1 - p.z) * p.tx);
	return lado <= MEDIO + 1.5;
}

/** Dónde arranca cada carril: en fila de a dos, justo pasando la salida, mirando adelante. */
export function salida(carril: number): Coche {
	const p = puerta(0);
	const atras = 2 + Math.floor(carril / 2) * 3;
	const lado = (carril % 2 ? 1 : -1) * 1.6;
	// Normal a la derecha de la marcha: (−tz, tx).
	return { x: p.x + p.tx * atras + -p.tz * lado, z: p.z + p.tz * atras + p.tx * lado, giro: giroDe(p.tx, p.tz), vel: 0 };
}

/** Para volver a la pista: sobre la última puerta pasada, mirando hacia la que sigue. */
export function reaparecer(ultimaPuerta: number): Coche {
	const p = puerta(ultimaPuerta);
	return { x: p.x + p.tx * 0.8, z: p.z + p.tz * 0.8, giro: giroDe(p.tx, p.tz), vel: 0 };
}

// --- El coche: conducción arcade, sin daño ni derrapes de verdad. ---

export type Coche = { x: number; z: number; giro: number; vel: number };
/** −1 a 1 cada uno: acelerar (+) o frenar y retroceder (−); girar a la derecha (+). */
export type Mando = { acelerar: number; girar: number };

export const COCHE = { maxima: 15, fueraDePista: 6, reversa: 5, acelera: 9, frena: 20, roce: 4, giro: 2.3 } as const;

export function conducir(c: Coche, m: Mando, dt: number): Coche {
	let { vel, giro } = c;
	const a = Math.max(-1, Math.min(1, m.acelerar));
	if (a > 0) vel += COCHE.acelera * a * dt;
	else if (a < 0) vel -= (vel > 0.5 ? COCHE.frena : COCHE.acelera * 0.7) * -a * dt;
	else vel -= Math.sign(vel) * Math.min(Math.abs(vel), COCHE.roce * dt);
	// Fuera del asfalto el pasto frena: se puede volver, pero no conviene cortar camino.
	const tope = enPista(c.x, c.z) ? COCHE.maxima : COCHE.fueraDePista;
	if (vel > tope) vel = Math.max(tope, vel - 18 * dt);
	if (vel < -COCHE.reversa) vel = -COCHE.reversa;
	// Gira más cuanto más rápido va (hasta un tope); en reversa, al revés, como un coche.
	const agarre = Math.min(1, Math.abs(vel) / 5) * Math.sign(vel);
	giro -= Math.max(-1, Math.min(1, m.girar)) * COCHE.giro * agarre * dt;
	let x = c.x - Math.sin(giro) * vel * dt;
	let z = c.z - Math.cos(giro) * vel * dt;
	// Bordes de la arena y el faro: se choca blando y se pierde velocidad.
	const min = 0.6;
	if (x < min || x > ARENA_FARO.ancho - min || z < min || z > ARENA_FARO.fondo - min) {
		x = Math.max(min, Math.min(ARENA_FARO.ancho - min, x));
		z = Math.max(min, Math.min(ARENA_FARO.fondo - min, z));
		vel *= 0.3;
	}
	const dx = x - FARO.x;
	const dz = z - FARO.z;
	const d = Math.hypot(dx, dz);
	if (d < FARO.radio + 0.6) {
		const k = (FARO.radio + 0.6) / Math.max(d, 0.01);
		x = FARO.x + dx * k;
		z = FARO.z + dz * k;
		vel *= 0.3;
	}
	return { x, z, giro, vel };
}

// --- Las reglas de la carrera. ---

export type ProgresoFaro = {
	/** Puertas cruzadas en orden; la salida ya cuenta como la primera. */
	pasadas: number;
	/** Reloj del anfitrión al cruzar la última. */
	ultima: number;
	/** Cuándo cruzó la meta final, o null. */
	llegada: number | null;
};

export type EstadoFaro = {
	fase: 'cuenta' | 'juego' | 'fin';
	/** Fin de la cuenta = largada. */
	hasta: number;
	inicio: number;
	vueltas: number;
	jugadores: Jugador[];
	carriles: Record<IdJugador, number>;
	progreso: Record<IdJugador, ProgresoFaro>;
	/** Al terminar: el final de la carrera (para los tiempos de quien no llegó). */
	final: number;
};

export type AccionFaro = { t: 'puerta'; n: number };

export const puertasParaGanar = (vueltas: number) => vueltas * PISTA.puertas + 1;
export const siguientePuerta = (p: ProgresoFaro) => p.pasadas % PISTA.puertas;
/** Vuelta en la que va (1 a vueltas) o las que completó si ya llegó. */
export const vueltaDe = (p: ProgresoFaro, vueltas: number) => Math.min(vueltas, Math.floor((p.pasadas - 1) / PISTA.puertas) + 1);

/** El orden de la carrera: quien llegó antes; si no, quien lleva más puertas y las pasó antes. */
export function posiciones(e: EstadoFaro): IdJugador[] {
	return e.jugadores
		.map((j) => j.id)
		.sort((a, b) => {
			const pa = e.progreso[a];
			const pb = e.progreso[b];
			if (pa.llegada !== null || pb.llegada !== null) return (pa.llegada ?? Infinity) - (pb.llegada ?? Infinity);
			return pb.pasadas - pa.pasadas || pa.ultima - pb.ultima;
		});
}

export function configurarFaro(datos: unknown): ConfigFaro {
	const d = (datos && typeof datos === 'object' ? datos : {}) as Record<string, unknown>;
	return {
		titulo: textoCorto(d.titulo, 40, FARO_POR_DEFECTO.titulo),
		vueltas: acotar(d.vueltas, VUELTAS.min, VUELTAS.max, FARO_POR_DEFECTO.vueltas)
	};
}

const cerrar = (e: EstadoFaro, ahora: number): EstadoFaro => ({ ...e, fase: 'fin', final: ahora });

export const faro: Reglas<ConfigFaro, EstadoFaro, AccionFaro, EstadoFaro> = {
	id: 'vuelta-al-faro',
	version: 1,
	minJugadores: 1,
	maxJugadores: 4,
	configurar: configurarFaro,

	crear(config, jugadores, _semilla, ahora) {
		const lista = jugadores.slice(0, 4);
		const largada = ahora + CUENTA_FARO * 1000;
		return {
			fase: 'cuenta',
			hasta: largada,
			inicio: largada,
			vueltas: config.vueltas,
			jugadores: lista,
			carriles: Object.fromEntries(lista.map((j, i) => [j.id, i])),
			progreso: Object.fromEntries(lista.map((j) => [j.id, { pasadas: 1, ultima: largada, llegada: null }])),
			final: 0
		};
	},

	leerAccion(datos) {
		if (!datos || typeof datos !== 'object') return null;
		const d = datos as Record<string, unknown>;
		return d.t === 'puerta' && typeof d.n === 'number' && Number.isInteger(d.n) && d.n >= 0 && d.n < PISTA.puertas
			? { t: 'puerta', n: d.n }
			: null;
	},

	aplicar(e, quien, a, ahora) {
		const p = e.progreso[quien];
		if (!p || e.fase !== 'juego' || ahora < e.inicio || p.llegada !== null) return null;
		if (a.n !== siguientePuerta(p) || ahora - p.ultima < ENTRE_PUERTAS) return null;
		const pasadas = p.pasadas + 1;
		const llegada = pasadas >= puertasParaGanar(e.vueltas) ? ahora : null;
		const sig = { ...e, progreso: { ...e.progreso, [quien]: { pasadas, ultima: ahora, llegada } } };
		return Object.values(sig.progreso).every((q) => q.llegada !== null) ? cerrar(sig, ahora) : sig;
	},

	avanzar(e, ahora) {
		if (e.fase === 'fin') return e;
		if (e.fase === 'cuenta') return ahora < e.hasta ? e : { ...e, fase: 'juego' };
		const llegadas = Object.values(e.progreso)
			.map((p) => p.llegada)
			.filter((t): t is number => t !== null);
		if (llegadas.length && ahora >= Math.min(...llegadas) + ESPERA_LLEGADA * 1000) return cerrar(e, ahora);
		if (ahora >= e.inicio + LIMITE_CARRERA * 1000) return cerrar(e, ahora);
		return e;
	},

	vista: (e) => e,
	terminada: (e) => e.fase === 'fin'
};

// --- La arena: asfalto con bordillos, pasto alrededor, la línea de salida y el faro. ---

export const CLAVE_ARENA_FARO = 'arena-faro';

export function arenaFaro(): Plantilla {
	const terreno = new Terreno();
	const protegidas = new Set<string>();
	const salidaP = puerta(0);
	for (let x = 0; x < ARENA_FARO.ancho; x++)
		for (let z = 0; z < ARENA_FARO.fondo; z++) {
			const cx = x + 0.5;
			const cz = z + 0.5;
			const d = distanciaAPista(cx, cz);
			let m = JADE;
			if (d <= MEDIO) {
				m = PIZARRA;
				// Bordillo a rayas en las orillas.
				if (d > MEDIO - 1) m = Math.floor((cx + cz) / 2) % 2 ? AMBAR : MARFIL;
				// Línea de salida a cuadros.
				if (Math.abs(cx - salidaP.x) < 1) m = (Math.floor(cz) + Math.floor(cx)) % 2 ? MARFIL : PIZARRA;
			}
			terreno.poner(x, 0, z, m);
			protegidas.add(`${x},0,${z}`);
		}
	// El faro: una torre de 3 × 3 a franjas, con la luz de vidrio arriba.
	const fx = Math.floor(FARO.x) - 1;
	const fz = Math.floor(FARO.z) - 1;
	for (let y = 1; y <= FARO.alto; y++)
		for (let dx = 0; dx < 3; dx++)
			for (let dz = 0; dz < 3; dz++) {
				const m = y === FARO.alto ? VIDRIO : Math.floor((y - 1) / 2) % 2 ? AMBAR : MARFIL;
				terreno.poner(fx + dx, y, fz + dz, m);
				protegidas.add(`${fx + dx},${y},${fz + dz}`);
			}
	const s = salida(0);
	return {
		clave: CLAVE_ARENA_FARO,
		terreno,
		inicio: { x: s.x, y: 1, z: s.z },
		mirada: s.giro,
		obstaculos: [],
		protegidas,
		area: caja(0, 1, 0, ARENA_FARO.ancho, 4, ARENA_FARO.fondo),
		limiteCaida: -8,
		decorado: { estilo: 'arena' }
	};
}
