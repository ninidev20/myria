/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { entradaDe, mirarCon, vectorDePalanca } from './controles';

const quieta = { x: 0, y: 0 };

describe('controles', () => {
	test('WASD y flechas mueven; en diagonal no se va más rápido', () => {
		expect(entradaDe(new Set(['KeyW']), quieta, false)).toEqual({ adelante: 1, derecha: 0, saltar: false });
		expect(entradaDe(new Set(['ArrowLeft']), quieta, false).derecha).toBe(-1);
		const diagonal = entradaDe(new Set(['KeyW', 'KeyD']), quieta, false);
		expect(Math.hypot(diagonal.adelante, diagonal.derecha)).toBeCloseTo(1);
		expect(entradaDe(new Set(['KeyW', 'KeyS']), quieta, false).adelante).toBe(0);
	});

	test('Espacio o el botón táctil saltan', () => {
		expect(entradaDe(new Set(['Space']), quieta, false).saltar).toBe(true);
		expect(entradaDe(new Set(), quieta, true).saltar).toBe(true);
	});

	test('la palanca: arriba es adelante, tope en el borde y zona muerta al centro', () => {
		expect(vectorDePalanca(0, -35, 35)).toEqual({ x: 0, y: 1 });
		const lejos = vectorDePalanca(100, 0, 35);
		expect(lejos.x).toBeCloseTo(1);
		expect(vectorDePalanca(2, 2, 35)).toEqual({ x: 0, y: 0 });
		expect(entradaDe(new Set(), vectorDePalanca(0, -35, 35), false).adelante).toBe(1);
	});

	test('mirar: a la derecha gira a la derecha y la inclinación tiene tope', () => {
		const [giro] = mirarCon(0, 0, 10, 0, 0.01);
		expect(giro).toBeCloseTo(Math.PI * 2 - 0.1);
		expect(mirarCon(0, 0, 0, -1000, 0.01)[1]).toBe(1.5);
		expect(mirarCon(0, 0, 0, 1000, 0.01)[1]).toBe(-1.5);
	});
});
