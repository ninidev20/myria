import { describe, expect, test } from 'bun:test';
import { Mesa } from './mesa';
import { leerDeAnfitrion, leerDeInvitado, apodoLimpio } from './protocolo';
import { acotar, azar, textoCorto, type Reglas } from './ronda';

// Juego de prueba: cada quien suma puntos; gana quien llega a 3. Tiene un secreto.
type E = { puntos: Record<string, number>; secreto: number; fin: boolean };
const contador: Reglas<{ meta: number }, E, { sumar: number }, { puntos: Record<string, number>; fin: boolean }> = {
	id: 'contador',
	version: 1,
	minJugadores: 1,
	maxJugadores: 2,
	configurar: (d) => ({ meta: acotar((d as { meta?: number })?.meta, 1, 9, 3) }),
	crear: (c, js, semilla) => ({ puntos: Object.fromEntries(js.map((j) => [j.id, 0])), secreto: semilla, fin: false }),
	leerAccion: (d) => (d && typeof (d as { sumar?: unknown }).sumar === 'number' ? (d as { sumar: number }) : null),
	aplicar: (e, quien, a) => {
		if (e.fin || !(quien in e.puntos)) return null;
		const puntos = { ...e.puntos, [quien]: e.puntos[quien] + a.sumar };
		return { ...e, puntos, fin: puntos[quien] >= 3 };
	},
	avanzar: (e) => e,
	vista: (e) => ({ puntos: e.puntos, fin: e.fin }),
	terminada: (e) => e.fin
};

const nueva = () => new Mesa(contador, { meta: 3 }, 'contador@1', { id: 'ana', apodo: 'Ana' }, 7);

describe('mesa', () => {
	test('el anfitrión confirma el inicio cuando todos están listos', () => {
		const m = nueva();
		expect(m.unir({ id: 'beto', apodo: 'Beto' })).toBe('ok');
		expect(m.iniciar('ana', 0)).toBe(false);
		m.marcarListo('beto', true);
		expect(m.iniciar('beto', 0)).toBe(false);
		expect(m.iniciar('ana', 0)).toBe(true);
		// Doble clic: no abre otra ronda.
		expect(m.iniciar('ana', 0)).toBe(false);
		expect(m.numeroRonda).toBe(1);
	});

	test('mesa llena', () => {
		const m = nueva();
		m.unir({ id: 'beto', apodo: 'Beto' });
		expect(m.unir({ id: 'caro', apodo: 'Caro' })).toBe('llena');
	});

	test('acciones repetidas, tardías o ajenas no cuentan', () => {
		const m = nueva();
		m.unir({ id: 'beto', apodo: 'Beto' });
		m.marcarListo('beto', true);
		m.iniciar('ana', 0);
		expect(m.accion('beto', 1, 1, { sumar: 1 }, 0)).toBe(true);
		expect(m.accion('beto', 1, 1, { sumar: 1 }, 0)).toBe(false); // repetida
		expect(m.accion('beto', 0, 2, { sumar: 1 }, 0)).toBe(false); // de otra ronda
		expect(m.accion('beto', 1, 3, { otra: 1 }, 0)).toBe(false); // forma inválida
		expect(m.accion('zoe', 1, 1, { sumar: 1 }, 0)).toBe(false); // no está
		expect(m.vista('ana', 0).estado).toEqual({ puntos: { ana: 0, beto: 1 }, fin: false });
	});

	test('la vista no lleva los secretos y la revancha reinicia solo la ronda', () => {
		const m = nueva();
		m.iniciar('ana', 0);
		expect(JSON.stringify(m.vista('ana', 0))).not.toContain('secreto');
		expect(m.revancha('ana', 0)).toBe(false); // aún no termina
		m.accion('ana', 1, 1, { sumar: 3 }, 0);
		expect(m.vista('ana', 0).terminada).toBe(true);
		expect(m.revancha('ana', 0)).toBe(true);
		const v = m.vista('ana', 0);
		expect(v.ronda).toBe(2);
		expect(v.estado).toEqual({ puntos: { ana: 0 }, fin: false });
		// Una acción tardía de la ronda anterior se descarta.
		expect(m.accion('ana', 1, 2, { sumar: 1 }, 0)).toBe(false);
	});

	test('quien llega a media ronda entra en la siguiente', () => {
		const m = nueva();
		m.iniciar('ana', 0);
		m.unir({ id: 'beto', apodo: 'Beto' });
		expect(m.accion('beto', 1, 1, { sumar: 1 }, 0)).toBe(false);
		m.accion('ana', 1, 1, { sumar: 3 }, 0);
		m.revancha('ana', 0);
		expect(m.accion('beto', 2, 1, { sumar: 1 }, 0)).toBe(true);
	});

	test('volver a la espera deja a todos sin listo, menos el anfitrión', () => {
		const m = nueva();
		m.unir({ id: 'beto', apodo: 'Beto' });
		m.marcarListo('beto', true);
		m.iniciar('ana', 0);
		expect(m.aLaEspera('beto')).toBe(false);
		expect(m.aLaEspera('ana')).toBe(true);
		expect(m.lista().map((j) => j.listo)).toEqual([true, false]);
	});

	test('colores distintos y el anfitrión no se puede sacar', () => {
		const m = nueva();
		m.unir({ id: 'beto', apodo: 'Beto' });
		m.salir('ana');
		expect(m.lista().map((j) => j.color)).toEqual([0, 1]);
	});
});

describe('protocolo', () => {
	test('lee mensajes válidos y rechaza lo raro', () => {
		expect(leerDeInvitado(JSON.stringify({ t: 'hola', p: 1, apodo: 'Ana', juego: 'x', revision: 'x@1' }))?.t).toBe('hola');
		expect(leerDeInvitado('{roto')).toBeNull();
		expect(leerDeInvitado(JSON.stringify({ t: 'accion', ronda: -1, n: 1 }))).toBeNull();
		expect(leerDeInvitado(JSON.stringify({ t: 'pose', p: [1, 2, 3] }))).toBeNull();
		expect(leerDeInvitado(JSON.stringify({ t: 'pose', p: [1, 2, 3, 4, 5, 0] }))?.t).toBe('pose');
		expect(leerDeInvitado('x'.repeat(70000))).toBeNull();
		expect(leerDeInvitado(JSON.stringify({ t: 'borrar-todo' }))).toBeNull();
		expect(leerDeAnfitrion(JSON.stringify({ t: 'rechazo', motivo: 'llena' }))).toEqual({ t: 'rechazo', motivo: 'llena' });
		expect(leerDeAnfitrion(JSON.stringify({ t: 'rechazo', motivo: 'otro' }))).toBeNull();
		expect(leerDeAnfitrion(JSON.stringify({ t: 'poses', p: { a: [1, 2, 3, 4, 5], b: 'x' } }))).toEqual({ t: 'poses', p: { a: [1, 2, 3, 4, 5] } });
	});

	test('apodos y textos limpios', () => {
		expect(apodoLimpio('  <b>Ana</b>\n ')).toBe('bAna/b');
		expect(apodoLimpio('')).toBe('Jugador');
		expect(textoCorto('Un\ttema   largo', 8, 'x')).toBe('Un tema');
		expect(acotar(99, 1, 5, 3)).toBe(5);
		expect(acotar('7', 1, 5, 3)).toBe(3);
	});

	test('azar repetible', () => {
		const a = azar(5);
		const b = azar(5);
		expect([a(), a()]).toEqual([b(), b()]);
	});
});
