/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { calidadInicial, PERFILES } from './calidad';

describe('perfiles de calidad', () => {
	test('el celular empieza en medio y la compu en alto', () => {
		expect(calidadInicial(null, null, true)).toBe('medio');
		expect(calidadInicial(null, null, false)).toBe('alto');
	});

	test('lo que eligió el jugador gana, y el enlace gana sobre todo', () => {
		expect(calidadInicial(null, 'bajo', false)).toBe('bajo');
		expect(calidadInicial('alto', 'bajo', true)).toBe('alto');
		expect(calidadInicial('ultra', 'otra', true)).toBe('medio');
	});

	test('bajo no descarga relieve ni sombras, y nunca más de 512 px de textura', () => {
		expect(PERFILES.bajo.relieve).toBe(false);
		expect(PERFILES.bajo.sombras).toBe(0);
		expect(PERFILES.bajo.texturas).toBe(512);
		expect(PERFILES.medio.texturas).toBe(512);
		expect(PERFILES.alto.texturas).toBe(1024);
	});

	test('todos tienen pasto, flores y nubes, y crecen con la calidad', () => {
		expect(PERFILES.bajo.pasto).toBeGreaterThan(0);
		expect(PERFILES.bajo.pasto).toBeLessThan(PERFILES.medio.pasto);
		expect(PERFILES.medio.pasto).toBeLessThan(PERFILES.alto.pasto);
		expect(PERFILES.bajo.flores).toBeLessThan(PERFILES.alto.flores);
		expect(PERFILES.bajo.nubes).toBeLessThan(PERFILES.alto.nubes);
	});

	test('el césped con volumen se redondea más con la calidad', () => {
		expect(PERFILES.bajo.cesped).toBe('bajo');
		expect(PERFILES.medio.cesped).toBe('medio');
		expect(PERFILES.alto.cesped).toBe('alto');
	});
});
