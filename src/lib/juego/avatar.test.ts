/// <reference types="bun" />
import { beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { ARCHIVO_FIGURA, cargarDesdeBytes, RECAMBIOS, RUTA_AVATAR } from './figura-v2';
import { crearAvatar, type Avatar } from './avatar';

// Una url propia para estas pruebas: la caché de figura-v2 es por ruta.
const url = (r: string) => `prueba-avatar:${r}`;
beforeAll(async () => {
	for (const n of [ARCHIVO_FIGURA, RECAMBIOS.pelo.opciones[1].archivo, RECAMBIOS.chaqueta.opciones[1].archivo])
		await cargarDesdeBytes(url, n, readFileSync(`static${RUTA_AVATAR}/${n}`));
});

const tick = () => new Promise((r) => setTimeout(r, 0));
async function listo(a: Avatar) {
	a.objeto.visible = true;
	a.animar(1 / 60);
	for (let i = 0; i < 20 && a.figura() !== 'v2'; i++) await tick();
}
const figuraDe = (a: Avatar) => a.objeto.getObjectByName('figura-v2');

describe('avatar de cada jugador', () => {
	test('sin url (el Castillo) se queda con los bloques y no baja nada', () => {
		const a = crearAvatar({ color: '#2E8C86' });
		a.objeto.visible = true;
		a.animar(1 / 60);
		expect(a.figura()).toBe('bloques');
		a.dispose();
	});

	test('no baja el v2 mientras no se ve (primera persona): el arranque no espera nada', async () => {
		const a = crearAvatar({ url });
		a.objeto.visible = false;
		a.animar(1 / 60);
		await tick();
		expect(a.figura()).toBe('bloques');
		a.dispose();
	});

	test('al verse pasa de los bloques al avatar v2, y un atuendo clásico va por encima', async () => {
		const a = crearAvatar({ url });
		await listo(a);
		expect(a.figura()).toBe('v2');
		expect(figuraDe(a)?.visible).toBe(true);
		a.vestir(new THREE.Group());
		expect(a.figura()).toBe('atuendo');
		expect(figuraDe(a)?.visible).toBe(false);
		a.vestir(null);
		expect(a.figura()).toBe('v2');
		a.dispose();
	});

	test('la transparencia de tercera persona llega a la figura', async () => {
		const a = crearAvatar({ url });
		await listo(a);
		a.opacidad(0.4);
		figuraDe(a)!.traverse((o) => {
			const m = o as THREE.Mesh;
			if (m.isMesh && m.visible) expect((m.material as THREE.Material).opacity).toBeCloseTo(0.4);
		});
		a.dispose();
	});

	test('los demás caminan cuando cambian de lugar y respiran cuando se quedan', async () => {
		const a = crearAvatar({ color: '#E07A5F', url });
		await listo(a);
		let x = 0;
		for (let i = 0; i < 30; i++) {
			x += 0.07;
			a.colocar({ x, y: 0, z: 0 }, 0, false);
			a.animar(1 / 60);
		}
		expect(caminando(a)).toBe(true);
		for (let i = 0; i < 60; i++) {
			a.colocar({ x, y: 0, z: 0 }, 0, false);
			a.animar(1 / 60);
		}
		expect(caminando(a)).toBe(false);
		a.dispose();
	});

	test('los recambios del armario cambian el pelo del propio, sin tocar al de otro jugador', async () => {
		const propio = crearAvatar({ url });
		const otro = crearAvatar({ color: '#4A9FD8', url });
		await listo(propio);
		await listo(otro);
		propio.recambios({ pelo: 1, chaqueta: 0 });
		for (let i = 0; i < 20; i++) await tick();
		const pelos = (a: Avatar) => {
			const l: THREE.Object3D[] = [];
			figuraDe(a)!.traverse((o) => o.userData.slot === 'Pelo' && o.visible && l.push(o));
			return l;
		};
		expect(pelos(propio)).toHaveLength(1);
		expect(pelos(otro)).toHaveLength(1);
		expect(pelos(propio)[0].type).toBe('Group');
		expect(pelos(propio)[0]).not.toBe(pelos(otro)[0]);
		// El recambio no es el módulo del archivo original (ese quedó oculto).
		let ocultos = 0;
		figuraDe(propio)!.traverse((o) => o.userData.slot === 'Pelo' && !o.visible && ocultos++);
		expect(ocultos).toBe(1);
		propio.dispose();
		otro.dispose();
	});
});

/** Si el avatar está con el ciclo de Caminar: un pie adelante del otro (la marcha va por z). */
function caminando(a: Avatar): boolean {
	const pies: THREE.Vector3[] = [];
	a.objeto.updateMatrixWorld(true);
	a.objeto.traverse((o) => {
		if ((o as THREE.Bone).isBone && /^Foot/.test(o.name)) pies.push(o.getWorldPosition(new THREE.Vector3()));
	});
	return Math.abs(pies[0].z - pies[1].z) > 0.12;
}
