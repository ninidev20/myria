/// <reference types="bun" />
// Agacharse al borde, apuntar a la cara lateral y rayos que no salen de los ojos (paquete de
// controles de Arais, casos A01, A02 y A04 del lado del núcleo).
import { describe, expect, test } from 'bun:test';
import { caja, JUGADOR, MARFIL, Partida, Terreno, type Plantilla } from './index';

/** Una losa de 6 × 6 con la cara de arriba en y = 1, un escalón al oeste y vacío alrededor. */
function losa(extra?: (t: Terreno) => void): Plantilla {
	const terreno = new Terreno();
	for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) terreno.poner(x, 0, z, MARFIL);
	// Al oeste, un escalón un bloque más abajo (cara de arriba en y = 0).
	for (let z = 0; z < 6; z++) terreno.poner(-1, -1, z, MARFIL);
	extra?.(terreno);
	return {
		clave: 'prueba-losa',
		terreno,
		inicio: { x: 3, y: 1, z: 3 },
		mirada: 0,
		obstaculos: [],
		protegidas: new Set(),
		area: caja(-10, -10, -10, 20, 20, 20),
		limiteCaida: -30,
		decorado: { estilo: 'clasico', arbol: { base: { x: 0, y: 0, z: 0 }, altura: 0 }, cascada: { x: 0, z0: 0, z1: 0, arriba: 0, abajo: 0 } }
	};
}

function jugar(p: Partida, segundos: number) {
	for (let t = 0; t < segundos; t += 1 / 60) p.avanzar(1 / 60);
}

const lista = (extra?: (t: Terreno) => void) => {
	const p = new Partida({ armada: losa(extra) });
	jugar(p, 0.3);
	return p;
};

describe('agacharse al borde', () => {
	test('de pie se cae por el borde; agachado se queda pegado al borde', () => {
		const dePie = lista();
		dePie.mirar(-Math.PI / 2, 0); // mirando al este (+x)
		dePie.mover({ adelante: 1, derecha: 0, saltar: false });
		jugar(dePie, 2);
		expect(dePie.jugador.pos.y).toBeLessThan(0);

		const agachado = lista();
		agachado.mirar(-Math.PI / 2, 0);
		agachado.mover({ adelante: 1, derecha: 0, saltar: false, agachar: true });
		jugar(agachado, 3);
		expect(agachado.jugador.pos.y).toBe(1);
		expect(agachado.jugador.enSuelo).toBe(true);
		expect(agachado.agachado).toBe(true);
		// Sobresale del borde (x = 6) pero la huella sigue apoyada.
		expect(agachado.jugador.pos.x).toBeGreaterThan(6);
		expect(agachado.jugador.pos.x).toBeLessThan(6 + JUGADOR.ancho / 2);
	});

	test('en diagonal sobre la esquina no cae y sigue avanzando por el lado que tiene suelo', () => {
		const p = lista();
		p.jugador.pos = { x: 4, y: 1, z: 4 };
		p.mirar(-Math.PI * 0.75, 0); // hacia el sureste: +x y +z
		p.mover({ adelante: 1, derecha: 0, saltar: false, agachar: true });
		jugar(p, 3);
		expect(p.jugador.pos.y).toBe(1);
		expect(p.jugador.pos.x).toBeLessThan(6.3);
		expect(p.jugador.pos.z).toBeLessThan(6.3);
		expect(p.jugador.pos.x).toBeGreaterThan(5.8);
		expect(p.jugador.pos.z).toBeGreaterThan(5.8);
	});

	test('agachado se puede bajar un escalón de un bloque', () => {
		const p = lista();
		p.jugador.pos = { x: 1, y: 1, z: 3 };
		p.mirar(Math.PI / 2, 0); // al oeste (−x)
		p.mover({ adelante: 1, derecha: 0, saltar: false, agachar: true });
		jugar(p, 2);
		expect(p.jugador.pos.y).toBe(0);
		expect(p.jugador.pos.x).toBeLessThan(0);
	});

	test('no corrige una caída que ya empezó ni frena un salto', () => {
		const p = lista();
		p.jugador.pos = { x: 7.5, y: 1.5, z: 3 }; // ya en el aire, fuera de la losa
		p.jugador.enSuelo = false;
		p.mover({ adelante: 0, derecha: 0, saltar: false, agachar: true });
		jugar(p, 1);
		expect(p.jugador.pos.y).toBeLessThan(-2);

		const s = lista();
		s.mover({ adelante: 0, derecha: 0, saltar: true, agachar: true });
		s.avanzar(1 / 60);
		expect(s.jugador.vel.y).toBeGreaterThan(0);
	});

	test('bajo un techo bajo sigue agachado al soltar Shift, y se levanta al salir', () => {
		// Techo en y = 2.6..3.6: de pie (1.8) no cabe desde y = 1, agachado (1.5) sí.
		const p = lista((t) => {
			for (let x = 0; x < 3; x++) for (let z = 0; z < 6; z++) t.poner(x, 2, z, MARFIL);
		});
		p.jugador.pos = { x: 1.5, y: 1, z: 3 };
		// Con el techo en y = 2 (celda 2..3), ni agachado cabe: usamos uno más alto.
		for (let x = 0; x < 3; x++) for (let z = 0; z < 6; z++) p.terreno.poner(x, 2, z, 0);
		p.jugador.agachado = true;
		// Techo de verdad: un bloque cuya cara de abajo queda a 1,6 sobre los pies no es posible
		// con celdas enteras, así que bajamos el suelo: losa a y = 0 y techo en y = 2 con pies en 0.4.
		p.terreno.poner(1, 2, 3, MARFIL);
		p.jugador.pos = { x: 1.5, y: 0.45, z: 3.5 };
		expect(p.agachado).toBe(true);
		p.mover({ adelante: 0, derecha: 0, saltar: false, agachar: false });
		p.avanzar(1 / 60);
		expect(p.agachado).toBe(true);
		// Fuera del techo se puede levantar.
		p.jugador.pos = { x: 4.5, y: 1, z: 3.5 };
		p.avanzar(1 / 60);
		expect(p.agachado).toBe(false);
	});

	test('agachado el cuerpo y los ojos bajan', () => {
		const p = lista();
		const ojosDePie = p.ojos().y;
		p.mover({ adelante: 0, derecha: 0, saltar: false, agachar: true });
		p.avanzar(1 / 60);
		expect(p.ojos().y).toBeLessThan(ojosDePie);
	});
});

describe('apuntar a la cara lateral de una esquina', () => {
	test('agachado al borde, mirando abajo y atrás, el bloque va por la normal de la cara', () => {
		const p = lista();
		p.mirar(-Math.PI / 2, 0);
		p.mover({ adelante: 1, derecha: 0, saltar: false, agachar: true });
		jugar(p, 3);
		p.mover({ adelante: 0, derecha: 0, saltar: false, agachar: true });
		// Mira hacia el oeste (atrás) y muy abajo: ve la cara este (lateral) del bloque del borde.
		p.mirar(Math.PI / 2, -1.4);
		const previa = p.previa();
		expect(previa).not.toBeNull();
		expect(previa!.valido).toBe(true);
		expect(previa!.objetivo.normal).toEqual([1, 0, 0]);
		expect(previa!.celda).toEqual([6, 0, previa!.objetivo.celda[2]]);
		const r = p.poner(MARFIL);
		expect(r.ok).toBe(true);
		expect(p.terreno.leer(6, 0, previa!.objetivo.celda[2])).toBe(MARFIL);
		// No se movió ni cayó por poner.
		expect(p.jugador.pos.y).toBe(1);
	});

	test('rechaza el bloque dentro del cuerpo y fuera de alcance', () => {
		const p = lista();
		p.mirar(0, -Math.PI / 2 + 0.01); // mira a sus pies
		expect(p.previa()?.motivo).toBe('jugador');
		const lejos = lista();
		lejos.apuntarCon({ origen: { x: 3, y: 20, z: 3 }, dir: { x: 0, y: -1, z: 0 } });
		lejos.jugador.pos = { x: 3, y: 1, z: 3 };
		// La cara de arriba bajo el jugador está a ~1,6 de los ojos: vale.
		expect(lejos.objetivo()).not.toBeNull();
		lejos.apuntarCon({ origen: { x: 0.5, y: 20, z: 0.5 }, dir: { x: 0, y: -1, z: 0 } });
		lejos.jugador.pos = { x: 4.5, y: 1, z: 4.5 };
		// Esquina opuesta: a ~5,9 de los ojos, dentro del alcance.
		expect(lejos.objetivo()).not.toBeNull();
		lejos.jugador.pos = { x: 5.5, y: 4, z: 5.5 };
		expect(lejos.objetivo()).toBeNull();
	});

	test('un permiso puede prohibir editar fuera de una parcela', () => {
		const p = new Partida({ armada: losa(), permiso: (x) => x < 3 });
		jugar(p, 0.3);
		p.mirar(-Math.PI / 2, -0.9);
		expect(p.previa()?.motivo).toBe('bloqueado');
		expect(p.quitar()).toEqual({ ok: false, motivo: 'bloqueado' });
	});
});

describe('rayo desde la cámara (tercera persona)', () => {
	test('no se edita a través de una pared que tapa los ojos', () => {
		// Pared en x = 4 entre el jugador (x = 2) y la cámara del otro lado.
		const p = lista((t) => {
			for (let y = 1; y < 4; y++) for (let z = 0; z < 6; z++) t.poner(4, y, z, MARFIL);
		});
		p.jugador.pos = { x: 2, y: 1, z: 3 };
		// La cámara está detrás de la pared y apunta al suelo de su lado (x = 5).
		p.apuntarCon({ origen: { x: 5.5, y: 3, z: 3.5 }, dir: { x: 0, y: -1, z: 0 } });
		expect(p.objetivo()).toBeNull();
		expect(p.poner(MARFIL)).toEqual({ ok: false, motivo: 'sin-objetivo' });
		// Del lado del jugador sí.
		p.apuntarCon({ origen: { x: 2.5, y: 5, z: 1.5 }, dir: { x: 0, y: -1, z: 0 } });
		expect(p.objetivo()?.celda).toEqual([2, 0, 1]);
	});
});
