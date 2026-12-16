/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { cachesViejas, prefijoDeCache } from './caches';

describe('cachés del service worker', () => {
	test('en la raíz conserva el prefijo de siempre', () => {
		expect(prefijoDeCache('/')).toBe('myria-');
	});

	test('bajo /myria usa un prefijo propio', () => {
		expect(prefijoDeCache('/myria/')).toBe('myria@/myria/-');
	});

	test('bajo /myria solo borra sus versiones viejas, no las de otras apps de ninidev20.dev', () => {
		const prefijo = prefijoDeCache('/myria/');
		const actual = `${prefijo}200`;
		const nombres = [actual, `${prefijo}100`, 'eidos-v3', 'kinetra-cache', 'workbox-precache-v2', 'myria-100'];
		expect(cachesViejas(nombres, actual, prefijo)).toEqual([`${prefijo}100`]);
	});

	test('en la raíz no borra las cachés de la copia bajo /myria', () => {
		const prefijo = prefijoDeCache('/');
		const actual = 'myria-200';
		const nombres = [actual, 'myria-100', 'myria@/myria/-100', 'otra-app'];
		expect(cachesViejas(nombres, actual, prefijo)).toEqual(['myria-100']);
	});
});
