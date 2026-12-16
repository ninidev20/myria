import { describe, expect, test } from 'bun:test';
import { Partida } from '../partida';
import {
	arenaConstruye,
	configurarConstruye,
	construye,
	CUENTA,
	enParcela,
	frenteDeParcela,
	MAX_BLOQUES,
	parcela,
	puedeEditar,
	TEMAS,
	VISITA,
	type EstadoConstruye
} from './construye';
import { Mesa } from './mesa';

const A = { id: 'a', apodo: 'Ana', color: 0 };
const B = { id: 'b', apodo: 'Beto', color: 1 };
const C = { id: 'c', apodo: 'Cami', color: 2 };

const config = configurarConstruye({ duracion: 60 });
const enJuego = (jugadores = [A, B]) => construye.avanzar(construye.crear(config, jugadores, 7, 0), CUENTA * 1000);
const dentro = (i: number) => {
	const p = parcela(i);
	return { x: p.x0 + 2, y: 1, z: p.z0 + 3 };
};
const poner = (e: EstadoConstruye, quien: string, c: { x: number; y: number; z: number }, ahora = 4000) =>
	construye.aplicar(e, quien, { t: 'poner', ...c, m: 2 }, ahora);

describe('configuración de la variante', () => {
	test('acota la duración y limpia los textos', () => {
		expect(configurarConstruye({ duracion: 5 }).duracion).toBe(60);
		expect(configurarConstruye({ duracion: 9999 }).duracion).toBe(300);
		expect(configurarConstruye({ duracion: 'x' }).duracion).toBe(180);
		expect(configurarConstruye({ titulo: '  Puente en un minuto\n ', tema: 'Un puente' })).toEqual({
			titulo: 'Puente en un minuto',
			tema: 'Un puente',
			duracion: 180
		});
		expect(configurarConstruye(null).titulo).toBe('Construye en 3 minutos');
	});

	test('sin tema fijo, elige uno de la lista con la semilla (igual para todos)', () => {
		const e1 = construye.crear(configurarConstruye({}), [A], 42, 0);
		const e2 = construye.crear(configurarConstruye({}), [A], 42, 0);
		expect(TEMAS).toContain(e1.tema as (typeof TEMAS)[number]);
		expect(e1.tema).toBe(e2.tema);
		expect(construye.crear(configurarConstruye({ tema: 'Un faro rosa' }), [A], 42, 0).tema).toBe('Un faro rosa');
	});
});

describe('fases', () => {
	test('cuenta 3, 2, 1 → construir → visita → fin', () => {
		let e = construye.crear(config, [A, B], 1, 0);
		expect(e.fase).toBe('cuenta');
		expect(construye.avanzar(e, 2999)).toBe(e);
		e = construye.avanzar(e, 3000);
		expect(e.fase).toBe('juego');
		expect(e.hasta).toBe(3000 + 60_000);
		e = construye.avanzar(e, 63_000);
		expect(e.fase).toBe('visita');
		e = construye.avanzar(e, 63_000 + VISITA * 1000);
		expect(e.fase).toBe('fin');
		expect(construye.terminada(e)).toBe(true);
		expect(e.resultado).toEqual({ votos: { a: 0, b: 0 }, masVotadas: [] });
	});

	test('en solo es un ensayo: del reloj al final, sin votos', () => {
		const e = construye.avanzar(enJuego([A]), 63_000);
		expect(e.fase).toBe('fin');
	});
});

describe('C01: construir solo en la parcela propia y con el reloj', () => {
	test('cada quien edita su parcela', () => {
		const e = enJuego();
		const e1 = poner(e, 'a', dentro(0))!;
		expect(e1.bloques[`${dentro(0).x},1,${dentro(0).z}`]).toBe(2);
		expect(poner(e1, 'b', dentro(1))).not.toBeNull();
		const quitado = construye.aplicar(e1, 'a', { t: 'quitar', ...dentro(0) }, 5000)!;
		expect(Object.keys(quitado.bloques)).toHaveLength(0);
	});

	test('rechaza la parcela ajena, el pasillo, el piso y lo alto', () => {
		const e = enJuego();
		expect(poner(e, 'a', dentro(1))).toBeNull();
		expect(poner(e, 'a', { x: 0, y: 1, z: 0 })).toBeNull();
		expect(poner(e, 'a', { ...dentro(0), y: 0 })).toBeNull();
		expect(poner(e, 'a', { ...dentro(0), y: 9 })).toBeNull();
		expect(poner(e, 'zoe', dentro(0))).toBeNull();
		const conBloque = poner(e, 'b', dentro(1))!;
		expect(construye.aplicar(conBloque, 'a', { t: 'quitar', ...dentro(1) }, 5000)).toBeNull();
	});

	test('rechaza antes de empezar y después del reloj', () => {
		const cuenta = construye.crear(config, [A, B], 1, 0);
		expect(poner(cuenta, 'a', dentro(0), 1000)).toBeNull();
		const e = enJuego();
		expect(poner(e, 'a', dentro(0), 63_000)).toBeNull();
		const visita = construye.avanzar(e, 63_000);
		expect(poner(visita, 'a', dentro(0), 64_000)).toBeNull();
	});

	test('no repite ni pasa del límite de bloques', () => {
		let e = enJuego();
		e = poner(e, 'a', dentro(0))!;
		expect(poner(e, 'a', dentro(0))).toBeNull();
		const p = parcela(0);
		let n = 1;
		outer: for (let y = 1; y <= 8; y++)
			for (let x = p.x0; x < p.x0 + 7; x++)
				for (let z = p.z0; z < p.z0 + 7; z++) {
					const sig = poner(e, 'a', { x, y, z });
					if (sig) {
						e = sig;
						if (++n >= MAX_BLOQUES) break outer;
					}
				}
		expect(Object.keys(e.bloques)).toHaveLength(MAX_BLOQUES);
		expect(poner(e, 'a', { x: p.x0, y: 8, z: p.z0 + 6 })).toBeNull();
	});

	test('las acciones que llegan por la red se validan', () => {
		expect(construye.leerAccion({ t: 'poner', x: 1, y: 1, z: 1, m: 3 })).toEqual({ t: 'poner', x: 1, y: 1, z: 1, m: 3 });
		expect(construye.leerAccion({ t: 'poner', x: 1, y: 1, z: 1, m: 99 })).toBeNull();
		expect(construye.leerAccion({ t: 'poner', x: 1.5, y: 1, z: 1, m: 3 })).toBeNull();
		expect(construye.leerAccion({ t: 'quitar', x: '1', y: 1, z: 1 })).toBeNull();
		expect(construye.leerAccion({ t: 'votar', por: 'a' })).toEqual({ t: 'votar', por: 'a' });
		expect(construye.leerAccion('hola')).toBeNull();
	});
});

describe('votos', () => {
	const visita = (jugadores = [A, B]) => construye.avanzar(enJuego(jugadores), 63_000);

	test('con dos, cada quien vota la otra obra y puede quedar empate', () => {
		let e = visita();
		expect(construye.aplicar(e, 'a', { t: 'votar', por: 'a' }, 64_000)).toBeNull();
		e = construye.aplicar(e, 'a', { t: 'votar', por: 'b' }, 64_000)!;
		expect(construye.aplicar(e, 'a', { t: 'votar', por: 'b' }, 64_000)).toBeNull();
		e = construye.aplicar(e, 'b', { t: 'votar', por: 'a' }, 64_000)!;
		expect(e.fase).toBe('fin');
		expect(e.resultado).toEqual({ votos: { a: 1, b: 1 }, masVotadas: ['a', 'b'] });
	});

	test('con tres, un voto cada uno y sin votarse', () => {
		let e = visita([A, B, C]);
		e = construye.aplicar(e, 'a', { t: 'votar', por: 'c' }, 64_000)!;
		e = construye.aplicar(e, 'b', { t: 'votar', por: 'c' }, 64_000)!;
		expect(e.fase).toBe('visita');
		e = construye.aplicar(e, 'c', { t: 'votar', por: 'a' }, 64_000)!;
		expect(e.resultado?.masVotadas).toEqual(['c']);
	});

	test('no se vota fuera de la visita ni en solo', () => {
		expect(construye.aplicar(enJuego(), 'a', { t: 'votar', por: 'b' }, 5000)).toBeNull();
		const solo = construye.avanzar(enJuego([A]), 63_000);
		expect(construye.aplicar(solo, 'a', { t: 'votar', por: 'a' }, 64_000)).toBeNull();
	});
});

describe('con la mesa', () => {
	test('revancha limpia solo la ronda', () => {
		const mesa = new Mesa(construye, config, 'rev', A, 3);
		mesa.unir(B);
		mesa.marcarListo('b', true);
		mesa.iniciar('a', 0);
		mesa.avanzar(CUENTA * 1000);
		mesa.accion('a', mesa.numeroRonda, 1, { t: 'poner', ...dentro(0), m: 4 }, 4000);
		expect(Object.keys(mesa.estadoActual!.bloques)).toHaveLength(1);
		// Una acción repetida (mismo número) o de otra ronda no cuenta.
		mesa.accion('a', mesa.numeroRonda, 1, { t: 'poner', ...dentro(0), y: 2, m: 4 }, 4000);
		expect(Object.keys(mesa.estadoActual!.bloques)).toHaveLength(1);
		mesa.avanzar(63_000);
		mesa.avanzar(63_000 + VISITA * 1000);
		expect(mesa.vista('a', 0).terminada).toBe(true);
		mesa.revancha('a', 200_000);
		expect(mesa.estadoActual!.fase).toBe('cuenta');
		expect(mesa.estadoActual!.bloques).toEqual({});
		expect(mesa.config).toEqual(config);
	});
});

describe('arena', () => {
	test('cuatro parcelas separadas, con piso protegido, y la partida respeta el permiso', () => {
		const plantilla = arenaConstruye();
		for (let i = 0; i < 4; i++)
			for (let j = 0; j < 4; j++) if (i !== j) expect(enParcela(j, dentro(i).x, 1, dentro(i).z)).toBe(false);
		const f = frenteDeParcela(0);
		expect([0, 1, 2, 3].some((i) => enParcela(i, Math.floor(f.x), 1, Math.floor(f.z)))).toBe(false);
		expect(plantilla.terreno.esSolido(Math.floor(f.x), 0, Math.floor(f.z))).toBe(true);
		const e = enJuego();
		const p = new Partida({ armada: plantilla, permiso: (x, y, z) => puedeEditar(e, 'a', x, y, z, 4000) });
		expect(p.motivoParaPoner(dentro(0).x, 1, dentro(0).z)).toBeNull();
		expect(p.motivoParaPoner(dentro(1).x, 1, dentro(1).z)).toBe('bloqueado');
		expect(plantilla.protegidas.has(`${dentro(0).x},0,${dentro(0).z}`)).toBe(true);
	});
});
