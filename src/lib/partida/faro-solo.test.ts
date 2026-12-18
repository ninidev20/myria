import { describe, expect, test } from 'bun:test';
import {
	conducir, cruzaPuerta, distanciaAPista, enPista, ESPERA_LLEGADA, FARO, faro, giroDe,
	LARGO_PISTA, Mesa, PISTA, posiciones, puertasParaGanar, puntoDePista, salida, siguientePuerta
} from '@myria/nucleo';
import { faroSolo, PILOTOS_FARO } from './juegos/faro-solo';

const yo = { id: 'yo', apodo: 'Yo', color: 0 };
const c = (vueltas: number) => ({ titulo: 'Vuelta al Faro', vueltas });
const pilotos = PILOTOS_FARO.map((p) => p.id);

describe('Vuelta al Faro solo', () => {
	test('largada en paralelo, cuenta inmóvil y portón de un piloto no se acepta desde un mando', () => {
		const e = faroSolo.crear(c(3), [yo], 15, 0);
		expect(e.jugadores.map((j) => j.id)).toEqual([yo.id, ...pilotos]);
		expect(e.carriles).toEqual({ yo: 0, 'piloto-marea': 1, 'piloto-bruma': 2, 'piloto-chispa': 3 });
		expect(faroSolo.avanzar(e, e.inicio - 1)).toBe(e);
		const juego = faroSolo.avanzar(e, e.inicio);
		expect(juego.fase).toBe('juego');
		expect(faroSolo.aplicar(juego, pilotos[0], { t: 'puerta', n: 1 }, e.inicio + 1200)).toBeNull();
		expect(faroSolo.aplicar(juego, yo.id, { t: 'puerta', n: 2 }, e.inicio + 1200)).toBeNull();
		expect(faroSolo.aplicar(juego, yo.id, { t: 'puerta', n: 1 }, e.inicio + 1200)?.progreso.yo.pasadas).toBe(2);
	});

	test('los tres dan 1, 3 y 5 vueltas, sin pasarse del asfalto; se puede llegar último o no terminar', () => {
		for (const vueltas of [1, 3, 5]) for (const semilla of [5, 96, 1024, 24690]) {
			let e = faroSolo.crear(c(vueltas), [yo], semilla, 0);
			for (let t = 0; t <= 240_000 && e.fase !== 'fin'; t += 100) {
				e = faroSolo.avanzar(e, t);
				if (e.rivales.some(({ coche }) => !enPista(coche.x, coche.z))) throw new Error(`Piloto salió en ${t}: semilla ${semilla}`);
			}
			expect(e.fase).toBe('fin');
			for (const id of pilotos) {
				expect(e.progreso[id].pasadas).toBe(puertasParaGanar(vueltas));
				expect(e.progreso[id].llegada).not.toBeNull();
			}
			expect(e.progreso.yo.llegada).toBeNull();
			expect(posiciones(e).at(-1)).toBe(yo.id);
			expect(e.final).toBeGreaterThanOrEqual(e.progreso[posiciones(e)[0]].llegada! + ESPERA_LLEGADA * 1000);
		}
	});

	test('los mismos mandos ganan con buena trazada física, saltar puertas no es necesario', () => {
		let e = faroSolo.avanzar(faroSolo.crear(c(3), [yo], 5, 0), 3000);
		let coche = salida(0);
		let s = PISTA.recta / 2 + 2;
		for (let t = 3025; t <= 120_000 && e.fase !== 'fin'; t += 25) {
			e = faroSolo.avanzar(e, t);
			if (e.progreso.yo.llegada !== null) continue;
			const p = puntoDePista(s);
			s += (coche.x - p.x) * p.tx + (coche.z - p.z) * p.tz;
			const q = puntoDePista(s + 7);
			const angle = giroDe(q.x - coche.x, q.z - coche.z) - coche.giro;
			const antes = coche;
			coche = conducir(coche, { acelerar: 1, girar: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(angle), Math.cos(angle)) * 3)) }, .025);
			const n = siguientePuerta(e.progreso.yo);
			if (cruzaPuerta(n, antes.x, antes.z, coche.x, coche.z)) e = faroSolo.aplicar(e, yo.id, { t: 'puerta', n }, t) ?? e;
		}
		expect(e.fase).toBe('fin');
		expect(posiciones(e)[0]).toBe(yo.id);
		expect(e.progreso.yo.pasadas).toBe(puertasParaGanar(3));
	});

	test('revancha reinicia pilotos; por enlace no hay pilotos ni participantes fantasma', () => {
		const mesa = new Mesa(faroSolo, c(1), 'solo', yo, 42);
		expect(mesa.iniciar(yo.id, 0)).toBe(true);
		for (let t = 0; t < 120_000; t += 100) mesa.avanzar(t);
		expect(mesa.revancha(yo.id, 121_000)).toBe(true);
		expect(mesa.estadoActual?.rivales.map(r => r.coche.vel)).toEqual([0, 0, 0]);
		expect(mesa.lista().map(j => j.id)).toEqual([yo.id]);
		const red = faro.crear(c(1), [yo, { id: 'otro', apodo: 'Otro', color: 1 }], 42, 0);
		expect(red.jugadores.map(j => j.id)).toEqual([yo.id, 'otro']);
		expect(red).not.toHaveProperty('rivales');
	});

	test('circuito largo y con margen para la base del faro', () => {
		expect(LARGO_PISTA).toBeGreaterThan(265);
		expect(PISTA.puertas).toBe(12);
		expect(distanciaAPista(FARO.x, FARO.z) - PISTA.ancho / 2).toBeGreaterThan(FARO.radio + 3);
	});
});
