import { describe, expect, test } from 'bun:test';
import { Partida } from '../partida';
import {
	arenaBuscaminas,
	buscaminas,
	casillaDeBloque,
	configurarBuscaminas,
	esconderMinas,
	esquinaDeCasilla,
	ladoArena,
	MINA,
	minasSinMarcar,
	TAPADA,
	TAM,
	vecinas,
	type EstadoBuscaminas
} from './buscaminas';
import { Mesa } from './mesa';

const A = { id: 'a', apodo: 'Ana', color: 0 };
const B = { id: 'b', apodo: 'Beto', color: 1 };

const config = configurarBuscaminas({});
const nuevo = (semilla = 11) => buscaminas.crear(config, [A, B], semilla, 0);
const revelar = (e: EstadoBuscaminas, i: number, quien = 'a', ahora = 1000) =>
	buscaminas.aplicar(e, quien, { t: 'revelar', i }, ahora);
const bandera = (e: EstadoBuscaminas, i: number, quien = 'a') => buscaminas.aplicar(e, quien, { t: 'bandera', i }, 1000);

describe('configuración', () => {
	test('8 × 8 con 8 minas por defecto; acota lado y minas', () => {
		expect(config).toEqual({ titulo: 'Buscaminas cooperativo', lado: 8, minas: 8 });
		expect(configurarBuscaminas({ lado: 2, minas: 999 })).toEqual({ titulo: 'Buscaminas cooperativo', lado: 5, minas: 16 });
		expect(configurarBuscaminas({ lado: 40 }).lado).toBe(12);
		expect(configurarBuscaminas({ minas: 0 }).minas).toBe(1);
	});
});

describe('reglas', () => {
	test('las minas se esconden lejos del primer clic, que siempre es seguro', () => {
		for (let semilla = 1; semilla < 60; semilla++) {
			const primera = semilla % 64;
			const minas = esconderMinas(8, 8, semilla, primera);
			expect(minas).toHaveLength(8);
			expect(new Set(minas).size).toBe(8);
			for (const v of [primera, ...vecinas(primera, 8)]) expect(minas).not.toContain(v);
			const e = revelar(nuevo(semilla), primera)!;
			expect(e.fase).toBe('juego');
			expect(e.casillas[primera]).toBe(0);
		}
	});

	test('abrir un claro abre sus vecinas y los números cuentan bien', () => {
		const e = revelar(nuevo(), 0)!;
		const minas = new Set(e.minas!);
		const abiertas = e.casillas.filter((v) => v !== TAPADA).length;
		expect(abiertas).toBeGreaterThan(4);
		e.casillas.forEach((v, i) => {
			if (v === TAPADA) return;
			expect(minas.has(i)).toBe(false);
			expect(v).toBe(vecinas(i, 8).filter((k) => minas.has(k)).length);
		});
	});

	test('la bandera no revela, se quita igual y protege la casilla', () => {
		const e0 = nuevo();
		const e1 = bandera(e0, 9)!;
		expect(e1.banderas).toEqual({ 9: 'a' });
		expect(e1.minas).toBeNull();
		expect(e1.casillas).toEqual(e0.casillas);
		expect(revelar(e1, 9)).toBeNull();
		const e2 = bandera(e1, 9, 'b')!;
		expect(e2.banderas).toEqual({});
		expect(minasSinMarcar(e1)).toBe(7);
	});

	test('revelar una mina termina la partida para todo el equipo y muestra las minas', () => {
		let e = revelar(nuevo(), 0)!;
		const mina = e.minas![0];
		e = revelar(e, mina, 'b', 5000)!;
		expect(e.fase).toBe('fin');
		expect(e.resultado).toBe('perdio');
		expect(e.estallo).toEqual({ i: mina, quien: 'b' });
		expect(e.casillas.filter((v) => v === MINA)).toHaveLength(8);
		expect(buscaminas.terminada(e)).toBe(true);
		expect(revelar(e, 1)).toBeNull();
	});

	test('abrir todo lo que no es mina gana en equipo', () => {
		let e = revelar(nuevo(), 0)!;
		const minas = new Set(e.minas!);
		for (let i = 0; i < 64 && e.fase === 'juego'; i++)
			if (!minas.has(i) && e.casillas[i] === TAPADA) e = revelar(e, i, i % 2 ? 'a' : 'b', 9000)!;
		expect(e.resultado).toBe('gano');
		expect(e.final).toBe(9000);
	});

	test('acciones repetidas, ajenas o fuera del tablero no valen', () => {
		const e = revelar(nuevo(), 0)!;
		expect(revelar(e, 0)).toBeNull();
		expect(buscaminas.aplicar(e, 'zz', { t: 'revelar', i: 5 }, 1)).toBeNull();
		expect(buscaminas.leerAccion({ t: 'revelar', i: 999 })).toBeNull();
		expect(buscaminas.leerAccion({ t: 'bandera', i: 3 })).toEqual({ t: 'bandera', i: 3 });
		expect(buscaminas.leerAccion({ t: 'abrir', i: 3 })).toBeNull();
		const chico = buscaminas.crear(configurarBuscaminas({ lado: 5, minas: 3 }), [A], 1, 0);
		expect(revelar(chico, 30)).toBeNull();
	});

	test('la vista nunca lleva las minas', () => {
		const e = revelar(nuevo(), 0)!;
		expect(e.minas).not.toBeNull();
		const v = buscaminas.vista(e, 'b', 0);
		expect(v.minas).toBeNull();
		expect(JSON.stringify(v)).not.toContain('"minas":[');
	});
});

describe('con la mesa', () => {
	test('dos jugadores, mismas casillas para ambos, y se reinicia sin otra invitación', () => {
		const mesa = new Mesa(buscaminas, config, 'rev', A, 3);
		mesa.unir(B);
		mesa.marcarListo('b', true);
		mesa.iniciar('a', 0);
		mesa.accion('b', mesa.numeroRonda, 1, { t: 'bandera', i: 63 }, 100);
		mesa.accion('a', mesa.numeroRonda, 1, { t: 'revelar', i: 0 }, 200);
		// Dos acciones a la vez sobre la misma casilla: la segunda ya no cambia nada.
		mesa.accion('b', mesa.numeroRonda, 2, { t: 'revelar', i: 0 }, 200);
		const va = mesa.vista('a', 300).estado as EstadoBuscaminas;
		const vb = mesa.vista('b', 300).estado as EstadoBuscaminas;
		expect(va.casillas).toEqual(vb.casillas);
		expect(va.banderas).toEqual({ 63: 'b' });
		expect(va.minas).toBeNull();
		const minas = mesa.estadoActual!.minas!;
		mesa.accion('a', mesa.numeroRonda, 2, { t: 'revelar', i: minas[0] }, 400);
		expect(mesa.vista('b', 500).terminada).toBe(true);
		mesa.revancha('a', 600);
		const otra = mesa.estadoActual!;
		expect(otra.fase).toBe('juego');
		expect(otra.minas).toBeNull();
		expect(otra.casillas.every((v) => v === TAPADA)).toBe(true);
	});
});

describe('arena', () => {
	test('el tablero es el piso, protegido; caminar no cambia nada', () => {
		const p = arenaBuscaminas(8);
		const n = ladoArena(8);
		expect(n).toBe(22);
		expect(casillaDeBloque(8, 0, 0)).toBeNull();
		const c = esquinaDeCasilla(8, 10);
		expect(casillaDeBloque(8, c.x, c.z)).toBe(10);
		expect(casillaDeBloque(8, c.x + TAM - 1, c.z + TAM - 1)).toBe(10);
		expect(casillaDeBloque(8, c.x + TAM, c.z)).toBe(11);
		expect(p.protegidas.has(`${c.x},0,${c.z}`)).toBe(true);
		// La entrada queda fuera del tablero.
		expect(casillaDeBloque(8, Math.floor(p.inicio.x), Math.floor(p.inicio.z))).toBeNull();

		const partida = new Partida({ armada: p });
		const piso = () => {
			const v: number[] = [];
			for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) v.push(partida.terreno.leer(x, 0, z));
			return v.join();
		};
		const antes = piso();
		for (let t = 0; t < 120; t++) {
			partida.mover({ adelante: 1, derecha: 0, saltar: false });
			partida.avanzar(1 / 30);
		}
		expect(partida.jugador.pos.z).toBeLessThan(p.inicio.z - 4);
		expect(piso()).toBe(antes);
		expect(partida.probarQuitar().ok).toBe(false);
	});
});
