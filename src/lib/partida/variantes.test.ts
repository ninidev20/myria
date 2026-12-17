/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { construye } from '@myria/nucleo';
import { revisionDe } from './juegos';
import { borrarVariante, CLAVE_VARIANTES, datosIniciales, EDITABLES, guardarVariante, leerVariantes } from './variantes';

function memoria() {
	const m = new Map<string, string>();
	return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('variantes sin código', () => {
	test('D01: duplicar Construye como «Puente en un minuto», guardarla y leerla igual', () => {
		const a = memoria();
		const base = datosIniciales('construye', 'Construye en 3 minutos')!;
		expect(base.duracion).toBe(180);
		const v = guardarVariante(a, 'construye', { ...base, titulo: 'Puente en un minuto', tema: 'Un puente', duracion: 60 }, undefined, 5)!;
		expect(v.datos).toEqual({ titulo: 'Puente en un minuto', tema: 'Un puente', duracion: 60 });
		const [leida] = leerVariantes(a);
		expect(leida).toEqual(v);
		// La revisión es la de esa configuración exacta, y la original sigue en tres minutos.
		expect(revisionDe(construye, construye.configurar(leida.datos))).toBe(revisionDe(construye, v.datos));
		expect(revisionDe(construye, leida.datos)).not.toBe(revisionDe(construye, construye.configurar({})));
		expect(construye.configurar({}).duracion).toBe(180);
	});

	test('editar cambia la misma variante; borrar la quita; nada toca otras claves', () => {
		const a = memoria();
		a.setItem('myria.calidad', 'alto');
		const v = guardarVariante(a, 'construye', { titulo: 'Uno' })!;
		const otra = guardarVariante(a, 'vuelta-al-faro', { titulo: 'Una vuelta', vueltas: 1 })!;
		guardarVariante(a, 'construye', { titulo: 'Uno bis', duracion: 120 }, v.id, 99);
		const lista = leerVariantes(a);
		expect(lista.map((x) => x.datos.titulo)).toEqual(['Una vuelta', 'Uno bis']);
		expect(lista[1].editada).toBe(99);
		borrarVariante(a, otra.id);
		expect(leerVariantes(a)).toHaveLength(1);
		expect(a.getItem('myria.calidad')).toBe('alto');
	});

	test('lo que llega raro se acota o se descarta, sin romper', () => {
		const a = memoria();
		a.setItem(CLAVE_VARIANTES, 'no es json');
		expect(leerVariantes(a)).toEqual([]);
		a.setItem(
			CLAVE_VARIANTES,
			JSON.stringify([
				{ id: 'abc123', juego: 'construye', datos: { duracion: 99999, titulo: '<b>' + 'x'.repeat(90) } },
				{ id: 'zzz999', juego: 'juego-que-no-existe', datos: {} },
				{ id: '../x', juego: 'construye', datos: {} },
				'basura'
			])
		);
		const lista = leerVariantes(a);
		expect(lista).toHaveLength(1);
		expect(lista[0].datos.duracion).toBe(300);
		expect((lista[0].datos.titulo as string).length).toBeLessThanOrEqual(40);
		expect(guardarVariante(a, 'otro', {})).toBeNull();
	});

	test('cada juego editable resume su variante', () => {
		for (const [juego, e] of Object.entries(EDITABLES)) {
			const d = datosIniciales(juego, e.nombre)!;
			expect(e.resumen(d).length).toBeGreaterThan(3);
			for (const c of e.campos) if (c.tipo === 'opciones') expect(c.opciones.length).toBeGreaterThan(1);
		}
	});
});

describe('variante por link de invitación', () => {
	test('D01: quien entra con el link de la variante ve su nombre y tema; el link del original no sirve', async () => {
		const { puertaEnMemoria } = await import('./conexion');
		const { Anfitrion, ErrorDeRechazo, Invitado } = await import('./sesion');
		const rapido = { tick: 10, latido: 30, silencio: 10 * 60_000, hola: 300 };
		const a = memoria();
		const guardada = guardarVariante(a, 'construye', { titulo: 'Puente en un minuto', tema: 'Un puente', duracion: 60 })!;
		// Se cierra y se vuelve a abrir más tarde: se lee del almacén.
		const [v] = leerVariantes(a);
		expect(v.id).toBe(guardada.id);
		const config = construye.configurar(v.datos);
		const revision = revisionDe(construye, config);
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(construye, config, revision, 'Ana', puerta, 9, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'construye', revision }, rapido);
		await new Promise((r) => setTimeout(r, 40));
		expect(inv.mesa()!.config).toEqual(anf.mesa()!.config);
		expect(inv.mesa()!.config).toEqual({ titulo: 'Puente en un minuto', tema: 'Un puente', duracion: 60 });

		const original = revisionDe(construye, construye.configurar({}));
		const intento = Invitado.entrar(puerta.entrar(), { apodo: 'Cami', juego: 'construye', revision: original }, rapido);
		await expect(intento).rejects.toBeInstanceOf(ErrorDeRechazo);
		anf.salir();
		inv.salir();
	});
});
