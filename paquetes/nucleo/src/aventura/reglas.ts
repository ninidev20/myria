// Las reglas de la aventura, el mundo principal de Myria (docs/specs/mundo-principal.md).
//
// Funciones puras, sin pantalla ni red. Las usa igual quien tenga la autoridad: el navegador
// propio (a solas), el del anfitrión (con amigos) o el servidor (mundo global). Un jugador manda
// INTENCIONES («recoger», «comprar»), nunca resultados; aquí se decide si valen. Cada intención
// da un estado nuevo completo o deja el anterior intacto: no existe el cobro sin la compra.
import type { Caja, Vec3 } from '../caja';
import type { IdJugador } from '../partidas/ronda';

export const VERSION_AVENTURA = 1;

/** Lo que no cambia mientras se juega: dónde está cada cosa y cuánto vale. */
export type MapaAventura = {
	recursos: readonly { id: string; pos: Vec3 }[];
	comerciante: Vec3;
	solares: readonly { id: string; caja: Caja; precio: number }[];
	/** Dónde se pone la pieza que falta. */
	puente: Vec3;
	precioRecurso: number;
	/** Milisegundos hasta que un recurso recogido vuelve a salir. */
	reaparicion: number;
	alcance: number;
	/** Crónicas de texto libre: solo en mundos propios o de amigos, no en el global (ADR 0007). */
	textoLibre: boolean;
};

export type Personaje = {
	apodo: string;
	saldo: number;
	recursos: number;
	/** Número de su última intención aceptada. Se guarda: repetirla tras un reinicio tampoco vale. */
	ultima: number;
};

/** Quién participó, con el apodo que tenía ese día: el crédito no cambia si luego se lo cambia. */
export type Participante = { id: IdJugador; apodo: string };

/** Algo que pasó. Los hechos solo se agregan: nadie los edita ni los borra. */
export type Hecho = { id: number; tipo: 'guardian-vencido' | 'puente-reparado'; cuando: number; participantes: Participante[] };

/** Lo que alguien cuenta sobre un hecho. Se puede reescribir sin tocar el hecho. */
export type Cronica = { hecho: number; autor: Participante; texto: string; cuando: number };

export type EstadoAventura = {
	v: typeof VERSION_AVENTURA;
	personajes: Record<IdJugador, Personaje>;
	/** Recursos recogidos y cuándo vuelven. */
	agotados: Record<string, number>;
	solares: Record<string, IdJugador>;
	/** Dónde está la pieza que falta del puente: la tiene el guardián, se ganó o ya está puesta. */
	pieza: 'guardian' | 'disponible' | 'puesta';
	hechos: Hecho[];
	cronicas: Cronica[];
};

export type Intencion =
	| { t: 'recoger'; recurso: string }
	| { t: 'vender' }
	| { t: 'comprar'; solar: string }
	| { t: 'reparar' }
	| { t: 'escribir'; hecho: number; texto: string };

export type MotivoAventura =
	| 'desconocido'
	| 'repetida'
	| 'lejos'
	| 'agotado'
	| 'sin-recursos'
	| 'sin-saldo'
	| 'con-dueno'
	| 'sin-pieza'
	| 'ya-reparado'
	| 'no-participo'
	| 'sin-texto-libre';

export type ResultadoAventura = { ok: true; estado: EstadoAventura } | { ok: false; motivo: MotivoAventura };

export const LARGO_CRONICA = 600;

const no = (motivo: MotivoAventura): ResultadoAventura => ({ ok: false, motivo });
const tiene = (o: object, clave: string) => Object.hasOwn(o, clave);
const cerca = (a: Vec3, b: Vec3, alcance: number) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= alcance;

/** Un identificador que se puede usar de clave: corto y sin nombres raros como `__proto__`. */
export const idValido = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9-]{1,64}$/i.test(x);

export const aventuraNueva = (): EstadoAventura => ({
	v: VERSION_AVENTURA,
	personajes: {},
	agotados: {},
	solares: {},
	pieza: 'guardian',
	hechos: [],
	cronicas: []
});

/** Entra un jugador: nuevo, o el mismo de antes con sus cosas (y quizá otro apodo). */
export function entrarAventura(e: EstadoAventura, id: IdJugador, apodo: string): EstadoAventura {
	const antes = tiene(e.personajes, id) ? e.personajes[id] : { saldo: 0, recursos: 0, ultima: 0 };
	return { ...e, personajes: { ...e.personajes, [id]: { ...antes, apodo } } };
}

/** Lee una intención que llega por la red; null si no tiene la forma esperada. */
export function leerIntencion(datos: unknown): Intencion | null {
	if (typeof datos !== 'object' || datos === null) return null;
	const d = datos as Record<string, unknown>;
	switch (d.t) {
		case 'recoger':
			return idValido(d.recurso) ? { t: 'recoger', recurso: d.recurso } : null;
		case 'comprar':
			return idValido(d.solar) ? { t: 'comprar', solar: d.solar } : null;
		case 'vender':
		case 'reparar':
			return { t: d.t };
		case 'escribir': {
			if (typeof d.texto !== 'string' || !Number.isSafeInteger(d.hecho)) return null;
			// eslint-disable-next-line no-control-regex
			const texto = d.texto.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, LARGO_CRONICA).trim();
			return texto ? { t: 'escribir', hecho: d.hecho as number, texto } : null;
		}
		default:
			return null;
	}
}

/**
 * Aplica la intención número `n` de un jugador que está parado en `pies`. Los números solo suben:
 * un doble clic o un reenvío llega con uno ya usado y no cobra ni paga otra vez. Un rechazo no
 * gasta el número.
 */
export function aplicarIntencion(
	e: EstadoAventura,
	mapa: MapaAventura,
	quien: IdJugador,
	n: number,
	que: Intencion,
	pies: Vec3,
	ahora: number
): ResultadoAventura {
	if (!tiene(e.personajes, quien) || !Number.isSafeInteger(n)) return no('desconocido');
	const yo = e.personajes[quien];
	if (n <= yo.ultima) return no('repetida');
	const listo = (cambioMio: Partial<Personaje>, cambio: Partial<EstadoAventura> = {}): ResultadoAventura => ({
		ok: true,
		estado: { ...e, ...cambio, personajes: { ...e.personajes, [quien]: { ...yo, ...cambioMio, ultima: n } } }
	});

	switch (que.t) {
		case 'recoger': {
			const punto = mapa.recursos.find((r) => r.id === que.recurso);
			if (!punto) return no('desconocido');
			if (!cerca(pies, punto.pos, mapa.alcance)) return no('lejos');
			if (tiene(e.agotados, punto.id) && ahora < e.agotados[punto.id]) return no('agotado');
			return listo({ recursos: yo.recursos + 1 }, { agotados: { ...e.agotados, [punto.id]: ahora + mapa.reaparicion } });
		}
		case 'vender':
			if (!cerca(pies, mapa.comerciante, mapa.alcance)) return no('lejos');
			if (yo.recursos < 1) return no('sin-recursos');
			return listo({ recursos: 0, saldo: yo.saldo + yo.recursos * mapa.precioRecurso });
		case 'comprar': {
			// El trato se cierra con el comerciante, que está en el pueblo junto a los solares.
			const solar = mapa.solares.find((s) => s.id === que.solar);
			if (!solar) return no('desconocido');
			if (!cerca(pies, mapa.comerciante, mapa.alcance)) return no('lejos');
			if (tiene(e.solares, solar.id)) return no('con-dueno');
			if (yo.saldo < solar.precio) return no('sin-saldo');
			return listo({ saldo: yo.saldo - solar.precio }, { solares: { ...e.solares, [solar.id]: quien } });
		}
		case 'reparar': {
			if (e.pieza === 'puesta') return no('ya-reparado');
			if (e.pieza !== 'disponible') return no('sin-pieza');
			if (!cerca(pies, mapa.puente, mapa.alcance)) return no('lejos');
			// El crédito es de quienes vencieron al guardián y de quien puso la pieza.
			const equipo = e.hechos.findLast((h) => h.tipo === 'guardian-vencido')?.participantes ?? [];
			const participantes = equipo.some((p) => p.id === quien) ? equipo : [...equipo, { id: quien, apodo: yo.apodo }];
			return listo({}, { pieza: 'puesta', hechos: conHecho(e, 'puente-reparado', participantes, ahora) });
		}
		case 'escribir': {
			if (!mapa.textoLibre) return no('sin-texto-libre');
			const hecho = e.hechos.find((h) => h.id === que.hecho);
			if (!hecho) return no('desconocido');
			if (!hecho.participantes.some((p) => p.id === quien)) return no('no-participo');
			const otras = e.cronicas.filter((c) => c.hecho !== hecho.id || c.autor.id !== quien);
			const cronica = { hecho: hecho.id, autor: { id: quien, apodo: yo.apodo }, texto: que.texto, cuando: ahora };
			return listo({}, { cronicas: [...otras, cronica] });
		}
	}
}

/**
 * Cayó el guardián. No es una intención: ningún jugador puede pedirlo, lo dice la autoridad cuando
 * termina la pelea. Repetirlo devuelve el mismo estado.
 */
export function guardianVencido(e: EstadoAventura, participantes: readonly IdJugador[], ahora: number): EstadoAventura {
	if (e.pieza !== 'guardian') return e;
	const equipo = [...new Set(participantes)]
		.filter((id) => tiene(e.personajes, id))
		.map((id) => ({ id, apodo: e.personajes[id].apodo }));
	if (!equipo.length) return e;
	return { ...e, pieza: 'disponible', hechos: conHecho(e, 'guardian-vencido', equipo, ahora) };
}

function conHecho(e: EstadoAventura, tipo: Hecho['tipo'], participantes: Participante[], cuando: number): Hecho[] {
	const id = (e.hechos.at(-1)?.id ?? 0) + 1;
	return [...e.hechos, { id, tipo, cuando, participantes: participantes.map((p) => ({ ...p })) }];
}

/** El puente ya se puede cruzar, para todos y aunque quienes lo repararon se hayan ido. */
export const puenteAbierto = (e: EstadoAventura) => e.pieza === 'puesta';

/** Se construye y se quita solo dentro del solar propio. */
export function puedeConstruir(e: EstadoAventura, mapa: MapaAventura, quien: IdJugador, x: number, y: number, z: number): boolean {
	return mapa.solares.some(
		({ id, caja: { min, max } }) =>
			tiene(e.solares, id) &&
			e.solares[id] === quien &&
			x >= min.x && x < max.x && y >= min.y && y < max.y && z >= min.z && z < max.z
	);
}

/**
 * Al abrir un mundo guardado: quita los recursos que ya volvieron y recorta las esperas imposibles
 * (el archivo viene de un equipo con otro reloj, o a este se lo atrasaron), que si no dejarían un
 * recurso agotado por años.
 */
export function ponerAlDia(e: EstadoAventura, mapa: MapaAventura, ahora: number): EstadoAventura {
	const agotados: Record<string, number> = {};
	for (const [id, vuelve] of Object.entries(e.agotados)) if (vuelve > ahora) agotados[id] = Math.min(vuelve, ahora + mapa.reaparicion);
	return { ...e, agotados };
}
