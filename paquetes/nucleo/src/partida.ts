// La partida: la única puerta del núcleo. La web la usa para mover al jugador, apuntar,
// poner y quitar bloques y guardar; el dibujo solo lee su estado y nunca decide reglas.
import { aventuraV1, CLAVE_AVENTURA } from './aventura/mapa';
import { esMaterial } from './bloques';
import { cajaDeCelda, seTocan, type Vec3 } from './caja';
import { codificar, decodificar } from './codigo';
import { altoDe, avanzar, cajaDelCuerpo, ENTRADA_QUIETA, ojosDe, type Cuerpo, type Entrada } from './fisica';
import { islaUmbral, type Plantilla } from './isla-umbral';
import { CLAVE_KIT, islaUmbralKit } from './isla-umbral-kit';
import { apuntar, apuntarDesde, celdaVecina, type Objetivo, type Rayo } from './rayo';
import { claveSector, sectorDe, type Terreno } from './terreno';
import {
	cercaDelArco,
	cruzaArco,
	elegirUmbral,
	esUmbralFuturo,
	faltan,
	leerUmbral,
	posicionManzana,
	usarUmbral,
	type EstadoUmbral,
	type IdUmbral,
	type Interaccion,
	type Lugar
} from './umbral';

export type Motivo = 'sin-objetivo' | 'jugador' | 'obstaculo' | 'ocupado' | 'fuera' | 'protegido' | 'material' | 'bloqueado';
export type Resultado = { ok: true; celda: [number, number, number] } | { ok: false; motivo: Motivo };

/** Lo que se ve antes de poner: la cara apuntada, la celda del bloque fantasma y si vale. */
export type Previa = {
	objetivo: Objetivo;
	celda: [number, number, number];
	valido: boolean;
	motivo?: Motivo;
};

/** Quién decide si una celda se puede cambiar (un juego puede prohibir editar fuera de una parcela). */
export type PermisoEdicion = (x: number, y: number, z: number, accion: 'poner' | 'quitar') => boolean;

export type OpcionesPartida = {
	/** Bloques guardados (de `guardar()`); sin ellos, el mundo empieza como la plantilla. */
	bloques?: Uint8Array;
	/** Plantilla del mundo: 'isla-umbral' (la primera) o la del kit 3D (la de los mundos nuevos). */
	plantilla?: string;
	/** Progreso de «Despierta el Umbral» guardado con el mundo (dato versionado; ausente = inicial). */
	umbral?: unknown;
	/** Plantilla ya armada (los juegos del catálogo); tiene prioridad sobre `plantilla`. */
	armada?: Plantilla;
	/** Si se puede poner o quitar en una celda; sin él, todo lo del área de la plantilla. */
	permiso?: PermisoEdicion;
	/** Se puede volar (modo construir). Sin esto, `alternarVuelo` no hace nada. */
	vuelo?: boolean;
};

/** Cuánto por encima del área editable se puede subir volando. */
export const TECHO_VUELO = 8;

/** Resultado de tocar algo del Umbral. `cambio` dice si hay que guardar. */
export type Toque = { id: IdUmbral; cambio: boolean; estado: EstadoUmbral };

export const PLANTILLAS: Record<string, () => Plantilla> = {
	'isla-umbral': islaUmbral,
	[CLAVE_KIT]: islaUmbralKit,
	[CLAVE_AVENTURA]: aventuraV1
};

/** La plantilla con la que empiezan los mundos nuevos. */
export const PLANTILLA_NUEVA = CLAVE_KIT;

export class PlantillaDesconocida extends Error {}

export class Partida {
	readonly plantilla: Plantilla;
	readonly terreno: Terreno;
	readonly jugador: Cuerpo;
	/** Hacia dónde mira: giro (alrededor del eje vertical) e inclinación (arriba +). */
	giro: number;
	inclinacion = 0;
	/** Veces que volvió al inicio por caer bajo la isla. */
	caidas = 0;

	/**
	 * Progreso de las manzanitas, solo en la isla del kit. null en la primera isla o si el mundo
	 * trae un progreso de una versión más nueva de Myria (entonces no se toca ni se guarda).
	 */
	umbral: EstadoUmbral | null;
	/** Ya cruzó el portal encendido en esta sesión (el efecto se ve una vez). */
	cruzoPortal = false;

	/** Rayo con el que se apunta (cámara en tercera persona o cursor libre); null = desde los ojos. */
	rayo: Rayo | null = null;
	permiso: PermisoEdicion | undefined;
	/** Se puede volar en esta partida. */
	puedeVolar: boolean;

	private entrada: Entrada = { ...ENTRADA_QUIETA };
	private sucios = new Set<string>();

	constructor(opciones: OpcionesPartida = {}) {
		const crear = opciones.armada ? () => opciones.armada! : PLANTILLAS[opciones.plantilla ?? PLANTILLA_NUEVA];
		if (!crear) throw new PlantillaDesconocida(`Plantilla desconocida: ${opciones.plantilla}`);
		this.plantilla = crear();
		this.permiso = opciones.permiso;
		this.puedeVolar = !!opciones.vuelo;
		this.terreno = opciones.bloques ? decodificar(opciones.bloques) : this.plantilla.terreno;
		this.jugador = { pos: { ...this.plantilla.inicio }, vel: { x: 0, y: 0, z: 0 }, enSuelo: false };
		this.giro = this.plantilla.mirada;
		this.umbral = this.plantilla.clave === CLAVE_KIT && !esUmbralFuturo(opciones.umbral) ? leerUmbral(opciones.umbral) : null;
	}

	/** Lo que el jugador quiere hacer hasta el próximo aviso. */
	mover(entrada: Omit<Entrada, 'giro'>): void {
		this.entrada = { ...entrada, giro: this.giro };
	}

	mirar(giro: number, inclinacion: number): void {
		this.giro = giro;
		this.inclinacion = Math.max(-1.5, Math.min(1.5, inclinacion));
		this.entrada.giro = giro;
	}

	avanzar(dt: number): void {
		const mundo = { terreno: this.terreno, obstaculos: this.plantilla.obstaculos };
		const antes = { ...this.jugador.pos };
		avanzar(this.jugador, this.entrada, dt, mundo);
		if (this.jugador.volando) {
			const techo = this.plantilla.area.max.y + TECHO_VUELO;
			if (this.jugador.pos.y > techo) this.jugador.pos.y = techo;
		}
		if (this.jugador.pos.y < this.plantilla.limiteCaida) this.volverAlInicio();
		else if (this.umbral?.activo && !this.cruzoPortal && cruzaArco(antes, this.jugador.pos)) this.cruzoPortal = true;
	}

	/** Un empujón de `dura` segundos en esa dirección (m/s al empezar). */
	impulsar(x: number, z: number, dura: number): void {
		this.jugador.impulso = { x, z, en: 0, dura };
	}

	volverAlInicio(): void {
		this.jugador.impulso = undefined;
		this.jugador.pos = { ...this.plantilla.inicio };
		this.jugador.vel = { x: 0, y: 0, z: 0 };
		this.jugador.enSuelo = false;
		this.jugador.agachado = false;
		this.jugador.volando = false;
		this.giro = this.plantilla.mirada;
		this.inclinacion = 0;
		this.entrada.giro = this.giro;
		this.caidas++;
	}

	get agachado(): boolean {
		return !!this.jugador.agachado;
	}

	get volando(): boolean {
		return !!this.jugador.volando;
	}

	/** Empieza o deja de volar (si la partida lo permite). Devuelve si quedó volando. */
	alternarVuelo(): boolean {
		if (!this.puedeVolar) return false;
		this.jugador.volando = !this.jugador.volando;
		this.jugador.vel.y = 0;
		if (this.jugador.volando) this.jugador.enSuelo = false;
		return this.jugador.volando;
	}

	/** Deja de volar (p. ej. al terminar la ronda o al ir a la visita). */
	aterrizar(): void {
		this.jugador.volando = false;
	}

	ojos(): Vec3 {
		const p = this.jugador.pos;
		return { x: p.x, y: p.y + ojosDe(this.jugador), z: p.z };
	}

	/** Apuntar con otro rayo (tercera persona o cursor libre), o null para volver a los ojos. */
	apuntarCon(rayo: Rayo | null): void {
		this.rayo = rayo;
	}

	direccion(): Vec3 {
		const c = Math.cos(this.inclinacion);
		return { x: -Math.sin(this.giro) * c, y: Math.sin(this.inclinacion), z: -Math.cos(this.giro) * c };
	}

	/** La cara a la que se apunta. La misma elección alimenta el bloque fantasma y la acción. */
	objetivo(): Objetivo | null {
		const obst = this.plantilla.obstaculos;
		if (this.rayo) return apuntarDesde(this.rayo, this.ojos(), this.terreno, obst);
		return apuntar(this.ojos(), this.direccion(), this.terreno, obst);
	}

	/** Dónde iría el bloque y si se puede poner ahí, sin ponerlo. */
	previa(): Previa | null {
		const obj = this.objetivo();
		if (!obj) return null;
		const celda = celdaVecina(obj);
		const motivo = this.motivoParaPoner(...celda);
		return motivo ? { objetivo: obj, celda, valido: false, motivo } : { objetivo: obj, celda, valido: true };
	}

	poner(material: number): Resultado {
		if (!esMaterial(material)) return { ok: false, motivo: 'material' };
		const p = this.previa();
		if (!p) return { ok: false, motivo: 'sin-objetivo' };
		if (!p.valido) return { ok: false, motivo: p.motivo! };
		this.cambiar(...p.celda, material);
		return { ok: true, celda: p.celda };
	}

	/** Por qué no cabe un bloque en esa celda, o null si cabe. */
	motivoParaPoner(x: number, y: number, z: number): Motivo | null {
		const celda = cajaDeCelda(x, y, z);
		const area = this.plantilla.area;
		if (x < area.min.x || y < area.min.y || z < area.min.z || x >= area.max.x || y >= area.max.y || z >= area.max.z) return 'fuera';
		if (this.permiso && !this.permiso(x, y, z, 'poner')) return 'bloqueado';
		if (this.terreno.esSolido(x, y, z)) return 'ocupado';
		if (seTocan(celda, cajaDelCuerpo(this.jugador.pos, altoDe(this.jugador)), 1e-3)) return 'jugador';
		if (this.plantilla.obstaculos.some((o) => seTocan(celda, o))) return 'obstaculo';
		return null;
	}

	/** Qué bloque se quitaría ahora y si se puede, sin quitarlo (un invitado pide y el anfitrión decide). */
	probarQuitar(): Resultado {
		const obj = this.objetivo();
		if (!obj) return { ok: false, motivo: 'sin-objetivo' };
		const [x, y, z] = obj.celda;
		if (this.plantilla.protegidas.has(`${x},${y},${z}`)) return { ok: false, motivo: 'protegido' };
		if (this.permiso && !this.permiso(x, y, z, 'quitar')) return { ok: false, motivo: 'bloqueado' };
		return { ok: true, celda: [x, y, z] };
	}

	quitar(): Resultado {
		const r = this.probarQuitar();
		if (r.ok) this.cambiar(...r.celda, 0);
		return r;
	}

	/** Cambia una celda que ya validó otro (el anfitrión de una sala). */
	aplicarCelda(x: number, y: number, z: number, valor: number): void {
		if (this.terreno.leer(x, y, z) !== valor) this.cambiar(x, y, z, valor);
	}

	/** Lo del Umbral que se puede tocar ahora (manzanita o arco), o null. */
	interaccion(): Interaccion | null {
		if (!this.umbral) return null;
		return elegirUmbral(this.ojos(), this.direccion(), this.umbral, this.terreno, this.plantilla.obstaculos);
	}

	/**
	 * Toca lo que se mira. Se revalida al momento: si se pasa `esperado` (lo que se mostró al
	 * apretar) y ya no es lo que se mira, no hace nada. Repetir no suma.
	 */
	interactuar(esperado?: IdUmbral): Toque | null {
		const i = this.interaccion();
		if (!i || !this.umbral || (esperado && i.id !== esperado)) return null;
		return this.aplicar(i.id);
	}

	/** Dónde está cada manzanita pendiente; null si una edición la dejó sin sitio. */
	manzanas(): { lugar: Lugar; posicion: Vec3 | null }[] {
		if (!this.umbral) return [];
		return faltan(this.umbral).map((lugar) => ({ lugar, posicion: posicionManzana(lugar, this.terreno, this.plantilla.obstaculos) }));
	}

	/** Desde la mochila: recoger una manzanita que quedó sin sitio, o activar el arco estando cerca. */
	desdeMochila(id: IdUmbral): Toque | null {
		if (!this.umbral) return null;
		if (id === 'arco') return cercaDelArco(this.jugador.pos) ? this.aplicar('arco') : null;
		const m = this.manzanas().find((x) => x.lugar === id);
		return m && !m.posicion ? this.aplicar(id) : null;
	}

	private aplicar(id: IdUmbral): Toque {
		const antes = this.umbral!;
		const estado = usarUmbral(antes, id);
		this.umbral = estado;
		return { id, cambio: estado !== antes, estado };
	}

	/** Sectores que cambiaron desde la última vez que se preguntó (para volver a dibujarlos). */
	cambios(): string[] {
		const lista = [...this.sucios];
		this.sucios.clear();
		return lista;
	}

	/** Bloques del mundo en bytes, para guardarlos. */
	guardar(): Uint8Array {
		return codificar(this.terreno);
	}

	private cambiar(x: number, y: number, z: number, valor: number) {
		this.terreno.poner(x, y, z, valor);
		this.ensuciar(x, y, z);
	}

	/** Marca para volver a dibujar una celda que cambió otro que comparte este terreno. */
	ensuciar(x: number, y: number, z: number) {
		// Los sectores de la celda y de sus 26 vecinas: el césped con volumen se redondea
		// según las celdas de alrededor, diagonales incluidas, y cada cubo muestra u oculta caras.
		for (let dx = -1; dx <= 1; dx++)
			for (let dy = -1; dy <= 1; dy++)
				for (let dz = -1; dz <= 1; dz++) {
					const [sx, sy, sz] = sectorDe(x + dx, y + dy, z + dz);
					this.sucios.add(claveSector(sx, sy, sz));
				}
	}
}
