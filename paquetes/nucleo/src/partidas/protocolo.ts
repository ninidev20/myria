// Mensajes entre el anfitrión y los invitados. Todo llega como texto JSON y se valida antes de
// usarse: lo que manda otro navegador nunca se toma como seguro.
import type { VistaMesa } from './mesa';

/** Sube cuando cambia la forma de los mensajes; versiones distintas no se mezclan. */
export const PROTOCOLO = 1;
export const TAMANO_MAXIMO = 64 * 1024;

/** Posición compacta de un jugador: x, y, z, giro, inclinación y, opcional, más datos (agachado, auto). */
export type Pose = number[];

export type MotivoRechazo = 'llena' | 'protocolo' | 'juego' | 'revision' | 'cerrada';

export type DeInvitado =
	| { t: 'hola'; p: number; apodo: string; juego: string; revision: string }
	| { t: 'listo'; listo: boolean }
	| { t: 'accion'; ronda: number; n: number; a: unknown }
	| { t: 'pose'; p: Pose }
	| { t: 'latido' }
	| { t: 'adios' };

export type DeAnfitrion<V = unknown> =
	| { t: 'bienvenida'; tu: string; mesa: VistaMesa<V> }
	| { t: 'mesa'; mesa: VistaMesa<V> }
	| { t: 'poses'; p: Record<string, Pose> }
	| { t: 'rechazo'; motivo: MotivoRechazo }
	| { t: 'latido' }
	| { t: 'cierre' };

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texto = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max;
const entero = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 2 ** 31;

export function leerPose(x: unknown): Pose | null {
	if (!Array.isArray(x) || x.length < 5 || x.length > 10) return null;
	if (!x.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e5)) return null;
	return x as Pose;
}

function analizar(crudo: unknown): Record<string, unknown> | null {
	if (typeof crudo !== 'string' || crudo.length > TAMANO_MAXIMO) return null;
	try {
		const x = JSON.parse(crudo);
		return objeto(x) ? x : null;
	} catch {
		return null;
	}
}

export function leerDeInvitado(crudo: unknown): DeInvitado | null {
	const m = analizar(crudo);
	if (!m) return null;
	switch (m.t) {
		case 'hola':
			return entero(m.p) && texto(m.apodo, 40) && texto(m.juego, 40) && texto(m.revision, 80)
				? { t: 'hola', p: m.p, apodo: m.apodo, juego: m.juego, revision: m.revision }
				: null;
		case 'listo':
			return typeof m.listo === 'boolean' ? { t: 'listo', listo: m.listo } : null;
		case 'accion':
			return entero(m.ronda) && entero(m.n) ? { t: 'accion', ronda: m.ronda, n: m.n, a: m.a } : null;
		case 'pose': {
			const p = leerPose(m.p);
			return p ? { t: 'pose', p } : null;
		}
		case 'latido':
		case 'adios':
			return { t: m.t };
		default:
			return null;
	}
}

export function leerDeAnfitrion(crudo: unknown): DeAnfitrion | null {
	const m = analizar(crudo);
	if (!m) return null;
	switch (m.t) {
		case 'bienvenida':
			return texto(m.tu, 40) && objeto(m.mesa) && m.mesa.v === 1
				? { t: 'bienvenida', tu: m.tu, mesa: m.mesa as unknown as VistaMesa }
				: null;
		case 'mesa':
			return objeto(m.mesa) && m.mesa.v === 1 ? { t: 'mesa', mesa: m.mesa as unknown as VistaMesa } : null;
		case 'poses': {
			if (!objeto(m.p)) return null;
			const p: Record<string, Pose> = {};
			for (const [id, v] of Object.entries(m.p)) {
				const pose = leerPose(v);
				if (pose && id.length <= 40) p[id] = pose;
			}
			return { t: 'poses', p };
		}
		case 'rechazo':
			return ['llena', 'protocolo', 'juego', 'revision', 'cerrada'].includes(m.motivo as string)
				? { t: 'rechazo', motivo: m.motivo as MotivoRechazo }
				: null;
		case 'latido':
		case 'cierre':
			return { t: m.t };
		default:
			return null;
	}
}

/** Nombre visible: corto, sin caracteres raros; si no hay, uno por defecto. */
export function apodoLimpio(apodo: unknown, porDefecto = 'Jugador'): string {
	if (typeof apodo !== 'string') return porDefecto;
	// eslint-disable-next-line no-control-regex
	const limpio = apodo.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
	return limpio || porDefecto;
}
