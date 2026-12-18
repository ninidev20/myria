import { describe, expect, test } from 'bun:test';
import {
	ATURDIDO,
	BARRIDO,
	castillo,
	enArco,
	ESQUIVA,
	nuevoCastillo,
	OLEADAS,
	pasoCastillo,
	SALA_CASTILLO,
	SELLO_GUARDIAN,
	VIDA_HEROE,
	type Castillo,
	type EntradaCastillo,
	type Suceso
} from './castillo';

const DT = 1 / 60;
const QUIETO: EntradaCastillo = { x: 0, z: 0 };

/** Juega `segundos` con la misma entrada; las acciones solo se pulsan en el primer paso. */
function jugar(c: Castillo, segundos: number, e: EntradaCastillo = QUIETO): Suceso[] {
	const todos: Suceso[] = [];
	const pasos = Math.round(segundos / DT);
	for (let i = 0; i < pasos; i++) {
		pasoCastillo(c, i === 0 ? e : { x: e.x, z: e.z }, DT);
		todos.push(...c.sucesos);
	}
	return todos;
}

/** Deja la sala lista para el duelo, sin duendes. */
function alDuelo(): Castillo {
	const c = nuevoCastillo();
	c.duendes = [];
	c.oleada = OLEADAS.length - 1;
	pasoCastillo(c, QUIETO, DT);
	expect(c.fase).toBe('duelo');
	return c;
}

describe('castillo: el héroe', () => {
	test('empieza con la vida llena, en la horda y con la primera oleada', () => {
		const c = nuevoCastillo();
		expect(c.fase).toBe('horda');
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		expect(c.duendes.map((d) => d.tipo)).toEqual([...OLEADAS[0]]);
	});

	test('camina hacia donde se le pide y no sale de la sala', () => {
		const c = nuevoCastillo();
		c.duendes = [];
		c.oleada = 0;
		const antes = c.heroe.z;
		jugar(c, 0.5, { x: 0, z: -1 });
		expect(c.heroe.z).toBeLessThan(antes - 1.5);
		jugar(c, 8, { x: 1, z: 0 });
		expect(c.heroe.x).toBeLessThanOrEqual(SALA_CASTILLO.x1);
	});

	test('el tajo alcanza lo que tiene delante, no lo de atrás', () => {
		const h = { x: 0, z: 0, giro: 0 };
		expect(enArco(h, 0, -1.5)).toBe(true);
		expect(enArco(h, 0, 1.5)).toBe(false);
		expect(enArco(h, 0, -3)).toBe(false);
	});

	test('la esquiva sin dirección va hacia atrás y es intocable al principio', () => {
		const c = nuevoCastillo();
		c.duendes = [];
		const z = c.heroe.z;
		jugar(c, ESQUIVA.dura, { x: 0, z: 0, esquiva: true });
		// Mira hacia −Z, así que atrás es +Z (o se queda en la pared del fondo).
		expect(c.heroe.z).toBeGreaterThanOrEqual(Math.min(z + 0.5, SALA_CASTILLO.z1));
	});
});

describe('castillo: la horda', () => {
	test('un duende se para, avisa y después pega; el tajo a tiempo lo tumba antes', () => {
		const c = nuevoCastillo();
		c.duendes = [{ id: 99, tipo: 'musgo', x: 0, z: c.heroe.z - 0.9, giro: 0, estado: 'corre', en: 0 }];
		jugar(c, 0.1);
		expect(c.duendes[0].estado).toBe('prepara');
		const sucesos = jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(sucesos.some((s) => s.t === 'duende-cae')).toBe(true);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('si no haces nada, el duende pega después de avisar', () => {
		const c = nuevoCastillo();
		c.duendes = [{ id: 99, tipo: 'pizarra', x: 0, z: c.heroe.z - 0.9, giro: 0, estado: 'corre', en: 0 }];
		const antes = jugar(c, 0.5);
		expect(antes.some((s) => s.t === 'te-pegan')).toBe(false);
		const despues = jugar(c, 1);
		expect(despues.some((s) => s.t === 'te-pegan')).toBe(true);
		expect(c.heroe.vida).toBe(VIDA_HEROE - 1);
	});

	test('esquivar el golpe del duende no quita vida', () => {
		const c = nuevoCastillo();
		c.duendes = [{ id: 99, tipo: 'musgo', x: 0, z: c.heroe.z - 0.9, giro: 0, estado: 'prepara', en: 0.6 }];
		const sucesos = jugar(c, 0.2, { x: 1, z: 0, esquiva: true });
		expect(sucesos.some((s) => s.t === 'esquivaste')).toBe(true);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('al limpiar las tres oleadas despierta el guardián', () => {
		const c = nuevoCastillo();
		const vistas: number[] = [];
		for (let i = 0; i < OLEADAS.length; i++) {
			vistas.push(c.oleada);
			c.duendes = [];
			pasoCastillo(c, QUIETO, DT);
		}
		expect(vistas).toEqual([0, 1, 2]);
		expect(c.fase).toBe('duelo');
	});

	test('caer en la horda no termina nada: te levantas y se repite la oleada', () => {
		const c = nuevoCastillo();
		c.heroe.vida = 1;
		c.duendes = [{ id: 99, tipo: 'musgo', x: 0, z: c.heroe.z - 0.9, giro: 0, estado: 'prepara', en: 0.69 }];
		const sucesos = jugar(c, 0.1);
		expect(sucesos.some((s) => s.t === 'caes')).toBe(true);
		expect(c.caidas).toBe(1);
		const luego = jugar(c, 2);
		expect(luego.some((s) => s.t === 'te-levantas')).toBe(true);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		expect(c.fase).toBe('horda');
		expect(c.duendes.length).toBe(OLEADAS[0].length);
	});
});

describe('castillo: el guardián', () => {
	test('avisa antes del barrido: quieto, prepara y luego golpe', () => {
		const c = alDuelo();
		c.heroe.x = 0;
		c.heroe.z = c.guardian.z + 2;
		jugar(c, BARRIDO.quieto + 0.05);
		expect(c.guardian.estado).toBe('prepara');
		jugar(c, BARRIDO.prepara);
		expect(c.guardian.estado).toBe('golpe');
		expect(c.heroe.vida).toBe(VIDA_HEROE - 1);
	});

	test('lejos del alcance el barrido no llega', () => {
		const c = alDuelo();
		c.heroe.z = SALA_CASTILLO.z1;
		c.guardian.estado = 'prepara';
		c.guardian.en = BARRIDO.prepara - DT / 2;
		jugar(c, 0.1);
		expect(c.guardian.estado).toBe('golpe');
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('parar justo antes del golpe lo aturde y los tajos valen doble', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.estado = 'prepara';
		c.guardian.en = BARRIDO.prepara - 0.1;
		const sucesos = jugar(c, 0.2, { x: 0, z: 0, parada: true });
		expect(sucesos.some((s) => s.t === 'parada')).toBe(true);
		expect(c.guardian.estado).toBe('aturdido');
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN - 2);
	});

	test('pegarle mientras se prepara rebota; abierto sí entra', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.estado = 'quieto';
		c.guardian.en = 0;
		const rebote = jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(rebote.some((s) => s.t === 'rebota')).toBe(true);
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN);
		c.guardian.estado = 'repone';
		c.guardian.en = 0;
		jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN - 1);
	});

	test('caer en el duelo no cura el sello: el piso siempre se puede terminar', () => {
		const c = alDuelo();
		c.guardian.sello = 3;
		c.heroe.vida = 1;
		c.heroe.z = c.guardian.z + 2;
		c.guardian.estado = 'prepara';
		c.guardian.en = BARRIDO.prepara - DT / 2;
		jugar(c, 0.1);
		expect(c.heroe.accion).toBe('caido');
		jugar(c, 2);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		expect(c.guardian.sello).toBe(3);
		expect(c.fase).toBe('duelo');
	});

	test('romper el sello termina el piso', () => {
		const c = alDuelo();
		c.guardian.sello = 1;
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.estado = 'repone';
		c.guardian.en = 0;
		const sucesos = jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(sucesos.some((s) => s.t === 'fin')).toBe(true);
		expect(c.fase).toBe('fin');
	});

	test('jugando con calma (esquivar cada barrido y pegar al abrirse) se termina', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 2;
		let pasos = 0;
		while (c.fase !== 'fin' && pasos < 60 * 120) {
			const g = c.guardian;
			const e: EntradaCastillo = { x: 0, z: 0 };
			if (g.estado === 'prepara' && g.en > BARRIDO.prepara - 0.15 && c.heroe.accion === 'libre') e.esquiva = true;
			if ((g.estado === 'repone' || g.estado === 'aturdido') && c.heroe.accion === 'libre') {
				const dz = g.z - c.heroe.z;
				if (Math.abs(dz) > 1.6) e.z = Math.sign(dz);
				else e.tajo = true;
			}
			pasoCastillo(c, e, DT);
			pasos++;
		}
		expect(c.fase).toBe('fin');
		// El guardián nunca queda aturdido para siempre ni se sale de su andén.
		expect(Math.abs(c.guardian.x)).toBeLessThanOrEqual(4);
		expect(ATURDIDO).toBeGreaterThan(1);
	});
});

describe('castillo: la ronda', () => {
	test('solo guarda el resultado, una vez', () => {
		const e = castillo.crear(castillo.configurar({}), [{ id: 'a', apodo: 'A', color: 0 }], 1, 0);
		expect(castillo.terminada(e)).toBe(false);
		const a = castillo.leerAccion({ t: 'fin', segundos: 93.4, caidas: 2 })!;
		const fin = castillo.aplicar(e, 'a', a, 0)!;
		expect(fin.resultado).toEqual({ segundos: 93.4, caidas: 2 });
		expect(castillo.terminada(fin)).toBe(true);
		expect(castillo.aplicar(fin, 'a', a, 0)).toBeNull();
		expect(castillo.leerAccion({ t: 'otra' })).toBeNull();
	});
});
