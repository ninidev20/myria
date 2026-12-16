import { describe, expect, test } from 'bun:test';
import { codigoValido, entrar, MAX_INVITADOS, reenviar, salir } from './logica';

describe('señalización', () => {
	test('primero el anfitrión; un segundo anfitrión con el mismo link no entra', () => {
		expect(entrar('anfitrion', false, 0, 'x').ok).toBe(true);
		expect(entrar('anfitrion', true, 0, 'x')).toEqual({ ok: false, motivo: 'ocupado' });
	});

	test('sin anfitrión el link ya no sirve; con lugar, el invitado entra y se avisa', () => {
		expect(entrar('invitado', false, 0, 'a1')).toEqual({ ok: false, motivo: 'sin-anfitrion' });
		expect(entrar('invitado', true, MAX_INVITADOS, 'a1')).toEqual({ ok: false, motivo: 'llena' });
		const r = entrar('invitado', true, 0, 'a1');
		expect(r.ok && r.envios.map((e) => JSON.parse(e.texto).t)).toEqual(['hola', 'llega']);
	});

	test('reenvía solo señales y al invitado que existe', () => {
		const anf = { rol: 'anfitrion' } as const;
		const inv = { rol: 'invitado', id: 'a1' } as const;
		const existe = (id: string) => id === 'a1';
		expect(reenviar(inv, JSON.stringify({ t: 'senal', datos: { sdp: 'x' } }), existe)).toEqual([
			{ para: 'anfitrion', texto: JSON.stringify({ t: 'senal', de: 'a1', datos: { sdp: 'x' } }) }
		]);
		expect(reenviar(anf, JSON.stringify({ t: 'senal', para: 'a1', datos: 1 }), existe)).toHaveLength(1);
		expect(reenviar(anf, JSON.stringify({ t: 'senal', para: 'zz', datos: 1 }), existe)).toEqual([]);
		expect(reenviar(anf, '{roto', existe)).toEqual([]);
		expect(reenviar(inv, JSON.stringify({ t: 'otra' }), existe)).toEqual([]);
		expect(reenviar(inv, JSON.stringify({ t: 'senal', datos: 'x'.repeat(20000) }), existe)).toEqual([]);
	});

	test('si se va el anfitrión se avisa a todos y se cierra', () => {
		const s = salir({ rol: 'anfitrion' }, ['a1', 'b2']);
		expect(s.cerrarTodo).toBe(true);
		expect(s.envios).toHaveLength(2);
		expect(salir({ rol: 'invitado', id: 'a1' }, []).envios[0].texto).toContain('se-fue');
	});

	test('códigos válidos', () => {
		expect(codigoValido('abcd1234ef')).toBe(true);
		expect(codigoValido('ABC')).toBe(false);
		expect(codigoValido('../x')).toBe(false);
	});
});
