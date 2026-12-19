/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { GestoDedo, GestoDerecho, UMBRAL_ARRASTRE, UMBRAL_DEDO } from './gesto';

describe('clic derecho con cursor libre', () => {
	test('apretar no hace nada; soltar sin mover es la acción', () => {
		const g = new GestoDerecho();
		g.empezar(100, 100);
		expect(g.activo).toBe(true);
		expect(g.mover(102, 101)).toBeNull();
		expect(g.soltar()).toBe('accion');
		expect(g.activo).toBe(false);
	});

	test('arrastrar más del umbral solo gira', () => {
		const g = new GestoDerecho();
		g.empezar(100, 100);
		expect(g.mover(100 + UMBRAL_ARRASTRE, 100)).toBeNull();
		expect(g.mover(110, 100)).toEqual({ dx: 10, dy: 0 });
		expect(g.mover(115, 95)).toEqual({ dx: 5, dy: -5 });
		// Volver al punto de partida no lo convierte en clic.
		expect(g.mover(100, 100)).toEqual({ dx: -15, dy: 5 });
		expect(g.soltar()).toBe('giro');
	});

	test('cancelar (foco, panel, salir) descarta la pulsación', () => {
		const g = new GestoDerecho();
		g.empezar(0, 0);
		g.cancelar();
		expect(g.soltar()).toBeNull();
		expect(g.mover(50, 50)).toBeNull();
	});

	test('soltar sin haber empezado no hace nada', () => {
		expect(new GestoDerecho().soltar()).toBeNull();
	});
});

describe('construir con el dedo', () => {
	test('tocar sin mover es poner; el temblor del dedo no cuenta como mirar', () => {
		const g = new GestoDedo();
		g.empezar(100, 100);
		expect(g.mover(105, 104)).toBeNull();
		expect(g.quieto).toBe(true);
		expect(g.soltar()).toBe('toque');
	});

	test('arrastrar más del umbral mira, y ya no es toque ni toque largo', () => {
		const g = new GestoDedo();
		g.empezar(100, 100);
		expect(g.mover(100 + UMBRAL_DEDO + 1, 100)).toEqual({ dx: UMBRAL_DEDO + 1, dy: 0 });
		expect(g.quieto).toBe(false);
		expect(g.soltar()).toBe('giro');
	});

	test('el toque largo hace una sola acción; después se puede seguir mirando', () => {
		const g = new GestoDedo();
		g.empezar(0, 0);
		expect(g.quieto).toBe(true);
		g.usar();
		expect(g.quieto).toBe(false);
		expect(g.mover(40, 0)).toEqual({ dx: 40, dy: 0 });
		expect(g.soltar()).toBe('usado');
		expect(g.soltar()).toBeNull();
	});
});
