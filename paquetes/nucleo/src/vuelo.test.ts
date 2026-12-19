/// <reference types="bun" />
// Volar en el modo construir: sin gravedad, Espacio sube, Shift baja, y al tocar el suelo bajando
// se aterriza. Solo en las partidas que lo permiten.
import { describe, expect, test } from 'bun:test';
import { arenaConstruye, JUGADOR, Partida, TECHO_VUELO } from './index';

function jugar(p: Partida, segundos: number, entrada: { adelante?: number; saltar?: boolean; agachar?: boolean } = {}) {
	p.mover({ adelante: entrada.adelante ?? 0, derecha: 0, saltar: !!entrada.saltar, agachar: !!entrada.agachar });
	for (let t = 0; t < segundos; t += 1 / 60) p.avanzar(1 / 60);
}

function enArena(vuelo = true) {
	const p = new Partida({ armada: arenaConstruye(), vuelo });
	jugar(p, 0.5);
	expect(p.jugador.enSuelo).toBe(true);
	return p;
}

describe('volar', () => {
	test('sin permiso no se vuela', () => {
		const p = enArena(false);
		expect(p.alternarVuelo()).toBe(false);
		expect(p.volando).toBe(false);
	});

	test('volando no se cae: quieto en el aire se queda a la misma altura', () => {
		const p = enArena();
		expect(p.alternarVuelo()).toBe(true);
		jugar(p, 0.5, { saltar: true });
		const y = p.jugador.pos.y;
		expect(y).toBeGreaterThan(2);
		jugar(p, 2);
		expect(p.jugador.pos.y).toBeCloseTo(y, 5);
		expect(p.volando).toBe(true);
	});

	test('Espacio sube y Shift baja; al tocar el piso bajando, aterriza', () => {
		const p = enArena();
		const piso = p.jugador.pos.y;
		p.alternarVuelo();
		jugar(p, 1, { saltar: true });
		expect(p.jugador.pos.y).toBeCloseTo(piso + JUGADOR.subidaVuelo, 0);
		jugar(p, 3, { agachar: true });
		expect(p.jugador.pos.y).toBeCloseTo(piso, 5);
		expect(p.volando).toBe(false);
		// Ya en tierra, Shift vuelve a ser agacharse.
		expect(p.agachado).toBe(true);
	});

	test('de lado vuela más rápido que caminando', () => {
		const p = enArena();
		p.alternarVuelo();
		jugar(p, 0.4, { saltar: true });
		const z = p.jugador.pos.z;
		jugar(p, 0.5, { adelante: 1 });
		expect(z - p.jugador.pos.z).toBeGreaterThan(JUGADOR.velocidad * 0.5);
	});

	test('no se sube más allá del techo de vuelo', () => {
		const p = enArena();
		p.alternarVuelo();
		jugar(p, 30, { saltar: true });
		expect(p.jugador.pos.y).toBeLessThanOrEqual(p.plantilla.area.max.y + TECHO_VUELO + 1e-9);
	});

	test('al volver al inicio deja de volar', () => {
		const p = enArena();
		p.alternarVuelo();
		p.volverAlInicio();
		expect(p.volando).toBe(false);
	});
});
