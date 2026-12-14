/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { arteDe } from './arte';
import { MUNDOS_DE_EJEMPLO } from './ejemplos';

describe('arte de los mundos de ejemplo', () => {
	test('cada mundo de ejemplo tiene su arte y el archivo existe', () => {
		for (const m of MUNDOS_DE_EJEMPLO) {
			const arte = arteDe(m.id);
			expect(arte).toBeDefined();
			expect(existsSync(`static${arte!.src}`)).toBe(true);
		}
	});

	test('un mundo sin arte no devuelve nada (usa la escena de respaldo)', () => {
		expect(arteDe('mundo-que-no-existe')).toBeUndefined();
	});
});
