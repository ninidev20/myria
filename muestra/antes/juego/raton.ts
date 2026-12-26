// Mirar con el ratón cuando la web lo captura (puntero fijo). Sin DOM propio, para probarlo.
//
// Dos cosas hacen que con el ratón capturado cueste mirar alrededor:
// 1. Chrome (sobre todo en Windows y Linux) calcula el movimiento devolviendo el cursor escondido al
//    centro de la ventana; a veces ese regreso se cuela como un movimiento enorme hacia el otro lado,
//    y siempre llega un salto acumulado justo al capturar. Esos saltos se ignoran.
// 2. Con la aceleración del sistema, el mismo gesto da giros distintos. Donde el navegador lo permite,
//    se pide el movimiento crudo del ratón (`unadjustedMovement`), que además evita el truco del centro.
// Un giro rápido de verdad no se corta: solo se ignora lo que no puede hacer una mano en un instante.

/** Radianes por píxel al mirar con el ratón. Igual con puntero fijo y libre: se sienten igual. */
export const GIRO_RATON = 0.0045;

/** Fracción de la ventana que se tomaría como salto falso en un solo movimiento. */
export const FRACCION_DE_SALTO = 0.4;

/** Aunque la ventana sea chica, menos de esto nunca es un salto falso. */
export const SALTO_MINIMO = 200;

export type Ventana = { ancho: number; alto: number };

/** ¿Este movimiento es un regreso al centro o un pico de Chrome y no un movimiento de la mano? */
export function esSaltoFalso(dx: number, dy: number, ventana: Ventana): boolean {
	if (!Number.isFinite(dx) || !Number.isFinite(dy)) return true;
	const limiteX = Math.max(SALTO_MINIMO, ventana.ancho * FRACCION_DE_SALTO);
	const limiteY = Math.max(SALTO_MINIMO, ventana.alto * FRACCION_DE_SALTO);
	return Math.abs(dx) > limiteX || Math.abs(dy) > limiteY;
}

export class MiradaCapturada {
	private descartar = 0;

	/** Recién capturado el ratón: el primer movimiento suele traer un salto acumulado. */
	capturado(): void {
		this.descartar = 1;
	}

	/** Cuánto girar con este movimiento, o null si hay que ignorarlo. */
	mover(dx: number, dy: number, ventana: Ventana): { dx: number; dy: number } | null {
		if (this.descartar > 0) {
			this.descartar--;
			return null;
		}
		if (esSaltoFalso(dx, dy, ventana)) return null;
		return { dx, dy };
	}
}

type Capturable = { requestPointerLock(opciones?: { unadjustedMovement?: boolean }): unknown };

/**
 * Captura el ratón pidiendo el movimiento crudo; si el navegador no lo permite (Linux, Firefox,
 * Safari), lo captura normal. Devuelve false si el navegador se negó (p. ej. justo después de
 * soltarlo con Esc): hace falta otro clic.
 */
export async function capturarRaton(elemento: Capturable): Promise<boolean> {
	try {
		await elemento.requestPointerLock({ unadjustedMovement: true });
		return true;
	} catch (e) {
		if ((e as { name?: string })?.name !== 'NotSupportedError') return false;
	}
	try {
		await elemento.requestPointerLock();
		return true;
	} catch {
		return false;
	}
}
