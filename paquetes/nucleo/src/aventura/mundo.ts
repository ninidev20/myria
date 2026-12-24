// Un mundo de aventura en marcha: el terreno, el estado que se guarda y el cuerpo de cada jugador.
// `Partida` une el mundo con UN jugador; aquí caben varios y ninguno es especial. Quien tenga la
// autoridad crea uno, le pasa lo que piden los jugadores y guarda `estado` y `terreno`.
import { esMaterial } from '../bloques';
import { cajaDeCelda, seTocan, type Vec3 } from '../caja';
import { cajaDelCuerpo, JUGADOR } from '../fisica';
import type { IdJugador } from '../partidas/ronda';
import type { Terreno } from '../terreno';
import { accionar, nuevaPelea, pasoPelea, type AccionPelea, type Pelea, type SucesoPelea } from './pelea';
import {
	aplicarIntencion,
	entrarAventura,
	guardianVencido,
	idValido,
	leerIntencion,
	puedeConstruir,
	type EstadoAventura,
	type MapaAventura,
	type MotivoAventura
} from './reglas';

export type Respuesta = { ok: true } | { ok: false; motivo: MotivoAventura | 'forma' | 'ocupado' | 'vacio' | 'jugador' | 'ajeno' };

/** Más rápido que caminar, para perdonar la red; menos que un teletransporte. */
const VELOCIDAD_MAXIMA = JUGADOR.velocidad * 1.5;
/** Holgura fija por movimiento, en bloques. */
const HOLGURA = 0.5;

type Presente = { pies: Vec3; giro: number; visto: number };

export class MundoAventura {
	private presentes = new Map<IdJugador, Presente>();
	/** El guardián y quienes lo enfrentan. No se guarda: al reabrir, está dormido y entero. */
	readonly pelea: Pelea | null;

	constructor(
		readonly mapa: MapaAventura,
		readonly terreno: Terreno,
		private actual: EstadoAventura,
		private readonly inicio: Vec3
	) {
		this.pelea = actual.pieza === 'guardian' ? nuevaPelea() : null;
	}

	/** Lo que hay que guardar. Cambia de objeto con cada cambio, así que comparar basta para saberlo. */
	get estado(): EstadoAventura {
		return this.actual;
	}

	/** Entra al pueblo. Lo suyo (saldo, solar) sigue ahí si ya había estado. */
	entrar(id: IdJugador, apodo: string, ahora: number): boolean {
		if (!idValido(id)) return false;
		this.actual = entrarAventura(this.actual, id, apodo);
		this.presentes.set(id, { pies: { ...this.inicio }, giro: 0, visto: ahora });
		return true;
	}

	/** Se desconecta: se va su cuerpo, no sus cosas ni lo que hizo. */
	salir(id: IdJugador): void {
		this.presentes.delete(id);
	}

	posiciones(): ReadonlyMap<IdJugador, Readonly<Vec3>> {
		return new Map([...this.presentes].map(([id, p]) => [id, p.pies]));
	}

	/**
	 * Un jugador avisa dónde está. Si no pudo llegar ahí en ese tiempo, se ignora y sigue donde
	 * estaba: la posición decide qué alcanza, así que no se le cree a ciegas. Caer es libre.
	 */
	mover(id: IdJugador, pies: Vec3, ahora: number, giro = 0): boolean {
		const p = this.presentes.get(id);
		if (!p || ![pies.x, pies.y, pies.z, giro].every(Number.isFinite)) return false;
		const segundos = Math.max(0, ahora - p.visto) / 1000;
		const lateral = Math.hypot(pies.x - p.pies.x, pies.z - p.pies.z);
		if (lateral > VELOCIDAD_MAXIMA * segundos + HOLGURA) return false;
		if (pies.y - p.pies.y > JUGADOR.salto * segundos + JUGADOR.escalon) return false;
		p.pies = { x: pies.x, y: pies.y, z: pies.z };
		p.giro = giro;
		p.visto = ahora;
		return true;
	}

	/** Vuelve a la plaza (lo pidió, cayó al río o cayó peleando). Nunca se pierde nada. */
	alPueblo(id: IdJugador, ahora: number): void {
		const p = this.presentes.get(id);
		if (p) Object.assign(p, { pies: { ...this.inicio }, visto: ahora });
	}

	/** Un tajo o una esquiva. Si pega o no, lo decide `avanzar`. */
	combatir(id: IdJugador, accion: AccionPelea): boolean {
		return !!this.pelea && this.presentes.has(id) && accionar(this.pelea, id, accion);
	}

	/** Un paso de la pelea; devuelve lo que pasó, para mostrarlo. Solo la autoridad la hace avanzar. */
	avanzar(dt: number, ahora: number): SucesoPelea[] {
		if (!this.pelea) return [];
		const sucesos = pasoPelea(this.pelea, this.presentes, dt);
		for (const s of sucesos) {
			if (s.t === 'al-pueblo') this.alPueblo(s.id, ahora);
			else if (s.t === 'vencido') this.guardianVencido(s.equipo, ahora);
		}
		return sucesos;
	}

	/** Un jugador pide algo. `datos` llega tal cual de la red. */
	pedir(id: IdJugador, n: number, datos: unknown, ahora: number): Respuesta {
		const p = this.presentes.get(id);
		if (!p) return { ok: false, motivo: 'desconocido' };
		const que = leerIntencion(datos);
		if (!que) return { ok: false, motivo: 'forma' };
		const r = aplicarIntencion(this.actual, this.mapa, id, n, que, p.pies, ahora);
		if (!r.ok) return r;
		this.actual = r.estado;
		return { ok: true };
	}

	/** Pone (material) o quita (0) un bloque de su solar. */
	editar(id: IdJugador, x: number, y: number, z: number, valor: number): Respuesta {
		if (!this.presentes.has(id)) return { ok: false, motivo: 'desconocido' };
		if (![x, y, z].every(Number.isInteger) || (valor !== 0 && !esMaterial(valor))) return { ok: false, motivo: 'forma' };
		if (!puedeConstruir(this.actual, this.mapa, id, x, y, z)) return { ok: false, motivo: 'ajeno' };
		const hay = this.terreno.esSolido(x, y, z);
		if (valor === 0 && !hay) return { ok: false, motivo: 'vacio' };
		if (valor !== 0) {
			if (hay) return { ok: false, motivo: 'ocupado' };
			const celda = cajaDeCelda(x, y, z);
			for (const { pies } of this.presentes.values())
				if (seTocan(celda, cajaDelCuerpo(pies), 1e-3)) return { ok: false, motivo: 'jugador' };
		}
		this.terreno.poner(x, y, z, valor);
		return { ok: true };
	}

	/** La pelea terminó. Solo la llama la autoridad; no hay mensaje de jugador que llegue aquí. */
	guardianVencido(participantes: readonly IdJugador[], ahora: number): void {
		this.actual = guardianVencido(this.actual, participantes, ahora);
	}
}
