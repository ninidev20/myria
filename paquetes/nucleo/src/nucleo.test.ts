/// <reference types="bun" />
// Pruebas del primer paseo (Isla Umbral) desde la interfaz de partida, sin navegador.
import { describe, expect, test } from 'bun:test';
import {
	AMBAR,
	CAMINO,
	codificar,
	decodificar,
	ErrorDeTerreno,
	huella,
	JADE,
	MARFIL,
	NIVEL,
	Partida,
	Terreno,
	VIDRIO
} from './index';

/** Avanza la partida `segundos` en pasos de 1/60, como el bucle del juego. */
function jugar(p: Partida, segundos: number, alPaso?: () => boolean | void) {
	for (let t = 0; t < segundos; t += 1 / 60) {
		p.avanzar(1 / 60);
		if (alPaso?.()) return;
	}
}

const quieto = { adelante: 0, derecha: 0, saltar: false };
const alFrente = { adelante: 1, derecha: 0, saltar: false };

function asentada() {
	const p = new Partida({ plantilla: 'isla-umbral' });
	jugar(p, 0.5);
	return p;
}

describe('Isla Umbral', () => {
	test('el jugador aparece de pie sobre la plataforma, mirando al arco', () => {
		const p = asentada();
		expect(p.jugador.enSuelo).toBe(true);
		expect(p.jugador.pos.y).toBe(p.plantilla.inicio.y);
		expect(p.jugador.pos.y).toBe(NIVEL.bajo + 2);
		expect(p.giro).toBe(0);
		// Enfrente (al norte), sobre el camino, está el arco de piedra.
		expect(p.terreno.leer(CAMINO.desde, NIVEL.alto + 1, 3)).toBe(MARFIL);
		expect(p.terreno.leer(14, NIVEL.alto + 5, 3)).toBe(MARFIL);
		expect(p.terreno.leer(14, NIVEL.alto + 1, 3)).toBe(0);
	});

	test('tiene la explanada de ámbar, el agua del canal y superficie jade', () => {
		const t = new Partida({ plantilla: 'isla-umbral' }).terreno;
		expect(t.leer(22, NIVEL.alto, 4)).toBe(AMBAR);
		expect(t.leer(24, NIVEL.medio, 11)).toBe(VIDRIO);
		expect(t.leer(5, NIVEL.medio, 12)).toBe(JADE);
	});

	test('cabe en unos 28 × 24 bloques', () => {
		const [min, max] = new Partida({ plantilla: 'isla-umbral' }).terreno.limites()!;
		expect(max[0] - min[0] + 1).toBeLessThanOrEqual(28);
		expect(max[2] - min[2] + 1).toBeLessThanOrEqual(24);
	});
});

describe('primer paseo', () => {
	test('el camino sube las tres alturas hasta el arco sin saltar', () => {
		const p = asentada();
		p.mover(alFrente);
		let salto = false;
		jugar(p, 6, () => {
			if (p.jugador.vel.y > 1) salto = true;
			return p.jugador.pos.z < 4.6;
		});
		expect(salto).toBe(false);
		expect(p.jugador.pos.y).toBe(NIVEL.alto + 1);
		expect(p.jugador.pos.z).toBeLessThan(4.7);
		expect(p.jugador.pos.x).toBeCloseTo(14.5, 5);
	});

	test('una pared de dos bloques no se atraviesa ni se sube caminando', () => {
		const p = asentada();
		p.jugador.pos = { x: 5.5, y: NIVEL.bajo + 1, z: 19.5 };
		jugar(p, 0.3);
		p.mover(alFrente);
		jugar(p, 3);
		expect(p.jugador.pos.y).toBe(NIVEL.bajo + 1);
		expect(p.jugador.pos.z).toBeGreaterThan(16.29);
	});

	test('saltar sube un poco más de un bloque y vuelve al suelo', () => {
		const p = asentada();
		p.mover({ ...quieto, saltar: true });
		let alto = 0;
		jugar(p, 0.25, () => void (alto = Math.max(alto, p.jugador.pos.y)));
		p.mover(quieto);
		jugar(p, 1.5, () => void (alto = Math.max(alto, p.jugador.pos.y)));
		const piso = p.plantilla.inicio.y;
		expect(alto - piso).toBeGreaterThan(1.1);
		expect(alto - piso).toBeLessThan(1.6);
		expect(p.jugador.pos.y).toBe(piso);
		expect(p.jugador.enSuelo).toBe(true);
	});

	test('el tronco del árbol tiene colisión', () => {
		const p = asentada();
		p.jugador.pos = { x: 4.5, y: NIVEL.medio + 1, z: 14.5 };
		jugar(p, 0.3);
		p.mover(alFrente); // hacia el norte, contra el tronco en z 11–12
		jugar(p, 3);
		expect(p.jugador.pos.z).toBeGreaterThan(12.29);
	});

	test('caer bajo la isla devuelve al punto inicial', () => {
		const p = asentada();
		p.mirar(-Math.PI / 2, 0); // mirar al este y caminar hasta caer por el borde
		p.mover(alFrente);
		jugar(p, 12, () => p.caidas > 0);
		expect(p.caidas).toBe(1);
		expect(p.jugador.pos).toEqual(p.plantilla.inicio);
		expect(p.giro).toBe(0);
	});
});

describe('construir', () => {
	/** Un jugador fuera de la plataforma, en la explanada, mirando al suelo delante de él. */
	function enLaExplanada() {
		const p = asentada();
		p.jugador.pos = { x: 22.5, y: NIVEL.alto + 1, z: 6.5 };
		jugar(p, 0.3);
		p.mirar(0, -0.9);
		return p;
	}

	test('apuntar marca el bloque del suelo y la cara de arriba', () => {
		const obj = enLaExplanada().objetivo();
		expect(obj).not.toBeNull();
		expect(obj!.celda[1]).toBe(NIVEL.alto);
		expect(obj!.normal).toEqual([0, 1, 0]);
	});

	test('poner coloca el material escogido en la cara apuntada', () => {
		const p = enLaExplanada();
		const obj = p.objetivo()!;
		const r = p.poner(AMBAR);
		expect(r).toEqual({ ok: true, celda: [obj.celda[0], NIVEL.alto + 1, obj.celda[2]] });
		expect(p.terreno.leer(obj.celda[0], NIVEL.alto + 1, obj.celda[2])).toBe(AMBAR);
		expect(p.cambios().length).toBeGreaterThan(0);
		expect(p.cambios()).toEqual([]);
	});

	test('un cambio en la esquina de un sector vuelve a dibujar también los sectores en diagonal', () => {
		const p = enLaExplanada();
		p.cambios();
		// El césped con volumen se redondea mirando las 26 celdas de alrededor.
		(p as unknown as { cambiar(x: number, y: number, z: number, v: number): void }).cambiar(15, 15, 15, AMBAR);
		const lista = p.cambios();
		expect(lista).toContain('1,1,1');
		expect(lista).toContain('0,0,0');
		expect(lista.length).toBe(8);
	});

	test('quitar borra el bloque apuntado', () => {
		const p = enLaExplanada();
		const obj = p.objetivo()!;
		expect(p.quitar().ok).toBe(true);
		expect(p.terreno.leer(...obj.celda)).toBe(0);
	});

	test('no se puede poner un bloque dentro del jugador', () => {
		const p = enLaExplanada();
		p.mirar(0, -Math.PI / 2 + 0.01); // justo a sus pies
		const antes = p.terreno.contar();
		expect(p.poner(MARFIL)).toEqual({ ok: false, motivo: 'jugador' });
		expect(p.terreno.contar()).toBe(antes);
	});

	test('la plataforma de aparición no se puede quitar', () => {
		const p = asentada();
		p.mirar(0, -Math.PI / 2 + 0.01);
		expect(p.quitar()).toEqual({ ok: false, motivo: 'protegido' });
	});

	test('mirando al cielo no hay nada que poner ni quitar', () => {
		const p = asentada();
		p.mirar(0, 1.4);
		expect(p.poner(MARFIL)).toEqual({ ok: false, motivo: 'sin-objetivo' });
		expect(p.quitar()).toEqual({ ok: false, motivo: 'sin-objetivo' });
	});

	test('el tronco tapa: no se construye dentro ni a través de él', () => {
		const p = asentada();
		p.jugador.pos = { x: 4.5, y: NIVEL.medio + 1, z: 13.5 };
		jugar(p, 0.3);
		p.mirar(0, -0.15);
		expect(p.objetivo()).toBeNull();
	});
});

describe('guardar y volver a abrir', () => {
	test('los cambios siguen ahí al reabrir, con el mismo hash', () => {
		const p = asentada();
		p.jugador.pos = { x: 22.5, y: NIVEL.alto + 1, z: 6.5 };
		jugar(p, 0.3);
		p.mirar(0, -0.9);
		const puesto = p.poner(VIDRIO);
		expect(puesto.ok).toBe(true);
		const bytes = p.guardar();

		const otra = new Partida({ plantilla: 'isla-umbral', bloques: bytes });
		const [x, y, z] = (puesto as { celda: [number, number, number] }).celda;
		expect(otra.terreno.leer(x, y, z)).toBe(VIDRIO);
		expect(huella(otra.guardar())).toBe(huella(bytes));
		expect(otra.terreno.contar()).toBe(p.terreno.contar());
	});

	test('un mundo sin cambios guarda lo mismo que la isla nueva', () => {
		expect(huella(new Partida({ plantilla: 'isla-umbral' }).guardar())).toBe(huella(new Partida({ plantilla: 'isla-umbral' }).guardar()));
	});

	test('codificar y decodificar es exacto con huecos y coordenadas negativas', () => {
		const t = new Terreno();
		t.poner(-3, -20, 5, 2);
		t.poner(40, 7, -9, 6);
		t.poner(0, 0, 0, 1);
		const bytes = codificar(t);
		const otro = decodificar(bytes);
		expect(otro.leer(-3, -20, 5)).toBe(2);
		expect(otro.leer(40, 7, -9)).toBe(6);
		expect(otro.contar()).toBe(3);
		expect(codificar(otro)).toEqual(bytes);
	});

	test('bytes ajenos o dañados no se abren', () => {
		expect(() => decodificar(new Uint8Array([1, 2, 3, 4]))).toThrow(ErrorDeTerreno);
		const bytes = new Partida({ plantilla: 'isla-umbral' }).guardar();
		expect(() => decodificar(bytes.slice(0, bytes.length - 3))).toThrow(ErrorDeTerreno);
		const malo = bytes.slice();
		malo[malo.length - 1] = 99; // material que no existe
		expect(() => decodificar(malo)).toThrow(ErrorDeTerreno);
	});
});
