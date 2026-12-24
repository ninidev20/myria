import { describe, expect, test } from 'bun:test';
import { cercano, objetivoDe } from './guia';
import { CLARO, LUGARES, MAPA_AVENTURA as MAPA } from './mapa';
import { aventuraNueva, entrarAventura, type EstadoAventura } from './reglas';

const PLAZA = { x: -14, y: 0, z: 1 };
const con = (cambio: Partial<EstadoAventura> = {}, mio = {}): EstadoAventura => {
	const e = { ...entrarAventura(aventuraNueva(), 'ana', 'Ana'), ...cambio };
	return { ...e, personajes: { ana: { ...e.personajes.ana, ...mio } } };
};
const participantes = [{ id: 'ana', apodo: 'Ana' }];
const reparado: Partial<EstadoAventura> = { pieza: 'puesta', hechos: [{ id: 2, tipo: 'puente-reparado', cuando: 5, participantes }] };

describe('lo que hay al alcance', () => {
	test('un cristal se ofrece si está cerca y no se agotó', () => {
		const [c] = MAPA.recursos;
		expect(cercano(con(), MAPA, c.pos, 0, 10)).toEqual({ t: 'recurso', id: c.id });
		expect(cercano(con({ agotados: { [c.id]: 50 } }), MAPA, c.pos, 0, 10)).toBeNull();
		expect(cercano(con({ agotados: { [c.id]: 50 } }), MAPA, c.pos, 0, 50)).toEqual({ t: 'recurso', id: c.id });
		expect(cercano(con(), MAPA, PLAZA, 0, 10)).toBeNull();
	});

	test('junto al puente: roto se repara; entero, se lee la placa o el libro según a cuál se mira', () => {
		const pies = { x: 6.8, y: 0, z: 0 };
		expect(cercano(con(), MAPA, pies, 0, 0)).toEqual({ t: 'puente' });
		expect(cercano(con(reparado), MAPA, pies, 0, 0)).toEqual({ t: 'libro' });
		expect(cercano(con(reparado), MAPA, pies, Math.PI, 0)).toEqual({ t: 'placa' });
	});
});

describe('qué sigue', () => {
	const paso = (e: EstadoAventura) => objetivoDe(e, MAPA, 'ana', PLAZA, 100).paso;

	test('recoger, vender, comprar, guardián, puente, contar, explorar', () => {
		const solares = { 'solar-1': 'ana' };
		expect(paso(con())).toBe('recoger');
		expect(paso(con({}, { recursos: 12 }))).toBe('vender');
		expect(paso(con({}, { saldo: 60 }))).toBe('comprar');
		expect(objetivoDe(con({ solares }), MAPA, 'ana', PLAZA, 100)).toEqual({ paso: 'guardian', destino: { x: CLARO.x, y: 0, z: CLARO.z } });
		expect(paso(con({ solares, pieza: 'disponible' }))).toBe('reparar');
		expect(paso(con({ solares, ...reparado }))).toBe('contar');
		const cronicas = [{ hecho: 2, autor: participantes[0], texto: 'Fui yo', cuando: 6 }];
		expect(objetivoDe(con({ solares, ...reparado, cronicas }), MAPA, 'ana', PLAZA, 100)).toEqual({ paso: 'explorar', destino: LUGARES.mirador });
	});

	test('con el puente roto no manda a buscar cristales a la otra orilla', () => {
		const deAca = Object.fromEntries(MAPA.recursos.filter((r) => r.pos.x < 8).map((r) => [r.id, 9e9]));
		expect(paso(con({ agotados: deAca }, { recursos: 2 }))).toBe('vender');
		expect(paso(con({ agotados: deAca }))).toBe('guardian');
		expect(objetivoDe(con({ agotados: deAca, ...reparado }), MAPA, 'ana', PLAZA, 100).destino.x).toBeGreaterThan(20);
	});
});
