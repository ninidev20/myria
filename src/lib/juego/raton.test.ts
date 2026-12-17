import { describe, expect, test } from 'bun:test';
import { capturarRaton, esSaltoFalso, GIRO_RATON, MiradaCapturada, SALTO_MINIMO } from './raton.ts';

const PANTALLA = { ancho: 1920, alto: 1080 };

describe('mirar con el puntero fijo', () => {
	test('los movimientos normales pasan tal cual', () => {
		const m = new MiradaCapturada();
		expect(m.mover(3, -2, PANTALLA)).toEqual({ dx: 3, dy: -2 });
		expect(m.mover(-12, 7, PANTALLA)).toEqual({ dx: -12, dy: 7 });
	});

	test('el primer movimiento justo después de capturar se ignora', () => {
		const m = new MiradaCapturada();
		m.capturado();
		expect(m.mover(900, -400, PANTALLA)).toBeNull();
		expect(m.mover(5, 1, PANTALLA)).toEqual({ dx: 5, dy: 1 });
	});

	test('un giro rápido que arranca de golpe pasa entero (antes se cortaba)', () => {
		const m = new MiradaCapturada();
		expect(m.mover(2, 0, PANTALLA)).not.toBeNull();
		for (const dx of [260, 420, 500, 380]) expect(m.mover(dx, 0, PANTALLA)).toEqual({ dx, dy: 0 });
	});

	test('el regreso del cursor al centro (media ventana de golpe) se ignora y el giro sigue', () => {
		const m = new MiradaCapturada();
		expect(m.mover(8, 0, PANTALLA)).not.toBeNull();
		expect(m.mover(-960, 0, PANTALLA)).toBeNull();
		expect(m.mover(0, 540 * 0.9, PANTALLA)).toBeNull();
		expect(m.mover(9, 1, PANTALLA)).toEqual({ dx: 9, dy: 1 });
	});

	test('en una ventana chica hay un mínimo antes de llamar falso a un salto', () => {
		expect(esSaltoFalso(SALTO_MINIMO, 0, { ancho: 320, alto: 240 })).toBe(false);
		expect(esSaltoFalso(SALTO_MINIMO + 1, 0, { ancho: 320, alto: 240 })).toBe(true);
	});

	test('valores rotos no mueven la cámara', () => {
		const m = new MiradaCapturada();
		expect(m.mover(Number.NaN, 0, PANTALLA)).toBeNull();
		expect(m.mover(0, Number.POSITIVE_INFINITY, PANTALLA)).toBeNull();
	});

	test('la sensibilidad base es la misma que con el puntero libre', () => {
		expect(GIRO_RATON).toBe(0.0045);
	});
});

describe('capturar el ratón', () => {
	test('pide primero el movimiento crudo', async () => {
		const pedidos: unknown[] = [];
		const ok = await capturarRaton({ requestPointerLock: async (o?: unknown) => void pedidos.push(o) });
		expect(ok).toBe(true);
		expect(pedidos).toEqual([{ unadjustedMovement: true }]);
	});

	test('si el navegador no tiene movimiento crudo, captura normal', async () => {
		const pedidos: unknown[] = [];
		const ok = await capturarRaton({
			requestPointerLock: async (o?: unknown) => {
				pedidos.push(o);
				if (o) throw Object.assign(new Error('no'), { name: 'NotSupportedError' });
			}
		});
		expect(ok).toBe(true);
		expect(pedidos).toEqual([{ unadjustedMovement: true }, undefined]);
	});

	test('navegadores que no devuelven promesa (Firefox) también cuentan', async () => {
		expect(await capturarRaton({ requestPointerLock: () => undefined })).toBe(true);
	});

	test('si se niega por otra razón, avisa que hace falta otro clic', async () => {
		const ok = await capturarRaton({
			requestPointerLock: async () => {
				throw Object.assign(new Error('pronto'), { name: 'SecurityError' });
			}
		});
		expect(ok).toBe(false);
	});
});
