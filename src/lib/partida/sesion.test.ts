/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import type { Reglas } from '@myria/nucleo';
import { puertaEnMemoria } from './conexion';
import { Anfitrion, ErrorDeRechazo, Invitado, nuevoCodigo, type Tiempos } from './sesion';

type E = { puntos: Record<string, number>; fin: boolean };
const contador: Reglas<null, E, number, E> = {
	id: 'contador',
	version: 1,
	minJugadores: 1,
	maxJugadores: 2,
	configurar: () => null,
	crear: (_, js) => ({ puntos: Object.fromEntries(js.map((j) => [j.id, 0])), fin: false }),
	leerAccion: (d) => (typeof d === 'number' ? d : null),
	aplicar: (e, q, a) => {
		if (e.fin || !(q in e.puntos)) return null;
		const puntos = { ...e.puntos, [q]: e.puntos[q] + a };
		return { puntos, fin: puntos[q] >= 3 };
	},
	avanzar: (e) => e,
	vista: (e) => e,
	terminada: (e) => e.fin
};

const rapido: Tiempos = { tick: 10, latido: 30, silencio: 200, hola: 300 };
const esperar = (ms = 40) => new Promise((r) => setTimeout(r, ms));

describe('partida por enlace (en memoria)', () => {
	test('dos jugadores: entrar, listo, iniciar, jugar, ver el mismo resultado y revancha', async () => {
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'contador', revision: 'contador@1' }, rapido);
		await esperar();
		expect(anf.mesa()!.jugadores.map((j) => j.apodo)).toEqual(['Ana', 'Beto']);
		anf.iniciar();
		await esperar();
		expect(anf.mesa()!.fase).toBe('espera'); // Beto aún no está listo
		inv.listo(true);
		await esperar();
		anf.iniciar();
		await esperar();
		expect(inv.mesa()!.fase).toBe('ronda');
		inv.accion(2);
		inv.accion(1);
		await esperar();
		const vAnf = anf.mesa()!;
		const vInv = inv.mesa()!;
		expect(vAnf.terminada).toBe(true);
		expect(vInv.estado).toEqual(vAnf.estado);
		anf.revancha();
		await esperar();
		expect(inv.mesa()!.ronda).toBe(2);
		expect(Object.values((inv.mesa()!.estado as E).puntos)).toEqual([0, 0]);
		anf.salir();
		inv.salir();
	});

	test('poses de los demás llegan a cada quien, sin la propia', async () => {
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'contador', revision: 'contador@1' }, rapido);
		anf.pose([1, 2, 3, 0, 0]);
		inv.pose([4, 5, 6, 0, 0]);
		await esperar(60);
		expect([...anf.poses().values()]).toEqual([[4, 5, 6, 0, 0]]);
		expect([...inv.poses().values()]).toEqual([[1, 2, 3, 0, 0]]);
		anf.salir();
		inv.salir();
	});

	test('el anfitrión reenvía las poses más seguido que la mesa (se ven más suaves)', async () => {
		const puerta = puertaEnMemoria();
		const lento: Tiempos = { ...rapido, tick: 1000, poses: 10 };
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, lento);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'contador', revision: 'contador@1' }, lento);
		anf.pose([1, 2, 3, 0, 0, 500]);
		await esperar(60);
		expect([...inv.poses().values()]).toEqual([[1, 2, 3, 0, 0, 500]]);
		anf.salir();
		inv.salir();
	});

	test('mesa llena, otra revisión u otro juego: rechazo con motivo', async () => {
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, rapido);
		const datos = { apodo: 'X', juego: 'contador', revision: 'contador@1' };
		const motivo = (p: Promise<unknown>) => p.then(() => 'ok', (e: ErrorDeRechazo) => e.motivo);
		expect(await motivo(Invitado.entrar(puerta.entrar(), { ...datos, revision: 'contador@2' }, rapido))).toBe('revision');
		expect(await motivo(Invitado.entrar(puerta.entrar(), { ...datos, juego: 'otro' }, rapido))).toBe('juego');
		const b = await Invitado.entrar(puerta.entrar(), datos, rapido);
		expect(await motivo(Invitado.entrar(puerta.entrar(), datos, rapido))).toBe('llena');
		b.salir();
		anf.salir();
	});

	test('si el anfitrión se va, el invitado lo sabe (sin girar para siempre)', async () => {
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'contador', revision: 'contador@1' }, rapido);
		let motivo = '';
		inv.alCerrar((m) => (motivo = m));
		anf.salir();
		await esperar();
		expect(motivo).toBe('anfitrion-salio');
	});

	test('el invitado que se va libera su lugar', async () => {
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'contador', revision: 'contador@1' }, rapido);
		inv.salir();
		await esperar();
		expect(anf.mesa()!.jugadores).toHaveLength(1);
		anf.salir();
	});

	test('sin respuesta del anfitrión, el invitado se da por desconectado', async () => {
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(contador, null, 'contador@1', 'Ana', puerta, 1, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'contador', revision: 'contador@1' }, rapido);
		let motivo = '';
		inv.alCerrar((m) => (motivo = m));
		// El anfitrión se congela (pestaña dormida): deja de latir sin despedirse.
		(anf as unknown as { relojes: ReturnType<typeof setInterval>[] }).relojes.forEach(clearInterval);
		await esperar(320);
		expect(motivo).toBe('desconectado');
	});

	test('modo solo: anfitrión sin puerta, mismas reglas', async () => {
		const solo = new Anfitrion(contador, null, 'contador@1', 'Ana', null, 1, rapido);
		solo.iniciar();
		solo.accion(3);
		expect(solo.mesa()!.terminada).toBe(true);
		solo.salir();
	});

	test('códigos de invitación válidos para la señalización', () => {
		const c = nuevoCodigo();
		expect(c).toMatch(/^[a-z0-9]{8,32}$/);
		expect(nuevoCodigo()).not.toBe(c);
	});
});
