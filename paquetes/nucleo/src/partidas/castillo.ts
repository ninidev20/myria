// Castillo de la Última Campana: un piso del combate (paquete 03 de Arais). Un tutorial corto
// (esquivar, parar y el especial), una horda de duendes con ataques especiales (Asalto y Tijera) y
// el Guardián del Andén con tres ataques que avisan antes de pegar (Barrido, Quiebrasala y Campana
// partida). Al guardián le entra cada golpe: se le ve el retroceso, la barra y la postura. Cuando
// se le rompe la guardia (una parada o la postura llena) aparece el remate guiado, Espejo roto.
//
// El héroe tiene dos especiales que se cargan pegando, parando y esquivando: Remolino de hierro
// (media barra) y Filo relámpago (barra llena). Caer no mata: el héroe se levanta y el piso
// siempre se puede terminar.
//
// Todo pasa en este dispositivo y a paso fijo (sin reloj ni azar), para probarlo igual que se
// juega. La ronda de la mesa solo guarda el resultado.
import { acotar, type Jugador, type Reglas } from './ronda';

// --- La sala (metros; −Z es el rosetón, al norte) ---
export const SALA_CASTILLO = { x0: -7.9, x1: 7.9, z0: -3.1, z1: 8.5 } as const;
export const INICIO_HEROE = { x: 0, z: 6.6 } as const;
export const PUESTO_GUARDIAN = { x: 0, z: -1.2 } as const;

// --- Héroe ---
export const VIDA_HEROE = 5;
const VELOCIDAD = 4.2;
/** Correr (Sprint): manteniendo el botón mientras te mueves. */
export const SPRINT = 7;
/** Tajo: un arco delante del héroe. Se encadenan hasta tres, cada uno distinto. */
export const TAJO = { dura: 0.36, golpe: 0.12, alcance: 1.9, angulo: Math.PI * 0.62, espera: 0.08 } as const;
/** Esquiva: un impulso corto sin recibir golpes. */
export const ESQUIVA = { dura: 0.42, invulnerable: 0.34, velocidad: 9, espera: 0.25 } as const;
/** Parada: hay que levantarla justo antes del golpe. */
export const PARADA = { dura: 0.45, ventana: 0.35 } as const;
const AL_SER_GOLPEADO = 0.45;
const INVULNERABLE_TRAS_GOLPE = 0.8;
const LEVANTARSE = 1.6;

/** La barra de ímpetu: se llena pegando, parando y esquivando a tiempo. */
export const CARGA = { max: 100, tajo: 10, rebote: 5, parada: 30, esquiva: 12 } as const;
/** Remolino de hierro: dos giros. El primero jala a los cercanos, el segundo los saca en abanico. */
export const REMOLINO = { coste: 50, dura: 1.1, jala: 3.6, alcance: 2.6, golpes: [0.55, 0.95] } as const;
/** Filo relámpago: un salto y tres cruces entre los blancos más cercanos. */
export const FILO = { coste: 100, dura: 1.35, salto: 0.3, cruces: [0.45, 0.72, 0.99], alcance: 8 } as const;

/** Altura del héroe en el Filo relámpago (para dibujar el salto; el piso de la partida es plano). */
export function alturaFilo(en: number): number {
	const fin = FILO.cruces[FILO.cruces.length - 1];
	if (en < FILO.salto) return 1.7 * Math.sin(((en / FILO.salto) * Math.PI) / 2);
	if (en < fin) return 1.7 - 0.8 * sat((en - FILO.salto) / (fin - FILO.salto));
	return 0.9 * (1 - sat((en - fin) / (FILO.dura - fin)));
}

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
/** Asalto de duendes: avisan con un anillo donde van a caer, vuelan y caen de a uno. */
export const SALTO = { aviso: 0.8, vuelo: 0.46, radio: 1.15, entre: 0.33 } as const;
/** Tijera de duendes: dos líneas en el piso que se cruzan donde estás; el costado queda libre. */
export const TIJERA = { aviso: 0.95, carrera: 0.32, ancho: 0.6, pasa: 2.6 } as const;

/** Altura de un duende en el Asalto (para dibujar el arco del salto). */
export function alturaSalto(estado: EstadoDuende, en: number): number {
	if (estado !== 'salta' || en < SALTO.aviso || en >= SALTO.aviso + SALTO.vuelo) return 0;
	const f = (en - SALTO.aviso) / SALTO.vuelo;
	return 1.3 * 4 * f * (1 - f);
}

// --- Guardián ---
export type AtaqueGuardian = 'barrido' | 'quiebrasala' | 'campana';
/** Golpes que aguanta el sello del pecho. El último lo rompe siempre el remate. */
export const SELLO_GUARDIAN = 10;
/** Barrido: alcanza todo alrededor. `quieto` es la pausa entre ataques. */
export const BARRIDO = { quieto: 1.4, prepara: 0.9, golpe: 0.45, repone: 1.3, alcance: 3.1 } as const;
/** Quiebrasala: el puño cae donde estabas; anillos que se cierran avisan dónde. */
export const QUIEBRASALA = { prepara: 1.29, golpe: 0.35, repone: 1.5, radio: 2.1, lejos: 4.4 } as const;
/** Campana partida: suena, amaga y suelta una línea larga hacia ti; se esquiva de costado. */
export const CAMPANA = { prepara: 1.75, golpe: 0.3, repone: 1.7, largo: 7.5, ancho: 0.85, fija: 1.05, amago: [0.55, 0.85] } as const;
export const ATAQUES: Record<AtaqueGuardian, { prepara: number; golpe: number; repone: number }> = {
	barrido: BARRIDO,
	quiebrasala: QUIEBRASALA,
	campana: CAMPANA
};
/** Postura: cada golpe la llena; llena, se le rompe la guardia. Baja sola si lo dejas. */
export const POSTURA = { max: 100, guardia: 12, abierto: 8, baja: 16, espera: 1.6, remolino: 20, filo: 34 } as const;
/** El remate guiado (Espejo roto): tres pasos con tiempo de sobra. */
export const REMATE = { ventana: 3.2, final: 4.2, toques: 6, sostener: 1.1, daño: 4, distancia: 1.8 } as const;
/** Radianes por segundo que gira en su sitio (no camina: las botas no se deslizan). */
const GIRO_GUARDIAN = 1.4;
const CUERPO_GUARDIAN = 0.9;

export type AccionHeroe = 'libre' | 'tajo' | 'esquiva' | 'parada' | 'golpeado' | 'caido' | 'remolino' | 'filo' | 'remate';
type Punto = { x: number; z: number };
type BlancoFilo = { duende: number } | { guardian: true } | null;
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
	/** Cuántos golpes del especial ya se aplicaron. */
	golpes: number;
	/** La esquiva va hacia atrás (se pulsó sin dirección). */
	atras: boolean;
	/** Ímpetu, de 0 a CARGA.max. */
	carga: number;
	/** Va corriendo (Sprint). */
	corriendo: boolean;
	/** El recorrido del Filo relámpago: de dónde sale y por dónde cruza. */
	filo: { puntos: Punto[]; blancos: BlancoFilo[] } | null;
};

export type EstadoDuende = 'corre' | 'prepara' | 'golpe' | 'repone' | 'cae' | 'salta' | 'embiste';
export type Duende = {
	id: number;
	tipo: TipoDuende;
	x: number;
	z: number;
	giro: number;
	estado: EstadoDuende;
	en: number;
	/** Para el Asalto y la Tijera: de dónde sale y adónde va. */
	origen?: Punto;
	destino?: Punto;
	pego?: boolean;
};

export type EstadoGuardian = 'dormido' | 'quieto' | 'prepara' | 'golpe' | 'repone' | 'quebrado' | 'cae';
export type Guardian = {
	x: number;
	z: number;
	giro: number;
	estado: EstadoGuardian;
	en: number;
	sello: number;
	ataque: AtaqueGuardian;
	/** Quiebrasala: dónde cae el puño. Campana: un punto en la dirección de la línea. */
	blanco: Punto;
	postura: number;
	/** Cuándo le entró el último golpe (tiempo de la sala; para el destello y el retroceso). */
	golpeado: number;
	ciclo: number;
	/** Cuándo avisó por última vez que el sello resiste (para no repetirlo a cada tajo). */
	resiste: number;
};

/** El remate guiado: 1 esquiva, 2 ataque, 3 repite (o mantén) el ataque. */
export type Remate = {
	paso: 1 | 2 | 3;
	/** Segundos en este paso. */
	en: number;
	toques: number;
	sostenido: number;
	/** Este remate rompe el sello del todo. */
	final: boolean;
	/** Lo último que hizo el héroe y hace cuánto (para su animación). */
	ultimo: 'esquiva' | 'tajo' | null;
	desde: number;
};

export type PasoTutorialCastillo = 'esquiva' | 'parada' | 'especial' | 'listo';
export type Tutorial = { paso: PasoTutorialCastillo; en: number; usado: boolean };

export type FaseCastillo = 'tutorial' | 'horda' | 'duelo' | 'fin';
/** Lo que conviene mostrar o hacer sonar en este paso (una vez). */
export type Suceso =
	| { t: 'tajo'; cadena: number }
	| { t: 'duende-cae'; id: number; x: number; z: number }
	| { t: 'te-pegan'; sinDaño?: boolean }
	| { t: 'caes' }
	| { t: 'te-levantas' }
	| { t: 'oleada'; n: number }
	| { t: 'parada'; contra: 'duende' | 'guardian' }
	| { t: 'rebota'; x: number; z: number }
	| { t: 'golpe-guardian'; x: number; z: number; abierto: boolean }
	| { t: 'sello'; quedan: number }
	| { t: 'sello-resiste' }
	| { t: 'esquivaste' }
	| { t: 'carga-llena'; nivel: 1 | 2 }
	| { t: 'remolino' }
	| { t: 'remolino-golpe'; n: number }
	| { t: 'filo' }
	| { t: 'filo-cruce'; x: number; z: number }
	| { t: 'asalto' }
	| { t: 'aterriza'; x: number; z: number }
	| { t: 'tijera' }
	| { t: 'aviso-guardian'; ataque: AtaqueGuardian }
	| { t: 'impacto-guardian'; ataque: AtaqueGuardian; x: number; z: number }
	| { t: 'guardia-rota' }
	| { t: 'remate-paso'; paso: 1 | 2 | 3 }
	| { t: 'remate-toque'; n: number }
	| { t: 'remate-falla' }
	| { t: 'sello-estalla'; final: boolean }
	| { t: 'tutorial'; paso: PasoTutorialCastillo }
	| { t: 'despierta' }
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
	/** Cuándo puede salir el próximo ataque especial de la horda, y cuál toca. */
	especial: number;
	turnoEspecial: number;
	remate: Remate | null;
	tutorial: Tutorial | null;
};

export type EntradaCastillo = {
	/** Dirección de marcha en el piso (ya girada con la cámara), de largo 0 a 1. */
	x: number;
	z: number;
	tajo?: boolean;
	esquiva?: boolean;
	parada?: boolean;
	remolino?: boolean;
	filo?: boolean;
	/** Botones mantenidos: correr y el ataque (para el paso 3 del remate). */
	correr?: boolean;
	tajoSostenido?: boolean;
};

export function nuevoCastillo(opciones: { tutorial?: boolean } = {}): Castillo {
	const c: Castillo = {
		fase: opciones.tutorial ? 'tutorial' : 'horda',
		t: 0,
		heroe: {
			x: INICIO_HEROE.x,
			z: INICIO_HEROE.z,
			giro: 0,
			vida: VIDA_HEROE,
			accion: 'libre',
			en: 0,
			intocable: 0,
			cadena: 0,
			pego: false,
			golpes: 0,
			atras: false,
			carga: 0,
			corriendo: false,
			filo: null
		},
		duendes: [],
		oleada: 0,
		siguienteId: 1,
		guardian: {
			...PUESTO_GUARDIAN,
			giro: Math.PI,
			estado: 'dormido',
			en: 0,
			sello: SELLO_GUARDIAN,
			ataque: 'barrido',
			blanco: { ...PUESTO_GUARDIAN },
			postura: 0,
			golpeado: -9,
			ciclo: 0,
			resiste: -9
		},
		caidas: 0,
		sucesos: [],
		especial: 0,
		turnoEspecial: 0,
		remate: null,
		tutorial: null
	};
	if (opciones.tutorial) {
		c.tutorial = { paso: 'esquiva', en: 0, usado: false };
		c.sucesos.push({ t: 'tutorial', paso: 'esquiva' });
	} else soltarOleada(c, 0);
	return c;
}

/** Deja el tutorial y empieza la horda desde la primera oleada. */
export function saltarTutorial(c: Castillo) {
	if (c.fase !== 'tutorial') return;
	c.fase = 'horda';
	c.tutorial = null;
	const h = c.heroe;
	h.x = INICIO_HEROE.x;
	h.z = INICIO_HEROE.z;
	h.vida = VIDA_HEROE;
	h.carga = 0;
	h.accion = 'libre';
	h.en = 0;
	h.filo = null;
	soltarOleada(c, 0);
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
	// El primer ataque especial llega cuando ya se aprendió el ritmo de la oleada.
	c.especial = c.t + (n === 0 ? 4.5 : 3.5);
	c.sucesos.push({ t: 'oleada', n: n + 1 });
}

const angulo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const diferencia = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const dentro = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function sat(x: number) {
	return Math.min(1, Math.max(0, x));
}
const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.z - b.z);
const enSala = (p: Punto): Punto => ({
	x: dentro(p.x, SALA_CASTILLO.x0 + 0.4, SALA_CASTILLO.x1 - 0.4),
	z: dentro(p.z, SALA_CASTILLO.z0 + 0.4, SALA_CASTILLO.z1 - 0.4)
});

/** ¿El punto (x, z) queda dentro del arco del tajo? */
export function enArco(h: Pick<Heroe, 'x' | 'z' | 'giro'>, x: number, z: number, alcance: number = TAJO.alcance): boolean {
	const dx = x - h.x;
	const dz = z - h.z;
	const d = Math.hypot(dx, dz);
	if (d > alcance) return false;
	if (d < 0.35) return true;
	return Math.abs(diferencia(angulo(dx, dz), h.giro)) <= TAJO.angulo / 2;
}

/** ¿El punto está en la línea de la Campana partida? */
export function enLineaCampana(g: Pick<Guardian, 'x' | 'z' | 'blanco'>, x: number, z: number): boolean {
	const dx = g.blanco.x - g.x;
	const dz = g.blanco.z - g.z;
	const largo = Math.hypot(dx, dz) || 1;
	const ux = dx / largo;
	const uz = dz / largo;
	const px = x - g.x;
	const pz = z - g.z;
	const a = px * ux + pz * uz;
	const lado = Math.abs(px * uz - pz * ux);
	return a >= 0 && a <= CAMPANA.largo && lado <= CAMPANA.ancho + 0.3;
}

const especialListo = (h: Heroe, cual: 'remolino' | 'filo') => h.carga >= (cual === 'filo' ? FILO.coste : REMOLINO.coste);

/** El héroe puede empezar algo nuevo (o encadenar el tajo al final del anterior). */
function libre(h: Heroe, para: 'tajo' | 'esquiva' | 'parada' | 'especial'): boolean {
	if (h.accion === 'libre') return true;
	if (h.accion === 'tajo') return h.en >= TAJO.dura - (para === 'tajo' || para === 'especial' ? TAJO.espera : 0) - 0.06;
	if (h.accion === 'parada') return para !== 'parada' && h.en >= 0.15;
	return false;
}

function sumarCarga(c: Castillo, n: number) {
	const h = c.heroe;
	const antes = h.carga;
	h.carga = Math.min(CARGA.max, h.carga + n);
	if (antes < REMOLINO.coste && h.carga >= REMOLINO.coste) c.sucesos.push({ t: 'carga-llena', nivel: 1 });
	if (antes < FILO.coste && h.carga >= FILO.coste) c.sucesos.push({ t: 'carga-llena', nivel: 2 });
}

function pegarAlHeroe(c: Castillo, desdeX: number, desdeZ: number, empuje = 0.6) {
	const h = c.heroe;
	if (h.vida <= 0 || c.t < h.intocable) return;
	// Retrocede un poco, alejándose del golpe.
	const dx = h.x - desdeX;
	const dz = h.z - desdeZ;
	const d = Math.hypot(dx, dz) || 1;
	h.x += (dx / d) * empuje;
	h.z += (dz / d) * empuje;
	h.intocable = c.t + INVULNERABLE_TRAS_GOLPE;
	h.filo = null;
	if (c.fase === 'tutorial') {
		// En el tutorial los golpes no quitan vida: solo enseñan.
		h.accion = 'golpeado';
		h.en = 0;
		c.sucesos.push({ t: 'te-pegan', sinDaño: true });
		return;
	}
	h.vida -= 1;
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

/** ¿Este golpe lo evita el héroe? Esquivando (con sus cuadros intocables), parando a tiempo o en un especial. */
function evita(h: Heroe): 'esquiva' | 'parada' | 'especial' | null {
	if (h.accion === 'esquiva' && h.en <= ESQUIVA.invulnerable) return 'esquiva';
	if (h.accion === 'parada' && h.en <= PARADA.ventana) return 'parada';
	if (h.accion === 'filo' || h.accion === 'remolino' || h.accion === 'remate') return 'especial';
	return null;
}

/** Un golpe de enemigo que llega al héroe: lo evita, lo para o lo recibe. */
function recibir(c: Castillo, desde: Punto, empuje = 0.6): 'esquiva' | 'parada' | 'especial' | 'pega' {
	const salvo = evita(c.heroe);
	if (salvo === 'esquiva') {
		c.sucesos.push({ t: 'esquivaste' });
		sumarCarga(c, CARGA.esquiva);
		return 'esquiva';
	}
	if (salvo === 'parada') {
		sumarCarga(c, CARGA.parada);
		return 'parada';
	}
	if (salvo === 'especial') return 'especial';
	pegarAlHeroe(c, desde.x, desde.z, empuje);
	return 'pega';
}

/** Un paso de la sala. Devuelve el mismo objeto, cambiado (se juega a 60 pasos por segundo). */
export function pasoCastillo(c: Castillo, e: EntradaCastillo, dt: number): Castillo {
	c.sucesos = [];
	if (c.fase === 'fin') return c;
	dt = Math.min(dt, 0.05);
	c.t += dt;
	const h = c.heroe;
	h.en += dt;

	if (c.remate) {
		pasoRemate(c, e, dt);
		limitar(c);
		return c;
	}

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
		moverHeroe(c, e, dt);
	}

	// --- Enemigos ---
	if (c.fase === 'duelo') pasoDuelo(c, dt);
	else pasoHorda(c, dt);
	if (c.fase === 'tutorial') pasoTutorial(c, dt);

	limitar(c);
	return c;
}

/** Paredes y el cuerpo del guardián. */
function limitar(c: Castillo) {
	const h = c.heroe;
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
}

function moverHeroe(c: Castillo, e: EntradaCastillo, dt: number) {
	const h = c.heroe;
	if (h.accion === 'golpeado' && h.en >= AL_SER_GOLPEADO) (h.accion = 'libre'), (h.en = 0);
	if (h.accion === 'tajo' && h.en >= TAJO.dura) (h.accion = 'libre'), (h.en = 0), (h.cadena = 0);
	if (h.accion === 'esquiva' && h.en >= ESQUIVA.dura) (h.accion = 'libre'), (h.en = 0);
	if (h.accion === 'parada' && h.en >= PARADA.dura) (h.accion = 'libre'), (h.en = 0);
	if (h.accion === 'remolino' && h.en >= REMOLINO.dura) (h.accion = 'libre'), (h.en = 0);
	if (h.accion === 'filo' && h.en >= FILO.dura) (h.accion = 'libre'), (h.en = 0), (h.filo = null);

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
	} else if (e.filo && libre(h, 'especial') && especialListo(h, 'filo')) {
		empezarFilo(c);
	} else if (e.remolino && libre(h, 'especial') && especialListo(h, 'remolino')) {
		h.carga -= REMOLINO.coste;
		h.accion = 'remolino';
		h.en = 0;
		h.golpes = 0;
		c.sucesos.push({ t: 'remolino' });
	} else if (e.tajo && libre(h, 'tajo')) {
		h.cadena = h.accion === 'tajo' ? (h.cadena + 1) % 3 : 0;
		h.accion = 'tajo';
		h.en = 0;
		h.pego = false;
		if (largo > 0.1) h.giro = angulo(mx, mz);
		else apuntarAlMasCercano(c);
		c.sucesos.push({ t: 'tajo', cadena: h.cadena });
	}

	let vx = 0;
	let vz = 0;
	h.corriendo = false;
	if (h.accion === 'libre' || h.accion === 'parada') {
		h.corriendo = h.accion === 'libre' && !!e.correr && largo > 0.3;
		const v = h.accion === 'parada' ? VELOCIDAD * 0.3 : h.corriendo ? SPRINT : VELOCIDAD;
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
	} else if (h.accion === 'remolino') {
		h.giro += dt * ((Math.PI * 4) / REMOLINO.dura);
	} else if (h.accion === 'filo') {
		moverFilo(c);
	}
	h.x += vx * dt;
	h.z += vz * dt;
}

function apuntarAlMasCercano(c: Castillo) {
	const h = c.heroe;
	let mejor = Infinity;
	const blancos: Punto[] = c.fase === 'duelo' ? [c.guardian] : c.duendes.filter((d) => d.estado !== 'cae');
	for (const b of blancos) {
		const d = distancia(b, h);
		if (d < mejor && d < 4) {
			mejor = d;
			h.giro = angulo(b.x - h.x, b.z - h.z);
		}
	}
}

/** ¿Se le puede dar a este duende ahora? En pleno vuelo del Asalto no. */
const tocable = (d: Duende) => d.estado !== 'cae' && !(d.estado === 'salta' && d.en >= SALTO.aviso);

function empezarFilo(c: Castillo) {
	const h = c.heroe;
	h.carga -= FILO.coste;
	h.accion = 'filo';
	h.en = 0;
	h.golpes = 0;
	const puntos: Punto[] = [{ x: h.x, z: h.z }];
	const blancos: BlancoFilo[] = [null];
	const g = c.guardian;
	if (c.fase === 'duelo' && distancia(g, h) <= FILO.alcance && g.estado !== 'cae') {
		// Tres cruces alrededor del guardián, terminando de frente.
		const base = angulo(h.x - g.x, h.z - g.z);
		for (const a of [base + 2.2, base - 2.2, base]) {
			puntos.push(enSala({ x: g.x - Math.sin(a) * 1.8, z: g.z - Math.cos(a) * 1.8 }));
			blancos.push({ guardian: true });
		}
	} else {
		// De blanco en blanco: el más cercano, después el más cercano a ese, y así.
		let desde: Punto = h;
		const usados = new Set<number>();
		for (let i = 0; i < FILO.cruces.length; i++) {
			let elegido: Duende | null = null;
			let mejor: number = FILO.alcance;
			for (const d of c.duendes) {
				if (usados.has(d.id) || !tocable(d) || d.en < 0) continue;
				const dist = distancia(d, desde);
				if (dist < mejor) (mejor = dist), (elegido = d);
			}
			if (!elegido) break;
			usados.add(elegido.id);
			const dx = elegido.x - desde.x;
			const dz = elegido.z - desde.z;
			const largo = Math.hypot(dx, dz) || 1;
			const pasa = enSala({ x: elegido.x + (dx / largo) * 0.9, z: elegido.z + (dz / largo) * 0.9 });
			puntos.push(pasa);
			blancos.push({ duende: elegido.id });
			desde = pasa;
		}
		if (puntos.length === 1) {
			// Sin blancos cerca: un cruce largo hacia delante.
			puntos.push(enSala({ x: h.x - Math.sin(h.giro) * 5, z: h.z - Math.cos(h.giro) * 5 }));
			blancos.push(null);
		}
	}
	h.filo = { puntos, blancos };
	c.sucesos.push({ t: 'filo' });
}

function moverFilo(c: Castillo) {
	const h = c.heroe;
	const f = h.filo;
	if (!f) return;
	const tramos = f.puntos.length - 1;
	for (let i = 0; i < tramos; i++) {
		const inicio = i === 0 ? FILO.salto : FILO.cruces[i - 1];
		const fin = FILO.cruces[i];
		if (h.en < inicio) break;
		const a = f.puntos[i];
		const b = f.puntos[i + 1];
		const k = sat((h.en - inicio) / (fin - inicio));
		h.x = a.x + (b.x - a.x) * k;
		h.z = a.z + (b.z - a.z) * k;
		if (Math.hypot(b.x - a.x, b.z - a.z) > 0.2) h.giro = angulo(b.x - a.x, b.z - a.z);
		if (h.en >= fin && h.golpes <= i) {
			h.golpes = i + 1;
			c.sucesos.push({ t: 'filo-cruce', x: b.x, z: b.z });
			const blanco = f.blancos[i + 1];
			if (blanco && 'duende' in blanco) {
				const d = c.duendes.find((x) => x.id === blanco.duende);
				if (d && d.estado !== 'cae') tumbar(c, d);
			} else if (blanco) pegarAlGuardian(c, 1, POSTURA.filo, true);
			if (c.remate) return;
		}
	}
}

function tumbar(c: Castillo, d: Duende) {
	d.estado = 'cae';
	d.en = 0;
	c.sucesos.push({ t: 'duende-cae', id: d.id, x: d.x, z: d.z });
}

/** Los golpes del Remolino a la horda (el Filo pega en `moverFilo`). */
function remolinoContraHorda(c: Castillo, dt: number) {
	const h = c.heroe;
	if (h.accion !== 'remolino') return;
	if (h.en < REMOLINO.golpes[0]) {
		// El primer giro jala a los cercanos hacia el héroe.
		for (const d of c.duendes) {
			if (!tocable(d) || d.en < 0) continue;
			const dist = distancia(d, h);
			if (dist > REMOLINO.jala || dist < 0.8) continue;
			const paso = Math.min(dist - 0.8, 4 * dt);
			d.x += ((h.x - d.x) / dist) * paso;
			d.z += ((h.z - d.z) / dist) * paso;
		}
	}
	for (let i = h.golpes; i < REMOLINO.golpes.length; i++) {
		if (h.en < REMOLINO.golpes[i]) break;
		h.golpes = i + 1;
		c.sucesos.push({ t: 'remolino-golpe', n: i + 1 });
		const alcance = REMOLINO.alcance + i * 0.6;
		for (const d of c.duendes) if (tocable(d) && distancia(d, h) <= alcance) tumbar(c, d);
	}
}

function pasoHorda(c: Castillo, dt: number) {
	const h = c.heroe;
	const cortando = h.accion === 'tajo' && !h.pego && h.en >= TAJO.golpe;
	if (cortando) h.pego = true;
	remolinoContraHorda(c, dt);
	for (const d of c.duendes) {
		d.en += dt;
		if (d.estado === 'cae') continue;
		if (cortando && tocable(d) && enArco(h, d.x, d.z)) {
			tumbar(c, d);
			sumarCarga(c, CARGA.tajo);
			continue;
		}
		if (d.en < 0) continue; // todavía no entra (o espera su turno en el Asalto)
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
			if (dist <= ALCANCE_DUENDE + 0.45 && h.accion !== 'caido' && recibir(c, d) === 'parada') {
				// Parar a un duende lo tumba.
				c.sucesos.push({ t: 'parada', contra: 'duende' });
				tumbar(c, d);
			} else if (dist > ALCANCE_DUENDE + 0.45 && h.accion === 'esquiva') {
				// Se apartó esquivando: también cuenta (si no, el entrenamiento no avanza al esquivar lejos).
				c.sucesos.push({ t: 'esquivaste' });
				sumarCarga(c, CARGA.esquiva);
			}
		} else if (d.estado === 'golpe' && d.en >= GOLPE_DUENDE) {
			d.estado = 'repone';
			d.en = 0;
		} else if (d.estado === 'repone' && d.en >= REPONE_DUENDE) {
			d.estado = 'corre';
			d.en = 0;
		} else if (d.estado === 'salta') pasoSalto(c, d);
		else if (d.estado === 'embiste') pasoEmbiste(c, d);
	}
	// No se apilan: se separan un poco entre ellos (los que vuelan o embisten van por su línea).
	const vivos = c.duendes.filter((d) => d.estado !== 'cae' && d.estado !== 'salta' && d.estado !== 'embiste');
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
	if (c.fase === 'tutorial') return;
	especialesDeHorda(c);
	if (c.duendes.length === 0) {
		if (c.oleada + 1 < OLEADAS.length) soltarOleada(c, c.oleada + 1);
		else {
			c.fase = 'duelo';
			c.guardian.estado = 'quieto';
			c.guardian.en = 0;
			c.sucesos.push({ t: 'despierta' });
		}
	}
}

function pasoSalto(c: Castillo, d: Duende) {
	const h = c.heroe;
	const o = d.origen ?? { x: d.x, z: d.z };
	const meta = d.destino ?? { x: h.x, z: h.z };
	if (d.en < SALTO.aviso) {
		d.giro = angulo(meta.x - d.x, meta.z - d.z);
		return;
	}
	if (d.en < SALTO.aviso + SALTO.vuelo) {
		const k = (d.en - SALTO.aviso) / SALTO.vuelo;
		d.x = o.x + (meta.x - o.x) * k;
		d.z = o.z + (meta.z - o.z) * k;
		return;
	}
	d.x = meta.x;
	d.z = meta.z;
	d.estado = 'repone';
	d.en = 0;
	c.sucesos.push({ t: 'aterriza', x: d.x, z: d.z });
	if (h.accion !== 'caido' && distancia(h, d) <= SALTO.radio && recibir(c, d, 0.9) === 'parada') {
		c.sucesos.push({ t: 'parada', contra: 'duende' });
		tumbar(c, d);
	}
}

function pasoEmbiste(c: Castillo, d: Duende) {
	const h = c.heroe;
	const o = d.origen ?? { x: d.x, z: d.z };
	const meta = d.destino ?? { x: h.x, z: h.z };
	if (d.en < TIJERA.aviso) {
		d.giro = angulo(meta.x - o.x, meta.z - o.z);
		return;
	}
	if (d.en < TIJERA.aviso + TIJERA.carrera) {
		const k = (d.en - TIJERA.aviso) / TIJERA.carrera;
		d.x = o.x + (meta.x - o.x) * k;
		d.z = o.z + (meta.z - o.z) * k;
		if (!d.pego && h.accion !== 'caido' && distancia(h, d) <= TIJERA.ancho + 0.25) {
			d.pego = true;
			if (recibir(c, d, 0.8) === 'parada') {
				c.sucesos.push({ t: 'parada', contra: 'duende' });
				tumbar(c, d);
			}
		}
		return;
	}
	d.estado = 'repone';
	d.en = 0;
}

/** El Asalto y la Tijera: de a uno por vez, con pausa entre ellos. */
function especialesDeHorda(c: Castillo) {
	const h = c.heroe;
	if (c.t < c.especial || h.accion === 'caido') return;
	if (c.duendes.some((d) => d.estado === 'salta' || d.estado === 'embiste')) return;
	const libres = c.duendes.filter((d) => d.estado === 'corre' && d.en >= 0 && distancia(d, h) > 2.4);
	const tijera = c.oleada >= 2 && c.turnoEspecial % 2 === 1 && libres.length >= 2;
	if (tijera) {
		for (const d of libres.slice(0, 2)) {
			const dx = h.x - d.x;
			const dz = h.z - d.z;
			const largo = Math.hypot(dx, dz) || 1;
			d.estado = 'embiste';
			d.en = 0;
			d.pego = false;
			d.origen = { x: d.x, z: d.z };
			d.destino = enSala({ x: h.x + (dx / largo) * TIJERA.pasa, z: h.z + (dz / largo) * TIJERA.pasa });
		}
		c.sucesos.push({ t: 'tijera' });
	} else if (libres.length >= 1) {
		// Caen de a uno: en tu sitio y a los lados, con un hueco para salir hacia atrás o adelante.
		const lados = [
			{ x: 0, z: 0 },
			{ x: 1.3, z: -0.4 },
			{ x: -1.3, z: -0.4 }
		];
		const cuantos = Math.min(libres.length, c.oleada === 0 ? 2 : 3);
		libres.slice(0, cuantos).forEach((d, i) => {
			d.estado = 'salta';
			d.en = -i * SALTO.entre;
			d.pego = false;
			d.origen = { x: d.x, z: d.z };
			d.destino = enSala({ x: h.x + lados[i].x, z: h.z + lados[i].z });
		});
		c.sucesos.push({ t: 'asalto' });
	} else return;
	c.turnoEspecial += 1;
	c.especial = c.t + (c.oleada === 0 ? 7 : 5.5);
}

// --- Tutorial ---

function duendeDeEntreno(c: Castillo, x: number, z: number, en = 0): Duende {
	return { id: c.siguienteId++, tipo: 'pizarra', x: dentro(x, -6.5, 6.5), z: dentro(z, -1.5, 7.5), giro: 0, estado: 'corre', en };
}

function pasoTutorial(c: Castillo, dt: number) {
	const t = c.tutorial;
	if (!t) return;
	const h = c.heroe;
	t.en += dt;
	const avanzar = (paso: PasoTutorialCastillo) => {
		t.paso = paso;
		t.en = 0;
		t.usado = false;
		c.sucesos.push({ t: 'tutorial', paso });
	};
	const vivos = c.duendes.filter((d) => d.estado !== 'cae');
	if (t.paso === 'esquiva') {
		if (c.sucesos.some((s) => s.t === 'esquivaste')) avanzar('parada');
		else if (vivos.length === 0) c.duendes.push(duendeDeEntreno(c, h.x + 2.6, h.z - 2.2, c.t > 0.1 ? -0.6 : 0));
	} else if (t.paso === 'parada') {
		if (c.sucesos.some((s) => s.t === 'parada')) avanzar('especial');
		else if (vivos.length === 0) c.duendes.push(duendeDeEntreno(c, h.x - 2.6, h.z - 2.2, -0.6));
	} else if (t.paso === 'especial') {
		if (c.sucesos.some((s) => s.t === 'filo' || s.t === 'remolino')) t.usado = true;
		if (!t.usado && h.carga < CARGA.max && h.accion !== 'filo' && h.accion !== 'remolino') {
			h.carga = CARGA.max;
			c.sucesos.push({ t: 'carga-llena', nivel: 2 });
		}
		if (!t.usado && vivos.length === 0) {
			for (const [dx, dz] of [
				[-2.6, -2.4],
				[0, -3.4],
				[2.6, -2.4]
			])
				c.duendes.push(duendeDeEntreno(c, h.x + dx, h.z + dz, -1));
		}
		if (t.usado && h.accion !== 'filo' && h.accion !== 'remolino') avanzar('listo');
	} else if (t.paso === 'listo' && t.en >= 1.8) {
		saltarTutorial(c);
	}
}

// --- El guardián ---

/** Quita sello (sin bajar de 1: el último lo rompe el remate) y llena la postura. */
function pegarAlGuardian(c: Castillo, sello: number, postura: number, especial = false) {
	const g = c.guardian;
	if (g.estado === 'dormido' || g.estado === 'cae' || g.estado === 'quebrado') return;
	const abierto = g.estado === 'repone' || especial;
	g.golpeado = c.t;
	c.sucesos.push({ t: 'golpe-guardian', x: g.x, z: g.z, abierto });
	if (abierto && sello > 0) {
		const antes = g.sello;
		g.sello = Math.max(1, g.sello - sello);
		if (g.sello < antes) c.sucesos.push({ t: 'sello', quedan: g.sello });
		else if (c.t - g.resiste > 2.5) {
			g.resiste = c.t;
			c.sucesos.push({ t: 'sello-resiste' });
		}
	}
	g.postura = Math.min(POSTURA.max, g.postura + postura);
	if (g.postura >= POSTURA.max) romperGuardia(c);
}

function romperGuardia(c: Castillo) {
	const g = c.guardian;
	const h = c.heroe;
	g.estado = 'quebrado';
	g.en = 0;
	g.postura = 0;
	c.sucesos.push({ t: 'guardia-rota' });
	if (h.accion === 'caido') return;
	h.accion = 'remate';
	h.en = 0;
	h.filo = null;
	c.remate = { paso: 1, en: 0, toques: 0, sostenido: 0, final: g.sello <= REMATE.daño, ultimo: null, desde: 9 };
	c.sucesos.push({ t: 'remate-paso', paso: 1 });
}

function pasoRemate(c: Castillo, e: EntradaCastillo, dt: number) {
	const r = c.remate!;
	const h = c.heroe;
	const g = c.guardian;
	r.en += dt;
	r.desde += dt;
	g.en += dt;
	// El héroe se acomoda delante del guardián, de frente.
	const dx = h.x - g.x;
	const dz = h.z - g.z;
	const d = Math.hypot(dx, dz) || 1;
	const meta = { x: g.x + (dx / d) * REMATE.distancia, z: g.z + (dz / d) * REMATE.distancia };
	const falta = distancia(meta, h);
	if (falta > 0.02) {
		const paso = Math.min(falta, 6 * dt);
		h.x += ((meta.x - h.x) / falta) * paso;
		h.z += ((meta.z - h.z) / falta) * paso;
	}
	h.giro = angulo(g.x - h.x, g.z - h.z);
	const ventana = r.paso === 3 ? REMATE.final : REMATE.ventana;

	if (r.paso === 1 && e.esquiva) {
		r.ultimo = 'esquiva';
		r.desde = 0;
		r.paso = 2;
		r.en = 0;
		c.sucesos.push({ t: 'remate-paso', paso: 2 });
	} else if (r.paso === 2 && e.tajo) {
		r.ultimo = 'tajo';
		r.desde = 0;
		r.paso = 3;
		r.en = 0;
		g.golpeado = c.t;
		c.sucesos.push({ t: 'remate-paso', paso: 3 }, { t: 'golpe-guardian', x: g.x, z: g.z, abierto: true });
	} else if (r.paso === 3) {
		if (e.tajo) {
			r.toques += 1;
			r.ultimo = 'tajo';
			r.desde = 0;
			g.golpeado = c.t;
			c.sucesos.push({ t: 'remate-toque', n: r.toques });
		} else if (e.tajoSostenido) r.sostenido += dt;
		if (r.toques >= REMATE.toques || r.sostenido >= REMATE.sostener) {
			terminarRemate(c);
			return;
		}
	}
	if (r.en >= ventana) {
		// Sin castigo: el guardián se recupera y el duelo sigue (y queda abierto un momento).
		c.remate = null;
		h.accion = 'libre';
		h.en = 0;
		g.estado = 'repone';
		g.ataque = 'barrido';
		g.en = 0;
		c.sucesos.push({ t: 'remate-falla' });
	}
}

function terminarRemate(c: Castillo) {
	const r = c.remate!;
	const h = c.heroe;
	const g = c.guardian;
	c.remate = null;
	h.accion = 'libre';
	h.en = 0;
	h.intocable = c.t + 1;
	g.golpeado = c.t;
	if (r.final || g.sello <= REMATE.daño) {
		g.sello = 0;
		g.estado = 'cae';
		g.en = 0;
		c.fase = 'fin';
		c.sucesos.push({ t: 'sello', quedan: 0 }, { t: 'sello-estalla', final: true }, { t: 'fin' });
		return;
	}
	g.sello -= REMATE.daño;
	g.estado = 'repone';
	g.ataque = 'barrido';
	g.en = 0;
	c.sucesos.push({ t: 'sello', quedan: g.sello }, { t: 'sello-estalla', final: false });
}

/** El próximo ataque: cerca alterna el barrido con los otros; lejos, solo los que llegan lejos. */
function elegirAtaque(c: Castillo): AtaqueGuardian {
	const g = c.guardian;
	const cerca = distancia(g, c.heroe) <= BARRIDO.alcance + 0.3;
	const ciclo: AtaqueGuardian[] = cerca ? ['barrido', 'campana', 'barrido', 'quiebrasala'] : ['quiebrasala', 'campana'];
	const a = ciclo[g.ciclo % ciclo.length];
	g.ciclo += 1;
	return a;
}

function apuntarGuardian(c: Castillo, a: AtaqueGuardian) {
	const g = c.guardian;
	const h = c.heroe;
	const dx = h.x - g.x;
	const dz = h.z - g.z;
	const d = Math.hypot(dx, dz) || 1;
	if (a === 'quiebrasala') {
		const lejos = Math.min(d, QUIEBRASALA.lejos);
		g.blanco = enSala({ x: g.x + (dx / d) * lejos, z: g.z + (dz / d) * lejos });
	} else g.blanco = { x: g.x + (dx / d) * CAMPANA.largo, z: g.z + (dz / d) * CAMPANA.largo };
}

function girarGuardian(g: Guardian, hacia: Punto, rapidez: number, dt: number) {
	const giro = diferencia(angulo(hacia.x - g.x, hacia.z - g.z), g.giro);
	const max = rapidez * dt;
	g.giro += Math.max(-max, Math.min(max, giro));
}

function pasoDuelo(c: Castillo, dt: number) {
	const h = c.heroe;
	const g = c.guardian;
	g.en += dt;

	// Los tajos al guardián: siempre se notan. Abierto quitan sello; con la guardia alta, postura.
	if (h.accion === 'tajo' && !h.pego && h.en >= TAJO.golpe) {
		h.pego = true;
		if (enArco(h, g.x, g.z, TAJO.alcance + CUERPO_GUARDIAN * 0.6)) {
			const abierto = g.estado === 'repone';
			if (!abierto) c.sucesos.push({ t: 'rebota', x: g.x, z: g.z });
			sumarCarga(c, abierto ? CARGA.tajo : CARGA.rebote);
			pegarAlGuardian(c, abierto ? 1 : 0, abierto ? POSTURA.abierto : POSTURA.guardia);
			if (c.remate) return;
		}
	}
	if (h.accion === 'remolino') {
		for (let i = h.golpes; i < REMOLINO.golpes.length; i++) {
			if (h.en < REMOLINO.golpes[i]) break;
			h.golpes = i + 1;
			c.sucesos.push({ t: 'remolino-golpe', n: i + 1 });
			if (distancia(g, h) <= REMOLINO.alcance + CUERPO_GUARDIAN) pegarAlGuardian(c, 1, POSTURA.remolino, true);
			if (c.remate) return;
		}
	}
	if (c.remate) return;
	// Si nadie le pega, la postura baja sola.
	if (c.t - g.golpeado > POSTURA.espera) g.postura = Math.max(0, g.postura - POSTURA.baja * dt);

	const datos = ATAQUES[g.ataque];
	switch (g.estado) {
		case 'dormido':
			g.estado = 'quieto';
			g.en = 0;
			break;
		case 'quieto':
			girarGuardian(g, h, GIRO_GUARDIAN, dt);
			if (g.en >= BARRIDO.quieto && h.accion !== 'caido') {
				g.ataque = elegirAtaque(c);
				apuntarGuardian(c, g.ataque);
				g.estado = 'prepara';
				g.en = 0;
				c.sucesos.push({ t: 'aviso-guardian', ataque: g.ataque });
			}
			break;
		case 'prepara':
			if (g.ataque === 'campana' && g.en < CAMPANA.fija) {
				// Te sigue con la mirada hasta que fija la línea; después ya no la cambia.
				girarGuardian(g, h, 2.6, dt);
				apuntarGuardian(c, 'campana');
			} else if (g.ataque === 'quiebrasala') girarGuardian(g, g.blanco, GIRO_GUARDIAN * 2, dt);
			if (g.en >= datos.prepara) {
				g.estado = 'golpe';
				g.en = 0;
				golpear(c);
			}
			break;
		case 'golpe':
			if (g.en >= datos.golpe) {
				g.estado = 'repone';
				g.en = 0;
			}
			break;
		case 'repone':
			if (g.en >= datos.repone) {
				g.estado = 'quieto';
				g.en = 0;
			}
			break;
		case 'quebrado':
			// Con el héroe en el piso no hay remate: se recupera solo.
			if (g.en >= 2.2) {
				g.estado = 'quieto';
				g.en = 0;
			}
			break;
	}
}

/** El golpe del ataque que estaba preparando. */
function golpear(c: Castillo) {
	const h = c.heroe;
	const g = c.guardian;
	const donde = g.ataque === 'quiebrasala' ? g.blanco : { x: g.x, z: g.z };
	c.sucesos.push({ t: 'impacto-guardian', ataque: g.ataque, x: donde.x, z: donde.z });
	if (h.accion === 'caido') return;
	const alcanza =
		g.ataque === 'barrido'
			? distancia(h, g) <= BARRIDO.alcance
			: g.ataque === 'quiebrasala'
				? distancia(h, g.blanco) <= QUIEBRASALA.radio
				: enLineaCampana(g, h.x, h.z);
	if (!alcanza) return;
	const empuje = g.ataque === 'barrido' ? 0.6 : 1.1;
	if (recibir(c, donde, empuje) === 'parada') {
		c.sucesos.push({ t: 'parada', contra: 'guardian' });
		romperGuardia(c);
	}
}

/** Qué anuncia el guardián ahora (la barra PREPARA · GOLPE · SE REPONE). */
export function avisoGuardian(g: Guardian): 'prepara' | 'golpe' | 'repone' | 'quebrado' | null {
	if (g.estado === 'prepara' || g.estado === 'golpe' || g.estado === 'repone' || g.estado === 'quebrado') return g.estado;
	return null;
}

/**
 * ¿Conviene pulsar Parada ahora? Con `adelanto` (segundos) avisa antes, para dar tiempo a
 * reaccionar: la pantalla resalta el botón un poco antes de que la ventana se abra.
 */
export function momentoDeParar(c: Castillo, adelanto = 0): boolean {
	const g = c.guardian;
	const margen = PARADA.ventana - 0.05 + adelanto;
	if (c.fase === 'duelo' && g.estado === 'prepara') return g.en >= ATAQUES[g.ataque].prepara - margen;
	if (c.fase === 'tutorial' && c.tutorial?.paso === 'parada')
		return c.duendes.some((d) => d.estado === 'prepara' && d.en >= DUENDE[d.tipo].prepara - margen);
	return false;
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
