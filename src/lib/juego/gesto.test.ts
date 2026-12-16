/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { GestoDerecho, UMBRAL_ARRASTRE } from './gesto';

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
