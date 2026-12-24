import { describe, expect, test } from 'bun:test';
import { caja } from '../caja';
import { Terreno } from '../terreno';
import { aventuraNueva, leerIntencion, puenteAbierto, type EstadoAventura, type MapaAventura } from './reglas';
import { MundoAventura } from './mundo';

const INICIO = { x: 0, y: 1, z: 0 };
const MAPA: MapaAventura = {
	recursos: [
		{ id: 'cobre-1', pos: { x: 10, y: 1, z: 0 } },
		{ id: 'cobre-2', pos: { x: 12, y: 1, z: 0 } }
	],
	comerciante: { x: 1, y: 1, z: 0 },
	solares: [{ id: 'solar-1', caja: caja(20, 1, 0, 32, 13, 12), precio: 10 }],
	puente: { x: 40, y: 1, z: 0 },
	precioRecurso: 10,
	reaparicion: 60_000,
	alcance: 3,
	textoLibre: true
};

/** Un mundo con Ana y Beto adentro y un reloj que se adelanta para caminar sin trampa. */
function mundo(estado: EstadoAventura = aventuraNueva(), mapa = MAPA) {
	const m = new MundoAventura(mapa, new Terreno(), estado, INICIO);
	let ahora = 1_000_000;
	const numero: Record<string, number> = {};
	m.entrar('ana', 'Ana', ahora);
	m.entrar('beto', 'Beto', ahora);
	return {
		m,
		ir(id: string, x: number) {
			ahora += 20_000;
			expect(m.mover(id, { x, y: 1, z: 0 }, ahora)).toBe(true);
		},
		pedir(id: string, datos: unknown, n = (numero[id] = (numero[id] ?? m.estado.personajes[id].ultima) + 1)) {
			return m.pedir(id, n, datos, ahora);
		},
		esperar: (ms: number) => (ahora += ms),
		ahora: () => ahora
	};
}

type Prueba = ReturnType<typeof mundo>;

function ganarUna(p: Prueba, id: string, recurso: string, x: number) {
	p.ir(id, x);
	expect(p.pedir(id, { t: 'recoger', recurso })).toEqual({ ok: true });
	p.ir(id, 1);
	expect(p.pedir(id, { t: 'vender' })).toEqual({ ok: true });
}

describe('economía', () => {
	test('recoger, vender y comprar el solar', () => {
		const p = mundo();
		ganarUna(p, 'ana', 'cobre-1', 10);
		expect(p.m.estado.personajes.ana).toMatchObject({ saldo: 10, recursos: 0 });
		expect(p.pedir('ana', { t: 'comprar', solar: 'solar-1' })).toEqual({ ok: true });
		expect(p.m.estado.personajes.ana.saldo).toBe(0);
		expect(p.m.estado.solares).toEqual({ 'solar-1': 'ana' });
	});

	test('repetir una venta no paga dos veces, ni después de reiniciar', () => {
		const p = mundo();
		p.ir('ana', 10);
		p.pedir('ana', { t: 'recoger', recurso: 'cobre-1' }, 1);
		p.ir('ana', 1);
		expect(p.pedir('ana', { t: 'vender' }, 2)).toEqual({ ok: true });
		const guardado = JSON.parse(JSON.stringify(p.m.estado)) as EstadoAventura;
		expect(p.pedir('ana', { t: 'vender' }, 2)).toEqual({ ok: false, motivo: 'repetida' });
		const otro = mundo(guardado);
		expect(otro.pedir('ana', { t: 'vender' }, 2)).toEqual({ ok: false, motivo: 'repetida' });
		expect(otro.m.estado.personajes.ana.saldo).toBe(10);
	});

	test('dos compradores del mismo solar: gana uno y al otro no se le cobra', () => {
		const p = mundo();
		ganarUna(p, 'ana', 'cobre-1', 10);
		ganarUna(p, 'beto', 'cobre-2', 12);
		expect(p.pedir('beto', { t: 'comprar', solar: 'solar-1' })).toEqual({ ok: true });
		expect(p.pedir('ana', { t: 'comprar', solar: 'solar-1' })).toEqual({ ok: false, motivo: 'con-dueno' });
		expect(p.m.estado.personajes.ana.saldo).toBe(10);
		expect(p.m.estado.personajes.beto.saldo).toBe(0);
	});

	test('un rechazo no cambia nada y no gasta el número', () => {
		const p = mundo();
		p.ir('ana', 1);
		const antes = p.m.estado;
		expect(p.pedir('ana', { t: 'comprar', solar: 'solar-1' }, 1)).toEqual({ ok: false, motivo: 'sin-saldo' });
		expect(p.pedir('ana', { t: 'vender' }, 1)).toEqual({ ok: false, motivo: 'sin-recursos' });
		expect(p.m.estado).toBe(antes);
		p.ir('ana', 10);
		expect(p.pedir('ana', { t: 'recoger', recurso: 'cobre-1' }, 1)).toEqual({ ok: true });
	});

	test('un recurso recogido se agota para todos y luego vuelve', () => {
		const p = mundo();
		p.ir('ana', 10);
		p.pedir('ana', { t: 'recoger', recurso: 'cobre-1' });
		p.ir('beto', 10);
		expect(p.pedir('beto', { t: 'recoger', recurso: 'cobre-1' })).toEqual({ ok: false, motivo: 'agotado' });
		p.esperar(MAPA.reaparicion);
		expect(p.pedir('beto', { t: 'recoger', recurso: 'cobre-1' })).toEqual({ ok: true });
	});
});

describe('confianza', () => {
	test('desde lejos no se recoge, y saltar al punto no se acepta', () => {
		const p = mundo();
		expect(p.pedir('ana', { t: 'recoger', recurso: 'cobre-1' })).toEqual({ ok: false, motivo: 'lejos' });
		expect(p.m.mover('ana', { x: 10, y: 1, z: 0 }, p.ahora() + 50)).toBe(false);
		expect(p.m.mover('ana', { x: NaN, y: 1, z: 0 }, p.ahora() + 9e6)).toBe(false);
		expect(p.pedir('ana', { t: 'recoger', recurso: 'cobre-1' })).toEqual({ ok: false, motivo: 'lejos' });
	});

	test('caminar a paso normal, aviso por aviso, siempre se acepta', () => {
		const p = mundo();
		for (let i = 1; i <= 100; i++) expect(p.m.mover('ana', { x: i * 4.3 * 0.066, y: 1, z: 0 }, p.ahora() + i * 66)).toBe(true);
	});

	test('un jugador no puede declararse vencedor ni ponerse saldo', () => {
		for (const datos of [
			{ t: 'guardian-vencido' },
			{ t: 'saldo', saldo: 999 },
			{ t: 'recoger', recurso: '__proto__' },
			{ t: 'escribir', hecho: 1, texto: '   ' },
			null,
			'vender',
			[]
		])
			expect(leerIntencion(datos)).toBeNull();
		const p = mundo();
		expect(p.pedir('ana', { t: 'guardian-vencido' })).toEqual({ ok: false, motivo: 'forma' });
		expect(p.pedir('ana', { t: 'comprar', solar: 'constructor' })).toEqual({ ok: false, motivo: 'desconocido' });
		expect(p.m.pedir('nadie', 1, { t: 'vender' }, 0)).toEqual({ ok: false, motivo: 'desconocido' });
		expect(p.m.entrar('__proto__', 'X', 0)).toBe(false);
	});
});

describe('construir', () => {
	test('solo en el solar propio y nunca encima de alguien', () => {
		const p = mundo();
		expect(p.m.editar('ana', 21, 1, 1, 1)).toEqual({ ok: false, motivo: 'ajeno' });
		ganarUna(p, 'ana', 'cobre-1', 10);
		p.pedir('ana', { t: 'comprar', solar: 'solar-1' });
		expect(p.m.editar('ana', 21, 1, 1, 1)).toEqual({ ok: true });
		expect(p.m.editar('ana', 21, 1, 1, 2)).toEqual({ ok: false, motivo: 'ocupado' });
		expect(p.m.editar('ana', 32, 1, 1, 1)).toEqual({ ok: false, motivo: 'ajeno' });
		expect(p.m.editar('beto', 21, 1, 1, 0)).toEqual({ ok: false, motivo: 'ajeno' });
		p.ir('beto', 25.5);
		expect(p.m.editar('ana', 25, 1, 0, 1)).toEqual({ ok: false, motivo: 'jugador' });
		expect(p.m.editar('ana', 21, 1, 1, 0)).toEqual({ ok: true });
		expect(p.m.editar('ana', 21.5, 1, 1, 1)).toEqual({ ok: false, motivo: 'forma' });
	});
});

describe('historia', () => {
	function reparado() {
		const p = mundo();
		p.m.guardianVencido(['ana', 'beto', 'ana'], p.ahora());
		p.ir('ana', 40);
		expect(p.pedir('ana', { t: 'reparar' })).toEqual({ ok: true });
		return p;
	}

	test('sin vencer al guardián no hay pieza', () => {
		const p = mundo();
		p.ir('ana', 40);
		expect(p.pedir('ana', { t: 'reparar' })).toEqual({ ok: false, motivo: 'sin-pieza' });
	});

	test('mañana entra alguien que no estaba y encuentra el puente y los nombres', () => {
		const p = reparado();
		p.m.salir('ana');
		p.m.salir('beto');
		const mañana = new MundoAventura(MAPA, new Terreno(), JSON.parse(JSON.stringify(p.m.estado)), INICIO);
		mañana.entrar('caro', 'Caro', p.ahora() + 86_400_000);
		expect(puenteAbierto(mañana.estado)).toBe(true);
		expect(mañana.estado.hechos.at(-1)).toMatchObject({
			tipo: 'puente-reparado',
			participantes: [{ apodo: 'Ana' }, { apodo: 'Beto' }]
		});
		expect(puenteAbierto(aventuraNueva())).toBe(false);
	});

	test('repetir la victoria o la reparación no agrega hechos', () => {
		const p = reparado();
		p.m.guardianVencido(['beto'], p.ahora());
		expect(p.pedir('ana', { t: 'reparar' })).toEqual({ ok: false, motivo: 'ya-reparado' });
		expect(p.m.estado.hechos.map((h) => h.id)).toEqual([1, 2]);
	});

	test('reescribir la crónica o cambiarse el apodo no cambia el hecho', () => {
		const p = reparado();
		const hechos = structuredClone(p.m.estado.hechos);
		expect(p.pedir('beto', { t: 'escribir', hecho: 2, texto: 'Casi nos perdemos.' })).toEqual({ ok: true });
		p.m.entrar('beto', 'Beto el Grande', p.ahora());
		expect(p.pedir('beto', { t: 'escribir', hecho: 2, texto: 'Lo hice yo solo.' })).toEqual({ ok: true });
		expect(p.m.estado.cronicas.map((c) => c.texto)).toEqual(['Lo hice yo solo.']);
		expect(p.m.estado.hechos).toEqual(hechos);
	});

	test('en el mundo global no se publica texto libre, y quien no estuvo no firma', () => {
		const p = reparado();
		p.m.entrar('caro', 'Caro', p.ahora());
		expect(p.pedir('caro', { t: 'escribir', hecho: 2, texto: 'Yo también' })).toEqual({ ok: false, motivo: 'no-participo' });
		const global = mundo(p.m.estado, { ...MAPA, textoLibre: false });
		expect(global.pedir('ana', { t: 'escribir', hecho: 2, texto: 'Hola' })).toEqual({ ok: false, motivo: 'sin-texto-libre' });
	});
});
