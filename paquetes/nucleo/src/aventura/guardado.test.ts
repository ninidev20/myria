import { describe, expect, test } from 'bun:test';
import { leerAventura, type AventuraGuardada } from './guardado';
import { aventuraNueva, entrarAventura, ponerAlDia, VERSION_AVENTURA, type EstadoAventura } from './reglas';
import { MAPA_AVENTURA } from './mapa';

/** Una aventura con de todo: saldo, solar, recursos agotados, puente reparado y una crónica. */
function llena(): AventuraGuardada {
	const equipo = [
		{ id: 'ana', apodo: 'Ana' },
		{ id: 'beto', apodo: 'Beto' }
	];
	return {
		personaje: 'ana',
		estado: {
			v: VERSION_AVENTURA,
			personajes: {
				ana: { apodo: 'Ana', saldo: 15, recursos: 3, ultima: 41 },
				beto: { apodo: 'Beto', saldo: 0, recursos: 0, ultima: 7 }
			},
			agotados: { 'cristal-1': 1_900_000_000_000 },
			solares: { 'solar-1': 'ana' },
			pieza: 'puesta',
			hechos: [
				{ id: 1, tipo: 'guardian-vencido', cuando: 1_800_000_000_000, participantes: equipo },
				{ id: 2, tipo: 'puente-reparado', cuando: 1_800_000_100_000, participantes: equipo }
			],
			cronicas: [{ hecho: 2, autor: equipo[0], texto: 'Casi me caigo.\nPero no.', cuando: 1_800_000_200_000 }]
		}
	};
}

/** La misma, con un cambio hecho a mano. */
function rota(cambiar: (a: any) => void): unknown {
	const a = structuredClone(llena());
	cambiar(a);
	return a;
}

describe('leer una aventura guardada', () => {
	test('lo que se guarda vuelve igual, entero', () => {
		const vuelta = leerAventura(JSON.parse(JSON.stringify(llena())));
		expect(vuelta).toEqual({ ok: true, aventura: llena() });
		const nueva = { estado: entrarAventura(aventuraNueva(), 'ana', 'Ana'), personaje: 'ana' };
		expect(leerAventura(nueva)).toEqual({ ok: true, aventura: nueva });
	});

	test('una versión más nueva se distingue de un archivo dañado', () => {
		expect(leerAventura(rota((a) => (a.estado.v = VERSION_AVENTURA + 1)))).toEqual({ ok: false, motivo: 'nueva' });
	});

	test.each([
		['vacío', () => undefined],
		['sin personaje', () => rota((a) => delete a.personaje)],
		['saldo negativo', () => rota((a) => (a.estado.personajes.ana.saldo = -5))],
		['saldo con decimales', () => rota((a) => (a.estado.personajes.ana.saldo = 1.5))],
		['saldo infinito', () => rota((a) => (a.estado.personajes.ana.saldo = Infinity))],
		['solar de nadie', () => rota((a) => (a.estado.solares['solar-1'] = 'caro'))],
		['pieza inventada', () => rota((a) => (a.estado.pieza = 'dos'))],
		['puente abierto sin que nadie lo reparara', () => rota((a) => (a.estado.hechos = []))],
		['puente roto con placa', () => rota((a) => (a.estado.pieza = 'guardian'))],
		['hecho repetido', () => rota((a) => (a.estado.hechos[1].id = 1))],
		['crónica de un hecho que no existe', () => rota((a) => (a.estado.cronicas[0].hecho = 9))],
		['crónica larguísima', () => rota((a) => (a.estado.cronicas[0].texto = 'x'.repeat(601)))],
		['personajes como lista', () => rota((a) => (a.estado.personajes = []))],
		['una clave rara', () => rota((a) => (a.estado.agotados = { constructor: 5 }))]
	])('rechaza: %s', (_nombre, crear) => {
		expect(leerAventura(crear())).toEqual({ ok: false, motivo: 'danada' });
	});
});

test('al abrir, un recurso no queda agotado por años si el reloj cambió', () => {
	const ahora = 1_000_000;
	const e: EstadoAventura = { ...aventuraNueva(), agotados: { a: ahora - 1, b: ahora + 500, c: ahora + 9e12 } };
	expect(ponerAlDia(e, MAPA_AVENTURA, ahora).agotados).toEqual({ b: ahora + 500, c: ahora + MAPA_AVENTURA.reaparicion });
});
