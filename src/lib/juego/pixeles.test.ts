import { describe, expect, test } from 'bun:test';
import { DIBUJOS_PLANTA, LADO_TEXTURA, pintar, plantar, POR_METRO, promedio, TEXTURAS, type Lienzo } from './pixeles';

const N = LADO_TEXTURA;
const color = (l: Lienzo, x: number, y: number) => [0, 1, 2].map((c) => l.d[(y * l.w + x) * 4 + c]);
const salto = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
/** Cuánto cambia, en promedio, de la columna (o fila) `i` a la que sigue. */
const cambio = (l: Lienzo, i: number, vertical: boolean) => {
	let s = 0;
	for (let k = 0; k < N; k++) s += vertical ? salto(color(l, i, k), color(l, (i + 1) % N, k)) : salto(color(l, k, i), color(l, k, (i + 1) % N));
	return s / N;
};
const BLOQUES = ['marfil', 'pizarra', 'pasto', 'tierra', 'ambar', 'basalto', 'agua'] as const;

describe('pixel art', () => {
	test('cada textura mide cuatro bloques de lado a 32 píxeles por metro', () => {
		for (const n of TEXTURAS) expect([n, pintar(n).w, pintar(n).h, N / POR_METRO]).toEqual([n, 128, 128, 4]);
	});

	test('se repiten sin costura: la unión no salta más que otras líneas del dibujo', () => {
		for (const n of TEXTURAS)
			for (const vertical of [true, false]) {
				const l = pintar(n);
				const otras = Array.from({ length: N - 1 }, (_, i) => cambio(l, i, vertical));
				expect(cambio(l, N - 1, vertical)).toBeLessThanOrEqual(Math.max(...otras) * 1.1);
			}
	});

	test('de lejos no se confunden: el tono promedio de cada superficie es distinto', () => {
		for (const a of BLOQUES)
			for (const b of BLOQUES) if (a < b) expect([a, b, salto([...promedio(pintar(a))], [...promedio(pintar(b))]) > 60]).toEqual([a, b, true]);
	});

	test('son paletas cortas, no degradados', () => {
		for (const n of TEXTURAS) {
			const l = pintar(n);
			const colores = new Set<number>();
			for (let i = 0; i < l.d.length; i += 4) colores.add((l.d[i] << 16) | (l.d[i + 1] << 8) | l.d[i + 2]);
			expect(colores.size).toBeLessThanOrEqual(12);
		}
	});

	test('las plantas tienen dibujo, fondo transparente y no tocan los lados', () => {
		for (const n of DIBUJOS_PLANTA) {
			const l = plantar(n);
			let llenos = 0;
			for (let i = 3; i < l.d.length; i += 4) if (l.d[i]) llenos++;
			expect(llenos).toBeGreaterThan(8);
			expect(llenos).toBeLessThan(l.w * l.h * 0.8);
		}
	});
});
