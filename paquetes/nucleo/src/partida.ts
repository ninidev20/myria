// La partida: la única puerta del núcleo. La web la usa para mover al jugador, apuntar,
// poner y quitar bloques y guardar; el dibujo solo lee su estado y nunca decide reglas.
import { esMaterial } from './bloques';
import { cajaDeCelda, seTocan, type Vec3 } from './caja';
import { codificar, decodificar } from './codigo';
import { avanzar, cajaDelCuerpo, ENTRADA_QUIETA, JUGADOR, type Cuerpo, type Entrada } from './fisica';
import { islaUmbral, type Plantilla } from './isla-umbral';
import { CLAVE_KIT, islaUmbralKit } from './isla-umbral-kit';
import { apuntar, type Objetivo } from './rayo';
import { claveSector, LADO, sectorDe, type Terreno } from './terreno';

export type Motivo = 'sin-objetivo' | 'jugador' | 'obstaculo' | 'ocupado' | 'fuera' | 'protegido' | 'material';
export type Resultado = { ok: true; celda: [number, number, number] } | { ok: false; motivo: Motivo };

export type OpcionesPartida = {
	/** Bloques guardados (de `guardar()`); sin ellos, el mundo empieza como la plantilla. */
	bloques?: Uint8Array;
	/** Plantilla del mundo: 'isla-umbral' (la primera) o la del kit 3D (la de los mundos nuevos). */
	plantilla?: string;
};

export const PLANTILLAS: Record<string, () => Plantilla> = {
	'isla-umbral': islaUmbral,
	[CLAVE_KIT]: islaUmbralKit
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

	private entrada: Entrada = { ...ENTRADA_QUIETA };
	private sucios = new Set<string>();

	constructor(opciones: OpcionesPartida = {}) {
		const crear = PLANTILLAS[opciones.plantilla ?? PLANTILLA_NUEVA];
		if (!crear) throw new PlantillaDesconocida(`Plantilla desconocida: ${opciones.plantilla}`);
		this.plantilla = crear();
		this.terreno = opciones.bloques ? decodificar(opciones.bloques) : this.plantilla.terreno;
		this.jugador = { pos: { ...this.plantilla.inicio }, vel: { x: 0, y: 0, z: 0 }, enSuelo: false };
		this.giro = this.plantilla.mirada;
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
		avanzar(this.jugador, this.entrada, dt, mundo);
		if (this.jugador.pos.y < this.plantilla.limiteCaida) this.volverAlInicio();
	}

	volverAlInicio(): void {
		this.jugador.pos = { ...this.plantilla.inicio };
		this.jugador.vel = { x: 0, y: 0, z: 0 };
		this.jugador.enSuelo = false;
		this.giro = this.plantilla.mirada;
		this.inclinacion = 0;
		this.entrada.giro = this.giro;
		this.caidas++;
	}

	ojos(): Vec3 {
		const p = this.jugador.pos;
		return { x: p.x, y: p.y + JUGADOR.ojos, z: p.z };
	}

	direccion(): Vec3 {
		const c = Math.cos(this.inclinacion);
		return { x: -Math.sin(this.giro) * c, y: Math.sin(this.inclinacion), z: -Math.cos(this.giro) * c };
	}

	objetivo(): Objetivo | null {
		return apuntar(this.ojos(), this.direccion(), this.terreno, this.plantilla.obstaculos);
	}

	poner(material: number): Resultado {
		if (!esMaterial(material)) return { ok: false, motivo: 'material' };
		const obj = this.objetivo();
		if (!obj) return { ok: false, motivo: 'sin-objetivo' };
		const [x, y, z] = [0, 1, 2].map((i) => obj.celda[i] + obj.normal[i]) as [number, number, number];
		const celda = cajaDeCelda(x, y, z);
		const area = this.plantilla.area;
		if (x < area.min.x || y < area.min.y || z < area.min.z || x >= area.max.x || y >= area.max.y || z >= area.max.z)
			return { ok: false, motivo: 'fuera' };
		if (this.terreno.esSolido(x, y, z)) return { ok: false, motivo: 'ocupado' };
		if (seTocan(celda, cajaDelCuerpo(this.jugador.pos), 1e-3)) return { ok: false, motivo: 'jugador' };
		if (this.plantilla.obstaculos.some((o) => seTocan(celda, o))) return { ok: false, motivo: 'obstaculo' };
		this.cambiar(x, y, z, material);
		return { ok: true, celda: [x, y, z] };
	}

	quitar(): Resultado {
		const obj = this.objetivo();
		if (!obj) return { ok: false, motivo: 'sin-objetivo' };
		const [x, y, z] = obj.celda;
		if (this.plantilla.protegidas.has(`${x},${y},${z}`)) return { ok: false, motivo: 'protegido' };
		this.cambiar(x, y, z, 0);
		return { ok: true, celda: [x, y, z] };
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
		// El sector de la celda y, si está en un borde, el vecino (sus caras visibles cambian).
		const [sx, sy, sz] = sectorDe(x, y, z);
		this.sucios.add(claveSector(sx, sy, sz));
		const local = [x - sx * LADO, y - sy * LADO, z - sz * LADO];
		const s = [sx, sy, sz];
		for (let i = 0; i < 3; i++) {
			for (const lado of [-1, 1]) {
				if ((lado < 0 && local[i] === 0) || (lado > 0 && local[i] === LADO - 1)) {
					const v = [...s];
					v[i] += lado;
					this.sucios.add(claveSector(v[0], v[1], v[2]));
				}
			}
		}
	}
}
