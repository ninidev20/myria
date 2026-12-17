/// <reference types="bun" />
// Vuelta al Faro de punta a punta, con dos personas por una conexión en memoria: la misma cuenta
// para los dos, tres vueltas por puertas en orden, resultados iguales y revancha sin recargar.
import { afterEach, describe, expect, setSystemTime, test } from 'bun:test';
import { CUENTA_FARO, faro, PISTA, posiciones, siguientePuerta, type EstadoFaro } from '@myria/nucleo';
import { puertaEnMemoria } from './conexion';
import { revisionDe } from './juegos';
import { Anfitrion, Invitado, type Tiempos } from './sesion';

const rapido: Tiempos = { tick: 10, latido: 30, silencio: 10 * 60_000, hola: 300 };
const esperar = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const estadoDe = (s: Anfitrion | Invitado) => s.mesa()!.estado as EstadoFaro;

afterEach(() => setSystemTime());

describe('Vuelta al Faro por enlace', () => {
	test('C03: misma largada, tres vueltas en orden, mismos resultados y revancha', async () => {
		let t = Date.now();
		const config = faro.configurar({});
		const revision = revisionDe(faro, config);
		const puerta = puertaEnMemoria();
		const anf = new Anfitrion(faro, config, revision, 'Ana', puerta, 2, rapido);
		const inv = await Invitado.entrar(puerta.entrar(), { apodo: 'Beto', juego: 'vuelta-al-faro', revision }, rapido);
		inv.listo(true);
		await esperar();
		anf.iniciar();
		await esperar();
		// Los dos ven la misma largada (el invitado ajusta su reloj al del anfitrión).
		expect(estadoDe(inv).inicio).toBe(estadoDe(anf).inicio);
		expect(estadoDe(inv).fase).toBe('cuenta');

		// Antes de la largada no cuenta ninguna puerta.
		inv.accion({ t: 'puerta', n: 1 });
		await esperar();
		expect(estadoDe(anf).progreso[inv.yo].pasadas).toBe(1);

		t += CUENTA_FARO * 1000 + 100;
		setSystemTime(new Date(t));
		await esperar();
		expect(estadoDe(inv).fase).toBe('juego');

		// Beto se salta una puerta: no cuenta.
		inv.accion({ t: 'puerta', n: 2 });
		await esperar();
		expect(estadoDe(inv).progreso[inv.yo].pasadas).toBe(1);

		const vueltaCompleta = async (quien: Anfitrion | Invitado) => {
			for (let k = 0; k < 3 * PISTA.puertas; k++) {
				t += 900;
				setSystemTime(new Date(t));
				quien.accion({ t: 'puerta', n: siguientePuerta(estadoDe(quien).progreso[quien.yo]) });
				await esperar(15);
			}
		};
		await vueltaCompleta(inv);
		await esperar();
		expect(estadoDe(anf).progreso[inv.yo].llegada).not.toBeNull();
		await vueltaCompleta(anf);
		await esperar();
		expect(inv.mesa()!.terminada).toBe(true);
		expect(posiciones(estadoDe(inv))).toEqual([inv.yo, anf.yo]);
		expect(estadoDe(inv).progreso).toEqual(estadoDe(anf).progreso);

		anf.revancha();
		await esperar();
		expect(inv.mesa()!.ronda).toBe(2);
		expect(estadoDe(inv).fase).toBe('cuenta');
		expect(estadoDe(inv).progreso[inv.yo].pasadas).toBe(1);
		anf.salir();
		await esperar();
		inv.salir();
	});
});
