import { describe, expect, test } from 'bun:test';
import { MATERIALES } from '@myria/nucleo';
import { ALTO_CUBO, ANCHO_CUBO, cubo } from './cubo';

const [N, H] = [ANCHO_CUBO, ALTO_CUBO];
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
			for (const [x, y] of [[0, 0], [N - 1, 0], [0, H - 1], [N - 1, H - 1]]) expect(alfa(id, x, y)).toBe(0);
			expect(alfa(id, N / 2, H >> 1)).toBeGreaterThan(0);
		}
	});

	test('tiene las proporciones de un cubo: más alto que ancho, ni achatado ni estirado', () => {
		for (const { id } of MATERIALES) {
			const { d } = cubo(id);
			const llenos = Array.from({ length: N * H }, (_, i) => i).filter((i) => d[i * 4 + 3]);
			const [xs, ys] = [llenos.map((i) => i % N), llenos.map((i) => Math.floor(i / N))];
			const mide = (v: number[]) => v.reduce((a, b) => Math.max(a, b)) - v.reduce((a, b) => Math.min(a, b)) + 1;
			// Rombo de dos por uno: ancho √2, alto √2/2 + cos 30°.
			expect(Math.abs(mide(ys) / mide(xs) - (Math.SQRT1_2 + Math.cos(Math.PI / 6)) / Math.SQRT2)).toBeLessThan(0.03);
		}
	});

	test('las tres caras se juntan sin rendijas', () => {
		for (const { id } of MATERIALES)
			for (let x = 2; x < N - 2; x++) {
				const llenas = Array.from({ length: H }, (_, y) => y).filter((y) => alfa(id, x, y));
				expect([id, x, llenas.length]).toEqual([id, x, llenas[llenas.length - 1] - llenas[0] + 1]);
			}
	});

	test('la pizarra es azul petróleo, no verdosa, y conserva sus juntas oscuras', () => {
		const [r, g, b] = tono(2);
		expect(b).toBeGreaterThan(g);
		expect(g).toBeGreaterThan(r);
		// En la cara derecha, la columna del medio cruza las cuatro hiladas: hay cuatro juntas.
		const { d } = cubo(2);
		const luz = Array.from({ length: 24 }, (_, v) => {
			const i = ((v + 5) * N + 30) * 4;
			return d[i] + d[i + 1] + d[i + 2];
		});
		const corte = (Math.max(...luz) + Math.min(...luz)) / 3;
		expect(luz.filter((v, k) => v < corte && !(luz[k - 1] < corte)).length).toBe(4);
	});

	test('no se confunden entre ellos', () => {
		for (const a of MATERIALES)
			for (const b of MATERIALES)
				if (a.id < b.id) expect(tono(a.id).reduce((s, v, c) => s + Math.abs(v - tono(b.id)[c]), 0)).toBeGreaterThan(50);
	});

	test('el jade lleva pasto arriba y tierra a los lados; el vidrio deja ver', () => {
		const px = (id: number, x: number, y: number) => [...cubo(id).d.subarray((y * N + x) * 4, (y * N + x) * 4 + 4)];
		const [r, g] = px(3, 20, 34);
		expect(g).toBeGreaterThan(r);
		const [r2, g2] = px(3, 10, 8);
		expect(r2).toBeGreaterThan(g2);
		expect(px(6, 10, 16)[3]).toBeLessThan(255);
	});
});
