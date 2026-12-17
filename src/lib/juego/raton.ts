// Mirar con el ratón cuando la web lo captura (puntero fijo). Sin DOM, para probarlo.
//
// Chrome a veces manda movimientos falsos con el puntero capturado: un salto enorme justo al
// capturar y picos sueltos de cientos de píxeles (a veces hacia el lado contrario) a mitad de
// un giro. Sin filtrarlos, la cámara pega brincos y cuesta mirar alrededor.

/** Radianes por píxel al mirar con el ratón. Igual con puntero fijo y libre: se sienten igual. */
export const GIRO_RATON = 0.0045;

/** Hasta aquí se acepta cualquier movimiento, aunque llegue de golpe. */
export const SALTO_SEGURO = 150;

/** Un movimiento real crece de a poco: más de esto veces el anterior es un pico falso. */
export const CRECIMIENTO_MAXIMO = 4;

export class MiradaCapturada {
	private descartar = 0;
	private anterior = 0;

	/** Recién capturado el ratón: el primer movimiento suele traer un salto acumulado. */
	capturado(): void {
		this.descartar = 1;
		this.anterior = 0;
	}

	/** Cuánto girar con este movimiento, o null si es un pico falso que hay que ignorar. */
	mover(dx: number, dy: number): { dx: number; dy: number } | null {
		if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
		if (this.descartar > 0) {
			this.descartar--;
			return null;
		}
		const largo = Math.max(Math.abs(dx), Math.abs(dy));
		if (largo > SALTO_SEGURO && largo > this.anterior * CRECIMIENTO_MAXIMO) return null;
		this.anterior = largo;
		return { dx, dy };
	}
}
