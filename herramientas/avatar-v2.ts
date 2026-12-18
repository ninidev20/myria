// Prepara el avatar modular v2 de Arais (`juego/Myria-Avatar-v2.glb` del paquete
// «Myria-Avatar-v2-Para-Klarihel») para el juego, y arma dos recambios de prueba.
//
// Salida en static/arte/avatar/ (todo con gzip; el navegador lo abre con DecompressionStream):
// - avatar-v2.glb.gz: la figura completa con sus tres ciclos (Respirar, Caminar, Saludo). Posiciones
//   en 16 bits y normales en 8 bits (KHR_mesh_quantization, que three.js lee sin decodificador); la
//   corrección de la cuantización va en las matrices inversas del esqueleto, así el rig no cambia.
// - pelo-melena.glb.gz: recambio de pelo (módulo Pelo), el mismo pelo alargado atrás y a los lados.
// - chaqueta-larga.glb.gz: recambio de chaqueta con sus mangas, puños y antebrazos, el bajo
//   alargado hasta la cadera y otro color (musgo).
//
// Los recambios son de prueba, hechos por script para comprobar el cambio de módulos en el juego;
// no son arte de Arais. Traen el esqueleto completo y solo sus módulos, con el mismo
// `userData.slot` y `userData.segment` que reemplazan, y sin animaciones (usan las de la figura).
//
// Usa @gltf-transform, que no es dependencia del sitio. Uso:
//   mkdir /tmp/avatar && cp herramientas/avatar-v2.ts /tmp/avatar && cd /tmp/avatar
//   bun add @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4
//   bun avatar-v2.ts /ruta/a/Myria-Avatar-v2.glb /ruta/a/myria
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Document, NodeIO, type Node, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize } from '@gltf-transform/functions';

const [origen, repo] = process.argv.slice(2);
if (!origen || !repo) throw new Error('Uso: bun avatar-v2.ts <Myria-Avatar-v2.glb> <carpeta de myria>');
const destino = join(repo, 'static/arte/avatar');
mkdirSync(destino, { recursive: true });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const slotDe = (n: Node) => (n.getExtras() as { slot?: string }).slot;

async function escribir(doc: Document, nombre: string) {
	await doc.transform(
		quantize({ quantizationVolume: 'scene', quantizePosition: 16, quantizeNormal: 8, pattern: /^(POSITION|NORMAL)$/ }),
		// La cuantización clona la piel por cada malla; se vuelven a juntar las iguales.
		dedup(),
		prune({ keepExtras: true })
	);
	const glb = await io.writeBinary(doc);
	const gz = gzipSync(glb, { level: 9 });
	writeFileSync(join(destino, nombre), gz);
	console.log(`${nombre}: ${glb.byteLength} B → ${gz.byteLength} B con gzip`);
}

/** Deja solo los módulos de `slots` (con el esqueleto) y quita las animaciones. */
function soloModulos(doc: Document, slots: string[]) {
	for (const n of doc.getRoot().listNodes()) {
		const slot = slotDe(n);
		if (slot && !slots.includes(slot)) n.dispose();
	}
	for (const a of doc.getRoot().listAnimations()) {
		for (const s of a.listSamplers()) {
			s.getInput()?.dispose();
			s.getOutput()?.dispose();
		}
		a.dispose();
	}
}

/**
 * Mueve cada vértice con `f` (en la pose de enlace) y rehace las normales promediando las caras
 * que comparten cada vértice: los bordes duros del modelo (vértices separados) se conservan.
 */
function deformar(n: Node, f: (p: [number, number, number]) => [number, number, number]) {
	const mesh = n.getMesh();
	if (!mesh) throw new Error(`${n.getName()} sin malla`);
	for (const prim of mesh.listPrimitives() as Primitive[]) {
		const pos = prim.getAttribute('POSITION')!;
		const nuevo = pos.clone();
		const p: [number, number, number] = [0, 0, 0];
		for (let i = 0; i < pos.getCount(); i++) {
			pos.getElement(i, p);
			nuevo.setElement(i, f([p[0], p[1], p[2]]));
		}
		prim.setAttribute('POSITION', nuevo);
		const indices = prim.getIndices();
		if (!indices) throw new Error('Se esperaban mallas con índices');
		const normal = prim.getAttribute('NORMAL')!.clone();
		const suma = new Float32Array(nuevo.getCount() * 3);
		const a: number[] = [], b: number[] = [], c: number[] = [];
		for (let i = 0; i < indices.getCount(); i += 3) {
			const [ia, ib, ic] = [indices.getScalar(i), indices.getScalar(i + 1), indices.getScalar(i + 2)];
			nuevo.getElement(ia, a);
			nuevo.getElement(ib, b);
			nuevo.getElement(ic, c);
			const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
			const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
			const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
			for (const k of [ia, ib, ic]) for (let j = 0; j < 3; j++) suma[k * 3 + j] += n[j];
		}
		for (let i = 0; i < normal.getCount(); i++) {
			const [x, y, z] = [suma[i * 3], suma[i * 3 + 1], suma[i * 3 + 2]];
			const l = Math.hypot(x, y, z) || 1;
			normal.setElement(i, [x / l, y / l, z / l]);
		}
		prim.setAttribute('NORMAL', normal);
	}
}

const suave = (t: number) => t * t * (3 - 2 * t);
const entre = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// 1. La figura completa.
await escribir(await io.read(origen), 'avatar-v2.glb.gz');

// 2. Pelo «Melena»: bajo la línea de las orejas, el pelo de atrás y de los lados baja hasta los
//    hombros y se abre un poco. El flequillo (adelante) no se toca.
{
	const doc = await io.read(origen);
	soloModulos(doc, ['Pelo']);
	const pelo = doc.getRoot().listNodes().find((n) => slotDe(n) === 'Pelo')!;
	const corte = 1.24;
	deformar(pelo, ([x, y, z]) => {
		const atras = 1 - entre(-0.02, 0.16, z);
		const abajo = entre(corte, 1.02, y);
		const t = suave(abajo) * atras;
		if (t <= 0) return [x, y, z];
		const largo = 1 + 1.2 * t;
		const abre = 1 + 0.12 * t;
		return [x * abre, corte - (corte - y) * largo, z * abre - 0.03 * t];
	});
	await escribir(doc, 'pelo-melena.glb.gz');
}

// 3. Chaqueta larga «musgo»: el bajo de la chaqueta llega a la cadera con un poco de vuelo; mangas,
//    puños y antebrazos cambian de color con ella para que no queden huecos de otro tono.
{
	const doc = await io.read(origen);
	const slots = ['Chaqueta', 'Manga.L', 'Manga.R', 'Puño.L', 'Puño.R', 'Antebrazo.L', 'Antebrazo.R'];
	soloModulos(doc, slots);
	const chaqueta = doc.getRoot().listNodes().find((n) => slotDe(n) === 'Chaqueta')!;
	const cinto = 0.76;
	deformar(chaqueta, ([x, y, z]) => {
		const t = entre(cinto, 0.684, y);
		if (t <= 0) return [x, y, z];
		const vuelo = 1 + 0.1 * t;
		return [x * vuelo, cinto - (cinto - y) * (1 + 1.6 * t), z * vuelo];
	});
	for (const m of doc.getRoot().listMaterials()) {
		const nombre = m.getName();
		if (nombre.startsWith('Chaqueta')) m.setName('Chaqueta  ·  musgo').setBaseColorFactor([0.09, 0.16, 0.06, 1]);
		else if (nombre.startsWith('Puños')) m.setName('Puños  ·  mostaza').setBaseColorFactor([0.62, 0.38, 0.06, 1]);
	}
	await escribir(doc, 'chaqueta-larga.glb.gz');
}
