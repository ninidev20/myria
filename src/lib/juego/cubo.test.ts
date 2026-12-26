import { describe, expect, test } from 'bun:test';
import { MATERIALES } from '@myria/nucleo';
import { cubo, LADO_CUBO } from './cubo';

const N = LADO_CUBO;
const alfa = (id: number, x: number, y: number) => cubo(id).d[(y * N + x) * 4 + 3];
const tono = (id: number) => {
	const { d } = cubo(id);
	const s = [0, 0, 0];
	let n = 0;
	for (let i = 0; i < d.length; i += 4) if (d[i + 3]) (n++, s.forEach((_, c) => (s[c] += d[i + c])));
	return s.map((v) => v / n);
};

describe('el cubo de la barra', () => {
	test('todos los materiales tienen el suyo, con las esquinas del lienzo libres', () => {
		for (const { id } of MATERIALES) {
			for (const [x, y] of [[0, 0], [N - 1, 0], [0, N - 1], [N - 1, N - 1]]) expect(alfa(id, x, y)).toBe(0);
			expect(alfa(id, N / 2, N / 2)).toBeGreaterThan(0);
		}
	});

	test('las tres caras se juntan sin rendijas', () => {
		for (const { id } of MATERIALES)
			for (let x = 2; x < N - 2; x++) {
				const llenas = Array.from({ length: N }, (_, y) => y).filter((y) => alfa(id, x, y));
				expect([id, x, llenas.length]).toEqual([id, x, llenas[llenas.length - 1] - llenas[0] + 1]);
			}
	});

	test('no se confunden entre ellos', () => {
		for (const a of MATERIALES)
			for (const b of MATERIALES)
				if (a.id < b.id) expect(tono(a.id).reduce((s, v, c) => s + Math.abs(v - tono(b.id)[c]), 0)).toBeGreaterThan(50);
	});

	test('el jade lleva pasto arriba y tierra a los lados; el vidrio deja ver', () => {
		const px = (id: number, x: number, y: number) => [...cubo(id).d.subarray((y * N + x) * 4, (y * N + x) * 4 + 4)];
		const [r, g] = px(3, 32, 47);
		expect(g).toBeGreaterThan(r);
		const [r2, g2] = px(3, 16, 14);
		expect(r2).toBeGreaterThan(g2);
		expect(px(6, 16, 24)[3]).toBeLessThan(255);
	});
});
