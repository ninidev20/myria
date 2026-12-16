/// <reference types="bun" />
// Mudanza de myria.ninidev20.dev a ninidev20.dev/myria. Son dos orígenes distintos, así que cada
// uno tiene su propio IndexedDB: un mundo pasa de uno a otro solo exportándolo (.myria) en el
// subdominio e importándolo en ninidev20.dev/myria. Aquí cada almacén hace de un origen.
import { describe, expect, test } from 'bun:test';
import { huella, MANZANAS, Partida, PLANTILLA_NUEVA, usarUmbral, UMBRAL_INICIAL } from '@myria/nucleo';
import { almacenEnMemoria } from './almacen';
import { aArchivo, conProgreso, crearMundo, desdeArchivo, plantillaDe } from './mundo';

const AHORA = Date.UTC(2026, 11, 16, 23, 0, 0);

describe('mudanza de un mundo del subdominio a ninidev20.dev/myria', () => {
	test('las construcciones y el portal despierto llegan iguales, y el original sigue en el subdominio', async () => {
		const subdominio = almacenEnMemoria();
		const ninidev20 = almacenEnMemoria();

		// En el subdominio: un mundo nuevo (con el kit) con una torre y el portal ya despierto.
		const nuevo = { ...crearMundo('Mi isla', { ahora: AHORA, id: 'sub-1' }), plantilla: PLANTILLA_NUEVA };
		const juego = new Partida({ plantilla: plantillaDe(nuevo) });
		for (let y = 9; y < 13; y++) juego.terreno.poner(20, y, 4, 6);
		let umbral = UMBRAL_INICIAL;
		for (const m of MANZANAS) umbral = usarUmbral(umbral, m);
		umbral = usarUmbral(umbral, 'arco');
		expect(umbral.activo).toBe(true);
		const original = conProgreso(nuevo, umbral);
		await subdominio.guardar(original);
		await subdominio.guardarBloques(original, juego.guardar(), AHORA + 1000);

		// Exportar en el subdominio (lo que hace el botón Exportar de Mis mundos).
		const [enSub] = await subdominio.listar();
		const texto = aArchivo(enSub, await subdominio.leerBloques(enSub.id));

		// Importar en ninidev20.dev/myria (lo que hace Importar de Mis mundos).
		const { mundo, bloques } = desdeArchivo(texto, { ahora: AHORA + 5000, id: 'nini-1' });
		await ninidev20.guardar(mundo);
		if (bloques) await ninidev20.guardarBloques(mundo, bloques, AHORA + 5000);

		// Al abrirlo allá: mismos bloques, misma plantilla y el mismo progreso.
		const [importado] = await ninidev20.listar();
		const guardados = await ninidev20.leerBloques(importado.id);
		expect(huella(guardados!)).toBe(huella(juego.guardar()));
		expect(importado.plantilla).toBe(PLANTILLA_NUEVA);
		expect(importado.umbral).toEqual(umbral);
		const abierto = new Partida({ plantilla: plantillaDe(importado), bloques: guardados, umbral: importado.umbral });
		expect(abierto.terreno.leer(20, 12, 4)).toBe(6);
		expect(abierto.umbral?.activo).toBe(true);
		expect(abierto.umbral?.tomadas).toEqual([...MANZANAS]);

		// Exportar no borra nada: el mundo sigue en el subdominio, con sus bloques.
		expect(await subdominio.listar()).toHaveLength(1);
		expect(huella((await subdominio.leerBloques('sub-1'))!)).toBe(huella(juego.guardar()));
	});

	test('un mundo viejo (sin plantilla ni progreso) también se muda tal cual', async () => {
		const subdominio = almacenEnMemoria();
		const ninidev20 = almacenEnMemoria();
		const viejo = crearMundo('De antes', { ahora: AHORA, id: 'v' });
		const juego = new Partida({ plantilla: plantillaDe(viejo) });
		juego.terreno.poner(10, 9, 3, 2);
		await subdominio.guardar(viejo);
		await subdominio.guardarBloques(viejo, juego.guardar(), AHORA);

		const texto = aArchivo((await subdominio.listar())[0], await subdominio.leerBloques('v'));
		const { mundo, bloques } = desdeArchivo(texto, { ahora: AHORA, id: 'n' });
		await ninidev20.guardar(mundo);
		await ninidev20.guardarBloques(mundo, bloques!, AHORA);

		const [importado] = await ninidev20.listar();
		expect(plantillaDe(importado)).toBe(plantillaDe(viejo));
		expect(importado.umbral).toBeUndefined();
		expect(huella((await ninidev20.leerBloques('n'))!)).toBe(huella(juego.guardar()));
	});
});
