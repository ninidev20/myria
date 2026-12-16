/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { CLAVE_PREFERENCIAS, guardarPreferencias, leerPreferencias, otraVista, otroPuntero, PREFERENCIAS_INICIALES } from './preferencias';

const memoria = () => {
	const m = new Map<string, string>();
	return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('preferencias de controles', () => {
	test('sin nada guardado: primera persona y mira fija', () => {
		expect(leerPreferencias(memoria())).toEqual(PREFERENCIAS_INICIALES);
		expect(leerPreferencias(undefined)).toEqual(PREFERENCIAS_INICIALES);
	});

	test('guarda y lee las cuatro combinaciones', () => {
		const a = memoria();
		for (const vista of ['primera', 'tercera'] as const)
			for (const puntero of ['fija', 'libre'] as const) {
				guardarPreferencias(a, { v: 1, vista, puntero });
				expect(leerPreferencias(a)).toEqual({ v: 1, vista, puntero });
			}
	});

	test('lo dañado o desconocido vuelve al inicio sin romper', () => {
		const a = memoria();
		a.setItem(CLAVE_PREFERENCIAS, '{roto');
		expect(leerPreferencias(a)).toEqual(PREFERENCIAS_INICIALES);
		a.setItem(CLAVE_PREFERENCIAS, JSON.stringify({ vista: 'cenital', puntero: 42 }));
		expect(leerPreferencias(a)).toEqual(PREFERENCIAS_INICIALES);
	});

	test('si el navegador no deja guardar, no falla', () => {
		const lleno = { getItem: () => null, setItem: () => { throw new Error('lleno'); } };
		expect(() => guardarPreferencias(lleno, { v: 1, vista: 'tercera', puntero: 'libre' })).not.toThrow();
	});

	test('vista y puntero se cambian por separado', () => {
		expect(otraVista('primera')).toBe('tercera');
		expect(otraVista('tercera')).toBe('primera');
		expect(otroPuntero('fija')).toBe('libre');
		expect(otroPuntero('libre')).toBe('fija');
	});

	test('no usa la clave de ningún mundo', () => {
		const a = memoria();
		guardarPreferencias(a, { v: 1, vista: 'tercera', puntero: 'fija' });
		expect([...a.m.keys()]).toEqual(['myria.controles']);
	});
});
