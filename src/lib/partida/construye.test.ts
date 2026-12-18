/// <reference types="bun" />
// Construye en 3 minutos de punta a punta, con dos personas por una conexión en memoria: la misma
// ruta que usan las pantallas (sesión del anfitrión y del invitado), sin red ni navegador.
import { afterEach, describe, expect, setSystemTime, test } from 'bun:test';
import { construye, CUENTA, parcela, TURNO, type EstadoConstruye } from '@myria/nucleo';
import { puertaEnMemoria } from './conexion';
import { revisionDe } from './juegos';
import { Anfitrion, ErrorDeRechazo, Invitado, type Tiempos } from './sesion';

// El silencio es largo porque las pruebas adelantan el reloj del sistema (minutos en milisegundos).
const rapido: Tiempos = { tick: 10, latido: 30, silencio: 10 * 60_000, hola: 300 };
const esperar = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const estadoDe = (s: Anfitrion | Invitado) => s.mesa()!.estado as EstadoConstruye;

afterEach(() => setSystemTime());

describe('Construye por enlace', () => {
	test('C01/B01: cada quien construye su parcela, ven lo mismo, votan y hay revancha', async () => {
		const t0 = Date.now();
		const config = construye.configurar({ titulo: 'Puente en un minuto', tema: 'Un puente', duracion: 60 });
		const revision = revisionDe(construye, config);
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(construye, config, revision, 'Ana', puerta, 9, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'construye', revision }, rapido);
		inv.listo(true);
		await esperar();
		anf.iniciar();
		await esperar();
		expect(inv.mesa()!.config).toEqual(config); // el invitado ve el mismo título y tema
		expect(estadoDe(inv).tema).toBe('Un puente');

		// Durante la cuenta no se construye.
		const pa = parcela(estadoDe(anf).parcelas[anf.yo]);
		const pb = parcela(estadoDe(inv).parcelas[inv.yo]);
		anf.accion({ t: 'poner', x: pa.x0, y: 1, z: pa.z0, m: 3 });
		await esperar();
		expect(estadoDe(inv).bloques).toEqual({});

		setSystemTime(new Date(t0 + CUENTA * 1000 + 100));
		await esperar();
		expect(estadoDe(inv).fase).toBe('juego');
		anf.accion({ t: 'poner', x: pa.x0, y: 1, z: pa.z0, m: 3 });
		inv.accion({ t: 'poner', x: pb.x0 + 1, y: 1, z: pb.z0, m: 4 });
		inv.accion({ t: 'poner', x: pa.x0 + 1, y: 1, z: pa.z0, m: 4 }); // parcela ajena: se rechaza
		await esperar();
		// La sorpresa: a cada quien le llega solo su obra, y nadie ve al otro caminar.
		expect(estadoDe(anf).bloques).toEqual({ [`${pa.x0},1,${pa.z0}`]: 3 });
		expect(estadoDe(inv).bloques).toEqual({ [`${pb.x0 + 1},1,${pb.z0}`]: 4 });
		anf.pose([1, 1, 1, 0, 0]);
		inv.pose([2, 1, 2, 0, 0]);
		await esperar();
		expect(inv.poses().size).toBe(0);
		expect(anf.poses().size).toBe(0);

		// Listo se puede marcar y desmarcar.
		inv.accion({ t: 'listo', si: true });
		await esperar();
		expect(estadoDe(anf).listos).toEqual({ [inv.yo]: true });
		inv.accion({ t: 'listo', si: false });
		await esperar();
		expect(estadoDe(anf).listos).toEqual({});

		// Se acaba el reloj: ya no se edita y empieza la visita por turnos.
		setSystemTime(new Date(t0 + (CUENTA + 60) * 1000 + 200));
		await esperar();
		inv.accion({ t: 'quitar', x: pb.x0 + 1, y: 1, z: pb.z0 });
		await esperar();
		expect(estadoDe(inv).fase).toBe('visita');
		expect(Object.keys(estadoDe(inv).bloques)).toHaveLength(2);
		inv.pose([2, 1, 2, 0, 0]);
		await esperar();
		expect(anf.poses().size).toBe(1);
		expect(inv.poses().size).toBe(1);

		// Una obra por turno; después, la votación.
		setSystemTime(new Date(t0 + (CUENTA + 60 + TURNO) * 1000 + 400));
		await esperar();
		expect(estadoDe(inv).turno).toBe(1);
		setSystemTime(new Date(t0 + (CUENTA + 60 + 2 * TURNO) * 1000 + 600));
		await esperar();
		expect(estadoDe(inv).fase).toBe('voto');

		inv.accion({ t: 'votar', por: anf.yo });
		anf.accion({ t: 'votar', por: inv.yo });
		await esperar();
		expect(inv.mesa()!.terminada).toBe(true);
		expect(estadoDe(inv).resultado).toEqual(estadoDe(anf).resultado);
		expect(estadoDe(inv).resultado!.masVotadas).toHaveLength(2);

		anf.revancha();
		await esperar();
		expect(inv.mesa()!.ronda).toBe(2);
		expect(estadoDe(inv).bloques).toEqual({});
		expect(inv.mesa()!.config).toEqual(config);
		anf.salir();
		await esperar();
		inv.salir();
	});

	test('B02/D01: un link de otra variante (otra revisión) se rechaza con un motivo claro', async () => {
		const original = construye.configurar({});
		const variante = construye.configurar({ titulo: 'Puente en un minuto', duracion: 60 });
		expect(revisionDe(construye, original)).not.toBe(revisionDe(construye, variante));
		expect(revisionDe(construye, original)).toBe(revisionDe(construye, construye.configurar({})));
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(construye, variante, revisionDe(construye, variante), 'Ana', puerta, 1, rapido);
		const intento = Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'construye', revision: revisionDe(construye, original) }, rapido);
		await expect(intento).rejects.toBeInstanceOf(ErrorDeRechazo);
		await intento.catch((e: ErrorDeRechazo) => expect(e.motivo).toBe('revision'));
		anf.salir();
	});

	test('en solo: sin puerta, la ronda llega al final sin votos', async () => {
		const t0 = Date.now();
		const config = construye.configurar({ duracion: 60 });
		const anf = new Anfitrion(construye, config, revisionDe(construye, config), 'Ana', null, 1, rapido);
		anf.iniciar();
		setSystemTime(new Date(t0 + (CUENTA + 61) * 1000));
		await esperar();
		expect(estadoDe(anf).fase).toBe('fin');
		anf.salir();
	});
});
