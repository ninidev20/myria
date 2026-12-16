// Clic derecho con cursor libre: no hace nada al apretar. Al soltar, un clic corto es la acción
// secundaria (poner); si se arrastró más de unos píxeles, solo giró la cámara. Sin DOM.

/** Píxeles que hay que arrastrar para que deje de ser un clic. */
export const UMBRAL_ARRASTRE = 6;

export type FinDeGesto = 'accion' | 'giro' | null;

export class GestoDerecho {
	private inicio: { x: number; y: number } | null = null;
	private ultimo = { x: 0, y: 0 };
	private girando = false;

	get activo() {
		return this.inicio !== null;
	}

	empezar(x: number, y: number): void {
		this.inicio = { x, y };
		this.ultimo = { x, y };
		this.girando = false;
	}

	/** Devuelve cuánto girar desde el último movimiento, o null si todavía es un clic. */
	mover(x: number, y: number): { dx: number; dy: number } | null {
		if (!this.inicio) return null;
		if (!this.girando && Math.hypot(x - this.inicio.x, y - this.inicio.y) <= UMBRAL_ARRASTRE) return null;
		this.girando = true;
		const giro = { dx: x - this.ultimo.x, dy: y - this.ultimo.y };
		this.ultimo = { x, y };
		return giro;
	}

	soltar(): FinDeGesto {
		if (!this.inicio) return null;
		const fin = this.girando ? 'giro' : 'accion';
		this.cancelar();
		return fin;
	}

	/** Perder el foco, abrir un panel o salir: la pulsación no hace nada. */
	cancelar(): void {
		this.inicio = null;
		this.girando = false;
	}
}
