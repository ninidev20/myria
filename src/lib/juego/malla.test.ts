/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { MARFIL, Partida, Terreno, VIDRIO } from '@myria/nucleo';
import { caraVisible, mallaDeSector } from './malla';

describe('malla de un sector', () => {
	test('un cubo solo tiene seis caras', () => {
		const t = new Terreno();
		t.poner(3, 3, 3, MARFIL);
		const { opaca, vidrio } = mallaDeSector(t, 0, 0, 0);
		expect(opaca.caras).toBe(6);
		expect(opaca.indices.length).toBe(36);
		expect(vidrio.caras).toBe(0);
	});

	test('dos cubos pegados no dibujan la cara que comparten', () => {
		const t = new Terreno();
		t.poner(3, 3, 3, MARFIL);
		t.poner(4, 3, 3, MARFIL);
		expect(mallaDeSector(t, 0, 0, 0).opaca.caras).toBe(10);
	});

	test('un bloque de 3×3×3 solo dibuja su cáscara (sin caras internas)', () => {
		const t = new Terreno();
		for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) t.poner(x + 5, y + 5, z + 5, MARFIL);
		expect(mallaDeSector(t, 0, 0, 0).opaca.caras).toBe(6 * 9);
	});

	test('junto al vidrio, el bloque opaco muestra su cara; entre vidrios no hay cara', () => {
		expect(caraVisible(MARFIL, VIDRIO)).toBe(true);
		expect(caraVisible(VIDRIO, VIDRIO)).toBe(false);
		expect(caraVisible(VIDRIO, MARFIL)).toBe(false);
		const t = new Terreno();
		t.poner(3, 3, 3, VIDRIO);
		t.poner(4, 3, 3, VIDRIO);
		t.poner(5, 3, 3, MARFIL);
		const { opaca, vidrio } = mallaDeSector(t, 0, 0, 0);
		expect(vidrio.caras).toBe(9);
		expect(opaca.caras).toBe(6);
	});

	test('la cara entre dos sectores se oculta si el vecino tiene bloque', () => {
		const t = new Terreno();
		t.poner(15, 0, 0, MARFIL);
		t.poner(16, 0, 0, MARFIL);
		expect(mallaDeSector(t, 0, 0, 0).opaca.caras).toBe(5);
		expect(mallaDeSector(t, 1, 0, 0).opaca.caras).toBe(5);
	});

	test('la isla entera se dibuja con pocas caras por bloque', () => {
		const t = new Partida().terreno;
		let caras = 0;
		for (const clave of t.claves()) {
			const [sx, sy, sz] = clave.split(',').map(Number);
			const m = mallaDeSector(t, sx, sy, sz);
			caras += m.opaca.caras + m.vidrio.caras;
		}
		// Muchos menos que 6 por bloque: las caras internas no se dibujan.
		expect(caras).toBeLessThan(t.contar() * 1.5);
	});
});
