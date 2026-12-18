import { describe, expect, test } from 'bun:test';
import { buscaminas, configurarBuscaminas, maxMinas, NIVELES_BUSCAMINAS, TAPADA } from './buscaminas';
import {
	tapadasAlrededor,
	TABLERO_TUTORIAL as T,
	tutorialBuscaminas as tut,
	type AccionTutorial,
	type EstadoBuscaminasTutorial
} from './tutorial-buscaminas';

const A = { id: 'a', apodo: 'Ana', color: 0 };
const nuevo = () => tut.crear(tut.configurar({}), [A], 0, 0);
const hacer = (e: EstadoBuscaminasTutorial, a: AccionTutorial) => tut.aplicar(e, 'a', a, 1000)!;

describe('niveles del Buscaminas', () => {
	test('los tres niveles aprobados pasan tal cual por configurar', () => {
		for (const n of NIVELES_BUSCAMINAS) {
			expect(n.minas).toBeLessThanOrEqual(maxMinas(n.lado));
			const c = configurarBuscaminas({ lado: n.lado, minas: n.minas });
			expect([c.lado, c.minas]).toEqual([n.lado, n.minas]);
		}
		expect(NIVELES_BUSCAMINAS.map((n) => `${n.lado}×${n.lado}/${n.minas}`)).toEqual(['5×5/3', '8×8/8', '12×12/26']);
	});

	test('el primer clic sigue siendo seguro en Difícil', () => {
		const c = configurarBuscaminas({ lado: 12, minas: 26 });
		for (const semilla of [1, 2, 3, 4, 5]) {
			const e = buscaminas.crear(c, [A], semilla, 0);
			const r = buscaminas.aplicar(e, 'a', { t: 'revelar', i: 77 }, 1)!;
			expect(r.resultado).not.toBe('perdio');
			expect(r.minas!.length).toBe(26);
		}
	});
});

describe('tutorial del Buscaminas', () => {
	test('el camino completo: revelar, leer, marcar y abrir la segura', () => {
		let e = nuevo();
		expect(e.tutorial).toMatchObject({ paso: 'revelar', objetivo: T.primera });
		e = hacer(e, { t: 'revelar', i: T.primera });
		expect(e.casillas[T.primera]).not.toBe(TAPADA);
		expect(e.tutorial).toMatchObject({ paso: 'leer', objetivo: T.lectura });
		// El número que se lee es 1 y toca una sola tapada, en diagonal.
		expect(e.casillas[T.lectura]).toBe(1);
		expect(tapadasAlrededor(e, T.lectura)).toBe(1);
		expect(e.casillas[T.mina]).toBe(TAPADA);
		e = hacer(e, { t: 'contar', n: 1 });
		expect(e.tutorial).toMatchObject({ paso: 'marcar', objetivo: T.mina });
		e = hacer(e, { t: 'bandera', i: T.mina });
		expect(e.banderas[T.mina]).toBe('a');
		expect(e.tutorial).toMatchObject({ paso: 'segura', objetivo: T.pista });
		e = hacer(e, { t: 'revelar', i: T.segura });
		expect(e.casillas[T.segura]).toBe(1);
		expect(e.tutorial.paso).toBe('fin');
		expect(e.resultado).toBeNull();
	});

	test('un error explica y repite solo ese paso, sin estallar', () => {
		let e = hacer(nuevo(), { t: 'revelar', i: T.primera });
		e = hacer(e, { t: 'contar', n: 1 });
		const antes = e.casillas.slice();
		const mal = hacer(e, { t: 'revelar', i: T.mina });
		expect(mal.tutorial.paso).toBe('marcar');
		expect(mal.tutorial.error).toContain('Bandera');
		expect(mal.tutorial.fallos).toBe(1);
		expect(mal.casillas).toEqual(antes);
		expect(mal.fase).toBe('juego');
		const bien = hacer(mal, { t: 'bandera', i: T.mina });
		expect(bien.tutorial).toMatchObject({ paso: 'segura', error: null, fallos: 0 });
	});

	test('contar mal explica las diagonales', () => {
		const e = hacer(hacer(nuevo(), { t: 'revelar', i: T.primera }), { t: 'contar', n: 0 });
		expect(e.tutorial.paso).toBe('leer');
		expect(e.tutorial.error).toContain('diagonal');
	});

	test('revelar una casilla no deducible en el último paso no avanza', () => {
		let e = hacer(nuevo(), { t: 'revelar', i: T.primera });
		e = hacer(hacer(e, { t: 'contar', n: 1 }), { t: 'bandera', i: T.mina });
		const tapada = e.casillas.findIndex((v, i) => v === TAPADA && i !== T.mina && i !== T.segura && !T.minas.includes(i as 0));
		const r = hacer(e, { t: 'revelar', i: tapada });
		expect(r.tutorial.paso).toBe('segura');
		expect(r.casillas).toEqual(e.casillas);
	});

	test('repetir vuelve al principio y las minas nunca salen en la vista', () => {
		let e = hacer(nuevo(), { t: 'revelar', i: T.primera });
		e = hacer(e, { t: 'repetir' });
		expect(e.tutorial.paso).toBe('revelar');
		expect(e.casillas.every((v) => v === TAPADA)).toBe(true);
		expect(tut.vista(e, 'a', 0).minas).toBeNull();
		expect(tut.leerAccion({ t: 'contar', n: 9 })).toBeNull();
		expect(tut.leerAccion({ t: 'revelar', i: 25 })).toBeNull();
	});
});
