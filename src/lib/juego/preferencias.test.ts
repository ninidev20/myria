/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { CLAVE_PREFERENCIAS, fallaMiraFija, guardarPreferencias, leerPreferencias, otraVista, otroPuntero, PREFERENCIAS_INICIALES, punteroInicial } from './preferencias';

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

describe('Firefox en Linux empieza con el cursor libre', () => {
	const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0';
	const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 14; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0';
	const FIREFOX_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0';
	const CHROME_LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

	test('solo Firefox de escritorio en Linux tiene la falla', () => {
		expect(fallaMiraFija(FIREFOX_LINUX)).toBe(true);
		expect(fallaMiraFija(FIREFOX_ANDROID)).toBe(false);
		expect(fallaMiraFija(FIREFOX_WINDOWS)).toBe(false);
		expect(fallaMiraFija(CHROME_LINUX)).toBe(false);
	});

	test('sin nada guardado, Firefox en Linux empieza con el cursor libre y los demás con la mira fija', () => {
		expect(leerPreferencias(memoria(), punteroInicial(FIREFOX_LINUX)).puntero).toBe('libre');
		expect(leerPreferencias(memoria(), punteroInicial(CHROME_LINUX)).puntero).toBe('fija');
	});

	test('lo que la persona ya eligió se respeta', () => {
		const a = memoria();
		guardarPreferencias(a, { v: 1, vista: 'tercera', puntero: 'fija' });
		expect(leerPreferencias(a, punteroInicial(FIREFOX_LINUX))).toEqual({ v: 1, vista: 'tercera', puntero: 'fija' });
	});
});
