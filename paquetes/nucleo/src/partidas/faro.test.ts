import { describe, expect, test } from 'bun:test';
import {
	arenaFaro,
	ARENA_FARO,
	conducir,
	configurarFaro,
	CUENTA_FARO,
	cruzaPuerta,
	distanciaAPista,
	ENTRE_PUERTAS,
	ESPERA_LLEGADA,
	enPista,
	FARO,
	faro,
	LARGO_PISTA,
	PISTA,
	posiciones,
	puerta,
	puntoDePista,
	reaparecer,
	salida,
	siguientePuerta,
	vueltaDe,
	type Coche,
	type EstadoFaro
} from './faro';
import { Mesa } from './mesa';

const A = { id: 'a', apodo: 'Ana', color: 0 };
const B = { id: 'b', apodo: 'Beto', color: 1 };
const config = configurarFaro({});
const largada = CUENTA_FARO * 1000;
const enCarrera = (jugadores = [A, B]) => faro.avanzar(faro.crear(config, jugadores, 1, 0), largada);

/** Pasa por todas las puertas en orden, con tiempo de sobra entre una y otra. */
function dar(e: EstadoFaro, quien: string, puertas: number, desde: number) {
	let t = desde;
	for (let k = 0; k < puertas; k++) {
		t += ENTRE_PUERTAS + 100;
		const sig = faro.aplicar(e, quien, { t: 'puerta', n: siguientePuerta(e.progreso[quien]) }, t);
		expect(sig).not.toBeNull();
		e = sig!;
	}
	return { e, t };
}

describe('la pista', () => {
	test('el recorrido es continuo y cierra en la salida', () => {
		let antes = puntoDePista(0);
		for (let s = 0.5; s <= LARGO_PISTA; s += 0.5) {
			const p = puntoDePista(s);
			expect(Math.hypot(p.x - antes.x, p.z - antes.z)).toBeCloseTo(0.5, 1);
			expect(Math.hypot(p.tx, p.tz)).toBeCloseTo(1, 5);
			expect(distanciaAPista(p.x, p.z)).toBeLessThan(1e-6);
			antes = p;
		}
		const cierre = puntoDePista(LARGO_PISTA);
		expect(cierre.x).toBeCloseTo(puntoDePista(0).x, 6);
	});

	test('las puertas están sobre la pista y el faro queda fuera', () => {
		for (let n = 0; n < PISTA.puertas; n++) expect(enPista(puerta(n).x, puerta(n).z)).toBe(true);
		expect(enPista(FARO.x, FARO.z)).toBe(false);
		for (let c = 0; c < 4; c++) expect(enPista(salida(c).x, salida(c).z)).toBe(true);
	});

	test('cruzar una puerta solo cuenta hacia adelante y cerca de ella', () => {
		const p = puerta(0);
		expect(cruzaPuerta(0, p.x - 1, p.z, p.x + 1, p.z)).toBe(true);
		expect(cruzaPuerta(0, p.x + 1, p.z, p.x - 1, p.z)).toBe(false);
		// La recta de arriba queda lejos: no cruza la salida.
		expect(cruzaPuerta(0, p.x - 1, p.z - 28, p.x + 1, p.z - 28)).toBe(false);
	});

	test('la arena: asfalto, pasto, faro sólido, todo protegido', () => {
		const a = arenaFaro();
		expect(a.terreno.leer(Math.floor(puerta(2).x), 0, Math.floor(puerta(2).z))).not.toBe(3);
		expect(a.terreno.esSolido(Math.floor(FARO.x), 5, Math.floor(FARO.z))).toBe(true);
		expect(a.protegidas.has(`0,0,0`)).toBe(true);
		expect(a.area.max.x).toBe(ARENA_FARO.ancho);
	});
});

describe('el coche', () => {
	test('acelera, gira y frena; en el pasto va más lento', () => {
		let c: Coche = salida(0);
		for (let i = 0; i < 120; i++) c = conducir(c, { acelerar: 1, girar: 0 }, 1 / 60);
		expect(c.vel).toBeGreaterThan(8);
		const giro = c.giro;
		for (let i = 0; i < 30; i++) c = conducir(c, { acelerar: 1, girar: -1 }, 1 / 60);
		expect(c.giro).toBeGreaterThan(giro); // a la izquierda
		for (let i = 0; i < 120; i++) c = conducir(c, { acelerar: -1, girar: 0 }, 1 / 60);
		expect(c.vel).toBeLessThanOrEqual(0);

		let fuera: Coche = { x: 2, z: 2, giro: Math.PI, vel: 15 };
		for (let i = 0; i < 60; i++) fuera = conducir(fuera, { acelerar: 1, girar: 0 }, 1 / 60);
		expect(fuera.vel).toBeLessThan(8);
	});

	test('no atraviesa el faro ni sale de la arena', () => {
		let c: Coche = { x: FARO.x, z: FARO.z + 8, giro: 0, vel: 10 };
		for (let i = 0; i < 120; i++) {
			c = conducir(c, { acelerar: 1, girar: 0 }, 1 / 60);
			expect(Math.hypot(c.x - FARO.x, c.z - FARO.z)).toBeGreaterThan(FARO.radio);
		}
		let d: Coche = { x: 3, z: 3, giro: 0, vel: 15 };
		for (let i = 0; i < 60; i++) d = conducir(d, { acelerar: 1, girar: 0 }, 1 / 60);
		expect(d.z).toBeGreaterThan(0);
	});

	test('volver a la pista deja el coche en la última puerta, mirando hacia adelante', () => {
		const r = reaparecer(3);
		expect(enPista(r.x, r.z)).toBe(true);
		const p = puerta(3);
		// Queda apenas pasada la puerta: no la vuelve a cruzar al arrancar.
		expect((r.x - p.x) * p.tx + (r.z - p.z) * p.tz).toBeGreaterThan(0);
		expect(cruzaPuerta(3, r.x, r.z, r.x + p.tx, r.z + p.tz)).toBe(false);
		expect(-Math.sin(r.giro)).toBeCloseTo(p.tx, 6);
		expect(-Math.cos(r.giro)).toBeCloseTo(p.tz, 6);
	});
});

describe('una vuelta de verdad', () => {
	test('un piloto sencillo da tres vueltas cruzando las puertas en orden, sin salirse', () => {
		const muestras = Array.from({ length: 600 }, (_, i) => (i * LARGO_PISTA) / 600);
		const cerca = (c: Coche) => muestras.reduce((m, s) => {
			const p = puntoDePista(s);
			const d = Math.hypot(p.x - c.x, p.z - c.z);
			return d < m.d ? { s, d } : m;
		}, { s: 0, d: Infinity }).s;
		let c = salida(0);
		let e = enCarrera([A]);
		let t = largada;
		let fuera = 0;
		const dt = 1 / 30;
		for (let paso = 0; paso < 30 * 120 && e.fase !== 'fin'; paso++) {
			const meta = puntoDePista(cerca(c) + 7);
			const deseado = Math.atan2(-(meta.x - c.x), -(meta.z - c.z));
			let dif = deseado - c.giro;
			dif = Math.atan2(Math.sin(dif), Math.cos(dif));
			const antes = c;
			c = conducir(c, { acelerar: 1, girar: Math.max(-1, Math.min(1, -dif * 3)) }, dt);
			t += dt * 1000;
			if (!enPista(c.x, c.z)) fuera++;
			const n = siguientePuerta(e.progreso.a);
			if (cruzaPuerta(n, antes.x, antes.z, c.x, c.z)) e = faro.aplicar(e, 'a', { t: 'puerta', n }, t) ?? e;
		}
		expect(e.fase).toBe('fin');
		const segundos = (e.progreso.a.llegada! - largada) / 1000;
		expect(segundos).toBeGreaterThan(20);
		expect(segundos).toBeLessThan(120);
		expect(fuera).toBe(0);
	});
});

describe('la carrera', () => {
	test('cuenta común, puertas en orden y tres vueltas', () => {
		const e0 = faro.crear(config, [A, B], 1, 0);
		expect(e0.fase).toBe('cuenta');
		expect(faro.aplicar(e0, 'a', { t: 'puerta', n: 1 }, 100)).toBeNull();
		const e = enCarrera();
		expect(e.fase).toBe('juego');
		expect(siguientePuerta(e.progreso.a)).toBe(1);
		// Saltarse una puerta no vale.
		expect(faro.aplicar(e, 'a', { t: 'puerta', n: 2 }, largada + 2000)).toBeNull();
		// Dos avisos seguidos de la misma no cuentan doble.
		const e1 = faro.aplicar(e, 'a', { t: 'puerta', n: 1 }, largada + 2000)!;
		expect(faro.aplicar(e1, 'a', { t: 'puerta', n: 1 }, largada + 2100)).toBeNull();
		expect(faro.aplicar(e1, 'a', { t: 'puerta', n: 2 }, largada + 2100)).toBeNull();

		const { e: e2, t } = dar(e, 'a', 3 * PISTA.puertas, largada);
		expect(e2.progreso.a.llegada).toBe(t);
		expect(vueltaDe(e2.progreso.a, 3)).toBe(3);
		expect(e2.fase).toBe('juego'); // falta Beto
		expect(posiciones(e2)).toEqual(['a', 'b']);
		expect(faro.aplicar(e2, 'a', { t: 'puerta', n: 1 }, t + 5000)).toBeNull();

		const { e: e3 } = dar(e2, 'b', 3 * PISTA.puertas, t);
		expect(e3.fase).toBe('fin');
		expect(posiciones(e3)).toEqual(['a', 'b']);
	});

	test('tras la primera llegada los demás tienen un rato; en solo termina al llegar', () => {
		const { e, t } = dar(enCarrera(), 'a', 3 * PISTA.puertas, largada);
		expect(faro.avanzar(e, t + ESPERA_LLEGADA * 1000 - 1).fase).toBe('juego');
		expect(faro.avanzar(e, t + ESPERA_LLEGADA * 1000).fase).toBe('fin');
		const { e: solo } = dar(enCarrera([A]), 'a', 3 * PISTA.puertas, largada);
		expect(solo.fase).toBe('fin');
	});

	test('las vueltas se configuran y se acotan', () => {
		expect(configurarFaro({ vueltas: 9 }).vueltas).toBe(5);
		expect(configurarFaro({ vueltas: 0 }).vueltas).toBe(1);
		expect(configurarFaro({}).vueltas).toBe(3);
		expect(faro.leerAccion({ t: 'puerta', n: PISTA.puertas })).toBeNull();
		expect(faro.leerAccion({ t: 'puerta', n: PISTA.puertas - 1 })).toEqual({ t: 'puerta', n: PISTA.puertas - 1 });
	});

	test('con la mesa: revancha desde la salida sin otra invitación', () => {
		const mesa = new Mesa(faro, config, 'rev', A, 3);
		mesa.unir(B);
		mesa.marcarListo('b', true);
		mesa.iniciar('a', 0);
		mesa.avanzar(largada);
		mesa.accion('b', mesa.numeroRonda, 1, { t: 'puerta', n: 1 }, largada + 1000);
		expect(mesa.estadoActual!.progreso.b.pasadas).toBe(2);
		mesa.avanzar(largada + 11 * 60_000);
		expect(mesa.vista('a', 0).terminada).toBe(true);
		mesa.revancha('a', 700_000);
		expect(mesa.estadoActual!.fase).toBe('cuenta');
		expect(mesa.estadoActual!.progreso.b.pasadas).toBe(1);
	});
});
