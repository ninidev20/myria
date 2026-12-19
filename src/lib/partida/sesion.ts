// Una partida vista desde un jugador, sea el anfitrión o un invitado. La pantalla usa solo esto:
// no sabe si la mesa vive en este navegador o llega por la red. El modo solo es un anfitrión
// sin puerta: mismas reglas, sin red.
import {
	apodoLimpio,
	leerDeAnfitrion,
	leerDeInvitado,
	Mesa,
	PROTOCOLO,
	type CualquierReglas,
	type DeAnfitrion,
	type DeInvitado,
	type MotivoRechazo,
	type Pose,
	type VistaMesa
} from '@myria/nucleo';
import type { Conexion, Puerta } from './conexion';

export type MotivoCierre = MotivoRechazo | 'anfitrion-salio' | 'desconectado' | 'salida';

export type Sesion = {
	readonly yo: string;
	readonly esAnfitrion: boolean;
	mesa(): VistaMesa | null;
	/** Poses de los demás (no la propia). */
	poses(): ReadonlyMap<string, Pose>;
	/** Reloj del anfitrión menos el reloj de aquí, para mostrar las cuentas igual en todos. */
	desfase(): number;
	alCambiar(fn: () => void): () => void;
	alCerrar(fn: (motivo: MotivoCierre) => void): void;
	accion(a: unknown): void;
	listo(listo: boolean): void;
	iniciar(): void;
	revancha(): void;
	aLaEspera(): void;
	pose(p: Pose): void;
	salir(): void;
};

/** `poses`: cada cuánto reenvía el anfitrión las poses (más seguido que la mesa, para que se vean suaves). */
export type Tiempos = { tick: number; latido: number; silencio: number; hola: number; poses?: number };
export const TIEMPOS: Tiempos = { tick: 100, latido: 2000, silencio: 9000, hola: 8000, poses: 40 };

const idAzar = () => {
	const b = new Uint8Array(6);
	crypto.getRandomValues(b);
	return [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 10);
};

/** Código de un link de invitación: largo y al azar, en minúsculas (lo valida la señalización). */
export function nuevoCodigo(): string {
	const b = new Uint8Array(10);
	crypto.getRandomValues(b);
	return [...b].map((x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
}

class Oyentes {
	private cambios = new Set<() => void>();
	private cierres: ((m: MotivoCierre) => void)[] = [];
	private cerrado = false;
	alCambiar(fn: () => void) {
		this.cambios.add(fn);
		return () => void this.cambios.delete(fn);
	}
	alCerrar(fn: (m: MotivoCierre) => void) {
		this.cierres.push(fn);
	}
	avisar() {
		for (const f of this.cambios) f();
	}
	cerrar(m: MotivoCierre) {
		if (this.cerrado) return;
		this.cerrado = true;
		for (const f of this.cierres) f(m);
	}
	get yaCerro() {
		return this.cerrado;
	}
}

type Invitacion = { id: string; conexion: Conexion; ultimo: number; dentro: boolean };

export class Anfitrion implements Sesion {
	readonly esAnfitrion = true;
	readonly yo = idAzar();
	private mesaViva: Mesa<unknown, unknown, unknown, unknown>;
	private invitados = new Map<string, Invitacion>();
	private posesVivas = new Map<string, Pose>();
	private posesCambiaron = false;
	/** Si las poses ajenas se mandaban la última vez (en Construye se ocultan mientras se construye). */
	private posesAVista = true;
	private enviado = -1;
	private n = 0;
	private oyentes = new Oyentes();
	private relojes: ReturnType<typeof setInterval>[] = [];
	private vistaPropia: VistaMesa | null = null;

	constructor(
		reglas: CualquierReglas,
		config: unknown,
		readonly revision: string,
		apodo: string,
		private puerta: Puerta | null,
		semilla = Math.floor(Math.random() * 2 ** 31),
		private tiempos: Tiempos = TIEMPOS
	) {
		this.mesaViva = new Mesa(reglas, config, revision, { id: this.yo, apodo: apodoLimpio(apodo) }, semilla);
		puerta?.alConectar((c) => this.recibir(c));
		this.relojes.push(setInterval(() => this.tick(), tiempos.tick));
		this.relojes.push(setInterval(() => this.difundirPoses(), tiempos.poses ?? tiempos.tick));
		this.relojes.push(setInterval(() => this.latir(), tiempos.latido));
		this.difundir();
	}

	private recibir(conexion: Conexion) {
		const inv: Invitacion = { id: idAzar(), conexion, ultimo: Date.now(), dentro: false };
		this.invitados.set(inv.id, inv);
		const reglas = this.mesaViva.reglas;
		const rechazar = (motivo: MotivoRechazo) => {
			conexion.enviar(JSON.stringify({ t: 'rechazo', motivo } satisfies DeAnfitrion));
			setTimeout(() => conexion.cerrar(), 200);
		};
		conexion.alMensaje((texto) => {
			const m = leerDeInvitado(texto);
			if (!m) return;
			inv.ultimo = Date.now();
			if (!inv.dentro) {
				if (m.t !== 'hola') return;
				if (m.p !== PROTOCOLO) return rechazar('protocolo');
				if (m.juego !== reglas.id) return rechazar('juego');
				if (m.revision !== this.revision) return rechazar('revision');
				if (this.mesaViva.unir({ id: inv.id, apodo: apodoLimpio(m.apodo) }) === 'llena') return rechazar('llena');
				inv.dentro = true;
				conexion.enviar(JSON.stringify({ t: 'bienvenida', tu: inv.id, mesa: this.mesaViva.vista(inv.id, Date.now()) }));
				this.difundir();
				return;
			}
			this.atender(inv.id, m);
		});
		conexion.alCerrar(() => this.quitar(inv.id));
		setTimeout(() => !inv.dentro && this.invitados.has(inv.id) && conexion.cerrar(), this.tiempos.hola);
	}

	private atender(id: string, m: DeInvitado) {
		const ahora = Date.now();
		if (m.t === 'listo') this.mesaViva.marcarListo(id, m.listo);
		else if (m.t === 'accion') this.mesaViva.accion(id, m.ronda, m.n, m.a, ahora);
		else if (m.t === 'pose') {
			this.posesVivas.set(id, m.p);
			this.posesCambiaron = true;
			return;
		} else if (m.t === 'adios') return this.invitados.get(id)?.conexion.cerrar();
		this.difundir();
	}

	private quitar(id: string) {
		if (!this.invitados.delete(id)) return;
		this.mesaViva.salir(id);
		this.posesVivas.delete(id);
		this.posesCambiaron = true;
		this.difundir();
	}

	private tick() {
		this.mesaViva.avanzar(Date.now());
		this.difundir();
		this.difundirPoses();
	}

	/** Reenvía las poses si cambiaron (o si cambió si se deben ver). */
	private difundirPoses() {
		const aVista = this.mesaViva.posesVisibles();
		const cambioVista = aVista !== this.posesAVista;
		if (cambioVista) {
			this.posesAVista = aVista;
			this.posesCambiaron = true;
		}
		if (this.posesCambiaron) {
			this.posesCambiaron = false;
			// Ocultas: no salen del anfitrión (no basta con no dibujarlas).
			const p = aVista ? Object.fromEntries(this.posesVivas) : {};
			for (const inv of this.invitados.values())
				if (inv.dentro) inv.conexion.enviar(JSON.stringify({ t: 'poses', p } satisfies DeAnfitrion));
			// Las poses se leen en cada cuadro: solo se avisa a la pantalla si cambió si se ven.
			if (cambioVista) this.oyentes.avisar();
		}
	}

	private latir() {
		const ahora = Date.now();
		for (const inv of [...this.invitados.values()]) {
			if (ahora - inv.ultimo > this.tiempos.silencio) inv.conexion.cerrar();
			else inv.conexion.enviar(JSON.stringify({ t: 'latido' }));
		}
	}

	/** Manda la mesa a cada quien (cada uno con su vista) si cambió. */
	private difundir() {
		if (this.mesaViva.cambio === this.enviado) return;
		this.enviado = this.mesaViva.cambio;
		const ahora = Date.now();
		for (const inv of this.invitados.values())
			if (inv.dentro) inv.conexion.enviar(JSON.stringify({ t: 'mesa', mesa: this.mesaViva.vista(inv.id, ahora) }));
		this.vistaPropia = this.mesaViva.vista(this.yo, ahora);
		this.oyentes.avisar();
	}

	mesa() {
		return this.vistaPropia;
	}
	poses() {
		return this.posesAjenas();
	}
	desfase() {
		return 0;
	}
	alCambiar(fn: () => void) {
		return this.oyentes.alCambiar(fn);
	}
	alCerrar(fn: (m: MotivoCierre) => void) {
		this.oyentes.alCerrar(fn);
	}
	accion(a: unknown) {
		this.mesaViva.accion(this.yo, this.mesaViva.numeroRonda, ++this.n, a, Date.now());
		this.difundir();
	}
	listo() {
		// El anfitrión siempre está listo: él confirma el inicio.
	}
	iniciar() {
		this.mesaViva.iniciar(this.yo, Date.now());
		this.difundir();
	}
	revancha() {
		this.mesaViva.revancha(this.yo, Date.now());
		this.difundir();
	}
	aLaEspera() {
		this.mesaViva.aLaEspera(this.yo);
		this.difundir();
	}
	pose(p: Pose) {
		this.posesVivas.set(this.yo, p);
		this.posesCambiaron = true;
	}
	/** Para dibujar a los demás: las poses menos la propia. */
	posesAjenas(): Map<string, Pose> {
		if (!this.mesaViva.posesVisibles()) return new Map();
		const m = new Map(this.posesVivas);
		m.delete(this.yo);
		return m;
	}
	salir() {
		for (const r of this.relojes) clearInterval(r);
		for (const inv of this.invitados.values()) {
			inv.conexion.enviar(JSON.stringify({ t: 'cierre' }));
			inv.conexion.cerrar();
		}
		this.invitados.clear();
		this.puerta?.cerrar();
		this.oyentes.cerrar('salida');
	}
}

export class ErrorDeRechazo extends Error {
	constructor(readonly motivo: MotivoRechazo | 'desconectado') {
		super(motivo);
	}
}

export class Invitado implements Sesion {
	readonly esAnfitrion = false;
	private vista: VistaMesa | null = null;
	private posesVivas = new Map<string, Pose>();
	private desfaseReloj = 0;
	private n = 0;
	private ultimo = Date.now();
	private oyentes = new Oyentes();
	private relojes: ReturnType<typeof setInterval>[] = [];
	private yendo = false;

	private constructor(
		readonly yo: string,
		private conexion: Conexion,
		primera: VistaMesa,
		private tiempos: Tiempos
	) {
		this.ponerMesa(primera);
		conexion.alMensaje((t) => this.recibir(t));
		conexion.alCerrar(() => this.oyentes.cerrar(this.yendo ? 'salida' : 'desconectado'));
		this.relojes.push(
			setInterval(() => {
				if (Date.now() - this.ultimo > tiempos.silencio) return this.cortar('desconectado');
				conexion.enviar(JSON.stringify({ t: 'latido' } satisfies DeInvitado));
			}, tiempos.latido)
		);
	}

	/** Saluda al anfitrión y espera su bienvenida (o su rechazo), con tiempo límite. */
	static entrar(
		conexion: Conexion,
		datos: { apodo: string; juego: string; revision: string },
		tiempos: Tiempos = TIEMPOS
	): Promise<Invitado> {
		return new Promise((resolver, rechazar) => {
			let listo = false;
			const reloj = setTimeout(() => {
				listo = true;
				conexion.cerrar();
				rechazar(new ErrorDeRechazo('desconectado'));
			}, tiempos.hola);
			conexion.alMensaje((texto) => {
				if (listo) return;
				const m = leerDeAnfitrion(texto);
				if (!m) return;
				if (m.t === 'rechazo' || m.t === 'cierre') {
					listo = true;
					clearTimeout(reloj);
					conexion.cerrar();
					rechazar(new ErrorDeRechazo(m.t === 'rechazo' ? m.motivo : 'cerrada'));
				} else if (m.t === 'bienvenida') {
					listo = true;
					clearTimeout(reloj);
					resolver(new Invitado(m.tu, conexion, m.mesa, tiempos));
				}
			});
			conexion.alCerrar(() => {
				if (listo) return;
				listo = true;
				clearTimeout(reloj);
				rechazar(new ErrorDeRechazo('desconectado'));
			});
			conexion.enviar(
				JSON.stringify({ t: 'hola', p: PROTOCOLO, apodo: datos.apodo, juego: datos.juego, revision: datos.revision } satisfies DeInvitado)
			);
		});
	}

	private ponerMesa(m: VistaMesa) {
		this.vista = m;
		this.desfaseReloj = m.ahora - Date.now();
	}

	private recibir(texto: string) {
		const m = leerDeAnfitrion(texto);
		if (!m) return;
		this.ultimo = Date.now();
		if (m.t === 'mesa') {
			this.ponerMesa(m.mesa);
			this.oyentes.avisar();
		} else if (m.t === 'poses') {
			const antes = this.posesVivas;
			this.posesVivas = new Map(Object.entries(m.p).filter(([id]) => id !== this.yo));
			// Las poses se leen en cada cuadro: solo se avisa si alguien apareció o desapareció.
			if (antes.size !== this.posesVivas.size || [...this.posesVivas.keys()].some((id) => !antes.has(id))) this.oyentes.avisar();
		} else if (m.t === 'cierre') this.cortar('anfitrion-salio');
	}

	private cortar(motivo: MotivoCierre) {
		for (const r of this.relojes) clearInterval(r);
		this.oyentes.cerrar(motivo);
		this.conexion.cerrar();
	}

	private mandar(m: DeInvitado) {
		this.conexion.enviar(JSON.stringify(m));
	}

	mesa() {
		return this.vista;
	}
	poses() {
		return this.posesVivas;
	}
	desfase() {
		return this.desfaseReloj;
	}
	alCambiar(fn: () => void) {
		return this.oyentes.alCambiar(fn);
	}
	alCerrar(fn: (m: MotivoCierre) => void) {
		this.oyentes.alCerrar(fn);
	}
	accion(a: unknown) {
		if (!this.vista) return;
		this.mandar({ t: 'accion', ronda: this.vista.ronda, n: ++this.n, a });
	}
	listo(listo: boolean) {
		this.mandar({ t: 'listo', listo });
	}
	iniciar() {}
	revancha() {}
	aLaEspera() {}
	pose(p: Pose) {
		this.mandar({ t: 'pose', p });
	}
	salir() {
		this.yendo = true;
		this.mandar({ t: 'adios' });
		this.cortar('salida');
	}
}
