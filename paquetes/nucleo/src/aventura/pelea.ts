// La pelea con el guardián del claro. Toma del Castillo sus tiempos, alcances y formas de golpe
// (castillo.ts) y deja allá su sala, su horda, su remate y su cámara: aquí pueden pelear varios y
// cada quien se mueve con la física normal del mundo. A paso fijo, sin reloj ni azar.
//
// Lo que hace legible la pelea: cada golpe se anuncia en el piso, el blanco no cambia una vez
// anunciado, y después de pegar el guardián se repone y queda abierto (el tajo quita el doble).
import type { Vec3 } from '../caja';
import {
	ATAQUES,
	BARRIDO,
	CAMPANA,
	enArco,
	enLineaCampana,
	ESQUIVA,
	QUIEBRASALA,
	TAJO,
	type AtaqueGuardian
} from '../partidas/castillo';
import type { IdJugador } from '../partidas/ronda';
import { CLARO } from './mapa';
import { PELEA } from './valores';

type Punto = { x: number; z: number };

export type GuardianClaro = Punto & {
	giro: number;
	estado: 'dormido' | 'quieto' | 'prepara' | 'golpe' | 'repone' | 'cae';
	/** Segundos en este estado. */
	en: number;
	ataque: AtaqueGuardian;
	/** Dónde cae el puño, o un punto en la dirección de la línea. */
	blanco: Punto;
	vida: number;
	max: number;
	/** Cuándo le entró el último golpe (tiempo de la pelea). */
	golpeado: number;
	ciclo: number;
};

export type AccionPelea = 'tajo' | 'esquiva';

export type Luchador = {
	vida: number;
	accion: 'libre' | 'tajo' | 'esquiva' | 'golpeado' | 'caido';
	en: number;
	/** Hasta cuándo no le entran golpes. */
	intocable: number;
	/** Desde cuándo puede dar el próximo tajo. */
	listo: number;
	cadena: number;
	pego: boolean;
	/** Tajos que le entraron al guardián: con uno ya se participó. */
	golpes: number;
};

export type Pelea = {
	t: number;
	guardian: GuardianClaro;
	luchadores: Map<IdJugador, Luchador>;
	/** Segundos sin nadie en el claro. */
	solo: number;
	curando: number;
};

export type SucesoPelea =
	| { t: 'despierta' }
	| { t: 'se-duerme' }
	| { t: 'aviso'; ataque: AtaqueGuardian; x: number; z: number }
	| { t: 'impacto'; ataque: AtaqueGuardian; x: number; z: number }
	| { t: 'tajo'; id: IdJugador; cadena: number }
	| { t: 'acierto'; id: IdJugador; abierto: boolean }
	| { t: 'esquivo'; id: IdJugador }
	/** Le pegaron: `x`, `z` es de dónde vino, para empujarlo hacia el otro lado. */
	| { t: 'te-pegan'; id: IdJugador; x: number; z: number }
	| { t: 'caes'; id: IdJugador }
	| { t: 'al-pueblo'; id: IdJugador }
	| { t: 'vencido'; equipo: IdJugador[] };

/** Tras un golpe: cuánto queda sin poder actuar y cuánto sin que le entre otro. */
const AL_SER_GOLPEADO = 0.35;
const INTOCABLE = 1;
const CUERPO = 0.9;
const GIRO = 1.4;
/** Pausa al despertar, para verlo levantarse antes del primer golpe. */
const DESPERTAR = 1.2;

export const nuevaPelea = (): Pelea => ({
	t: 0,
	guardian: {
		...CLARO.guardian,
		giro: Math.PI,
		estado: 'dormido',
		en: 0,
		ataque: 'barrido',
		blanco: { ...CLARO.guardian },
		vida: PELEA.vidaGuardian,
		max: PELEA.vidaGuardian,
		golpeado: -9,
		ciclo: 0
	},
	luchadores: new Map(),
	solo: 0,
	curando: 0
});

/** Cuánto dura el aviso de cada ataque en el claro. */
export const avisoDelGolpe = (a: AtaqueGuardian) => ATAQUES[a].prepara * PELEA.aviso;

const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.z - b.z);
const angulo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const diferencia = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const luchador = (p: Pelea, id: IdJugador): Luchador => {
	let l = p.luchadores.get(id);
	if (!l) {
		l = { vida: PELEA.vidaJugador, accion: 'libre', en: 0, intocable: 0, listo: 0, cadena: 0, pego: false, golpes: 0 };
		p.luchadores.set(id, l);
	}
	return l;
};

/** Está dentro del claro, a su altura (no en el aire muy por encima). */
export const enClaro = (pies: Vec3) => distancia(pies, CLARO) <= CLARO.radio + 0.4 && Math.abs(pies.y) < 2.5;

/** Un jugador intenta un tajo o una esquiva. Devuelve si pudo. */
export function accionar(p: Pelea, id: IdJugador, que: AccionPelea): boolean {
	const l = luchador(p, id);
	if (l.accion === 'caido' || l.accion === 'golpeado' || l.accion === 'esquiva') return false;
	if (que === 'esquiva') {
		// Esquivar corta el tajo: siempre se puede reaccionar a un aviso.
		if (p.t < l.intocable - INTOCABLE + 0.05) return false;
		Object.assign(l, { accion: 'esquiva', en: 0 });
		return true;
	}
	if (p.t < l.listo) return false;
	l.cadena = l.accion === 'tajo' || p.t - l.listo < 0.4 ? (l.cadena + 1) % 3 : 0;
	Object.assign(l, { accion: 'tajo', en: 0, pego: false, listo: p.t + PELEA.ritmo });
	return true;
}

/** Un paso de `dt` segundos (hasta 0,05; más se recorta). Cambia `p` y devuelve lo que pasó. */
export function pasoPelea(p: Pelea, presentes: ReadonlyMap<IdJugador, { pies: Vec3; giro: number }>, dt: number): SucesoPelea[] {
	const sucesos: SucesoPelea[] = [];
	const g = p.guardian;
	dt = Math.min(Math.max(0, dt), 0.05);
	p.t += dt;
	g.en += dt;
	for (const id of p.luchadores.keys()) if (!presentes.has(id)) p.luchadores.delete(id);

	const dentro: { id: IdJugador; pies: Vec3; l: Luchador }[] = [];
	for (const [id, { pies, giro }] of presentes) {
		const l = luchador(p, id);
		l.en += dt;
		if (l.accion === 'caido') {
			if (l.en >= PELEA.caido) {
				Object.assign(l, { accion: 'libre', en: 0, vida: PELEA.vidaJugador, intocable: p.t + INTOCABLE });
				sucesos.push({ t: 'al-pueblo', id });
			}
			continue;
		}
		if (l.accion === 'tajo') {
			if (!l.pego && l.en >= TAJO.golpe) {
				l.pego = true;
				sucesos.push({ t: 'tajo', id, cadena: l.cadena });
				const alcanza = Math.abs(pies.y) < 2 && enArco({ x: pies.x, z: pies.z, giro }, g.x, g.z, TAJO.alcance + CUERPO * 0.6);
				if (alcanza && g.estado !== 'dormido' && g.estado !== 'cae') {
					const abierto = g.estado === 'repone';
					g.vida = Math.max(0, g.vida - (abierto ? PELEA.tajoAbierto : PELEA.tajo));
					g.golpeado = p.t;
					l.golpes++;
					sucesos.push({ t: 'acierto', id, abierto });
				}
			}
			if (l.en >= TAJO.dura) Object.assign(l, { accion: 'libre', en: 0 });
		} else if (l.accion === 'esquiva' && l.en >= ESQUIVA.dura) Object.assign(l, { accion: 'libre', en: 0 });
		else if (l.accion === 'golpeado' && l.en >= AL_SER_GOLPEADO) Object.assign(l, { accion: 'libre', en: 0 });
		if (enClaro(pies)) dentro.push({ id, pies, l });
		else if (g.estado === 'dormido') l.vida = PELEA.vidaJugador;
	}

	if (g.estado === 'cae') return sucesos;
	if (g.vida <= 0) {
		Object.assign(g, { estado: 'cae', en: 0 });
		const equipo = [...p.luchadores].filter(([id, l]) => l.golpes > 0 || dentro.some((d) => d.id === id)).map(([id]) => id);
		sucesos.push({ t: 'vencido', equipo });
		return sucesos;
	}

	if (g.estado === 'dormido') {
		if (dentro.length) {
			// Más gente, más vida; lo que ya se le había quitado se conserva en proporción.
			const max = PELEA.vidaGuardian + PELEA.vidaPorJugador * (dentro.length - 1);
			Object.assign(g, { vida: Math.max(1, Math.round((g.vida / g.max) * max)), max, estado: 'quieto', en: BARRIDO.quieto - DESPERTAR - 0.4, ciclo: 0 });
			p.solo = 0;
			sucesos.push({ t: 'despierta' });
		} else if ((p.curando += dt) >= PELEA.repone) {
			p.curando = 0;
			g.vida = Math.min(g.max, g.vida + 1);
		}
		return sucesos;
	}
	p.solo = dentro.length ? 0 : p.solo + dt;
	if (p.solo >= PELEA.calma && g.estado === 'quieto') {
		Object.assign(g, { estado: 'dormido', en: 0 });
		p.curando = 0;
		sucesos.push({ t: 'se-duerme' });
		return sucesos;
	}

	const cercano = dentro.reduce<(typeof dentro)[number] | null>((m, d) => (!m || distancia(d.pies, g) < distancia(m.pies, g) ? d : m), null);
	const datos = ATAQUES[g.ataque];
	switch (g.estado) {
		case 'quieto':
			if (!cercano) break;
			girar(g, cercano.pies, GIRO, dt);
			if (g.en >= BARRIDO.quieto) {
				g.ataque = elegir(g, distancia(cercano.pies, g));
				apuntar(g, cercano.pies);
				Object.assign(g, { estado: 'prepara', en: 0 });
				sucesos.push({ t: 'aviso', ataque: g.ataque, ...g.blanco });
			}
			break;
		case 'prepara':
			// La Campana sigue a su blanco un rato y después fija la línea; lo demás ya quedó marcado.
			if (g.ataque === 'campana' && g.en < CAMPANA.fija * PELEA.aviso && cercano) {
				girar(g, cercano.pies, 2.6, dt);
				apuntar(g, cercano.pies);
			} else girar(g, g.blanco, GIRO * 2, dt);
			if (g.en >= avisoDelGolpe(g.ataque)) {
				Object.assign(g, { estado: 'golpe', en: 0 });
				const donde = g.ataque === 'quiebrasala' ? { ...g.blanco } : { x: g.x, z: g.z };
				sucesos.push({ t: 'impacto', ataque: g.ataque, ...donde });
				for (const d of dentro) if (golpeAlcanza(g, d.pies)) recibir(p, d.id, d.l, donde, sucesos);
			}
			break;
		case 'golpe':
			if (g.en >= datos.golpe) Object.assign(g, { estado: 'repone', en: 0 });
			break;
		case 'repone':
			if (g.en >= datos.repone) Object.assign(g, { estado: 'quieto', en: 0 });
			break;
	}
	return sucesos;
}

function recibir(p: Pelea, id: IdJugador, l: Luchador, desde: Punto, sucesos: SucesoPelea[]) {
	if (l.accion === 'esquiva' && l.en <= ESQUIVA.invulnerable) return void sucesos.push({ t: 'esquivo', id });
	if (p.t < l.intocable) return;
	l.vida--;
	l.intocable = p.t + INTOCABLE;
	Object.assign(l, { accion: l.vida > 0 ? 'golpeado' : 'caido', en: 0 });
	sucesos.push({ t: 'te-pegan', id, ...desde });
	if (l.vida <= 0) sucesos.push({ t: 'caes', id });
}

/** ¿El golpe anunciado llega a esos pies? Saltar no esquiva: el aviso del piso dice la verdad. */
export function golpeAlcanza(g: Pick<GuardianClaro, 'x' | 'z' | 'ataque' | 'blanco'>, pies: Vec3): boolean {
	if (Math.abs(pies.y) > 2.5) return false;
	if (g.ataque === 'barrido') return distancia(pies, g) <= BARRIDO.alcance;
	if (g.ataque === 'quiebrasala') return distancia(pies, g.blanco) <= QUIEBRASALA.radio;
	return enLineaCampana(g, pies.x, pies.z);
}

/** Cerca alterna; lejos, solo los que llegan lejos. La Campana aparece cuando ya va perdiendo. */
function elegir(g: GuardianClaro, lejos: number): AtaqueGuardian {
	const furia = g.vida <= g.max * PELEA.furia;
	const cerca = lejos <= BARRIDO.alcance + 0.3;
	const ciclo: AtaqueGuardian[] = cerca
		? furia
			? ['barrido', 'campana', 'quiebrasala']
			: ['barrido', 'barrido', 'quiebrasala']
		: furia
			? ['campana', 'quiebrasala']
			: ['quiebrasala'];
	return ciclo[g.ciclo++ % ciclo.length];
}

function apuntar(g: GuardianClaro, a: Punto) {
	if (g.ataque === 'barrido') {
		g.blanco = { x: g.x, z: g.z };
		return;
	}
	const d = distancia(a, g) || 1;
	const largo = g.ataque === 'campana' ? CAMPANA.largo : d;
	g.blanco = { x: g.x + ((a.x - g.x) / d) * largo, z: g.z + ((a.z - g.z) / d) * largo };
}

function girar(g: GuardianClaro, a: Punto, rapidez: number, dt: number) {
	if (distancia(a, g) < 0.1) return;
	const falta = diferencia(angulo(a.x - g.x, a.z - g.z), g.giro);
	g.giro += Math.max(-rapidez * dt, Math.min(rapidez * dt, falta));
}
