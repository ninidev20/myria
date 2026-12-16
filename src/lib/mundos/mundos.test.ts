/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
	crearMundo,
	renombrarMundo,
	aArchivo,
	desdeArchivo,
	nombreDeArchivo,
	ErrorDeArchivo,
	plantillaDe
} from './mundo';
import { almacenEnMemoria } from './almacen';
import { huella, Partida } from '@myria/nucleo';
import { cuandoSeEdito } from './fechas';

const AHORA = Date.UTC(2026, 11, 14, 15, 0, 0);

describe('crear y renombrar', () => {
	test('crea un mundo con nombre limpio y fechas', () => {
		const m = crearMundo('  Islas del Alba  ', { ahora: AHORA, id: 'a1' });
		expect(m).toEqual({ id: 'a1', nombre: 'Islas del Alba', creado: AHORA, editado: AHORA, plantilla: 'isla-umbral-kit' });
	});

	test('un nombre vacío no vale', () => {
		expect(() => crearMundo('   ', { ahora: AHORA, id: 'a1' })).toThrow();
	});

	test('un nombre largo se corta a 60 caracteres', () => {
		const m = crearMundo('x'.repeat(80), { ahora: AHORA, id: 'a1' });
		expect(m.nombre.length).toBe(60);
	});

	test('renombrar cambia el nombre y la fecha de edición', () => {
		const m = crearMundo('Viejo', { ahora: AHORA, id: 'a1' });
		const r = renombrarMundo(m, ' Nuevo ', AHORA + 1000);
		expect(r.nombre).toBe('Nuevo');
		expect(r.editado).toBe(AHORA + 1000);
		expect(r.creado).toBe(AHORA);
	});
});

describe('archivo del mundo', () => {
	test('exportar e importar da una copia propia con el crédito del original', () => {
		const original = crearMundo('Taller de Arcilla', { ahora: AHORA, id: 'a1' });
		const texto = aArchivo(original);
		const { mundo: copia } = desdeArchivo(texto, { ahora: AHORA + 5000, id: 'b2' });
		expect(copia.id).toBe('b2');
		expect(copia.nombre).toBe('Taller de Arcilla');
		expect(copia.creado).toBe(AHORA + 5000);
		expect(copia.origen).toEqual({ nombre: 'Taller de Arcilla' });
	});

	test('la copia de una copia conserva el crédito del primer mundo', () => {
		const a = crearMundo('Original', { ahora: AHORA, id: 'a1' });
		const { mundo: b } = desdeArchivo(aArchivo(a), { ahora: AHORA, id: 'b2' });
		const { mundo: c } = desdeArchivo(aArchivo(renombrarMundo(b, 'Mi versión', AHORA)), { ahora: AHORA, id: 'c3' });
		expect(c.nombre).toBe('Mi versión');
		expect(c.origen).toEqual({ nombre: 'Original' });
	});

	test('el archivo dice qué es y qué versión de formato usa', () => {
		const datos = JSON.parse(aArchivo(crearMundo('A', { ahora: AHORA, id: 'a1' })));
		expect(datos.formato).toBe('myria.mundo');
		expect(datos.version).toBe(1);
		expect(datos.plantilla).toBe('isla-umbral-kit');
		expect(datos.id).toBeUndefined();
	});

	test('un mundo guardado sin plantilla sigue siendo de la primera isla', () => {
		const viejo = { id: 'v', nombre: 'Viejo', creado: AHORA, editado: AHORA };
		expect(plantillaDe(viejo)).toBe('isla-umbral');
		expect(JSON.parse(aArchivo(viejo)).plantilla).toBe('isla-umbral');
		expect(plantillaDe(crearMundo('Nuevo', { ahora: AHORA, id: 'n' }))).toBe('isla-umbral-kit');
		const { mundo } = desdeArchivo(aArchivo(viejo), { ahora: AHORA, id: 'c' });
		expect(mundo.plantilla).toBe('isla-umbral');
		const sinCampo = JSON.stringify({ formato: 'myria.mundo', version: 1, nombre: 'X', creado: AHORA });
		expect(desdeArchivo(sinCampo, { ahora: AHORA, id: 'd' }).mundo.plantilla).toBe('isla-umbral');
		const rara = JSON.stringify({ formato: 'myria.mundo', version: 1, nombre: 'X', creado: AHORA, plantilla: 'otra' });
		expect(() => desdeArchivo(rara, { ahora: AHORA, id: 'e' })).toThrow();
	});

	test('los bloques viajan en el archivo y vuelven iguales (mismo hash)', () => {
		const p = new Partida();
		p.terreno.poner(20, 9, 4, 6);
		const bloques = p.guardar();
		const texto = aArchivo(crearMundo('Con torre', { ahora: AHORA, id: 'a1' }), bloques);
		const abierto = desdeArchivo(texto, { ahora: AHORA, id: 'b2' });
		expect(huella(abierto.bloques!)).toBe(huella(bloques));
		expect(new Partida({ bloques: abierto.bloques }).terreno.leer(20, 9, 4)).toBe(6);
	});

	test('un archivo de la versión 0 se abre sin bloques (la isla recién hecha)', () => {
		const texto = JSON.stringify({ formato: 'myria.mundo', version: 0, nombre: 'Viejo', creado: AHORA });
		const abierto = desdeArchivo(texto, { ahora: AHORA, id: 'x' });
		expect(abierto.mundo.nombre).toBe('Viejo');
		expect(abierto.bloques).toBeUndefined();
	});

	test('rechaza bloques dañados', () => {
		const texto = JSON.stringify({ formato: 'myria.mundo', version: 1, nombre: 'Roto', bloques: 'TVlUAQ==' });
		expect(() => desdeArchivo(texto, { ahora: AHORA, id: 'x' })).toThrow(/dañados/);
	});

	test('rechaza un archivo que no es de Myria', () => {
		expect(() => desdeArchivo('{"hola":1}', { ahora: AHORA, id: 'x' })).toThrow(ErrorDeArchivo);
		expect(() => desdeArchivo('no es json', { ahora: AHORA, id: 'x' })).toThrow(ErrorDeArchivo);
	});

	test('rechaza una versión de formato más nueva', () => {
		const texto = JSON.stringify({ formato: 'myria.mundo', version: 99, nombre: 'Futuro' });
		expect(() => desdeArchivo(texto, { ahora: AHORA, id: 'x' })).toThrow(/más nueva/);
	});

	test('el nombre de archivo es seguro y termina en .myria', () => {
		expect(nombreDeArchivo('Islas del Alba / 2')).toBe('islas-del-alba-2.myria');
		expect(nombreDeArchivo('¿¿??')).toBe('mundo.myria');
	});
});

describe('almacén', () => {
	test('guarda, lista del más reciente al más viejo y borra', async () => {
		const almacen = almacenEnMemoria();
		await almacen.guardar(crearMundo('Viejo', { ahora: AHORA, id: 'a' }));
		await almacen.guardar(crearMundo('Nuevo', { ahora: AHORA + 10, id: 'b' }));
		expect((await almacen.listar()).map((m) => m.id)).toEqual(['b', 'a']);
		await almacen.borrar('b');
		expect((await almacen.listar()).map((m) => m.id)).toEqual(['a']);
	});

	test('guardar el mismo id reemplaza el mundo', async () => {
		const almacen = almacenEnMemoria();
		const m = crearMundo('Uno', { ahora: AHORA, id: 'a' });
		await almacen.guardar(m);
		await almacen.guardar(renombrarMundo(m, 'Dos', AHORA + 1));
		const lista = await almacen.listar();
		expect(lista).toHaveLength(1);
		expect(lista[0].nombre).toBe('Dos');
	});

	test('guarda los bloques de un mundo aparte y los borra con él', async () => {
		const almacen = almacenEnMemoria();
		const m = crearMundo('Isla', { ahora: AHORA, id: 'a' });
		await almacen.guardar(m);
		expect(await almacen.leerBloques('a')).toBeUndefined();
		await almacen.guardarBloques(m, new Uint8Array([1, 2, 3]), AHORA + 50);
		expect(await almacen.leerBloques('a')).toEqual(new Uint8Array([1, 2, 3]));
		expect((await almacen.listar())[0].editado).toBe(AHORA + 50);
		await almacen.borrar('a');
		expect(await almacen.leerBloques('a')).toBeUndefined();
	});
});

describe('cuándo se editó', () => {
	const hora = 3_600_000;
	test('hoy, ayer, hace días y fecha', () => {
		// AHORA es 10:00 en Panamá (UTC−5).
		expect(cuandoSeEdito(AHORA - hora, AHORA, 'America/Panama')).toBe('Editado hoy');
		expect(cuandoSeEdito(AHORA - 20 * hora, AHORA, 'America/Panama')).toBe('Editado ayer');
		expect(cuandoSeEdito(AHORA - 3 * 24 * hora, AHORA, 'America/Panama')).toBe('Editado hace 3 días');
		expect(cuandoSeEdito(Date.UTC(2026, 0, 5, 17), AHORA, 'America/Panama')).toBe('Editado el 5 de enero de 2026');
	});
});
