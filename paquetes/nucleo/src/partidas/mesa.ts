// La mesa de una partida: quiénes están, si están listos, la ronda en curso y la revancha.
// Vive en el navegador del anfitrión (o solo en el tuyo, en modo solo). No sabe de la red.
import type { IdJugador, Jugador, Reglas } from './ronda';

export type FaseMesa = 'espera' | 'ronda';

export type JugadorEnMesa = Jugador & { listo: boolean };

export type VistaMesa<V = unknown> = {
	v: 1;
	juego: string;
	revision: string;
	/** Configuración de la variante (datos validados), para que el invitado arme lo mismo. */
	config: unknown;
	anfitrion: IdJugador;
	max: number;
	min: number;
	jugadores: JugadorEnMesa[];
	fase: FaseMesa;
	/** Número de ronda: una acción de otra ronda (tardía) se descarta. */
	ronda: number;
	/** Quiénes juegan esta ronda (los que llegan a media ronda entran en la revancha). */
	enRonda: IdJugador[];
	estado: V | null;
	terminada: boolean;
	/** Reloj del anfitrión al armar esta vista, para que el invitado ajuste las cuentas. */
	ahora: number;
};

export type Union = 'ok' | 'llena';

const COLORES = 6;

export class Mesa<C, E, A, V> {
	private jugadores: JugadorEnMesa[] = [];
	private fase: FaseMesa = 'espera';
	private ronda = 0;
	private enRonda: IdJugador[] = [];
	private estado: E | null = null;
	private ultimas = new Map<IdJugador, number>();
	private semilla: number;
	/** Sube con cada cambio: el anfitrión reenvía la mesa solo cuando cambió. */
	cambio = 0;

	constructor(
		readonly reglas: Reglas<C, E, A, V>,
		readonly config: C,
		readonly revision: string,
		anfitrion: Pick<Jugador, 'id' | 'apodo'>,
		semilla: number
	) {
		this.semilla = semilla >>> 0;
		this.jugadores.push({ id: anfitrion.id, apodo: anfitrion.apodo, color: 0, listo: true });
	}

	get anfitrion(): IdJugador {
		return this.jugadores[0].id;
	}

	get faseActual(): FaseMesa {
		return this.fase;
	}

	get numeroRonda(): number {
		return this.ronda;
	}

	get estadoActual(): E | null {
		return this.estado;
	}

	lista(): readonly JugadorEnMesa[] {
		return this.jugadores;
	}

	unir(j: Pick<Jugador, 'id' | 'apodo'>): Union {
		if (this.jugadores.some((x) => x.id === j.id)) return 'ok';
		if (this.jugadores.length >= this.reglas.maxJugadores) return 'llena';
		const usados = new Set(this.jugadores.map((x) => x.color));
		let color = 0;
		while (usados.has(color) && color < COLORES - 1) color++;
		this.jugadores.push({ id: j.id, apodo: j.apodo, color, listo: false });
		this.cambio++;
		return 'ok';
	}

	salir(id: IdJugador, ahora = Date.now()): void {
		if (id === this.anfitrion) return;
		const antes = this.jugadores.length;
		this.jugadores = this.jugadores.filter((j) => j.id !== id);
		this.ultimas.delete(id);
		if (this.jugadores.length !== antes) this.cambio++;
		if (this.fase === 'ronda' && this.estado && this.enRonda.includes(id) && this.reglas.salio) {
			this.estado = this.reglas.salio(this.estado, id, ahora);
			this.cambio++;
		}
	}

	/** Si las poses ajenas deben llegar ahora (en Construye, durante la construcción, no). */
	posesVisibles(): boolean {
		return this.fase !== 'ronda' || !this.estado || this.reglas.posesVisibles?.(this.estado) !== false;
	}

	marcarListo(id: IdJugador, listo: boolean): void {
		const j = this.jugadores.find((x) => x.id === id);
		if (!j || id === this.anfitrion || this.fase !== 'espera' || j.listo === listo) return;
		j.listo = listo;
		this.cambio++;
	}

	/** Todos listos y suficientes jugadores: el anfitrión puede empezar. */
	puedeIniciar(): boolean {
		return (
			this.fase === 'espera' && this.jugadores.length >= this.reglas.minJugadores && this.jugadores.every((j) => j.listo)
		);
	}

	/** Solo el anfitrión confirma el inicio. Repetir el clic no abre dos rondas. */
	iniciar(quien: IdJugador, ahora: number): boolean {
		if (quien !== this.anfitrion || !this.puedeIniciar()) return false;
		this.abrirRonda(ahora);
		return true;
	}

	/** Otra ronda con quienes están: reinicia solo el estado de la ronda. */
	revancha(quien: IdJugador, ahora: number): boolean {
		if (quien !== this.anfitrion || this.fase !== 'ronda' || !this.estado || !this.reglas.terminada(this.estado)) return false;
		this.abrirRonda(ahora);
		return true;
	}

	/** Vuelve a la espera (cambiar de jugadores, salir a la ficha). */
	aLaEspera(quien: IdJugador): boolean {
		if (quien !== this.anfitrion || this.fase === 'espera') return false;
		this.fase = 'espera';
		this.estado = null;
		this.enRonda = [];
		for (const j of this.jugadores) j.listo = j.id === this.anfitrion;
		this.cambio++;
		return true;
	}

	private abrirRonda(ahora: number) {
		this.ronda++;
		this.fase = 'ronda';
		this.enRonda = this.jugadores.map((j) => j.id);
		this.ultimas.clear();
		const semilla = (this.semilla + Math.imul(this.ronda, 0x9e3779b1)) >>> 0;
		this.estado = this.reglas.crear(this.config, this.jugadores, semilla, ahora);
		this.cambio++;
	}

	/**
	 * Una acción de un jugador. Se descarta si es de otra ronda, si su número no es mayor que
	 * el último recibido (doble clic, reenvío) o si las reglas no la aceptan.
	 */
	accion(quien: IdJugador, ronda: number, n: number, datos: unknown, ahora: number): boolean {
		if (this.fase !== 'ronda' || !this.estado || ronda !== this.ronda) return false;
		if (!this.enRonda.includes(quien)) return false;
		if (!Number.isInteger(n) || n <= (this.ultimas.get(quien) ?? 0)) return false;
		this.ultimas.set(quien, n);
		const accion = this.reglas.leerAccion(datos);
		if (accion === null) return false;
		const nuevo = this.reglas.aplicar(this.estado, quien, accion, ahora);
		if (!nuevo) return false;
		this.estado = nuevo;
		this.cambio++;
		return true;
	}

	/** El paso del tiempo (cuentas regresivas, relojes). */
	avanzar(ahora: number): boolean {
		if (this.fase !== 'ronda' || !this.estado) return false;
		const nuevo = this.reglas.avanzar(this.estado, ahora);
		if (nuevo === this.estado) return false;
		this.estado = nuevo;
		this.cambio++;
		return true;
	}

	vista(para: IdJugador, ahora: number): VistaMesa<V> {
		return {
			v: 1,
			juego: this.reglas.id,
			revision: this.revision,
			config: this.config,
			anfitrion: this.anfitrion,
			max: this.reglas.maxJugadores,
			min: this.reglas.minJugadores,
			jugadores: this.jugadores.map((j) => ({ ...j })),
			fase: this.fase,
			ronda: this.ronda,
			enRonda: [...this.enRonda],
			estado: this.estado ? this.reglas.vista(this.estado, para, ahora) : null,
			terminada: !!this.estado && this.reglas.terminada(this.estado),
			ahora
		};
	}
}
