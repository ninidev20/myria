// Fotos del avatar v2 sin WebGL: arma la figura con el mismo código del juego (figura-v2.ts), la
// anima con three.js y la dibuja con un rasterizador por software muy simple (caras planas, luz de
// frente y de lado, sin sombras ni la luz de la isla). Sirve para revisar poses, recambios y
// tintes donde no hay GPU. No es el juego: la imagen real depende de la escena y del navegador.
//
// Uso: bun herramientas/foto-avatar.ts [salida.png]
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import * as THREE from 'three';
import {
	ARCHIVO_FIGURA,
	cargarDesdeBytes,
	CLIPS,
	crearFiguraV2,
	DURACION,
	RECAMBIOS,
	tenirChaqueta,
	type FiguraV2,
	type Slot
} from '../src/lib/juego/figura-v2';

const salida = process.argv[2] ?? 'avatar-v2-fotos.png';
const leer = (n: string) => readFileSync(`static/arte/avatar/${n}`);
const url = (r: string) => r;
const base = await cargarDesdeBytes(url, ARCHIVO_FIGURA, leer(ARCHIVO_FIGURA));
const melena = await cargarDesdeBytes(url, 'pelo-melena.glb.gz', leer(RECAMBIOS.pelo.opciones[1].archivo));
const larga = await cargarDesdeBytes(url, 'chaqueta-larga.glb.gz', leer(RECAMBIOS.chaqueta.opciones[1].archivo));
const CHAQUETA: Slot[] = ['Chaqueta', 'Manga.L', 'Manga.R', 'Puño.L', 'Puño.R', 'Antebrazo.L', 'Antebrazo.R'];

const W = 300;
const H = 420;

type Cuadro = { titulo: string; px: Uint8Array };

function foto(figura: FiguraV2, giro: number, titulo: string): Cuadro {
	figura.objeto.rotation.y = giro;
	figura.objeto.updateMatrixWorld(true);
	const color = new Float32Array(W * H * 3).fill(0);
	const fondo = [0.16, 0.13, 0.22];
	for (let i = 0; i < W * H; i++) color.set(fondo, i * 3);
	const prof = new Float32Array(W * H).fill(-Infinity);
	const escala = H / 2.05;
	const aPantalla = (v: THREE.Vector3) => [W / 2 + v.x * escala, H - 12 - v.y * escala, v.z] as const;
	const luz = new THREE.Vector3(0.45, 0.6, 0.66).normalize();
	const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
	const n = new THREE.Vector3();
	const e1 = new THREE.Vector3();
	const e2 = new THREE.Vector3();
	figura.objeto.traverse((o) => {
		const m = o as THREE.SkinnedMesh;
		if (!m.isMesh || !o.visible) return;
		let visible = true;
		o.traverseAncestors((a) => (visible &&= a.visible));
		if (!visible) return;
		const g = m.geometry;
		const pos = g.getAttribute('position');
		const idx = g.index!;
		const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
		const c = mat.color;
		const cache = new Map<number, THREE.Vector3>();
		const punto = (i: number) => {
			let p = cache.get(i);
			if (!p) {
				p = new THREE.Vector3().fromBufferAttribute(pos, i);
				if (m.isSkinnedMesh) m.applyBoneTransform(i, p);
				p.applyMatrix4(m.matrixWorld);
				cache.set(i, p);
			}
			return p;
		};
		for (let t = 0; t < idx.count; t += 3) {
			for (let k = 0; k < 3; k++) v[k].copy(punto(idx.getX(t + k)));
			n.crossVectors(e1.subVectors(v[1], v[0]), e2.subVectors(v[2], v[0])).normalize();
			if (n.z <= 0) continue;
			const luzCara = 0.35 + 0.65 * Math.max(0, n.dot(luz)) + 0.15 * n.y;
			const [ax, ay, az] = aPantalla(v[0]);
			const [bx, by, bz] = aPantalla(v[1]);
			const [cx, cy, cz] = aPantalla(v[2]);
			const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
			if (Math.abs(area) < 1e-9) continue;
			const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
			const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
			const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
			const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
			for (let y = y0; y <= y1; y++)
				for (let x = x0; x <= x1; x++) {
					const px = x + 0.5;
					const py = y + 0.5;
					const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
					const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
					const w2 = 1 - w0 - w1;
					if (w0 < 0 || w1 < 0 || w2 < 0) continue;
					const z = w0 * az + w1 * bz + w2 * cz;
					const i = y * W + x;
					if (z <= prof[i]) continue;
					prof[i] = z;
					color[i * 3] = c.r * luzCara;
					color[i * 3 + 1] = c.g * luzCara;
					color[i * 3 + 2] = c.b * luzCara;
				}
		}
	});
	const px = new Uint8Array(W * H * 3);
	const srgb = (x: number) => Math.round(255 * Math.min(1, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
	for (let i = 0; i < px.length; i++) px[i] = srgb(color[i]);
	return { titulo, px };
}

/** Pone la figura en un instante del clip, sin cruces. */
function pose(f: FiguraV2, clip: string, segundos: number) {
	if (clip === CLIPS.saludo) f.saludar();
	const quieto = clip !== CLIPS.caminar;
	// Primero se entra al clip (con el cruce de 0,2 s) y luego se avanza hasta el instante.
	f.animar(0.5, { velocidad: quieto ? 0 : 4.3 / 1.6, enAire: false });
	f.animar(Math.max(0, segundos - 0.5), { velocidad: quieto ? 0 : 4.3 / 1.6, enAire: false });
}

const cuadros: Cuadro[] = [];
const nueva = () => crearFiguraV2(base);
const DE_FRENTE = Math.PI;
{
	const f = nueva();
	pose(f, CLIPS.reposo, 1);
	cuadros.push(foto(f, DE_FRENTE, 'Frente'));
	cuadros.push(foto(f, DE_FRENTE + Math.PI / 2, 'Perfil'));
	cuadros.push(foto(f, 0, 'Espalda'));
	cuadros.push(foto(f, DE_FRENTE - 0.6, 'Tres cuartos'));
}
for (const t of [0.3, 0.6]) {
	const f = nueva();
	pose(f, CLIPS.caminar, t + 0.5);
	cuadros.push(foto(f, DE_FRENTE + Math.PI / 2, `Caminar ${t.toFixed(1)} s`));
}
for (const t of [1.0, 1.6]) {
	const f = nueva();
	pose(f, CLIPS.saludo, t);
	cuadros.push(foto(f, DE_FRENTE - 0.3, `Saludo ${t.toFixed(1)} s`));
}
{
	const f = nueva();
	f.recambiar(['Pelo'], melena);
	pose(f, CLIPS.reposo, 1);
	cuadros.push(foto(f, DE_FRENTE - 0.6, 'Melena'));
	cuadros.push(foto(f, 0.5, 'Melena, espalda'));
	const g = nueva();
	g.recambiar(CHAQUETA, larga);
	pose(g, CLIPS.reposo, 1);
	cuadros.push(foto(g, DE_FRENTE - 0.6, 'Chaqueta larga'));
	cuadros.push(foto(g, 0.5, 'Chaqueta larga, espalda'));
	const k = nueva();
	k.recambiar(CHAQUETA, larga);
	k.recambiar(['Pelo'], melena);
	pose(k, CLIPS.caminar, 0.8);
	cuadros.push(foto(k, DE_FRENTE + Math.PI / 2, 'Los dos, caminando'));
	const h = nueva();
	tenirChaqueta(h, '#E07A5F');
	pose(h, CLIPS.reposo, 1);
	cuadros.push(foto(h, DE_FRENTE - 0.6, 'Otro jugador'));
}
console.log(`Duraciones del paquete: ${JSON.stringify(DURACION)}`);

// Hoja de 4 columnas, PNG sin dependencias.
const COL = 4;
const filas = Math.ceil(cuadros.length / COL);
const AW = W * COL;
const AH = H * filas;
const hoja = new Uint8Array(AW * AH * 3);
cuadros.forEach((c, k) => {
	const ox = (k % COL) * W;
	const oy = Math.floor(k / COL) * H;
	for (let y = 0; y < H; y++) hoja.set(c.px.subarray(y * W * 3, (y + 1) * W * 3), ((oy + y) * AW + ox) * 3);
});
const crudo = Buffer.alloc((AW * 3 + 1) * AH);
for (let y = 0; y < AH; y++) {
	crudo[y * (AW * 3 + 1)] = 0;
	Buffer.from(hoja.buffer, y * AW * 3, AW * 3).copy(crudo, y * (AW * 3 + 1) + 1);
}
const crc = (b: Buffer) => {
	let c = ~0;
	for (const x of b) {
		c ^= x;
		for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
	}
	return ~c >>> 0;
};
const trozo = (tipo: string, datos: Buffer) => {
	const t = Buffer.concat([Buffer.from(tipo), datos]);
	const l = Buffer.alloc(4);
	l.writeUInt32BE(datos.length);
	const c = Buffer.alloc(4);
	c.writeUInt32BE(crc(t));
	return Buffer.concat([l, t, c]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(AW, 0);
ihdr.writeUInt32BE(AH, 4);
ihdr[8] = 8;
ihdr[9] = 2;
writeFileSync(
	salida,
	Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(crudo)), trozo('IEND', Buffer.alloc(0))])
);
console.log(`${salida}: ${cuadros.map((c) => c.titulo).join(' · ')}`);
