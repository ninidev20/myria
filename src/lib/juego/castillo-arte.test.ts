/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BARRIDO } from '@myria/nucleo';
import { ARTE_CASTILLO, ataqueDuende, clipHeroe, ORDEN_DE_CARGA, RUTA_CASTILLO } from './castillo-arte';
import { alturaSuelas, huesosGuardian, poseBarrido, reposar, tiempoBarrido } from './guardian-barrido';

const carpeta = `static${RUTA_CASTILLO}`;
const leer = async (nombre: string) => {
	const crudo = readFileSync(`${carpeta}/${nombre}`);
	const b = gunzipSync(crudo);
	const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
	gltf.scene.updateMatrixWorld(true);
	return { gltf, comprimido: crudo.byteLength };
};

describe('arte del castillo', () => {
	test('solo se publican los seis GLB comprimidos que se usan (sin .blend, vistas ni generadores)', () => {
		expect(readdirSync(carpeta).sort()).toEqual([...ORDEN_DE_CARGA].sort());
		expect(ORDEN_DE_CARGA.every((n) => n.endsWith('.glb.gz'))).toBe(true);
	});

	test('todo el castillo pesa menos de 900 KB comprimido y la sala va al final', () => {
		const total = ORDEN_DE_CARGA.reduce((t, n) => t + readFileSync(`${carpeta}/${n}`).byteLength, 0);
		expect(total).toBeLessThan(900 * 1024);
		expect(ORDEN_DE_CARGA.at(-1)).toBe(ARTE_CASTILLO.sala);
		expect(ORDEN_DE_CARGA[0]).toBe(ARTE_CASTILLO.heroe);
	});

	test('cada modelo trae los clips que la pantalla pide', async () => {
		const clips = async (n: string) => (await leer(n)).gltf.animations.map((a) => a.name);
		expect(await clips(ARTE_CASTILLO.heroe)).toEqual(expect.arrayContaining(['Idle', 'Run', 'Slash', 'Dodge', 'Parry', 'Hit']));
		expect(await clips(ARTE_CASTILLO.guardian)).toEqual(expect.arrayContaining(['Idle', 'Stagger']));
		for (const n of Object.values(ARTE_CASTILLO.duendes))
			expect(await clips(n)).toEqual(expect.arrayContaining(['Idle', 'Run', 'Attack', 'Hit']));
	});

	test('la sala tiene el piso a la altura 0 y el muro detrás del guardián', async () => {
		const { gltf } = await leer(ARTE_CASTILLO.sala);
		const piso = new THREE.Box3().setFromObject(gltf.scene.getObjectByName('Sala_Piso')!);
		expect(piso.max.y).toBeCloseTo(0, 1);
		expect(piso.min.x).toBeLessThan(-7.9);
		expect(piso.max.z).toBeGreaterThan(8.5);
	});
});

describe('clips según lo que pasa en la partida', () => {
	test('cada acción tiene su clip y los golpes van al tiempo de la partida', () => {
		expect(clipHeroe({ accion: 'libre', en: 0 }, false)).toEqual({ clip: 'Idle', fraccion: null });
		expect(clipHeroe({ accion: 'libre', en: 0 }, true)).toEqual({ clip: 'Run', fraccion: null });
		expect(clipHeroe({ accion: 'tajo', en: 0.18 }, true).clip).toBe('Slash');
		expect(clipHeroe({ accion: 'tajo', en: 0.18 }, true).fraccion).toBeCloseTo(0.5, 1);
		expect(clipHeroe({ accion: 'esquiva', en: 0 }, true).clip).toBe('Dodge');
		expect(clipHeroe({ accion: 'parada', en: 9 }, false)).toEqual({ clip: 'Parry', fraccion: 1 });
		expect(clipHeroe({ accion: 'caido', en: 0.2 }, false)).toEqual({ clip: 'Hit', fraccion: 1 });
	});

	test('el duende se queda en la carga mientras anuncia y suelta en el golpe', () => {
		expect(ataqueDuende('prepara', 0.35, 0.7)).toBeCloseTo(0.2);
		expect(ataqueDuende('prepara', 2, 0.7)).toBe(0.4);
		expect(ataqueDuende('golpe', 0.25, 0.7)).toBe(1);
		expect(ataqueDuende('corre', 1, 0.7)).toBeNull();
	});
});

describe('barrido del guardián con apoyo real', () => {
	test('las suelas no se despegan ni se hunden en todo el barrido', async () => {
		const { gltf } = await leer(ARTE_CASTILLO.guardian);
		const raiz = new THREE.Group();
		raiz.add(gltf.scene);
		raiz.position.set(0, 0, -1.2);
		raiz.rotation.y = 0.7;
		raiz.updateMatrixWorld(true);
		const h = huesosGuardian(gltf.scene)!;
		expect(h).toBeDefined();
		const pasos: number[] = [];
		for (const [estado, dura] of [['prepara', BARRIDO.prepara], ['golpe', BARRIDO.golpe], ['repone', BARRIDO.repone]] as const)
			for (let en = 0; en <= dura; en += 0.05) pasos.push(tiempoBarrido(estado, en)!);
		expect(pasos[0]).toBeGreaterThan(0.2);
		for (const t of pasos) {
			reposar(h);
			poseBarrido(h, t);
			gltf.scene.updateMatrixWorld(true);
			for (const y of alturaSuelas(gltf.scene)) {
				expect(y).toBeGreaterThan(-0.05);
				expect(y).toBeLessThan(0.08);
			}
		}
	});

	test('quieto, aturdido y en el barrido la cadera no salta (misma postura anclada)', async () => {
		const { gltf } = await leer(ARTE_CASTILLO.guardian);
		const h = huesosGuardian(gltf.scene)!;
		const cadera = gltf.scene.getObjectByName('Cadera')!;
		const altura = (t: number) => {
			reposar(h);
			poseBarrido(h, t);
			gltf.scene.updateMatrixWorld(true);
			for (const y of alturaSuelas(gltf.scene)) expect(Math.abs(y)).toBeLessThan(0.08);
			return cadera.position.y;
		};
		const quieto = altura(0);
		expect(Math.abs(altura(tiempoBarrido('prepara', 0)!) - quieto)).toBeLessThan(0.02);
		expect(Math.abs(altura(2.6) - quieto)).toBeLessThan(0.02);
		expect(Math.abs(altura(tiempoBarrido('repone', BARRIDO.repone)!) - quieto)).toBeLessThan(0.02);
	});
});
