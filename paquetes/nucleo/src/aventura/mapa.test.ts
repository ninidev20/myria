// El mundo `aventura-v1` recorrido con la física de verdad: si un camino se tapa o el barranco se
// puede saltar, falla aquí y no en la partida de nadie.
import { describe, expect, test } from 'bun:test';
import { decodificar, codificar, huella } from '../codigo';
import { estaLibre } from '../fisica';
import { seTocan } from '../caja';
import { Partida } from '../partida';
import { aventuraV1, CLARO, CLAVE_AVENTURA, cotaAventura, LUGARES, MAPA_AVENTURA, obstaculosAventura, PUENTE } from './mapa';

type P = { x: number; z: number };

/** Camina en línea recta de punto a punto, sin saltar. Devuelve si llegó a todos. */
function caminar(p: Partida, puntos: P[], saltar = false): boolean {
	for (const a of puntos) {
		let quieto = 0;
		const caidas = p.caidas;
		while (Math.hypot(a.x - p.jugador.pos.x, a.z - p.jugador.pos.z) > 0.3) {
			const { x, z } = p.jugador.pos;
			p.mirar(Math.atan2(-(a.x - x), -(a.z - z)), 0);
			p.mover({ adelante: 1, derecha: 0, saltar });
			p.avanzar(1 / 30);
			if (p.caidas !== caidas) return false;
			quieto = Math.hypot(p.jugador.pos.x - x, p.jugador.pos.z - z) < 0.01 ? quieto + 1 : 0;
			if (quieto > 10) return false;
		}
	}
	return true;
}

const PLAZA = { x: -14, z: 1 };
const nueva = (pieza: 'guardian' | 'disponible' | 'puesta' = 'guardian') => {
	const armada = aventuraV1();
	armada.obstaculos = obstaculosAventura({ pieza });
	return new Partida({ armada });
};

describe('el pueblo y sus caminos', () => {
	test('se aparece de pie en la plaza y la plantilla sale siempre igual', () => {
		const p = nueva();
		p.avanzar(0.1);
		expect(p.jugador.enSuelo).toBe(true);
		expect(p.jugador.pos.y).toBe(0);
		expect(p.caidas).toBe(0);
		expect(huella(codificar(aventuraV1().terreno))).toBe(huella(codificar(aventuraV1().terreno)));
		expect(new Partida({ plantilla: CLAVE_AVENTURA }).plantilla.clave).toBe(CLAVE_AVENTURA);
	});

	test('sin saltar se llega al comerciante, al solar, al claro y al puente', () => {
		expect(caminar(nueva(), [PLAZA, { x: -11, z: -4 }])).toBe(true);
		expect(caminar(nueva(), [{ x: -13.5, z: 5 }, { x: -15, z: 9 }, { x: -22, z: 11 }])).toBe(true);
		expect(caminar(nueva(), [PLAZA, { x: -14, z: -8 }, { x: CLARO.x, z: CLARO.z + 2 }])).toBe(true);
		expect(caminar(nueva(), [{ x: -14, z: 0 }, { x: 8, z: 0 }])).toBe(true);
	});

	test('cada cristal está en el suelo, libre, fuera de la plaza y del solar', () => {
		const p = nueva();
		const mundo = { terreno: p.terreno, obstaculos: p.plantilla.obstaculos };
		const solar = MAPA_AVENTURA.solares[0].caja;
		for (const { id, pos } of MAPA_AVENTURA.recursos) {
			expect(cotaAventura(Math.floor(pos.x), Math.floor(pos.z)), id).toBe(pos.y);
			expect(estaLibre({ ...pos }, mundo), id).toBe(true);
			expect(Math.hypot(pos.x - PLAZA.x, pos.z - PLAZA.z) > 12, id).toBe(true);
			expect(pos.x > solar.min.x - 1 && pos.x < solar.max.x + 1 && pos.z > solar.min.z - 1 && pos.z < solar.max.z + 1, id).toBe(false);
		}
	});

	test('el solar es terreno plano, vacío y sin nada de la aventura encima', () => {
		const p = nueva();
		const { min, max } = MAPA_AVENTURA.solares[0].caja;
		for (let x = min.x; x < max.x; x++)
			for (let z = min.z; z < max.z; z++) {
				expect(cotaAventura(x, z)).toBe(0);
				for (let y = 0; y < max.y; y++) expect(p.terreno.esSolido(x, y, z)).toBe(false);
			}
		expect(p.plantilla.obstaculos.some((o) => seTocan(o, MAPA_AVENTURA.solares[0].caja))).toBe(false);
	});
});

describe('el barranco y el puente', () => {
	test('con el puente roto no se cruza, ni saltando: se cae al río y se vuelve al pueblo', () => {
		for (const saltar of [false, true]) {
			const p = nueva();
			expect(caminar(p, [{ x: -14, z: 0 }, { x: 24, z: 0 }], saltar)).toBe(false);
			expect(p.caidas).toBe(1);
			expect(p.jugador.pos).toEqual(p.plantilla.inicio);
		}
	});

	test('no hay otro paso: de orilla a orilla siempre hay más de lo que se salta', () => {
		for (let z = -28; z < 22; z++) {
			let hueco = 0;
			for (let x = 5; x < 26; x++) if (cotaAventura(x, z) === null) hueco++;
			expect(hueco, `z=${z}`).toBeGreaterThan(6);
		}
	});

	test('reparado se cruza a pie y se llega bajo el arco hasta el mirador; las barandas no dejan caer', () => {
		const p = nueva('puesta');
		expect(caminar(p, [{ x: -14, z: 0 }, { x: 24, z: 0 }, { x: LUGARES.mirador.x - 0.5, z: 0 }])).toBe(true);
		expect(p.jugador.pos.y).toBe(2);
		const q = nueva('puesta');
		caminar(q, [{ x: -14, z: 0 }, { x: 14, z: 0 }]);
		expect(caminar(q, [{ x: 14, z: 5 }])).toBe(false);
		expect(q.caidas).toBe(0);
		expect(q.jugador.pos.z).toBeLessThan(PUENTE.medio);
	});
});

test('los bloques guardados caben de sobra y vuelven iguales', () => {
	const bytes = codificar(aventuraV1().terreno);
	expect(bytes.length).toBeLessThan(20_000);
	expect(huella(codificar(decodificar(bytes)))).toBe(huella(bytes));
});
