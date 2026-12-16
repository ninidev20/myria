/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { JADE, MARFIL, Terreno } from '@myria/nucleo';
import { BORDE_AL_AIRE, brotesDeSector, CAMPOS } from './pasto';

function llano(material = JADE) {
	const t = new Terreno();
	for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) t.poner(x, 0, z, material);
	return t;
}

const celdas = (lista: Float32Array) => {
	const vistas = new Set<string>();
	for (let i = 0; i < lista.length; i += CAMPOS)
		vistas.add(`${Math.floor(lista[i])},${lista[i + 1] - 1},${Math.floor(lista[i + 2])}`);
	return vistas;
};

describe('pasto y flores', () => {
	test('brota encima del jade, en la cantidad pedida y siempre igual', () => {
		const t = llano();
		const a = brotesDeSector(t, 0, 0, 0, { pasto: 10, flores: 0 });
		expect(a.pasto.length / CAMPOS).toBe(160);
		expect(a.flores.length).toBe(0);
		for (let i = 1; i < a.pasto.length; i += CAMPOS) expect(a.pasto[i]).toBe(1);
		expect(brotesDeSector(t, 0, 0, 0, { pasto: 10, flores: 0 }).pasto).toEqual(a.pasto);
	});

	test('las briznas no flotan sobre el canto redondeado de un lado al aire', () => {
		const t = llano();
		const { pasto } = brotesDeSector(t, 0, 0, 0, { pasto: 40, flores: 0 });
		let cercaJunto = false;
		for (let i = 0; i < pasto.length; i += CAMPOS) {
			const x = pasto[i];
			const z = pasto[i + 2];
			// El llano mide 4×4: los cantos de afuera están al aire.
			expect(x).toBeGreaterThanOrEqual(BORDE_AL_AIRE);
			expect(x).toBeLessThanOrEqual(4 - BORDE_AL_AIRE);
			expect(z).toBeGreaterThanOrEqual(BORDE_AL_AIRE);
			expect(z).toBeLessThanOrEqual(4 - BORDE_AL_AIRE);
			// Entre dos celdas de jade el pasto sigue casi hasta la junta.
			if (Math.abs(x - 2) < BORDE_AL_AIRE / 2) cercaJunto = true;
		}
		expect(cercaJunto).toBe(true);
	});

	test('una densidad con fracción da más o menos esa cantidad', () => {
		const t = new Terreno();
		for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) t.poner(x, 0, z, JADE);
		const n = brotesDeSector(t, 0, 0, 0, { pasto: 0, flores: 0.5 }).flores.length / CAMPOS;
		expect(n).toBeGreaterThan(256 * 0.35);
		expect(n).toBeLessThan(256 * 0.65);
	});

	test('no brota en otro material, bajo un bloque ni bajo una losa del decorado', () => {
		expect(brotesDeSector(llano(MARFIL), 0, 0, 0, { pasto: 5, flores: 1 }).pasto.length).toBe(0);
		const t = llano();
		t.poner(1, 1, 1, MARFIL);
		const tapadas = new Set(['2,0,2']);
		const { pasto, flores } = brotesDeSector(t, 0, 0, 0, { pasto: 5, flores: 1 }, tapadas);
		for (const vistas of [celdas(pasto), celdas(flores)]) {
			expect(vistas.has('1,0,1')).toBe(false);
			expect(vistas.has('2,0,2')).toBe(false);
			expect(vistas.has('0,0,0')).toBe(true);
		}
		expect(celdas(pasto).size).toBe(14);
	});
});
