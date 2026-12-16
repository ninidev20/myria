/// <reference types="bun" />
// Pruebas de la isla del kit 3D: aparición, subida al arco sin saltar, colisiones y guardado.
import { describe, expect, test } from 'bun:test';
import { AGUA, CLAVE_KIT, COLOCACIONES, cota, huella, JADE, MARFIL, Partida, type DecoradoKit } from './index';

function jugar(p: Partida, segundos: number, alPaso?: () => boolean | void) {
	for (let t = 0; t < segundos; t += 1 / 60) {
		p.avanzar(1 / 60);
		if (alPaso?.()) return;
	}
}

const alFrente = { adelante: 1, derecha: 0, saltar: false };
const quieto = { adelante: 0, derecha: 0, saltar: false };

function asentada() {
	const p = new Partida();
	jugar(p, 0.5);
	return p;
}

const pieza = (id: string) => COLOCACIONES.find((c) => c.pieza === id)!;

describe('Isla Umbral (kit 3D)', () => {
	test('los mundos nuevos usan la isla del kit', () => {
		expect(new Partida().plantilla.clave).toBe(CLAVE_KIT);
		expect(new Partida({ plantilla: 'isla-umbral' }).plantilla.clave).toBe('isla-umbral');
		expect(() => new Partida({ plantilla: 'otra' })).toThrow();
	});

	test('aparece de pie sobre la losa de entrada, mirando casi al norte', () => {
		const p = asentada();
		expect(p.jugador.enSuelo).toBe(true);
		expect(p.jugador.pos).toEqual({ x: 0, y: 0, z: 10.65 });
		// 5° al este del norte: la dirección apunta a −z con un poco de +x.
		const d = p.direccion();
		expect(d.z).toBeCloseTo(-0.996, 3);
		expect(d.x).toBeCloseTo(0.087, 3);
	});

	test('arco al frente, árbol a la izquierda y cascada a la derecha', () => {
		const p = new Partida();
		const arco = pieza('arco');
		const arbol = pieza('arbol');
		expect(arco.z).toBeLessThan(p.plantilla.inicio.z);
		expect(Math.abs(arco.x)).toBeLessThan(0.5);
		expect(arbol.x).toBeLessThan(-3);
		expect(AGUA.x0).toBeGreaterThan(3);
	});

	test('el suelo tiene tres cotas y el camino es cerámica fija', () => {
		const t = new Partida().terreno;
		expect(cota(0, 10)).toBe(0);
		expect(cota(0, 0)).toBe(1);
		expect(cota(0, -8)).toBe(2);
		expect(t.leer(0, -1, 10)).toBe(MARFIL);
		expect(t.leer(-6, -1, 10)).toBe(JADE);
		expect(t.leer(-6, 1, -8)).toBe(JADE);
		const p = new Partida();
		expect((p.plantilla.decorado as DecoradoKit).tapadas.has('0,-1,10')).toBe(true);
		expect(p.plantilla.protegidas.has('0,-1,10')).toBe(true);
	});

	test('se sube por el camino hasta el arco sin saltar y se pasa por debajo', () => {
		const p = asentada();
		p.mirar(0, 0);
		p.mover(alFrente);
		let saltoMaximo = 0;
		jugar(p, 10, () => {
			saltoMaximo = Math.max(saltoMaximo, p.jugador.vel.y);
			return p.jugador.pos.z < -10.5;
		});
		expect(p.jugador.pos.z).toBeLessThan(-10.5);
		expect(p.jugador.pos.y).toBeCloseTo(2, 3);
		// Nunca hizo falta el salto (9 m/s): solo los escalones automáticos.
		expect(saltoMaximo).toBeLessThan(9);
	});

	test('los pilares del arco y el tronco del árbol chocan; la copa no', () => {
		const p = asentada();
		// Junto al pilar este, caminando al norte.
		p.jugador.pos = { x: 1.8, y: 2, z: -6.5 };
		p.mirar(0, 0);
		p.mover(alFrente);
		jugar(p, 2);
		expect(p.jugador.pos.z).toBeGreaterThan(-8.7);

		const arbol = pieza('arbol');
		p.jugador.pos = { x: arbol.x, y: 2, z: arbol.z + 2.5 };
		p.mover(alFrente);
		jugar(p, 2);
		expect(p.jugador.pos.z).toBeGreaterThan(arbol.z + 0.49);
		// A 1.5 m del tronco (bajo la copa) se camina libre.
		p.jugador.pos = { x: arbol.x + 1.5, y: 2, z: arbol.z + 2.5 };
		jugar(p, 1.5);
		expect(p.jugador.pos.z).toBeLessThan(arbol.z);
	});

	test('poner y quitar un bloque en la explanada, guardar y reabrir', () => {
		const p = asentada();
		p.jugador.pos = { x: 6.5, y: 1, z: 1.5 };
		p.mover(quieto);
		jugar(p, 0.3);
		p.mirar(0, -0.6);
		const puesto = p.poner(JADE);
		expect(puesto.ok).toBe(true);
		const [x, y, z] = (puesto as { celda: [number, number, number] }).celda;
		expect(p.terreno.leer(x, y, z)).toBe(JADE);
		const bytes = p.guardar();

		const otra = new Partida({ bloques: bytes });
		expect(otra.terreno.leer(x, y, z)).toBe(JADE);
		expect(otra.plantilla.clave).toBe(CLAVE_KIT);
		// La isla nueva tal cual no cambió.
		expect(new Partida().terreno.leer(x, y, z)).toBe(0);
		expect(huella(new Partida().guardar())).toBe(huella(new Partida().guardar()));
	});

	test('no se puede quitar el camino de la entrada', () => {
		const p = asentada();
		p.mirar(0, -1.5);
		const r = p.quitar();
		expect(r).toEqual({ ok: false, motivo: 'protegido' });
	});
});
