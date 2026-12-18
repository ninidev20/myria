/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { JADE, MARFIL, Partida, Terreno, VIDRIO, type DecoradoKit } from '@myria/nucleo';
import { caraVisible, mallaDeSector, SUPERFICIES } from './malla';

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

	test('el sustituto visual oculta el bloque pero conserva suelo y colisión', () => {
		const t = new Terreno();
		t.poner(3, 0, 3, MARFIL);
		t.poner(3, 1, 3, MARFIL);
		expect(mallaDeSector(t, 0, 0, 0).opaca.caras).toBe(10);
		const render = mallaDeSector(t, 0, 0, 0, undefined, undefined, (x,y,z) => x===3 && y===1 && z===3);
		expect(render.opaca.caras).toBe(6);
		expect(t.esSolido(3,1,3)).toBe(true);
	});

	test('la isla entera se dibuja con pocas caras por bloque', () => {
		const t = new Partida().terreno;
		let jade = 0;
		let caras = 0;
		for (const clave of t.claves()) {
			const [sx, sy, sz] = clave.split(',').map(Number);
			for (let x = 0; x < 16; x++)
				for (let y = 0; y < 16; y++)
					for (let z = 0; z < 16; z++) if (t.leer(sx * 16 + x, sy * 16 + y, sz * 16 + z) === JADE) jade++;
			const m = mallaDeSector(t, sx, sy, sz);
			caras += m.opaca.caras + m.vidrio.caras;
		}
		// Los cubos: muchos menos que 6 caras por bloque, porque las internas no se dibujan.
		// El jade lleva césped con volumen: unas 30 caras (60 triángulos) por bloque en calidad media.
		expect(caras).toBeLessThan((t.contar() - jade) * 1.5 + jade * 40);
	});

	test('el jade lleva pasto arriba y tierra a los lados, cada uno en su grupo', () => {
		const t = new Terreno();
		t.poner(3, 3, 3, JADE);
		const { opaca } = mallaDeSector(t, 0, 0, 0);
		const nombres = opaca.grupos.map((g) => SUPERFICIES[g.superficie]).sort();
		expect(nombres).toEqual(['pasto-superior', 'tierra-lateral']);
		const total = opaca.grupos.reduce((n, g) => n + g.cuenta, 0);
		expect(total).toBe(opaca.indices.length);
	});

	test('la cara de arriba bajo una losa se dibuja en su propio grupo, para que el bisel no deje ver el vacío', () => {
		const t = new Terreno();
		t.poner(3, 3, 3, MARFIL);
		const { opaca } = mallaDeSector(t, 0, 0, 0, new Set(['3,3,3']));
		expect(opaca.caras).toBe(6);
		const cubiertas = opaca.grupos.filter((g) => g.cubierta);
		expect(cubiertas).toEqual([{ superficie: SUPERFICIES.indexOf('piedra-crema'), cubierta: true, inicio: 30, cuenta: 6 }]);

		const p = new Partida();
		const tapadas = (p.plantilla.decorado as DecoradoKit).tapadas;
		// El jade tapado (la poza) se dibuja como cubo; el resto del jade lleva volumen.
		const jadeTapado = new Set([...tapadas].filter((k) => p.terreno.leer(...(k.split(',').map(Number) as [number, number, number])) === JADE));
		let caras = 0;
		let carasSin = 0;
		let bajoLosa = 0;
		for (const clave of p.terreno.claves()) {
			const [sx, sy, sz] = clave.split(',').map(Number);
			const m = mallaDeSector(p.terreno, sx, sy, sz, tapadas).opaca;
			caras += m.caras;
			carasSin += mallaDeSector(p.terreno, sx, sy, sz, jadeTapado).opaca.caras;
			bajoLosa += m.grupos.filter((g) => g.cubierta).reduce((n, g) => n + g.cuenta / 6, 0);
		}
		// Ninguna cara falta: bajo cada losa, peldaño o poza hay piso, aunque no se vea.
		expect(caras).toBe(carasSin);
		expect(bajoLosa).toBe(tapadas.size);
	});
});
