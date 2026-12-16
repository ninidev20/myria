/// <reference types="bun" />
// Buscaminas cooperativo de punta a punta, con dos personas por una conexión en memoria: la misma
// ruta que usan las pantallas. Lo importante: las minas nunca le llegan al invitado.
import { describe, expect, test } from 'bun:test';
import { buscaminas, TAPADA, type EstadoBuscaminas } from '@myria/nucleo';
import { puertaEnMemoria } from './conexion';
import { revisionDe } from './juegos';
import { Anfitrion, Invitado, type Tiempos } from './sesion';

const rapido: Tiempos = { tick: 10, latido: 30, silencio: 10 * 60_000, hola: 300 };
const esperar = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const estadoDe = (s: Anfitrion | Invitado) => s.mesa()!.estado as EstadoBuscaminas;

describe('Buscaminas por enlace', () => {
	test('C02: marcan y revelan los dos, ven lo mismo sin minas, pierden juntos y reinician', async () => {
		const config = buscaminas.configurar({});
		const revision = revisionDe(buscaminas, config);
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(buscaminas, config, revision, 'Ana', puerta, 5, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'buscaminas', revision }, rapido);
		inv.listo(true);
		await esperar();
		anf.iniciar();
		await esperar();

		inv.accion({ t: 'bandera', i: 63 });
		anf.accion({ t: 'revelar', i: 0 });
		await esperar();
		const a = estadoDe(anf);
		const b = estadoDe(inv);
		expect(b.casillas).toEqual(a.casillas);
		expect(b.banderas).toEqual({ 63: inv.yo });
		expect(b.casillas.filter((v) => v !== TAPADA).length).toBeGreaterThan(0);
		// Las minas viven solo en el anfitrión.
		expect(b.minas).toBeNull();
		expect(JSON.stringify(inv.mesa())).not.toContain('"minas":[');

		// El invitado no sabe dónde hay minas; abre casillas tapadas hasta que una estalla o ganan.
		for (let i = 0; i < 64 && estadoDe(inv).fase === 'juego'; i++) {
			if (estadoDe(inv).casillas[i] !== TAPADA || estadoDe(inv).banderas[i] !== undefined) continue;
			inv.accion({ t: 'revelar', i });
			await esperar(15);
		}
		await esperar();
		expect(inv.mesa()!.terminada).toBe(true);
		expect(estadoDe(inv).resultado).toBe(estadoDe(anf).resultado);
		expect(estadoDe(inv).casillas).toEqual(estadoDe(anf).casillas);

		anf.revancha();
		await esperar();
		expect(inv.mesa()!.ronda).toBe(2);
		expect(estadoDe(inv).casillas.every((v) => v === TAPADA)).toBe(true);
		expect(estadoDe(inv).banderas).toEqual({});
		anf.salir();
		await esperar();
		inv.salir();
	});
});
