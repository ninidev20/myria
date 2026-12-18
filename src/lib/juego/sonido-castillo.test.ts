/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import type { Suceso } from '@myria/nucleo';
import { sonidoDe } from './sonido-castillo';

const todos: Suceso[] = [
	{ t: 'tajo', cadena: 0 },
	{ t: 'duende-cae', id: 1, x: 0, z: 0 },
	{ t: 'te-pegan' },
	{ t: 'caes' },
	{ t: 'te-levantas' },
	{ t: 'oleada', n: 1 },
	{ t: 'parada', contra: 'guardian' },
	{ t: 'rebota', x: 0, z: 0 },
	{ t: 'golpe-guardian', x: 0, z: 0, abierto: true },
	{ t: 'sello', quedan: 4 },
	{ t: 'sello-resiste' },
	{ t: 'esquivaste' },
	{ t: 'carga-llena', nivel: 2 },
	{ t: 'remolino' },
	{ t: 'remolino-golpe', n: 2 },
	{ t: 'filo' },
	{ t: 'filo-cruce', x: 0, z: 0 },
	{ t: 'asalto' },
	{ t: 'aterriza', x: 0, z: 0 },
	{ t: 'tijera' },
	{ t: 'aviso-guardian', ataque: 'campana' },
	{ t: 'impacto-guardian', ataque: 'quiebrasala', x: 0, z: 0 },
	{ t: 'guardia-rota' },
	{ t: 'remate-paso', paso: 2 },
	{ t: 'remate-toque', n: 3 },
	{ t: 'remate-falla' },
	{ t: 'sello-estalla', final: true },
	{ t: 'tutorial', paso: 'parada' },
	{ t: 'despierta' },
	{ t: 'fin' }
];

describe('sonido del castillo', () => {
	test('cada suceso de la partida suena, con notas que el navegador acepta', () => {
		for (const s of todos) {
			const notas = sonidoDe(s);
			expect(notas.length).toBeGreaterThan(0);
			for (const n of notas) {
				expect(n.dura).toBeGreaterThan(0);
				expect(n.volumen).toBeGreaterThan(0);
				// Ningún sonido aturde: el más fuerte queda por debajo de 0,5 antes del compresor.
				expect(n.volumen).toBeLessThanOrEqual(0.5);
				if (n.tipo !== 'ruido') expect(n.hz).toBeGreaterThan(20);
				if (n.hasta !== undefined) expect(n.hasta).toBeGreaterThan(20);
			}
		}
	});

	test('el parry y el golpe grande del guardián suenan distinto (se reconocen sin mirar)', () => {
		const parry = sonidoDe({ t: 'parada', contra: 'guardian' });
		const puño = sonidoDe({ t: 'impacto-guardian', ataque: 'quiebrasala', x: 0, z: 0 });
		expect(parry.some((n) => n.tipo === 'seno' && n.hz > 1000)).toBe(true);
		expect(puño.some((n) => n.tipo === 'seno' && n.hz < 100)).toBe(true);
	});

	test('la Campana suena antes de soltar el golpe', () => {
		expect(sonidoDe({ t: 'aviso-guardian', ataque: 'campana' }).some((n) => n.dura >= 1)).toBe(true);
	});
});
