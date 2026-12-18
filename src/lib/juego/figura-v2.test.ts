/// <reference types="bun" />
import { beforeAll, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { JUGADOR } from '@myria/nucleo';
import {
	ARCHIVO_FIGURA,
	cargarDesdeBytes,
	CLIPS,
	crearFiguraV2,
	DURACION,
	elegirClip,
	modulosDe,
	QUIETO,
	RECAMBIOS,
	RUTA_AVATAR,
	SLOTS,
	SLOTS_CHAQUETA,
	SLOTS_DE,
	tenirChaqueta,
	type FiguraV2
} from './figura-v2';
import { archivosDeOpciones } from './recambios-v2';

const carpeta = `static${RUTA_AVATAR}`;
const url = (r: string) => r;
const abrir = (n: string) => cargarDesdeBytes(url, n, readFileSync(`${carpeta}/${n}`));
let base: GLTF;
let melena: GLTF;
let larga: GLTF;
beforeAll(async () => {
	base = await abrir(ARCHIVO_FIGURA);
	melena = await abrir(RECAMBIOS.pelo.opciones[1].archivo);
	larga = await abrir(RECAMBIOS.chaqueta.opciones[1].archivo);
});

/** Caja de los vértices ya deformados por el esqueleto (lo que se dibuja), en coordenadas del mundo. */
function cajaDeformada(raiz: THREE.Object3D, solo?: THREE.Object3D): THREE.Box3 {
	raiz.updateMatrixWorld(true);
	const caja = new THREE.Box3();
	const p = new THREE.Vector3();
	(solo ?? raiz).traverse((o) => {
		const m = o as THREE.SkinnedMesh;
		if (!m.isMesh || !m.visible) return;
		const pos = m.geometry.getAttribute('position');
		for (let i = 0; i < pos.count; i += 7) {
			p.fromBufferAttribute(pos, i);
			if (m.isSkinnedMesh) m.applyBoneTransform(i, p);
			caja.expandByPoint(p.applyMatrix4(m.matrixWorld));
		}
	});
	return caja;
}

const quieto = { velocidad: 0, enAire: false };
const colorDe = (f: FiguraV2, slot: (typeof SLOTS)[number]) => {
	let c = '';
	f.modulo(slot)!.traverse((o) => {
		const m = o as THREE.Mesh;
		if (m.isMesh && !c) c = (m.material as THREE.MeshStandardMaterial).color.getHexString();
	});
	return c;
};

describe('archivos del avatar v2', () => {
	test('solo se publican la figura y los dos recambios, comprimidos y livianos', () => {
		expect(readdirSync(carpeta).sort()).toEqual(['avatar-v2.glb.gz', 'chaqueta-larga.glb.gz', 'pelo-melena.glb.gz']);
		expect(readFileSync(`${carpeta}/${ARCHIVO_FIGURA}`).byteLength).toBeLessThan(500 * 1024);
		for (const n of archivosDeOpciones({ pelo: 1, chaqueta: 1 })) expect(readFileSync(`${carpeta}/${n}`).byteLength).toBeLessThan(150 * 1024);
	});

	test('trae los 24 módulos por slot, los 16 huesos y los tres ciclos con su duración', () => {
		expect([...modulosDe(base.scene).keys()].sort()).toEqual([...SLOTS].sort());
		const huesos = new Set<string>();
		base.scene.traverse((o) => (o as THREE.Bone).isBone && huesos.add(o.name));
		expect(huesos.size).toBe(16);
		for (const [nombre, s] of Object.entries(DURACION)) expect(base.animations.find((a) => a.name === nombre)?.duration).toBeCloseTo(s, 2);
	});
});

describe('la figura en el juego', () => {
	test('mide como el jugador, pisa el suelo y mira a −z como la cámara', () => {
		const f = crearFiguraV2(base);
		const caja = cajaDeformada(f.objeto);
		expect(caja.min.y).toBeGreaterThan(-0.03);
		expect(caja.min.y).toBeLessThan(0.03);
		expect(caja.max.y).toBeGreaterThan(JUGADOR.alto - 0.08);
		expect(caja.max.y).toBeLessThan(JUGADOR.alto + 0.05);
		expect(caja.max.x - caja.min.x).toBeLessThan(1.1);
		// La cara (ojos y boca) queda del lado −z.
		const cara = cajaDeformada(f.objeto, f.modulo('Expresión'));
		expect((cara.min.z + cara.max.z) / 2).toBeLessThan(-0.1);
		f.dispose();
	});

	test('elige el ciclo por movimiento y usa respaldos donde no hay clip', () => {
		expect(elegirClip(quieto, false, null)).toEqual({ clip: CLIPS.reposo, ritmo: 1 });
		const lento = elegirClip({ velocidad: JUGADOR.velocidadAgachado, enAire: false }, false, null);
		const rapido = elegirClip({ velocidad: JUGADOR.velocidad, enAire: false }, false, null);
		expect(lento.clip).toBe(CLIPS.caminar);
		expect(rapido.clip).toBe(CLIPS.caminar);
		// Carrera: el mismo Caminar, más rápido.
		expect(rapido.ritmo).toBeGreaterThan(lento.ritmo);
		// Salto y caída: congela la pose del momento.
		expect(elegirClip({ velocidad: 3, enAire: true }, false, CLIPS.caminar)).toEqual({ clip: CLIPS.caminar, ritmo: 0 });
		// Saluda solo quieto.
		expect(elegirClip(quieto, true, null).clip).toBe(CLIPS.saludo);
		expect(elegirClip({ velocidad: QUIETO + 1, enAire: false }, true, null).clip).toBe(CLIPS.caminar);
	});

	test('respira quieto, camina al moverse y el saludo vuelve a respirar al terminar', () => {
		const f = crearFiguraV2(base);
		expect(f.estado().clip).toBe(CLIPS.reposo);
		f.animar(0.1, { velocidad: 3, enAire: false });
		expect(f.estado().clip).toBe(CLIPS.caminar);
		f.animar(0.1, quieto);
		expect(f.estado().clip).toBe(CLIPS.reposo);
		f.saludar();
		f.animar(0.1, quieto);
		expect(f.estado()).toEqual({ clip: CLIPS.saludo, saludando: true });
		for (let t = 0; t < DURACION.Saludo + 0.3; t += 0.1) f.animar(0.1, quieto);
		expect(f.estado()).toEqual({ clip: CLIPS.reposo, saludando: false });
		// Si echa a andar en medio del saludo, se corta.
		f.saludar();
		f.animar(0.1, quieto);
		f.animar(0.1, { velocidad: 3, enAire: false });
		expect(f.estado()).toEqual({ clip: CLIPS.caminar, saludando: false });
		f.dispose();
	});

	test('el saludo levanta la mano por encima de la cabeza', () => {
		const f = crearFiguraV2(base);
		f.animar(0.5, quieto);
		const reposo = cajaDeformada(f.objeto, f.modulo('Mano.L')).max.y;
		f.saludar();
		f.animar(0.5, quieto);
		f.animar(0.6, quieto);
		const saludo = cajaDeformada(f.objeto, f.modulo('Mano.L')).max.y;
		expect(saludo).toBeGreaterThan(reposo + 0.4);
		f.dispose();
	});

	test('cada clon tiene sus materiales: teñir a otro jugador no toca al propio', () => {
		const propio = crearFiguraV2(base);
		const otro = crearFiguraV2(base);
		const antes = colorDe(propio, 'Chaqueta');
		tenirChaqueta(otro, '#E07A5F');
		for (const s of SLOTS_CHAQUETA) if (!s.startsWith('Puño')) expect(colorDe(otro, s)).toBe(new THREE.Color('#E07A5F').getHexString());
		expect(colorDe(propio, 'Chaqueta')).toBe(antes);
		const mat = (o: FiguraV2) => o.materiales();
		expect(mat(propio).some((m) => mat(otro).includes(m))).toBe(false);
		propio.dispose();
		otro.dispose();
	});
});

describe('recambios', () => {
	test('la melena cambia solo el pelo, cuelga más y se mueve con la cabeza del clon', () => {
		const f = crearFiguraV2(base);
		const original = f.modulo('Pelo')!;
		const bajoAntes = cajaDeformada(f.objeto, original).min.y;
		f.recambiar(SLOTS_DE.pelo, melena);
		const nuevo = f.modulo('Pelo')!;
		expect(nuevo).not.toBe(original);
		expect(original.visible).toBe(false);
		expect(nuevo.userData.slot).toBe('Pelo');
		expect(cajaDeformada(f.objeto, nuevo).min.y).toBeLessThan(bajoAntes - 0.15);
		// Enganchado a los huesos de este clon, no a los del archivo del recambio.
		const huesosClon = new Set<THREE.Object3D>();
		f.objeto.traverse((o) => (o as THREE.Bone).isBone && huesosClon.add(o));
		nuevo.traverse((o) => {
			const m = o as THREE.SkinnedMesh;
			if (m.isSkinnedMesh) for (const b of m.skeleton.bones) expect(huesosClon.has(b)).toBe(true);
		});
		// Otro jugador sigue con el pelo original.
		const otro = crearFiguraV2(base);
		expect(otro.modulo('Pelo')!.visible).toBe(true);
		// Y volver al original lo deja como estaba.
		f.recambiar(SLOTS_DE.pelo, null);
		expect(f.modulo('Pelo')).toBe(original);
		expect(original.visible).toBe(true);
		f.dispose();
		otro.dispose();
	});

	test('la chaqueta larga cambia chaqueta, mangas, puños y antebrazos juntos, sin huecos', () => {
		const f = crearFiguraV2(base);
		const bajoAntes = cajaDeformada(f.objeto, f.modulo('Chaqueta')).min.y;
		f.recambiar(SLOTS_DE.chaqueta, larga);
		for (const s of SLOTS_CHAQUETA) {
			expect(f.modulo(s)?.userData.slot).toBe(s);
			expect(modulosDe(base.scene).get(s)).not.toBe(f.modulo(s));
		}
		expect(cajaDeformada(f.objeto, f.modulo('Chaqueta')).min.y).toBeLessThan(bajoAntes - 0.1);
		// Mientras camina, la chaqueta larga sigue al torso.
		f.animar(0.4, { velocidad: 3, enAire: false });
		const caja = cajaDeformada(f.objeto, f.modulo('Chaqueta'));
		expect(caja.max.y).toBeLessThan(JUGADOR.alto);
		expect(caja.min.y).toBeGreaterThan(0.3);
		f.dispose();
	});
});
