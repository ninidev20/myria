// Lee lo que el navegador dice del equipo para elegir la calidad automática. Con DOM; la decisión
// vive en calidad.ts (sin DOM, con pruebas). Se lee una vez por pestaña: abrir un contexto WebGL
// de prueba cuesta unos milisegundos y se suelta enseguida.
import { AjusteAutomatico, calidadInicial, CLAVE_APRENDIDO, CLAVE_CALIDAD, type Aprendido, type Calidad, type Eleccion, type Equipo } from './calidad';

let gpu: string | null | undefined;

function nombreGpu(): string | null {
	if (gpu !== undefined) return gpu;
	gpu = null;
	try {
		const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
		if (gl) {
			// Chrome y Safari lo dan con la extensión; Firefox ya lo da (resumido) en RENDERER.
			const info = gl.getExtension('WEBGL_debug_renderer_info');
			const crudo = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
			gpu = typeof crudo === 'string' ? crudo : null;
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		}
	} catch {
		gpu = null;
	}
	return gpu;
}

export function leerEquipo(tactil: boolean): Equipo {
	const nav = navigator as Navigator & { deviceMemory?: number };
	return { tactil, gpu: nombreGpu(), nucleos: nav.hardwareConcurrency || undefined, memoria: nav.deviceMemory || undefined };
}

function leer(clave: string): string | null {
	try {
		return localStorage.getItem(clave);
	} catch {
		return null;
	}
}

/** La calidad con la que se abre: enlace, la elegida, o la automática de este equipo. */
export function calidadAlAbrir(tactil: boolean, enlace: string | null = null): Eleccion {
	const guardada = leer(CLAVE_CALIDAD);
	// Con una elegida no hace falta mirar la tarjeta.
	if (enlace || guardada) {
		const e = calidadInicial(enlace, guardada, { tactil });
		if (e.fija) return e;
	}
	return calidadInicial(null, null, leerEquipo(tactil), leer(CLAVE_APRENDIDO));
}

/** Recuerda en este equipo hasta dónde tuvo que bajar la calidad automática. */
export function recordarAprendido(a: Aprendido): void {
	try {
		localStorage.setItem(CLAVE_APRENDIDO, JSON.stringify(a));
	} catch {
		// Sin espacio o en modo privado: se vuelve a medir la próxima vez.
	}
}

/** El jugador eligió a mano (o volvió a la automática con null). */
export function elegirCalidadGuardada(c: string | null): void {
	try {
		if (c) localStorage.setItem(CLAVE_CALIDAD, c);
		else {
			localStorage.removeItem(CLAVE_CALIDAD);
			localStorage.removeItem(CLAVE_APRENDIDO);
		}
	} catch {
		// Igual vale para esta vez.
	}
}

/**
 * La calidad de una pantalla de juego: con qué se abre, el ajuste automático mientras se juega y
 * la elección del menú de pausa («Automática», «Baja», «Media», «Alta»).
 */
export class ControlCalidad {
	eleccion: Eleccion;
	private ajuste: AjusteAutomatico | null;

	constructor(tactil: boolean, enlace: string | null = null) {
		this.eleccion = calidadAlAbrir(tactil, enlace);
		this.ajuste = this.eleccion.fija ? null : new AjusteAutomatico(this.eleccion.calidad, this.eleccion.escala);
	}

	/** Cada cuadro. Si hay que bajar, lo recuerda en el equipo y devuelve la nueva elección. */
	cuadro(dt: number): Eleccion | null {
		const abajo = this.ajuste?.cuadro(dt);
		if (!abajo) return null;
		recordarAprendido(abajo);
		this.eleccion = { ...abajo, fija: false };
		return this.eleccion;
	}

	/** Tras una pausa o un cambio de pantalla: el primer cuadro de vuelta no se juzga. */
	esperar(): void {
		this.ajuste?.reiniciar();
	}

	/** Lo que elige el jugador en la pausa: una calidad fija, o volver a la automática. */
	elegir(valor: Calidad | 'auto', tactil: boolean): Eleccion {
		if (valor === 'auto') {
			elegirCalidadGuardada(null);
			this.eleccion = calidadInicial(null, null, leerEquipo(tactil));
			this.ajuste = new AjusteAutomatico(this.eleccion.calidad, this.eleccion.escala);
		} else {
			elegirCalidadGuardada(valor);
			this.eleccion = { calidad: valor, escala: 1, fija: true };
			this.ajuste = null;
		}
		return this.eleccion;
	}
}

export const NOMBRE_CALIDAD: Record<Calidad, string> = { bajo: 'baja', medio: 'media', alto: 'alta' };
