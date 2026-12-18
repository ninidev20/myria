import { describe, expect, test } from 'bun:test';
import {
	alturaFilo,
	alturaSalto,
	BARRIDO,
	CAMPANA,
	CARGA,
	castillo,
	enArco,
	enLineaCampana,
	ESQUIVA,
	FILO,
	momentoDeParar,
	nuevoCastillo,
	OLEADAS,
	pasoCastillo,
	POSTURA,
	QUIEBRASALA,
	REMATE,
	REMOLINO,
	SALA_CASTILLO,
	SALTO,
	saltarTutorial,
	SELLO_GUARDIAN,
	SPRINT,
	TIJERA,
	VIDA_HEROE,
	type Duende,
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

	test('esquivar lejos del golpe del duende también cuenta y el entrenamiento avanza', () => {
		const c = nuevoCastillo({ tutorial: true });
		c.duendes = [{ id: 99, tipo: 'pizarra', x: 0, z: c.heroe.z - 0.9, giro: 0, estado: 'prepara', en: 0.6 }];
		const sucesos = jugar(c, 0.3, { x: 0, z: 1, esquiva: true });
		expect(sucesos.some((s) => s.t === 'esquivaste')).toBe(true);
		expect(c.tutorial?.paso).toBe('parada');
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

/** Un duende al lado del héroe (por defecto, justo delante y corriendo). */
const duende = (c: Castillo, extra: Partial<Duende>): Duende => ({
	id: c.siguienteId++,
	tipo: 'musgo',
	x: 0,
	z: c.heroe.z - 0.9,
	giro: 0,
	estado: 'corre',
	en: 0,
	...extra
});

/** Juega paso a paso pidiendo a `decidir` la entrada de cada paso. */
function guiar(c: Castillo, segundos: number, decidir: (c: Castillo, i: number) => EntradaCastillo): Suceso[] {
	const todos: Suceso[] = [];
	for (let i = 0; i < Math.round(segundos / DT) && c.fase !== 'fin'; i++) {
		pasoCastillo(c, decidir(c, i), DT);
		todos.push(...c.sucesos);
	}
	return todos;
}

/** Rompe la guardia del guardián con una parada a tiempo (el héroe queda en el remate). */
function romperConParada(c: Castillo) {
	c.heroe.x = 0;
	c.heroe.z = c.guardian.z + 1.6;
	c.guardian.estado = 'prepara';
	c.guardian.ataque = 'barrido';
	c.guardian.en = BARRIDO.prepara - 0.1;
	jugar(c, 0.2, { x: 0, z: 0, parada: true });
	expect(c.remate?.paso).toBe(1);
}

describe('castillo: el guardián', () => {
	test('avisa antes del barrido: quieto, prepara y luego golpe', () => {
		const c = alDuelo();
		c.heroe.x = 0;
		c.heroe.z = c.guardian.z + 2;
		const avisos = jugar(c, BARRIDO.quieto + 0.05);
		expect(c.guardian.estado).toBe('prepara');
		expect(avisos).toContainEqual({ t: 'aviso-guardian', ataque: 'barrido' });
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

	test('cada tajo se nota: con la guardia alta llena la postura; abierto quita sello', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.estado = 'quieto';
		c.guardian.en = 0;
		const rebote = jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(rebote.some((s) => s.t === 'rebota')).toBe(true);
		expect(rebote).toContainEqual({ t: 'golpe-guardian', x: c.guardian.x, z: c.guardian.z, abierto: false });
		expect(c.guardian.golpeado).toBeGreaterThan(0);
		expect(c.guardian.postura).toBe(POSTURA.guardia);
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN);
		c.guardian.estado = 'repone';
		c.guardian.en = 0;
		const abierto = jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(abierto.some((s) => s.t === 'golpe-guardian' && s.abierto)).toBe(true);
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN - 1);
	});

	test('la postura llena le rompe la guardia y aparece el remate', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.postura = POSTURA.max - 1;
		const sucesos = jugar(c, 0.3, { x: 0, z: 0, tajo: true });
		expect(sucesos.some((s) => s.t === 'guardia-rota')).toBe(true);
		expect(sucesos).toContainEqual({ t: 'remate-paso', paso: 1 });
		expect(c.guardian.estado).toBe('quebrado');
		expect(c.heroe.accion).toBe('remate');
	});

	test('parar justo antes del golpe le rompe la guardia y empieza el remate', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.estado = 'prepara';
		c.guardian.en = BARRIDO.prepara - 0.1;
		expect(momentoDeParar(c)).toBe(true);
		const sucesos = jugar(c, 0.2, { x: 0, z: 0, parada: true });
		expect(sucesos).toContainEqual({ t: 'parada', contra: 'guardian' });
		expect(sucesos.some((s) => s.t === 'guardia-rota')).toBe(true);
		expect(c.remate?.paso).toBe(1);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		expect(c.heroe.carga).toBeGreaterThanOrEqual(CARGA.parada);
	});

	test('el remate: esquiva, ataque y repite; solo el remate rompe el sello', () => {
		const c = alDuelo();
		c.guardian.sello = 3;
		romperConParada(c);
		expect(c.remate?.final).toBe(true);
		// Pulsar el botón equivocado no cuenta (ni castiga).
		jugar(c, 0.1, { x: 0, z: 0, tajo: true });
		expect(c.remate?.paso).toBe(1);
		jugar(c, 0.1, { x: 0, z: 0, esquiva: true });
		expect(c.remate?.paso).toBe(2);
		jugar(c, 0.1, { x: 0, z: 0, tajo: true });
		expect(c.remate?.paso).toBe(3);
		const sucesos: Suceso[] = [];
		for (let i = 0; i < REMATE.toques; i++) sucesos.push(...jugar(c, 0.1, { x: 0, z: 0, tajo: true }));
		expect(sucesos).toContainEqual({ t: 'sello-estalla', final: true });
		expect(c.fase).toBe('fin');
		expect(c.guardian.sello).toBe(0);
		expect(c.guardian.estado).toBe('cae');
	});

	test('el paso 3 también se completa manteniendo el ataque', () => {
		const c = alDuelo();
		c.guardian.sello = 2;
		romperConParada(c);
		jugar(c, 0.1, { x: 0, z: 0, esquiva: true });
		jugar(c, 0.1, { x: 0, z: 0, tajo: true });
		guiar(c, REMATE.sostener + 0.1, () => ({ x: 0, z: 0, tajoSostenido: true }));
		expect(c.fase).toBe('fin');
	});

	test('si el remate no se completa, el duelo sigue sin castigo', () => {
		const c = alDuelo();
		romperConParada(c);
		const sucesos = jugar(c, REMATE.ventana + 0.1);
		expect(sucesos.some((s) => s.t === 'remate-falla')).toBe(true);
		expect(c.remate).toBeNull();
		expect(c.fase).toBe('duelo');
		expect(c.guardian.estado).toBe('repone');
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		expect(c.heroe.accion).toBe('libre');
	});

	test('con mucho sello el remate quita una parte y el duelo sigue', () => {
		const c = alDuelo();
		romperConParada(c);
		expect(c.remate?.final).toBe(false);
		jugar(c, 0.1, { x: 0, z: 0, esquiva: true });
		jugar(c, 0.1, { x: 0, z: 0, tajo: true });
		const sucesos: Suceso[] = [];
		for (let i = 0; i < REMATE.toques; i++) sucesos.push(...jugar(c, 0.1, { x: 0, z: 0, tajo: true }));
		expect(sucesos).toContainEqual({ t: 'sello-estalla', final: false });
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN - REMATE.daño);
		expect(c.fase).toBe('duelo');
	});

	test('los tajos no bajan el sello de 1: avisa que resiste', () => {
		const c = alDuelo();
		c.guardian.sello = 1;
		c.heroe.z = c.guardian.z + 1.6;
		c.guardian.estado = 'repone';
		c.guardian.en = 0;
		const sucesos = jugar(c, 0.4, { x: 0, z: 0, tajo: true });
		expect(sucesos.some((s) => s.t === 'sello-resiste')).toBe(true);
		expect(c.guardian.sello).toBe(1);
		expect(c.fase).toBe('duelo');
	});

	test('Quiebrasala: lejos elige el puñetazo al piso, avisa dónde cae y pega ahí', () => {
		const c = alDuelo();
		c.heroe.x = 0;
		c.heroe.z = c.guardian.z + 5;
		const avisos = jugar(c, BARRIDO.quieto + 0.05);
		expect(avisos).toContainEqual({ t: 'aviso-guardian', ataque: 'quiebrasala' });
		const b = c.guardian.blanco;
		expect(Math.hypot(b.x - c.guardian.x, b.z - c.guardian.z)).toBeLessThanOrEqual(QUIEBRASALA.lejos + 1e-9);
		const sucesos = jugar(c, QUIEBRASALA.prepara);
		expect(sucesos.some((s) => s.t === 'impacto-guardian' && s.ataque === 'quiebrasala')).toBe(true);
		expect(c.heroe.vida).toBe(VIDA_HEROE - 1);
	});

	test('Quiebrasala: si sales del anillo antes de que caiga, no te alcanza', () => {
		const c = alDuelo();
		c.heroe.x = 0;
		c.heroe.z = c.guardian.z + 5;
		jugar(c, BARRIDO.quieto + 0.05);
		c.heroe.x = 3.5;
		jugar(c, QUIEBRASALA.prepara);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('Campana partida: una línea hacia ti que se fija antes; de costado no te alcanza', () => {
		const g = { x: 0, z: 0, blanco: { x: 0, z: CAMPANA.largo } };
		expect(enLineaCampana(g, 0, 4)).toBe(true);
		expect(enLineaCampana(g, 2, 4)).toBe(false);
		expect(enLineaCampana(g, 0, -1)).toBe(false);

		const c = alDuelo();
		c.heroe.z = c.guardian.z + 4;
		c.guardian.ataque = 'campana';
		c.guardian.estado = 'prepara';
		c.guardian.en = 0;
		jugar(c, CAMPANA.fija + 0.05);
		const fija = { ...c.guardian.blanco };
		c.heroe.x = 2.2;
		jugar(c, 0.2);
		expect(c.guardian.blanco).toEqual(fija);
		jugar(c, CAMPANA.prepara - CAMPANA.fija);
		expect(c.guardian.estado).toBe('golpe');
		expect(c.heroe.vida).toBe(VIDA_HEROE);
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

	test('jugando con calma (esquivar cada ataque, pegar y hacer el remate) se termina', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 2;
		guiar(c, 240, (c, i) => {
			const g = c.guardian;
			const h = c.heroe;
			const e: EntradaCastillo = { x: 0, z: 0 };
			if (c.remate) {
				if (i % 6 === 0) {
					if (c.remate.paso === 1) e.esquiva = true;
					else e.tajo = true;
				}
				return e;
			}
			if (h.accion !== 'libre') return e;
			if (g.estado === 'prepara') {
				if (g.en > (g.ataque === 'barrido' ? BARRIDO.prepara : g.ataque === 'campana' ? CAMPANA.prepara : QUIEBRASALA.prepara) - 0.15) e.esquiva = true;
				return e;
			}
			const dx = g.x - h.x;
			const dz = g.z - h.z;
			if (Math.hypot(dx, dz) > 1.8) (e.x = dx / Math.hypot(dx, dz)), (e.z = dz / Math.hypot(dx, dz));
			else e.tajo = true;
			return e;
		});
		expect(c.fase).toBe('fin');
		expect(c.guardian.sello).toBe(0);
		// El guardián nunca se sale de su andén.
		expect(Math.hypot(c.guardian.x, c.guardian.z + 1.2)).toBeLessThan(1e-9);
	});
});

describe('castillo: los especiales del héroe', () => {
	test('la barra se llena pegando y sin carga no hay especiales', () => {
		const c = nuevoCastillo();
		c.duendes = [duende(c, { estado: 'prepara', en: 0 })];
		jugar(c, 0.3, { x: 0, z: 0, tajo: true });
		expect(c.heroe.carga).toBe(CARGA.tajo);
		c.duendes = [duende(c, {})];
		jugar(c, 0.1, { x: 0, z: 0, remolino: true });
		expect(c.heroe.accion).not.toBe('remolino');
		jugar(c, 0.1, { x: 0, z: 0, filo: true });
		expect(c.heroe.accion).not.toBe('filo');
	});

	test('Remolino de hierro: jala a los cercanos y los tumba en dos giros', () => {
		const c = nuevoCastillo();
		c.especial = Infinity;
		const h = c.heroe;
		h.carga = REMOLINO.coste;
		c.duendes = [
			duende(c, { x: h.x + 3.2, z: h.z }),
			duende(c, { x: h.x - 2, z: h.z - 1 }),
			duende(c, { x: h.x, z: h.z - 2.8, tipo: 'pizarra' })
		];
		const sucesos = jugar(c, REMOLINO.dura + 0.05, { x: 0, z: 0, remolino: true });
		expect(sucesos.some((s) => s.t === 'remolino')).toBe(true);
		expect(sucesos.filter((s) => s.t === 'remolino-golpe').length).toBe(2);
		expect(sucesos.filter((s) => s.t === 'duende-cae').length).toBe(3);
		expect(h.carga).toBe(0);
		expect(h.vida).toBe(VIDA_HEROE);
	});

	test('Filo relámpago: salta y cruza por los tres blancos más cercanos', () => {
		const c = nuevoCastillo();
		c.especial = Infinity;
		const h = c.heroe;
		h.carga = FILO.coste;
		c.duendes = [
			duende(c, { x: -3, z: h.z - 2 }),
			duende(c, { x: 0, z: h.z - 4 }),
			duende(c, { x: 3, z: h.z - 2.5 }),
			duende(c, { x: -6, z: -2 })
		];
		const desde = { x: h.x, z: h.z };
		const sucesos = jugar(c, FILO.dura + 0.05, { x: 0, z: 0, filo: true });
		expect(sucesos.filter((s) => s.t === 'filo-cruce').length).toBe(3);
		expect(sucesos.filter((s) => s.t === 'duende-cae').length).toBe(3);
		expect(c.duendes.filter((d) => d.estado !== 'cae').length).toBe(1);
		expect(Math.hypot(h.x - desde.x, h.z - desde.z)).toBeGreaterThan(2);
		expect(h.accion).toBe('libre');
		expect(alturaFilo(FILO.salto)).toBeGreaterThan(1.5);
		expect(alturaFilo(FILO.dura)).toBe(0);
	});

	test('en pleno especial no te pegan', () => {
		const c = nuevoCastillo();
		c.especial = Infinity;
		c.heroe.carga = FILO.coste;
		c.duendes = [duende(c, { estado: 'prepara', en: 0.6, x: 0.4 })];
		jugar(c, 0.3, { x: 0, z: 0, remolino: true });
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('Filo contra el guardián: le quita sello con la guardia alta y le rompe la postura', () => {
		const c = alDuelo();
		c.heroe.z = c.guardian.z + 3;
		c.heroe.carga = FILO.coste;
		const sucesos = jugar(c, FILO.dura, { x: 0, z: 0, filo: true });
		expect(sucesos.filter((s) => s.t === 'filo-cruce').length).toBe(3);
		expect(c.guardian.sello).toBe(SELLO_GUARDIAN - 3);
		expect(sucesos.some((s) => s.t === 'guardia-rota')).toBe(true);
		expect(c.remate?.paso).toBe(1);
	});

	test('Sprint: manteniendo el botón corre más rápido', () => {
		const a = nuevoCastillo();
		const b = nuevoCastillo();
		a.duendes = b.duendes = [];
		a.especial = b.especial = Infinity;
		guiar(a, 0.5, () => ({ x: 0, z: -1 }));
		guiar(b, 0.5, () => ({ x: 0, z: -1, correr: true }));
		expect(b.heroe.corriendo).toBe(true);
		expect(6.6 - b.heroe.z).toBeGreaterThan((6.6 - a.heroe.z) * (SPRINT / 4.2) * 0.95);
	});
});

describe('castillo: los especiales de la horda', () => {
	function conUno(oleada: number, x: number, z: number) {
		const c = nuevoCastillo();
		c.oleada = oleada;
		c.especial = 0;
		c.duendes = [duende(c, { x, z })];
		return c;
	}

	test('Asalto: avisa dónde cae, vuela y pega si te quedas', () => {
		const c = conUno(1, 5, 2);
		const h = c.heroe;
		const s = jugar(c, DT);
		expect(s).toContainEqual({ t: 'asalto' });
		const d = c.duendes[0];
		expect(d.estado).toBe('salta');
		expect(d.destino).toEqual({ x: h.x, z: h.z });
		const x0 = d.x;
		jugar(c, SALTO.aviso * 0.8);
		expect(alturaSalto(d.estado, d.en)).toBe(0);
		expect(d.x).toBe(x0);
		jugar(c, SALTO.aviso * 0.2 + SALTO.vuelo / 2);
		expect(alturaSalto(d.estado, d.en)).toBeGreaterThan(0.8);
		const cae = jugar(c, SALTO.vuelo);
		expect(cae.some((s) => s.t === 'aterriza')).toBe(true);
		expect(h.vida).toBe(VIDA_HEROE - 1);
		// Uno a la vez, con pausa.
		expect(c.especial).toBeGreaterThan(c.t + 4);
	});

	test('Asalto: si sales del anillo antes de que caiga, no te alcanza', () => {
		const c = conUno(1, 5, 2);
		jugar(c, DT);
		c.heroe.z -= SALTO.radio + 1.2;
		jugar(c, SALTO.aviso + SALTO.vuelo + 0.05);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('Tijera: dos embestidas que se cruzan donde estás; hacia atrás está la salida', () => {
		for (const salir of [false, true]) {
			const c = nuevoCastillo();
			c.oleada = 2;
			c.turnoEspecial = 1;
			c.especial = 0;
			const h = c.heroe;
			c.duendes = [duende(c, { x: -4, z: h.z - 3 }), duende(c, { x: 4, z: h.z - 3 })];
			const s = jugar(c, DT);
			expect(s).toContainEqual({ t: 'tijera' });
			expect(c.duendes.every((d) => d.estado === 'embiste')).toBe(true);
			if (salir) h.z += 2;
			jugar(c, TIJERA.aviso + TIJERA.carrera + 0.05);
			expect(h.vida).toBe(salir ? VIDA_HEROE : VIDA_HEROE - 1);
		}
	});
});

describe('castillo: el tutorial', () => {
	test('enseña a esquivar, parar y el especial, y después empieza la horda', () => {
		const c = nuevoCastillo({ tutorial: true });
		expect(c.fase).toBe('tutorial');
		const vistos: string[] = [];
		for (let i = 0; i < 60 * 40 && c.fase === 'tutorial'; i++) {
			const e: EntradaCastillo = { x: 0, z: 0 };
			const t = c.tutorial;
			if (t && c.heroe.accion === 'libre') {
				if (t.paso === 'esquiva' && c.duendes.some((d) => d.estado === 'prepara' && d.en > 0.6)) e.esquiva = true;
				if (t.paso === 'parada' && momentoDeParar(c)) e.parada = true;
				if (t.paso === 'especial' && c.heroe.carga >= FILO.coste) e.filo = true;
			}
			pasoCastillo(c, e, DT);
			for (const s of c.sucesos) if (s.t === 'tutorial') vistos.push(s.paso);
		}
		expect(vistos).toEqual(['parada', 'especial', 'listo']);
		expect(c.fase).toBe('horda');
		expect(c.duendes.length).toBe(OLEADAS[0].length);
		expect(c.heroe.vida).toBe(VIDA_HEROE);
	});

	test('en el tutorial los golpes no quitan vida', () => {
		const c = nuevoCastillo({ tutorial: true });
		const sucesos = jugar(c, 6);
		expect(sucesos).toContainEqual({ t: 'te-pegan', sinDaño: true });
		expect(c.heroe.vida).toBe(VIDA_HEROE);
		expect(c.tutorial?.paso).toBe('esquiva');
	});

	test('se puede saltar y empieza la horda', () => {
		const c = nuevoCastillo({ tutorial: true });
		jugar(c, 1);
		saltarTutorial(c);
		expect(c.fase).toBe('horda');
		expect(c.tutorial).toBeNull();
		expect(c.duendes.map((d) => d.tipo)).toEqual([...OLEADAS[0]]);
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
