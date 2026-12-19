/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { avisoDeModo, lineasAyuda, mostrarAlEntrar, recordarAlEntrar } from './ayuda';

const acciones = { primario: 'Quitar', secundario: 'Poner' };
const teclas = (l: { teclas: string }[]) => l.map((x) => x.teclas);

describe('ayuda de controles', () => {
	test('en PC nombra V, C, Shift y el arrastre con clic derecho', () => {
		const t = teclas(lineasAyuda({ tactil: false, acciones }));
		for (const k of ['WASD', 'Shift', 'V', 'C', 'Esc', 'Cursor libre + clic derecho']) expect(t).toContain(k);
	});
	test('con vista fija (un coche) no ofrece V', () => {
		const l = lineasAyuda({ tactil: false, vistaFija: true, acciones, mover: [{ teclas: 'W', texto: 'Acelerar' }] });
		expect(teclas(l)).not.toContain('V');
		expect(teclas(l)).not.toContain('C');
		expect(teclas(l)).not.toContain('WASD');
		expect(teclas(l)[0]).toBe('W');
	});
	test('en el celular no nombra teclas', () => {
		const l = lineasAyuda({ tactil: true, acciones });
		for (const x of l) expect(x.teclas).not.toMatch(/^(V|C|WASD|Shift|Esc)$/);
		expect(teclas(l)).toContain('Palanca');
	});
	test('en un juego de construir, el celular enseña tocar para poner y mantener para quitar', () => {
		const l = lineasAyuda({ tactil: true, acciones, tocarParaConstruir: true });
		expect(l).toContainEqual({ teclas: 'Toca un lugar', texto: 'Poner ahí' });
		expect(l).toContainEqual({ teclas: 'Mantén el dedo', texto: 'Quitar' });
		expect(teclas(lineasAyuda({ tactil: true, acciones }))).not.toContain('Toca un lugar');
	});
	test('donde se puede volar, la ayuda lo dice en PC y en el celular', () => {
		expect(teclas(lineasAyuda({ tactil: false, acciones, volar: true }))).toContain('F o Espacio dos veces');
		expect(teclas(lineasAyuda({ tactil: true, acciones, volar: true }))).toContain('Botón ↑ dos veces');
		expect(teclas(lineasAyuda({ tactil: false, acciones }))).not.toContain('F o Espacio dos veces');
	});
	test('el aviso confirma el modo y dice cómo volver', () => {
		expect(avisoDeModo({ vista: 'tercera' })).toContain('Tercera');
		expect(avisoDeModo({ puntero: 'libre' })).toContain('C para volver');
	});
	test('se puede apagar la ayuda al entrar y volver a encenderla', () => {
		const m = new Map<string, string>();
		const a = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
		expect(mostrarAlEntrar(a)).toBe(true);
		recordarAlEntrar(a, false);
		expect(mostrarAlEntrar(a)).toBe(false);
		recordarAlEntrar(a, true);
		expect(mostrarAlEntrar(a)).toBe(true);
		expect(mostrarAlEntrar(undefined)).toBe(true);
	});
});
