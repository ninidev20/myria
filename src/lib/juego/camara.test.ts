/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { MARFIL, Terreno, type Caja } from '@myria/nucleo';
import { distanciaMeta, opacidadAvatar, pivote, posicionDeCamara, suavizarDistancia, TERCERA } from './camara';

const vacio = () => ({ terreno: new Terreno(), obstaculos: [] as Caja[] });
const norte = { x: 0, y: 0, z: -1 };

describe('cámara en tercera persona', () => {
	test('a campo abierto va detrás y encima, a la distancia completa', () => {
		const m = vacio();
		const p = pivote({ x: 0.5, y: 2.6, z: 0.5 }, m);
		expect(p.y).toBeCloseTo(2.6 + TERCERA.alto);
		const d = distanciaMeta(p, norte, m);
		expect(d).toBe(TERCERA.distancia);
		const c = posicionDeCamara(p, norte, d);
		expect(c.z).toBeCloseTo(0.5 + TERCERA.distancia);
	});

	test('con pared detrás se acerca y no la atraviesa', () => {
		const m = vacio();
		for (let x = -3; x <= 3; x++) for (let y = 0; y <= 5; y++) m.terreno.poner(x, y, 2, MARFIL);
		const p = { x: 0.5, y: 3, z: 0.5 };
		const d = distanciaMeta(p, norte, m);
		expect(d).toBeLessThan(1.5);
		expect(posicionDeCamara(p, norte, d).z).toBeLessThan(2 - 0.2);
	});

	test('con techo bajo el pivote no se mete en el bloque', () => {
		const m = vacio();
		m.terreno.poner(0, 3, 0, MARFIL);
		const p = pivote({ x: 0.5, y: 2.6, z: 0.5 }, m);
		expect(p.y).toBeLessThan(3);
	});

	test('los obstáculos de la isla (tronco) también la acercan', () => {
		const m = { terreno: new Terreno(), obstaculos: [{ min: { x: -1, y: 0, z: 2 }, max: { x: 2, y: 6, z: 3 } }] };
		expect(distanciaMeta({ x: 0.5, y: 3, z: 0.5 }, norte, m)).toBeLessThan(1.5);
	});

	test('se acerca de golpe y se aleja suave, sin saltos', () => {
		expect(suavizarDistancia(3.6, 1, 0.016)).toBe(1);
		const paso = suavizarDistancia(1, 3.6, 0.016);
		expect(paso).toBeGreaterThan(1);
		expect(paso).toBeLessThan(1.3);
		let d = 1;
		for (let i = 0; i < 120; i++) d = suavizarDistancia(d, 3.6, 1 / 60);
		expect(d).toBeGreaterThan(3.5);
	});

	test('el avatar se atenúa cuando la cámara se le pega', () => {
		expect(opacidadAvatar(TERCERA.distancia)).toBe(1);
		expect(opacidadAvatar(TERCERA.minima)).toBeCloseTo(0.2);
		expect(opacidadAvatar(1)).toBeGreaterThan(0.2);
		expect(opacidadAvatar(1)).toBeLessThan(1);
	});
});
