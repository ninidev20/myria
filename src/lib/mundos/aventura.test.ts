/// <reference types="bun" />
// T3 del mundo principal: la aventura se guarda junto a sus bloques y viaja en el archivo .myria
// sin perder nada; lo guardado antes de que existiera abre igual.
import { describe, expect, test } from 'bun:test';
import { aventuraV1, CLAVE_AVENTURA, guardianVencido, huella, MAPA_AVENTURA, MundoAventura, Partida } from '@myria/nucleo';
import { almacenEnMemoria } from './almacen';
import { idDeJugador } from './jugador';
import { aArchivo, conAventura, crearAventura, crearMundo, desdeArchivo, ErrorDeArchivo, esAventura, plantillaDe } from './mundo';

const AHORA = Date.UTC(2026, 11, 24, 15, 0, 0);
const ana = { id: 'ana', apodo: 'Ana' };
const opciones = { ahora: AHORA, id: 'm1' };

/** Un mundo ya jugado: solar comprado, una torre, el puente reparado y una crónica. */
function jugado() {
	const mundo = crearAventura('Mi pueblo', ana, opciones);
	const partida = new Partida({ armada: aventuraV1() });
	const inicial = { ...mundo.aventura!.estado, personajes: { ana: { apodo: 'Ana', saldo: 75, recursos: 2, ultima: 9 } } };
	const m = new MundoAventura(MAPA_AVENTURA, partida.terreno, inicial, partida.plantilla.inicio);
	let t = AHORA;
	const ir = (x: number, z: number) => expect(m.mover('ana', { x, y: 0, z }, (t += 60_000))).toBe(true);
	m.entrar('ana', 'Ana', t);
	ir(-11, -4);
	expect(m.pedir('ana', 10, { t: 'comprar', solar: 'solar-1' }, t)).toEqual({ ok: true });
	for (let y = 0; y < 4; y++) expect(m.editar('ana', -22, y, 11, 6)).toEqual({ ok: true });
	m.guardianVencido(['ana'], t);
	ir(8, 0);
	expect(m.pedir('ana', 11, { t: 'reparar' }, t)).toEqual({ ok: true });
	expect(m.pedir('ana', 12, { t: 'escribir', hecho: 2, texto: 'Lo reparé un jueves.' }, t)).toEqual({ ok: true });
	return { mundo: conAventura(mundo, { estado: m.estado, personaje: 'ana' }), bloques: partida.guardar() };
}

describe('guardar la aventura', () => {
	test('un mundo de aventura nuevo ya tiene a su habitante, sin nada en la bolsa', () => {
		const m = crearAventura('  Mi   pueblo ', ana, opciones);
		expect(m).toMatchObject({ nombre: 'Mi pueblo', plantilla: CLAVE_AVENTURA, aventura: { personaje: 'ana' } });
		expect(m.aventura!.estado.personajes).toEqual({ ana: { apodo: 'Ana', saldo: 0, recursos: 0, ultima: 0 } });
		expect(esAventura(m)).toBe(true);
	});

	test('bloques y aventura se guardan de una sola vez, y borrar se lleva los dos', async () => {
		const almacen = almacenEnMemoria();
		const { mundo, bloques } = jugado();
		await almacen.guardarBloques(mundo, bloques, AHORA + 5);
		const [guardado] = await almacen.listar();
		expect(guardado.aventura).toEqual(mundo.aventura!);
		expect(huella((await almacen.leerBloques('m1'))!)).toBe(huella(bloques));
		await almacen.borrar('m1');
		expect(await almacen.listar()).toEqual([]);
		expect(await almacen.leerBloques('m1')).toBeUndefined();
	});

	test('exportar e importar conserva todo: saldo, solar, obra, puente, placa y crónica', () => {
		const { mundo, bloques } = jugado();
		const abierto = desdeArchivo(aArchivo(mundo, bloques), { ahora: AHORA + 9, id: 'm2' });
		expect(abierto.mundo.id).toBe('m2');
		expect(abierto.mundo.aventura).toEqual(mundo.aventura!);
		expect(huella(abierto.bloques!)).toBe(huella(bloques));
		// Se sigue jugando donde iba: el solar sigue siendo suyo y repetir la compra no cobra.
		const p = new Partida({ plantilla: plantillaDe(abierto.mundo), bloques: abierto.bloques });
		expect(p.terreno.leer(-22, 3, 11)).toBe(6);
		const m = new MundoAventura(MAPA_AVENTURA, p.terreno, abierto.mundo.aventura!.estado, { x: -11, y: 0, z: -4 });
		m.entrar('ana', 'Ana', AHORA);
		expect(m.pedir('ana', 10, { t: 'comprar', solar: 'solar-1' }, AHORA)).toEqual({ ok: false, motivo: 'repetida' });
		expect(m.pedir('ana', 13, { t: 'comprar', solar: 'solar-1' }, AHORA)).toEqual({ ok: false, motivo: 'con-dueno' });
		expect(m.estado.personajes.ana.saldo).toBe(15);
		expect(m.editar('ana', -21, 0, 11, 1)).toEqual({ ok: true });
	});

	test('una aventura dañada o más nueva se rechaza diciendo por qué, en vez de abrirse sin lo ganado', () => {
		const datos = JSON.parse(aArchivo(jugado().mundo));
		const con = (cambio: (d: typeof datos) => void) => {
			const d = structuredClone(datos);
			cambio(d);
			return () => desdeArchivo(JSON.stringify(d), { ahora: AHORA, id: 'x' });
		};
		expect(con((d) => (d.aventura.estado.personajes.ana.saldo = 'mucho'))).toThrow(/aventura de ese mundo está dañada/);
		expect(con((d) => delete d.aventura)).toThrow(ErrorDeArchivo);
		expect(con((d) => (d.aventura.estado.v = 2))).toThrow(/más nueva/);
	});

	test('vencer al guardián dos veces no regala otra pieza tras guardar', () => {
		const { mundo } = jugado();
		const estado = mundo.aventura!.estado;
		expect(guardianVencido(estado, ['ana'], AHORA + 99)).toBe(estado);
	});
});

describe('lo de antes abre igual', () => {
	test('archivos de la versión 0 y 1, con y sin plantilla, no ganan una aventura', () => {
		const v0 = JSON.stringify({ formato: 'myria.mundo', version: 0, nombre: 'Viejo', creado: AHORA });
		const v1 = JSON.stringify({ formato: 'myria.mundo', version: 1, nombre: 'Medio', creado: AHORA });
		for (const texto of [v0, v1]) {
			const { mundo, bloques } = desdeArchivo(texto, { ahora: AHORA, id: 'x' });
			expect(plantillaDe(mundo)).toBe('isla-umbral');
			expect(mundo.aventura).toBeUndefined();
			expect(bloques).toBeUndefined();
			expect('aventura' in JSON.parse(aArchivo(mundo))).toBe(false);
		}
		const kit = crearMundo('Kit', opciones);
		expect(desdeArchivo(aArchivo(kit), { ahora: AHORA, id: 'y' }).mundo).toEqual({ ...kit, id: 'y', origen: { nombre: 'Kit' } });
	});
});

test('el identificador del jugador es el mismo la próxima vez, y uno dañado se cambia', () => {
	const datos = new Map<string, string>();
	const almacen = { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) };
	let n = 0;
	const nuevo = () => `id-${++n}`;
	expect(idDeJugador(almacen, nuevo)).toBe('id-1');
	expect(idDeJugador(almacen, nuevo)).toBe('id-1');
	datos.set('myria.jugador', '__proto__');
	expect(idDeJugador(almacen, nuevo)).toBe('id-2');
	expect(idDeJugador(undefined, nuevo)).toBe('id-3');
});
