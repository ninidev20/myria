import { describe, expect, test } from 'bun:test';
import { ESQUIVA } from '../partidas/castillo';
import { Partida } from '../partida';
import { aventuraNueva, type EstadoAventura } from './reglas';
import { aventuraV1, CLARO, MAPA_AVENTURA, obstaculosAventura } from './mapa';
import { MundoAventura } from './mundo';
import { golpeAlcanza, type SucesoPelea } from './pelea';
import { PELEA } from './valores';

const DT = 1 / 30;
type Manejo = (c: { m: MundoAventura; p: Partida; id: string }) => { x: number; z: number };

/** Uno o varios jugadores con cuerpo de verdad en el claro; cada quien se maneja con su función. */
function jugar(manejos: Record<string, Manejo>, segundos: number, estado: EstadoAventura = aventuraNueva()) {
	const m = new MundoAventura(MAPA_AVENTURA, aventuraV1().terreno, estado, aventuraV1().inicio);
	let ahora = 1_000_000;
	const cuerpos = Object.keys(manejos).map((id) => {
		const armada = aventuraV1();
		armada.obstaculos = obstaculosAventura({ pieza: 'guardian' });
		const p = new Partida({ armada });
		p.jugador.pos = { x: CLARO.x, y: 0, z: CLARO.z + 4 };
		m.entrar(id, id, ahora);
		return { id, p };
	});
	ahora += 60_000;
	for (const { id, p } of cuerpos) m.mover(id, p.jugador.pos, ahora);
	const sucesos: SucesoPelea[] = [];
	let t = 0;
	for (; t < segundos && m.estado.pieza === 'guardian'; t += DT) {
		ahora += DT * 1000;
		for (const { id, p } of cuerpos) {
			const l = m.pelea!.luchadores.get(id);
			const g = m.pelea!.guardian;
			const { x, z } = p.jugador.pos;
			const quiere = l?.accion === 'caido' ? { x: 0, z: 0 } : manejos[id]({ m, p, id });
			// Siempre mira al guardián; camina hacia donde quiere.
			p.mirar(Math.atan2(-(g.x - x), -(g.z - z)), 0);
			const s = Math.sin(p.giro);
			const c = Math.cos(p.giro);
			p.mover({ adelante: -s * quiere.x - c * quiere.z, derecha: c * quiere.x - s * quiere.z, saltar: false });
			p.avanzar(DT);
			m.mover(id, p.jugador.pos, ahora, p.giro);
		}
		for (const suceso of m.avanzar(DT, ahora)) {
			sucesos.push(suceso);
			if (suceso.t === 'al-pueblo') {
				// Vuelve caminando: aquí se le ahorra el paseo, pero no el tiempo.
				const p = cuerpos.find((c) => c.id === suceso.id)!.p;
				p.volverAlInicio();
			}
		}
	}
	return { m, sucesos, t, cuerpos };
}

const hacia = (p: Partida, a: { x: number; z: number }) => {
	const { x, z } = p.jugador.pos;
	const d = Math.hypot(a.x - x, a.z - z) || 1;
	return d < 0.15 ? { x: 0, z: 0 } : { x: (a.x - x) / d, z: (a.z - z) / d };
};
/** Desde el pueblo, por el camino hasta el claro. */
const volver = (p: Partida) => (p.jugador.pos.z > -8 ? hacia(p, Math.abs(p.jugador.pos.x + 14) > 0.4 && p.jugador.pos.z > -3 ? { x: -14, z: p.jugador.pos.z } : { x: -14, z: -11 }) : null);

const quieto: Manejo = () => ({ x: 0, z: 0 });
/** Pega sin mirar los avisos. */
const terco: Manejo = ({ m, p, id }) => {
	m.combatir(id, 'tajo');
	return volver(p) ?? (Math.hypot(p.jugador.pos.x - CLARO.guardian.x, p.jugador.pos.z - CLARO.guardian.z) > 1.8 ? hacia(p, CLARO.guardian) : { x: 0, z: 0 });
};
/** Lee los avisos: se aparta caminando del anillo, o esquiva si no le da tiempo, y vuelve a pegar. */
const atento: Manejo = ({ m, p, id }) => {
	const g = m.pelea!.guardian;
	const pos = p.jugador.pos;
	const v = volver(p);
	if (v) return v;
	if (g.estado === 'prepara' && g.en > 0.35 && golpeAlcanza(g, pos)) {
		if (g.ataque === 'campana') {
			const d = Math.hypot(g.blanco.x - g.x, g.blanco.z - g.z);
			return { x: -(g.blanco.z - g.z) / d, z: (g.blanco.x - g.x) / d };
		}
		const centro = g.ataque === 'barrido' ? g : g.blanco;
		const lejos = hacia(p, centro);
		return lejos.x || lejos.z ? { x: -lejos.x, z: -lejos.z } : { x: 0, z: 1 };
	}
	if (g.estado === 'prepara' && g.ataque === 'barrido') return { x: 0, z: 0 };
	if (Math.hypot(pos.x - g.x, pos.z - g.z) > 1.8) return hacia(p, g);
	m.combatir(id, 'tajo');
	return { x: 0, z: 0 };
};

describe('la pelea del claro', () => {
	test('quien lee los avisos y se aparta caminando lo vence sin caer, en menos de dos minutos', () => {
		const { m, sucesos, t } = jugar({ ana: atento }, 180);
		expect(m.estado.pieza).toBe('disponible');
		expect(sucesos.some((s) => s.t === 'caes')).toBe(false);
		expect(t).toBeGreaterThan(20);
		expect(t).toBeLessThan(120);
		expect(m.estado.hechos).toMatchObject([{ tipo: 'guardian-vencido', participantes: [{ id: 'ana' }] }]);
	});

	test('pegar sin mirar hace caer, pero insistir también lo vence: nadie se queda atascado', () => {
		const { m, sucesos, t } = jugar({ ana: terco }, 400);
		expect(sucesos.filter((s) => s.t === 'caes').length).toBeGreaterThan(0);
		expect(m.estado.pieza).toBe('disponible');
		expect(t).toBeLessThan(240);
	});

	test('caer lleva al pueblo sin perder nada, y quedarse quieto no vence a nadie', () => {
		const rica: EstadoAventura = { ...aventuraNueva(), personajes: { ana: { apodo: 'ana', saldo: 30, recursos: 4, ultima: 3 } } };
		const { m, sucesos, cuerpos } = jugar({ ana: quieto }, 90, rica);
		expect(sucesos.some((s) => s.t === 'al-pueblo')).toBe(true);
		expect(cuerpos[0].p.jugador.pos).toEqual(cuerpos[0].p.plantilla.inicio);
		expect(m.estado.personajes.ana).toMatchObject({ saldo: 30, recursos: 4 });
		expect(m.estado.pieza).toBe('guardian');
		// Sin nadie en el claro se vuelve a dormir, y la vida de quien cayó está llena.
		expect(m.pelea!.guardian.estado).toBe('dormido');
		expect(m.pelea!.luchadores.get('ana')!.vida).toBe(PELEA.vidaJugador);
	});

	test('entre dos aguanta más, los dos quedan en el hecho y quien no fue no', () => {
		const lejos: Manejo = () => ({ x: 0, z: 0 });
		const { m } = jugar({ ana: atento, beto: atento }, 240);
		expect(m.pelea!.guardian.max).toBe(PELEA.vidaGuardian + PELEA.vidaPorJugador);
		expect(m.estado.hechos[0].participantes.map((p) => p.id)).toEqual(['ana', 'beto']);
		const solo = new MundoAventura(MAPA_AVENTURA, aventuraV1().terreno, aventuraNueva(), aventuraV1().inicio);
		solo.entrar('caro', 'Caro', 0);
		expect(lejos({} as never)).toEqual({ x: 0, z: 0 });
		expect(solo.avanzar(DT, 10)).toEqual([]);
	});

	test('la esquiva deja pasar el golpe solo en su ventana', () => {
		const probar = (esquivarAntes: number) => {
			let hecho = false;
			const { sucesos } = jugar(
				{
					ana: ({ m, id, p }) => {
						const g = m.pelea!.guardian;
						p.jugador.pos = { x: g.x, y: 0, z: g.z + 2 };
						const falta = 0.9 * PELEA.aviso - g.en;
						if (!hecho && g.estado === 'prepara' && g.ataque === 'barrido' && falta <= esquivarAntes) hecho = m.combatir(id, 'esquiva');
						return { x: 0, z: 0 };
					}
				},
				4.2
			);
			return sucesos.filter((s) => s.t === 'esquivo' || s.t === 'te-pegan').map((s) => s.t);
		};
		expect(probar(0.2)).toEqual(['esquivo']);
		expect(probar(0.9)).toEqual(['te-pegan']);
		expect(ESQUIVA.invulnerable).toBeLessThan(ESQUIVA.dura);
	});

	test('el ritmo del tajo no depende de cuántas veces se pulse', () => {
		const { sucesos } = jugar({ ana: ({ m, id }) => (m.combatir(id, 'tajo'), m.combatir(id, 'tajo'), { x: 0, z: 0 }) }, 3);
		expect(sucesos.filter((s) => s.t === 'tajo').length).toBeLessThanOrEqual(Math.ceil(3 / PELEA.ritmo) + 1);
	});

	test('con la pieza ganada no hay guardián que valga', () => {
		const m = new MundoAventura(MAPA_AVENTURA, aventuraV1().terreno, { ...aventuraNueva(), pieza: 'disponible' }, aventuraV1().inicio);
		m.entrar('ana', 'Ana', 0);
		expect(m.pelea).toBeNull();
		expect(m.combatir('ana', 'tajo')).toBe(false);
		expect(m.avanzar(DT, 1)).toEqual([]);
	});
});
