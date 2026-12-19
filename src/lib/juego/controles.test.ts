/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { accionDe, avisoDe, DOBLE_TOQUE, DobleToque, entradaDe, mirarCon, PISTAS, vectorDePalanca } from './controles';
import { MANZANAS, type EstadoUmbral } from '@myria/nucleo';

const quieta = { x: 0, y: 0 };

describe('controles', () => {
	test('WASD y flechas mueven; en diagonal no se va más rápido', () => {
		expect(entradaDe(new Set(['KeyW']), quieta, false)).toEqual({ adelante: 1, derecha: 0, saltar: false, agachar: false });
		expect(entradaDe(new Set(['ArrowLeft']), quieta, false).derecha).toBe(-1);
		const diagonal = entradaDe(new Set(['KeyW', 'KeyD']), quieta, false);
		expect(Math.hypot(diagonal.adelante, diagonal.derecha)).toBeCloseTo(1);
		expect(entradaDe(new Set(['KeyW', 'KeyS']), quieta, false).adelante).toBe(0);
	});

	test('Espacio o el botón táctil saltan', () => {
		expect(entradaDe(new Set(['Space']), quieta, false).saltar).toBe(true);
		expect(entradaDe(new Set(), quieta, true).saltar).toBe(true);
	});

	test('Shift o el botón táctil agachan', () => {
		expect(entradaDe(new Set(['ShiftLeft']), quieta, false).agachar).toBe(true);
		expect(entradaDe(new Set(['ShiftRight', 'KeyW']), quieta, false)).toEqual({ adelante: 1, derecha: 0, saltar: false, agachar: true });
		expect(entradaDe(new Set(), quieta, false, true).agachar).toBe(true);
		expect(entradaDe(new Set(), quieta, false).agachar).toBe(false);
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

describe('acción y avisos del Umbral', () => {
	const inicial: EstadoUmbral = { v: 1, tomadas: [], activo: false };
	const tres: EstadoUmbral = { v: 1, tomadas: [...MANZANAS], activo: false };

	test('el botón dice Recoger, Examinar o Activar según lo que se mira', () => {
		expect(accionDe(null, inicial)).toBeNull();
		expect(accionDe('agua', inicial)).toBe('Recoger');
		expect(accionDe('arco', inicial)).toBe('Examinar');
		expect(accionDe('arco', tres)).toBe('Activar');
		expect(accionDe('arco', { ...tres, activo: true })).toBeNull();
		expect(accionDe('arco', null)).toBeNull();
	});

	test('los avisos cuentan las manzanitas y lo que falta', () => {
		expect(avisoDe({ id: 'escalera', cambio: true, estado: { v: 1, tomadas: ['escalera'], activo: false } })).toBe('Manzanitas 1 / 3');
		expect(avisoDe({ id: 'agua', cambio: true, estado: tres })).toBe('Manzanitas 3 / 3 · Vuelve al arco');
		expect(avisoDe({ id: 'arco', cambio: false, estado: { v: 1, tomadas: ['agua'], activo: false } })).toBe('Faltan 2 manzanitas');
		expect(avisoDe({ id: 'arco', cambio: false, estado: { v: 1, tomadas: ['agua', 'arbol'], activo: false } })).toBe('Falta 1 manzanita');
		expect(avisoDe({ id: 'arco', cambio: true, estado: { ...tres, activo: true } })).toBe('El Umbral despertó');
	});

	test('hay una pista para cada sitio', () => {
		for (const m of MANZANAS) expect(PISTAS[m].length).toBeGreaterThan(10);
	});
});

describe('Espacio dos veces para volar', () => {
	test('dos pulsaciones seguidas son doble; una tercera empieza de nuevo', () => {
		const d = new DobleToque();
		expect(d.pulsar(1000)).toBe(false);
		expect(d.pulsar(1000 + DOBLE_TOQUE - 10)).toBe(true);
		expect(d.pulsar(1000 + DOBLE_TOQUE + 50)).toBe(false);
	});

	test('separadas no cuentan', () => {
		const d = new DobleToque();
		d.pulsar(0);
		expect(d.pulsar(DOBLE_TOQUE + 1)).toBe(false);
	});
});
