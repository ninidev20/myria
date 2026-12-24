import { describe, expect, test } from 'bun:test';
import { aplicarIntencion, aventuraNueva, entrarAventura, guardianVencido, MAPA_AVENTURA as MAPA, type EstadoAventura } from '@myria/nucleo';
import { accionDe, fraseHecho, fraseObjetivo, hechoDelPuente, lineasCartel, lineasPlaca, nombres, razon } from './textos';

const HORA = Date.UTC(2026, 11, 24, 15);
const ana = entrarAventura(aventuraNueva(), 'ana', 'Ana');

function reparado(e: EstadoAventura): EstadoAventura {
	const r = aplicarIntencion(guardianVencido(e, Object.keys(e.personajes), HORA), MAPA, 'ana', 1, { t: 'reparar' }, MAPA.puente, HORA);
	if (!r.ok) throw new Error(r.motivo);
	return r.estado;
}

describe('Lo que se lee en la aventura', () => {
	test('la placa dice qué pasó, cuándo y quiénes, y no existe antes de reparar', () => {
		expect(lineasPlaca(ana)).toEqual([]);
		const e = reparado(entrarAventura(ana, 'beto', 'Beto'));
		const [que, cuando, quienes] = lineasPlaca(e);
		expect(que).toBe('PUENTE REPARADO');
		expect(cuando).toBe('24 de diciembre de 2026');
		expect(quienes).toContain('Ana');
		expect(fraseHecho(hechoDelPuente(e)!, 'UTC')).toStartWith('El puente fue reparado el 24 de diciembre de 2026 por ');
	});

	test('nombra a uno, a dos y a varios', () => {
		const p = (apodo: string) => ({ id: apodo, apodo });
		expect(nombres([p('Ana')])).toBe('Ana');
		expect(nombres([p('Ana'), p('Beto')])).toBe('Ana y Beto');
		expect(nombres([p('Ana'), p('Beto'), p('Caro')])).toBe('Ana, Beto y Caro');
	});

	test('cuenta los cristales que faltan para el solar, sumando lo que ya se lleva', () => {
		const frase = (recursos: number, saldo: number) =>
			fraseObjetivo({ paso: 'recoger', destino: MAPA.puente }, { ...ana, personajes: { ana: { ...ana.personajes.ana, recursos, saldo } } }, 'ana');
		expect(frase(0, 0)).toBe('Recoge 12 cristales más para tu solar');
		expect(frase(3, 40)).toBe('Recoge 1 cristal más para tu solar');
	});

	test('un rechazo siempre dice por qué, salvo lo repetido, que ya se hizo', () => {
		expect(razon('ajeno')).toContain('tu solar');
		expect(razon('sin-pieza')).toContain('guardián');
		expect(razon('repetida')).toBe('');
	});

	test('el botón dice qué va a pasar', () => {
		expect(accionDe(null, ana)).toBeNull();
		expect(accionDe({ t: 'puente' }, ana)).toBe('Mirar el puente');
		expect(accionDe({ t: 'puente' }, guardianVencido(ana, ['ana'], HORA))).toBe('Reparar el puente');
	});

	test('el cartel del solar pasa de venta a tener dueño', () => {
		expect(lineasCartel(ana)[0]).toBe('SOLAR EN VENTA');
		expect(lineasCartel({ ...ana, solares: { [MAPA.solares[0].id]: 'ana' } })).toEqual(['SOLAR', 'de Ana']);
	});
});
