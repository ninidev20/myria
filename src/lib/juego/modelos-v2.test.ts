/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARBOL_V2, ARBOL_V2_LIVIANO, ARCO_V2, arbolPara, RUTA_MODELOS_V2 } from './modelos-v2';

const carpeta = `static${RUTA_MODELOS_V2}`;
const leer = async (nombre: string) => {
	const b = readFileSync(`${carpeta}/${nombre}`);
	const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
	gltf.scene.updateMatrixWorld(true);
	return { escena: gltf.scene, caja: new THREE.Box3().setFromObject(gltf.scene), bytes: b.byteLength };
};

describe('modelos v2 del árbol y el arco', () => {
	test('en celular se baja el árbol liviano y en PC el completo, nunca los dos', () => {
		expect(arbolPara('bajo')).toBe(ARBOL_V2_LIVIANO);
		expect(arbolPara('medio')).toBe(ARBOL_V2_LIVIANO);
		expect(arbolPara('alto')).toBe(ARBOL_V2);
	});

	test('solo se publican los tres GLB que se usan (sin .blend, vistas ni césped de referencia)', () => {
		expect(readdirSync(carpeta).sort()).toEqual([ARBOL_V2_LIVIANO, ARBOL_V2, ARCO_V2].sort());
	});

	test('el arco nuevo encaja en el del kit: 4,4 m de ancho, 0,65 de fondo y apoyado en su cota', async () => {
		const { escena, caja, bytes } = await leer(ARCO_V2);
		expect(escena.getObjectByName('Umbral_Arco')).toBeDefined();
		expect(caja.max.x - caja.min.x).toBeCloseTo(4.4, 1);
		expect(caja.max.z - caja.min.z).toBeCloseTo(0.65, 1);
		expect(caja.min.y).toBeCloseTo(0, 2);
		// Tan alto como el arco viejo (3,72 m): los huecos de las manzanitas siguen en la piedra.
		expect(caja.max.y).toBeGreaterThan(3.5);
		expect(caja.max.y).toBeLessThan(4);
		expect(bytes).toBeLessThan(64 * 1024);
	});

	test('los dos árboles tienen tronco y copa, con las raíces apenas bajo el suelo', async () => {
		for (const nombre of [ARBOL_V2, ARBOL_V2_LIVIANO]) {
			const { escena, caja } = await leer(nombre);
			expect(escena.getObjectByName('Umbral_Tronco')).toBeDefined();
			expect(escena.getObjectByName('Umbral_Copa')).toBeDefined();
			// No se sube el árbol: el pivote es el pie del tronco y las raíces entran ~0,3 m.
			expect(caja.min.y).toBeGreaterThan(-0.35);
			expect(caja.min.y).toBeLessThan(0);
			expect(caja.max.y).toBeLessThan(6.5);
			expect(Math.max(-caja.min.x, caja.max.x, -caja.min.z, caja.max.z)).toBeLessThan(3.2);
		}
	});

	test('el árbol liviano pesa mucho menos que el completo', async () => {
		const liviano = await leer(ARBOL_V2_LIVIANO);
		const completo = await leer(ARBOL_V2);
		expect(liviano.bytes).toBeLessThan(48 * 1024);
		expect(liviano.bytes * 3).toBeLessThan(completo.bytes);
	});
});
