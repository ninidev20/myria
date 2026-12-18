// Costo de CPU de animar varios avatares v2 (mixer, matrices y huesos), sin GPU.
// Uso: bun pruebas/rendimiento-avatar.ts
// Mide solo lo que hace el procesador en cada cuadro; el dibujo (GPU) depende del teléfono y aquí
// se informa como llamadas de dibujo y triángulos por avatar.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { ARCHIVO_FIGURA, cargarDesdeBytes, crearFiguraV2, RUTA_AVATAR, tenirChaqueta } from '../src/lib/juego/figura-v2';

const base = await cargarDesdeBytes((r) => r, ARCHIVO_FIGURA, readFileSync(`static${RUTA_AVATAR}/${ARCHIVO_FIGURA}`));
const muestra = crearFiguraV2(base);
let llamadas = 0;
let triangulos = 0;
muestra.objeto.traverse((o) => {
	const m = o as THREE.Mesh;
	if (!m.isMesh) return;
	llamadas++;
	triangulos += (m.geometry.index?.count ?? 0) / 3;
});
console.log(`Por avatar: ${llamadas} llamadas de dibujo, ${triangulos} triángulos, ${muestra.materiales().length} materiales propios.`);

for (const n of [1, 4, 8, 16]) {
	const escena = new THREE.Scene();
	const figuras = Array.from({ length: n }, (_, i) => {
		const f = crearFiguraV2(base);
		if (i) tenirChaqueta(f, '#E07A5F');
		f.objeto.position.x = i;
		escena.add(f.objeto);
		return f;
	});
	const cuadro = (k: number) => {
		figuras.forEach((f, i) => f.animar(1 / 60, { velocidad: (i + k) % 3 ? 3 : 0, enAire: false }));
		escena.updateMatrixWorld();
		escena.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && (o as THREE.SkinnedMesh).skeleton.update());
	};
	for (let k = 0; k < 120; k++) cuadro(k);
	const veces = 600;
	const t0 = performance.now();
	for (let k = 0; k < veces; k++) cuadro(k);
	const ms = (performance.now() - t0) / veces;
	console.log(`${String(n).padStart(2)} avatares: ${ms.toFixed(3)} ms de CPU por cuadro (${llamadas * n} llamadas de dibujo, ${triangulos * n} triángulos)`);
	for (const f of figuras) f.dispose();
}
