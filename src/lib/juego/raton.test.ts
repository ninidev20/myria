import { describe, expect, test } from 'bun:test';
import { CRECIMIENTO_MAXIMO, GIRO_RATON, MiradaCapturada, SALTO_SEGURO } from './raton.ts';

describe('mirar con el puntero fijo', () => {
	test('los movimientos normales pasan tal cual', () => {
		const m = new MiradaCapturada();
		expect(m.mover(3, -2)).toEqual({ dx: 3, dy: -2 });
		expect(m.mover(-12, 7)).toEqual({ dx: -12, dy: 7 });
	});

	test('el primer movimiento justo después de capturar se ignora', () => {
		const m = new MiradaCapturada();
		m.capturado();
		expect(m.mover(900, -400)).toBeNull();
		expect(m.mover(5, 1)).toEqual({ dx: 5, dy: 1 });
	});

	test('un pico suelto a mitad de un giro lento se ignora y el giro sigue', () => {
		const m = new MiradaCapturada();
		expect(m.mover(8, 0)).not.toBeNull();
		expect(m.mover(-640, 0)).toBeNull();
		expect(m.mover(9, 1)).toEqual({ dx: 9, dy: 1 });
	});

	test('un giro rápido de verdad, que crece de a poco, no se corta', () => {
		const m = new MiradaCapturada();
		for (const dx of [20, 60, 140, 260, 420, 300, 120]) expect(m.mover(dx, 0)).toEqual({ dx, dy: 0 });
	});

	test('hasta el salto seguro pasa aunque llegue de golpe', () => {
		const m = new MiradaCapturada();
		expect(m.mover(SALTO_SEGURO, 0)).not.toBeNull();
		const n = new MiradaCapturada();
		expect(n.mover(0, SALTO_SEGURO + 1)).toBeNull();
		expect(CRECIMIENTO_MAXIMO).toBeGreaterThan(1);
	});

	test('valores rotos no mueven la cámara', () => {
		const m = new MiradaCapturada();
		expect(m.mover(Number.NaN, 0)).toBeNull();
		expect(m.mover(0, Number.POSITIVE_INFINITY)).toBeNull();
	});

	test('la sensibilidad base es la misma que con el puntero libre', () => {
		expect(GIRO_RATON).toBe(0.0045);
	});
});
