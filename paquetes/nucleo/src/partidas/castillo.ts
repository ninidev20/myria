// Castillo de la Última Campana: un piso de prueba del combate (paquete 03 de Arais). Primero
// una horda de duendes chicos que se arrasan, después el Guardián del Andén con un barrido que
// avisa antes de pegar. Se esquiva, se para o se aguanta. Caer no mata: el héroe se levanta y
// el duelo sigue donde iba, así que el piso siempre se puede terminar.
//
// Todo pasa en este dispositivo y a paso fijo (sin reloj ni azar externo), para probarlo igual
// que se juega. La ronda de la mesa solo guarda el resultado.
import { acotar, type Jugador, type Reglas } from './ronda';

// --- La sala (metros; −Z es el rosetón, al norte) ---
export const SALA_CASTILLO = { x0: -7.9, x1: 7.9, z0: -3.1, z1: 8.5 } as const;
export const INICIO_HEROE = { x: 0, z: 6.6 } as const;
export const PUESTO_GUARDIAN = { x: 0, z: -1.2 } as const;

// --- Héroe ---
export const VIDA_HEROE = 5;
const VELOCIDAD = 4.2;
/** Tajo: un arco delante del héroe. */
export const TAJO = { dura: 0.36, golpe: 0.12, alcance: 1.9, angulo: Math.PI * 0.62, espera: 0.08 } as const;
/** Esquiva: un impulso corto sin recibir golpes. */
export const ESQUIVA = { dura: 0.42, invulnerable: 0.34, velocidad: 9, espera: 0.25 } as const;
/** Parada: hay que levantarla justo antes del golpe. */
export const PARADA = { dura: 0.45, ventana: 0.3 } as const;
const AL_SER_GOLPEADO = 0.45;
const INVULNERABLE_TRAS_GOLPE = 0.8;
const LEVANTARSE = 1.6;

// --- Duendes ---
export type TipoDuende = 'musgo' | 'arcilla' | 'pizarra';
const DUENDE: Record<TipoDuende, { velocidad: number; prepara: number }> = {
	musgo: { velocidad: 2.4, prepara: 0.7 },
	arcilla: { velocidad: 2.9, prepara: 0.6 },
	pizarra: { velocidad: 1.9, prepara: 0.85 }
};
/** Cuánto anuncia su golpe cada duende antes de soltarlo (para estirar su animación). */
export const preparaDuende = (tipo: TipoDuende) => DUENDE[tipo].prepara;
/** A esta distancia el duende se para y anuncia el golpe. */
export const ALCANCE_DUENDE = 0.95;
const GOLPE_DUENDE = 0.25;
const REPONE_DUENDE = 0.7;
const CAE_DUENDE = 0.6;
/** Tres oleadas: de a pocos al principio. */
export const OLEADAS: readonly (readonly TipoDuende[])[] = [
	['musgo', 'musgo', 'arcilla', 'pizarra'],
	['arcilla', 'musgo', 'pizarra', 'arcilla', 'musgo'],
	['pizarra', 'arcilla', 'musgo', 'arcilla', 'pizarra', 'musgo']
];

// --- Guardián ---
/** Golpes que aguanta el sello del pecho. */
export const SELLO_GUARDIAN = 8;
/** Fases del barrido (segundos): avisa, pega y queda abierto. Se leen sin efectos. */
export const BARRIDO = { quieto: 1.4, prepara: 0.9, golpe: 0.45, repone: 1.3, alcance: 3.1 } as const;
export const ATURDIDO = 2.2;
/** Radianes por segundo que gira en su sitio. */
const GIRO_GUARDIAN = 1.4;
const CUERPO_GUARDIAN = 0.9;

export type AccionHeroe = 'libre' | 'tajo' | 'esquiva' | 'parada' | 'golpeado' | 'caido';
export type Heroe = {
	x: number;
	z: number;
	/** Hacia dónde mira (0 = hacia −Z, como el resto del juego). */
	giro: number;
	vida: number;
	accion: AccionHeroe;
	/** Segundos desde que empezó la acción. */
	en: number;
	/** Hasta cuándo no le entran golpes (tiempo de la sala). */
	intocable: number;
	/** Cuántos tajos van seguidos (para variar el lado). */
	cadena: number;
	/** Golpe ya aplicado en este tajo. */
	pego: boolean;
	/** La esquiva va hacia atrás (se pulsó sin dirección). */
	atras: boolean;
};

export type EstadoDuende = 'corre' | 'prepara' | 'golpe' | 'repone' | 'cae';
export type Duende = { id: number; tipo: TipoDuende; x: number; z: number; giro: number; estado: EstadoDuende; en: number };

export type EstadoGuardian = 'dormido' | 'quieto' | 'prepara' | 'golpe' | 'repone' | 'aturdido';
export type Guardian = { x: number; z: number; giro: number; estado: EstadoGuardian; en: number; sello: number };

export type FaseCastillo = 'horda' | 'duelo' | 'fin';
/** Lo que conviene mostrar o hacer sonar en este paso (una vez). */
export type Suceso =
	| { t: 'tajo'; cadena: number }
	| { t: 'duende-cae'; id: number }
	| { t: 'te-pegan' }
	| { t: 'caes' }
	| { t: 'te-levantas' }
	| { t: 'oleada'; n: number }
	| { t: 'parada' }
	| { t: 'rebota' }
	| { t: 'sello'; quedan: number }
	| { t: 'esquivaste' }
	| { t: 'fin' };

export type Castillo = {
	fase: FaseCastillo;
	/** Segundos de juego. */
	t: number;
	heroe: Heroe;
	duendes: Duende[];
	oleada: number;
	siguienteId: number;
	guardian: Guardian;
	caidas: number;
	sucesos: Suceso[];
};

export type EntradaCastillo = {
	/** Dirección de marcha en el piso (ya girada con la cámara), de largo 0 a 1. */
	x: number;
	z: number;
	tajo?: boolean;
	esquiva?: boolean;
	parada?: boolean;
};

export function nuevoCastillo(): Castillo {
	const c: Castillo = {
		fase: 'horda',
		t: 0,
		heroe: { x: INICIO_HEROE.x, z: INICIO_HEROE.z, giro: 0, vida: VIDA_HEROE, accion: 'libre', en: 0, intocable: 0, cadena: 0, pego: false, atras: false },
		duendes: [],
		oleada: 0,
		siguienteId: 1,
		guardian: { ...PUESTO_GUARDIAN, giro: Math.PI, estado: 'dormido', en: 0, sello: SELLO_GUARDIAN },
		caidas: 0,
		sucesos: []
	};
	soltarOleada(c, 0);
	return c;
}

/** Puntos de entrada de los duendes: los lados y el fondo, lejos del héroe. */
function soltarOleada(c: Castillo, n: number) {
	c.oleada = n;
	const lista = OLEADAS[n];
	const salidas = [
		{ x: SALA_CASTILLO.x0 + 0.6, z: 1.5 },
		{ x: SALA_CASTILLO.x1 - 0.6, z: 1.5 },
		{ x: -3, z: SALA_CASTILLO.z0 + 0.6 },
		{ x: 3, z: SALA_CASTILLO.z0 + 0.6 },
		{ x: SALA_CASTILLO.x0 + 0.6, z: 5 },
		{ x: SALA_CASTILLO.x1 - 0.6, z: 5 }
	];
	c.duendes = lista.map((tipo, i) => {
		const s = salidas[i % salidas.length];
		return { id: c.siguienteId++, tipo, x: s.x, z: s.z, giro: 0, estado: 'corre', en: -i * 0.35 };
	});
	c.sucesos.push({ t: 'oleada', n: n + 1 });
}

const angulo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const diferencia = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const dentro = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** ¿El punto (x, z) queda dentro del arco del tajo? */
export function enArco(h: Pick<Heroe, 'x' | 'z' | 'giro'>, x: number, z: number, alcance: number = TAJO.alcance): boolean {
	const dx = x - h.x;
	const dz = z - h.z;
	const d = Math.hypot(dx, dz);
	if (d > alcance) return false;
	if (d < 0.35) return true;
	return Math.abs(diferencia(angulo(dx, dz), h.giro)) <= TAJO.angulo / 2;
}

/** El héroe puede empezar algo nuevo (o encadenar el tajo al final del anterior). */
function libre(h: Heroe, para: 'tajo' | 'esquiva' | 'parada'): boolean {
	if (h.accion === 'libre') return true;
	if (h.accion === 'tajo') return h.en >= TAJO.dura - (para === 'tajo' ? TAJO.espera : 0) - 0.06;
	if (h.accion === 'parada') return para !== 'parada' && h.en >= 0.15;
	return false;
}

function pegarAlHeroe(c: Castillo, desdeX: number, desdeZ: number) {
	const h = c.heroe;
	if (h.vida <= 0 || c.t < h.intocable) return;
	h.vida -= 1;
	h.intocable = c.t + INVULNERABLE_TRAS_GOLPE;
	// Retrocede un poco, alejándose del golpe.
	const dx = h.x - desdeX;
	const dz = h.z - desdeZ;
	const d = Math.hypot(dx, dz) || 1;
	h.x += (dx / d) * 0.6;
	h.z += (dz / d) * 0.6;
	if (h.vida <= 0) {
		h.accion = 'caido';
		h.en = 0;
		c.caidas += 1;
		c.sucesos.push({ t: 'caes' });
	} else {
		h.accion = 'golpeado';
		h.en = 0;
		c.sucesos.push({ t: 'te-pegan' });
	}
}

/** ¿Este golpe lo evita el héroe? Esquivando (con sus cuadros intocables) o parando a tiempo. */
function evita(h: Heroe): 'esquiva' | 'parada' | null {
	if (h.accion === 'esquiva' && h.en <= ESQUIVA.invulnerable) return 'esquiva';
	if (h.accion === 'parada' && h.en <= PARADA.ventana) return 'parada';
	return null;
}

/** Un paso de la sala. Devuelve el mismo objeto, cambiado (se juega a 60 pasos por segundo). */
export function pasoCastillo(c: Castillo, e: EntradaCastillo, dt: number): Castillo {
	c.sucesos = [];
	if (c.fase === 'fin') return c;
	dt = Math.min(dt, 0.05);
	c.t += dt;
	const h = c.heroe;
	h.en += dt;

	// --- Acciones del héroe ---
	if (h.accion === 'caido') {
		if (h.en >= LEVANTARSE) {
			// Se levanta con la vida llena; en la horda vuelve a empezar la oleada.
			h.vida = VIDA_HEROE;
			h.accion = 'libre';
			h.en = 0;
			h.intocable = c.t + 1.2;
			if (c.fase === 'horda') {
				h.x = INICIO_HEROE.x;
				h.z = INICIO_HEROE.z;
				soltarOleada(c, c.oleada);
			} else {
				// En el duelo el sello no se cura: el piso siempre se puede terminar.
				h.x = dentro(h.x, -3, 3);
				h.z = Math.max(h.z, c.guardian.z + BARRIDO.alcance + 1.2);
			}
			c.sucesos.push({ t: 'te-levantas' });
		}
	} else {
		if (h.accion === 'golpeado' && h.en >= AL_SER_GOLPEADO) (h.accion = 'libre'), (h.en = 0);
		if (h.accion === 'tajo' && h.en >= TAJO.dura) (h.accion = 'libre'), (h.en = 0), (h.cadena = 0);
		if (h.accion === 'esquiva' && h.en >= ESQUIVA.dura) (h.accion = 'libre'), (h.en = 0);
		if (h.accion === 'parada' && h.en >= PARADA.dura) (h.accion = 'libre'), (h.en = 0);

		const largo = Math.hypot(e.x, e.z);
		const mx = largo > 1 ? e.x / largo : e.x;
		const mz = largo > 1 ? e.z / largo : e.z;
		if (e.esquiva && libre(h, 'esquiva')) {
			h.accion = 'esquiva';
			h.en = 0;
			// Sin dirección, se esquiva hacia atrás.
			h.atras = largo <= 0.1;
			if (!h.atras) h.giro = angulo(mx, mz);
		} else if (e.parada && libre(h, 'parada')) {
			h.accion = 'parada';
			h.en = 0;
		} else if (e.tajo && libre(h, 'tajo')) {
			h.cadena = h.accion === 'tajo' ? h.cadena + 1 : 0;
			h.accion = 'tajo';
			h.en = 0;
			h.pego = false;
			if (largo > 0.1) h.giro = angulo(mx, mz);
			else apuntarAlMasCercano(c);
			c.sucesos.push({ t: 'tajo', cadena: h.cadena });
		}

		let vx = 0;
		let vz = 0;
		if (h.accion === 'libre' || h.accion === 'parada') {
			const v = h.accion === 'parada' ? VELOCIDAD * 0.3 : VELOCIDAD;
			vx = mx * v;
			vz = mz * v;
			if (largo > 0.1 && h.accion === 'libre') h.giro = angulo(mx, mz);
		} else if (h.accion === 'tajo') {
			// Un paso corto hacia delante al cortar.
			const v = h.en < TAJO.golpe ? 1.6 : 0;
			vx = -Math.sin(h.giro) * v;
			vz = -Math.cos(h.giro) * v;
		} else if (h.accion === 'esquiva') {
			const v = ESQUIVA.velocidad * (1 - h.en / ESQUIVA.dura);
			const sentido = h.atras ? -1 : 1;
			vx = -Math.sin(h.giro) * v * sentido;
			vz = -Math.cos(h.giro) * v * sentido;
		}
		h.x += vx * dt;
		h.z += vz * dt;
	}

	// --- Duendes ---
	if (c.fase === 'horda') pasoHorda(c, dt);
	else pasoDuelo(c, dt);

	// Paredes y el cuerpo del guardián.
	h.x = dentro(h.x, SALA_CASTILLO.x0, SALA_CASTILLO.x1);
	h.z = dentro(h.z, SALA_CASTILLO.z0, SALA_CASTILLO.z1);
	const g = c.guardian;
	const gx = h.x - g.x;
	const gz = h.z - g.z;
	const gd = Math.hypot(gx, gz);
	if (gd < CUERPO_GUARDIAN && gd > 1e-6) {
		h.x = g.x + (gx / gd) * CUERPO_GUARDIAN;
		h.z = g.z + (gz / gd) * CUERPO_GUARDIAN;
	}
	return c;
}

function apuntarAlMasCercano(c: Castillo) {
	const h = c.heroe;
	let mejor = Infinity;
	const blancos: { x: number; z: number }[] =
		c.fase === 'duelo' ? [c.guardian] : c.duendes.filter((d) => d.estado !== 'cae');
	for (const b of blancos) {
		const d = Math.hypot(b.x - h.x, b.z - h.z);
		if (d < mejor && d < 4) {
			mejor = d;
			h.giro = angulo(b.x - h.x, b.z - h.z);
		}
	}
}

function pasoHorda(c: Castillo, dt: number) {
	const h = c.heroe;
	const cortando = h.accion === 'tajo' && !h.pego && h.en >= TAJO.golpe;
	if (cortando) h.pego = true;
	for (const d of c.duendes) {
		d.en += dt;
		if (d.estado === 'cae') continue;
		if (cortando && enArco(h, d.x, d.z)) {
			d.estado = 'cae';
			d.en = 0;
			c.sucesos.push({ t: 'duende-cae', id: d.id });
			continue;
		}
		if (d.en < 0) continue; // todavía no entra
		const dx = h.x - d.x;
		const dz = h.z - d.z;
		const dist = Math.hypot(dx, dz);
		const datos = DUENDE[d.tipo];
		if (d.estado === 'corre') {
			d.giro = angulo(dx, dz);
			if (h.accion === 'caido') continue;
			if (dist <= ALCANCE_DUENDE) {
				d.estado = 'prepara';
				d.en = 0;
			} else {
				const paso = Math.min(dist - ALCANCE_DUENDE * 0.9, datos.velocidad * dt);
				d.x += (dx / dist) * paso;
				d.z += (dz / dist) * paso;
			}
		} else if (d.estado === 'prepara' && d.en >= datos.prepara) {
			d.estado = 'golpe';
			d.en = 0;
			if (dist <= ALCANCE_DUENDE + 0.45 && h.accion !== 'caido') {
				const salvo = evita(h);
				if (salvo === 'esquiva') c.sucesos.push({ t: 'esquivaste' });
				else if (salvo === 'parada') {
					// Parar a un duende lo tumba.
					d.estado = 'cae';
					c.sucesos.push({ t: 'parada' }, { t: 'duende-cae', id: d.id });
				} else pegarAlHeroe(c, d.x, d.z);
			}
		} else if (d.estado === 'golpe' && d.en >= GOLPE_DUENDE) {
			d.estado = 'repone';
			d.en = 0;
		} else if (d.estado === 'repone' && d.en >= REPONE_DUENDE) {
			d.estado = 'corre';
			d.en = 0;
		}
	}
	// No se apilan: se separan un poco entre ellos.
	const vivos = c.duendes.filter((d) => d.estado !== 'cae');
	for (let i = 0; i < vivos.length; i++)
		for (let j = i + 1; j < vivos.length; j++) {
			const a = vivos[i];
			const b = vivos[j];
			const dx = b.x - a.x;
			const dz = b.z - a.z;
			const d = Math.hypot(dx, dz);
			if (d < 0.7 && d > 1e-6) {
				const empuje = (0.7 - d) / 2;
				a.x -= (dx / d) * empuje;
				a.z -= (dz / d) * empuje;
				b.x += (dx / d) * empuje;
				b.z += (dz / d) * empuje;
			}
		}
	c.duendes = c.duendes.filter((d) => d.estado !== 'cae' || d.en < CAE_DUENDE);
	if (c.duendes.length === 0) {
		if (c.oleada + 1 < OLEADAS.length) soltarOleada(c, c.oleada + 1);
		else {
			c.fase = 'duelo';
			c.guardian.estado = 'quieto';
			c.guardian.en = 0;
		}
	}
}

function pasoDuelo(c: Castillo, dt: number) {
	const h = c.heroe;
	const g = c.guardian;
	g.en += dt;
	const dx = h.x - g.x;
	const dz = h.z - g.z;

	// Los tajos al guardián: solo entran cuando queda abierto.
	if (h.accion === 'tajo' && !h.pego && h.en >= TAJO.golpe) {
		h.pego = true;
		if (enArco(h, g.x, g.z, TAJO.alcance + CUERPO_GUARDIAN * 0.6)) {
			if (g.estado === 'repone' || g.estado === 'aturdido') {
				g.sello = Math.max(0, g.sello - (g.estado === 'aturdido' ? 2 : 1));
				c.sucesos.push({ t: 'sello', quedan: g.sello });
				if (g.sello === 0) {
					c.fase = 'fin';
					c.sucesos.push({ t: 'fin' });
					return;
				}
			} else c.sucesos.push({ t: 'rebota' });
		}
	}

	switch (g.estado) {
		case 'dormido':
			g.estado = 'quieto';
			g.en = 0;
			break;
		case 'quieto': {
			// No camina (las botas no se deslizan): gira despacio en su andén hacia el héroe.
			const giro = diferencia(angulo(dx, dz), g.giro);
			const max = GIRO_GUARDIAN * dt;
			g.giro += Math.max(-max, Math.min(max, giro));
			if (g.en >= BARRIDO.quieto && h.accion !== 'caido') {
				g.estado = 'prepara';
				g.en = 0;
			}
			break;
		}
		case 'prepara':
			if (g.en >= BARRIDO.prepara) {
				g.estado = 'golpe';
				g.en = 0;
				barrer(c);
			}
			break;
		case 'golpe':
			if (g.en >= BARRIDO.golpe) {
				g.estado = 'repone';
				g.en = 0;
			}
			break;
		case 'repone':
			if (g.en >= BARRIDO.repone) {
				g.estado = 'quieto';
				g.en = 0;
			}
			break;
		case 'aturdido':
			if (g.en >= ATURDIDO) {
				g.estado = 'quieto';
				g.en = 0;
			}
			break;
	}
}

/** El barrido: alcanza todo alrededor del guardián hasta su alcance, salvo que lo evites. */
function barrer(c: Castillo) {
	const h = c.heroe;
	const g = c.guardian;
	if (h.accion === 'caido') return;
	if (Math.hypot(h.x - g.x, h.z - g.z) > BARRIDO.alcance) return;
	const salvo = evita(h);
	if (salvo === 'esquiva') c.sucesos.push({ t: 'esquivaste' });
	else if (salvo === 'parada') {
		g.estado = 'aturdido';
		g.en = 0;
		c.sucesos.push({ t: 'parada' });
	} else pegarAlHeroe(c, g.x, g.z);
}

/** Qué anuncia el guardián ahora (la barra PREPARA · GOLPE · SE REPONE). */
export function avisoGuardian(g: Guardian): 'prepara' | 'golpe' | 'repone' | 'aturdido' | null {
	if (g.estado === 'prepara' || g.estado === 'golpe' || g.estado === 'repone' || g.estado === 'aturdido') return g.estado;
	return null;
}

// --- La ronda de la mesa: solo guarda el resultado del piso ---

export type ConfigCastillo = Record<string, never>;
export type ResultadoCastillo = { segundos: number; caidas: number };
export type EstadoRondaCastillo = { fase: 'juego' | 'fin'; resultado: ResultadoCastillo | null };
export type AccionCastillo = { t: 'fin'; segundos: number; caidas: number };

export const castillo: Reglas<ConfigCastillo, EstadoRondaCastillo, AccionCastillo, EstadoRondaCastillo> = {
	id: 'castillo',
	version: 1,
	minJugadores: 1,
	maxJugadores: 1,
	configurar: () => ({}),
	crear: (_c: ConfigCastillo, _j: readonly Jugador[]) => ({ fase: 'juego', resultado: null }),
	leerAccion(datos) {
		const a = datos as Partial<AccionCastillo> | null;
		if (!a || typeof a !== 'object' || a.t !== 'fin') return null;
		return { t: 'fin', segundos: acotar(a.segundos, 0, 36000, 0, false), caidas: acotar(a.caidas, 0, 999, 0) };
	},
	aplicar(estado, _quien, accion) {
		if (estado.fase === 'fin') return null;
		return { fase: 'fin', resultado: { segundos: accion.segundos, caidas: accion.caidas } };
	},
	avanzar: (estado) => estado,
	vista: (estado) => estado,
	terminada: (estado) => estado.fase === 'fin'
};
