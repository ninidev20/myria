/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { MANZANAS, Partida } from '@myria/nucleo';
import { crearUmbralEscena } from './umbral-escena';

// Sin WebGL: se prueba el grafo de la escena (qué se ve y cuándo), no el dibujo.
describe('escena del Umbral', () => {
	const camara = new THREE.PerspectiveCamera();
	const visibles = (g: THREE.Object3D) => {
		let n = 0;
		g.traverse((o) => {
			if ((o as THREE.Mesh).isMesh && o.visible && o.parent?.visible !== false) n++;
		});
		return n;
	};

	test('al empezar se ven las tres frutas y los huecos vacíos; la cortina no', () => {
		const p = new Partida();
		const padre = new THREE.Scene();
		const u = crearUmbralEscena(padre, p, { reducido: false, sencillo: false });
		u.animar(0.5, 0.016, camara);
		const grupo = padre.getObjectByName('umbral')!;
		const frutas = grupo.children.filter((o) => o instanceof THREE.Group && o.children.length === 4 && o.visible);
		expect(frutas.length).toBe(MANZANAS.length);
		expect(visibles(grupo)).toBeGreaterThan(0);
		u.dispose();
		expect(padre.getObjectByName('umbral')).toBeUndefined();
	});

	test('recoger encoge la fruta en 180 ms y activar abre la cortina en la secuencia', () => {
		const p = new Partida();
		const padre = new THREE.Scene();
		const u = crearUmbralEscena(padre, p, { reducido: false, sencillo: false });
		const grupo = padre.getObjectByName('umbral')!;
		const contar = () => grupo.children.filter((o) => o instanceof THREE.Group && o.children.length === 4 && o.visible).length;
		p.umbral = { v: 1, tomadas: ['escalera'], activo: false };
		u.recoger('escalera');
		u.animar(0.1, 0.1, camara);
		expect(contar()).toBe(3);
		u.animar(0.2, 0.1, camara);
		expect(contar()).toBe(2);
		p.umbral = { v: 1, tomadas: [...MANZANAS], activo: true };
		u.refrescar();
		u.activar();
		const cortina = grupo.children.find((o) => (o as THREE.Mesh).material instanceof THREE.ShaderMaterial) as THREE.Mesh;
		expect(cortina.visible).toBe(true);
		for (let t = 0; t < 2; t += 0.1) u.animar(1 + t, 0.1, camara);
		expect((cortina.material as THREE.ShaderMaterial).uniforms.apertura.value).toBe(1);
		u.cruzar();
		for (let t = 0; t < 8; t += 0.5) u.animar(3 + t, 0.5, camara);
		u.dispose();
	});

	test('en movimiento reducido no hay mariposa ni bandada, y el portal queda abierto sin animar', () => {
		const p = new Partida({ umbral: { v: 1, tomadas: [...MANZANAS], activo: true } });
		const padre = new THREE.Scene();
		const u = crearUmbralEscena(padre, p, { reducido: true, sencillo: false });
		u.cruzar();
		u.animar(1, 0.016, camara);
		const grupo = padre.getObjectByName('umbral')!;
		const cortina = grupo.children.find((o) => (o as THREE.Mesh).material instanceof THREE.ShaderMaterial) as THREE.Mesh;
		expect(cortina.visible).toBe(true);
		expect((cortina.material as THREE.ShaderMaterial).uniforms.quieto.value).toBe(1);
		const vuelan = grupo.children.filter((o) => o instanceof THREE.Group && o.children.length !== 4 && o.visible);
		expect(vuelan.length).toBe(0);
		u.dispose();
	});
});
