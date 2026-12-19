/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { PREDICCION, RETRASO, Suavizador, VUELTA } from './suavizado';

/** Pose que camina en x a `v` m/s, mandada en el instante `t` del emisor. */
const pose = (t: number, v = 4, extra: number[] = []) => [(t / 1000) * v, 1, 0, 0, 0, t % VUELTA, ...extra];

describe('suavizar a los demás', () => {
	test('aunque las poses lleguen a saltos (dos juntas, luego ninguna), el movimiento sale parejo', () => {
		const s = new Suavizador();
		const posiciones: number[] = [];
		// El emisor manda cada 66 ms; la red las entrega de a dos cada 132 ms, con 40 ms de retraso.
		const paquetes: { llegada: number; t: number }[] = [];
		for (let t = 0; t < 2200; t += 66) paquetes.push({ llegada: Math.ceil((t + 40) / 132) * 132, t });
		for (let ahora = 0; ahora < 2000; ahora += 16) {
			while (paquetes.length && paquetes[0].llegada <= ahora) {
				const q = paquetes.shift()!;
				s.recibir('a', pose(q.t), ahora);
			}
			const v = s.muestrear(ahora, ['a']).get('a');
			if (v && ahora > 500) posiciones.push(v.pos.x);
		}
		const pasos = posiciones.slice(1).map((x, i) => x - posiciones[i]);
		// 4 m/s a 16 ms por cuadro: unos 6,4 cm por cuadro, sin tirones ni retrocesos.
		for (const p of pasos) {
			expect(p).toBeGreaterThan(0.03);
			expect(p).toBeLessThan(0.1);
		}
	});

	test('se dibuja un poquito en el pasado, entre dos poses reales', () => {
		const s = new Suavizador();
		s.recibir('a', pose(0), 50);
		s.recibir('a', pose(100), 150);
		const v = s.muestrear(50 + RETRASO + 50, ['a']).get('a')!;
		expect(v.pos.x).toBeCloseTo(0.2, 5);
	});

	test('si la siguiente se atrasa, predice un poco y luego espera', () => {
		const s = new Suavizador();
		s.recibir('a', pose(0), 50);
		s.recibir('a', pose(100), 150);
		const lejos = s.muestrear(150 + RETRASO + 2000, ['a']).get('a')!;
		expect(lejos.pos.x).toBeCloseTo(0.4 + 4 * (PREDICCION / 1000), 5);
	});

	test('un salto grande (volver al inicio, la visita) no se desliza', () => {
		const s = new Suavizador();
		s.recibir('a', [0, 1, 0, 0, 0, 0], 50);
		s.recibir('a', [30, 1, 0, 0, 0, 100], 150);
		const v = s.muestrear(50 + RETRASO + 10, ['a']).get('a')!;
		expect(v.pos.x).toBe(30);
	});

	test('el giro va por el lado corto', () => {
		const s = new Suavizador();
		s.recibir('a', [0, 1, 0, 3.1, 0, 0], 50);
		s.recibir('a', [0, 1, 0, -3.1, 0, 100], 150);
		const g = s.muestrear(50 + RETRASO + 50, ['a']).get('a')!.giro;
		expect(Math.abs(Math.abs(g) - Math.PI)).toBeLessThan(0.01);
	});

	test('el reloj del emisor da la vuelta cada minuto sin romper nada', () => {
		const s = new Suavizador();
		s.recibir('a', [0, 1, 0, 0, 0, VUELTA - 50], 1000);
		s.recibir('a', [0.4, 1, 0, 0, 0, 50], 1100);
		const v = s.muestrear(1000 + RETRASO + 50, ['a']).get('a')!;
		expect(v.pos.x).toBeCloseTo(0.2, 5);
	});

	test('poses viejas sin reloj: interpola por llegada y no predice (no se pasa al frenar)', () => {
		const s = new Suavizador();
		s.recibir('a', [0, 1, 0, 0, 0], 0);
		s.recibir('a', [0.4, 1, 0, 0, 0], 100);
		expect(s.muestrear(100 + RETRASO + 500, ['a']).get('a')!.pos.x).toBe(0.4);
	});

	test('repetir la misma pose no cuenta, y el que se va se olvida', () => {
		const s = new Suavizador();
		s.recibir('a', pose(0), 10);
		s.recibir('a', pose(0), 20);
		s.recibir('b', pose(0), 10);
		expect([...s.muestrear(500, ['a']).keys()]).toEqual(['a']);
		expect([...s.muestrear(500, ['a', 'b']).keys()]).toEqual(['a']);
	});
});
