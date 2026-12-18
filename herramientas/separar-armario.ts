// Separa el GLB de prueba del armario (paquete 04 de Arais, `Myria-Armario.glb`) en un archivo por
// pieza, para bajar solo lo que lleva puesto el avatar. El GLB original trae las 72 piezas juntas
// (6 MB) y Arais pide no usarlo entero en producción.
//
// Uso: bun herramientas/separar-armario.ts <ruta a Myria-Armario.glb>
//
// Cada pieza sale comprimida (.glb.gz) con su geometría cuantizada (KHR_mesh_quantization: posiciones
// en int16 y normales en int8, que three.js lee sin decodificador). La forma no cambia a simple vista:
// el error es menor a 0,1 mm en una figura de 2 m.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

type Json = Record<string, any>;

const origen = process.argv[2];
if (!origen) throw new Error('Falta la ruta a Myria-Armario.glb');
const destino = 'static/arte/armario';

const glb = readFileSync(origen);
const largoJson = glb.readUInt32LE(12);
const doc: Json = JSON.parse(glb.subarray(20, 20 + largoJson).toString('utf8'));
const inicioBin = 20 + largoJson + 8;
const bin = glb.subarray(inicioBin, inicioBin + glb.readUInt32LE(20 + largoJson));

const TIPO = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
const COMPONENTES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function leerAccesor(i: number): { datos: ArrayLike<number>; n: number; tipo: string; componentType: number } {
	const a = doc.accessors[i];
	const v = doc.bufferViews[a.bufferView];
	const C = TIPO[a.componentType as keyof typeof TIPO];
	const n = COMPONENTES[a.type];
	if (v.byteStride && v.byteStride !== n * C.BYTES_PER_ELEMENT) throw new Error('byteStride no soportado');
	const inicio = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
	const copia = bin.buffer.slice(inicio, inicio + a.count * n * C.BYTES_PER_ELEMENT);
	return { datos: new C(copia), n, tipo: a.type, componentType: a.componentType };
}

/** Arma un GLB nuevo con el subárbol de `raiz`. */
function separar(raiz: number): Buffer {
	const nodos: Json[] = [];
	const mallas: Json[] = [];
	const accesores: Json[] = [];
	const vistas: Json[] = [];
	const materiales: Json[] = [];
	const mapaMaterial = new Map<number, number>();
	const trozos: Buffer[] = [];
	let largo = 0;

	const agregarVista = (datos: ArrayBufferView, objetivo: number) => {
		const relleno = (4 - (largo % 4)) % 4;
		if (relleno) trozos.push(Buffer.alloc(relleno)), (largo += relleno);
		const b = Buffer.from(datos.buffer, datos.byteOffset, datos.byteLength);
		vistas.push({ buffer: 0, byteOffset: largo, byteLength: b.byteLength, target: objetivo });
		trozos.push(b);
		largo += b.byteLength;
		return vistas.length - 1;
	};

	const material = (i: number | undefined) => {
		if (i === undefined) return undefined;
		if (!mapaMaterial.has(i)) {
			materiales.push(doc.materials[i]);
			mapaMaterial.set(i, materiales.length - 1);
		}
		return mapaMaterial.get(i);
	};

	/** Posiciones a int16 normalizado dentro de su caja; el nodo hijo deshace la escala. */
	function malla(i: number): { malla: number; translation: number[]; scale: number[] } {
		const p = doc.meshes[i].primitives[0];
		if (doc.meshes[i].primitives.length !== 1) throw new Error('malla con varias primitivas');
		const pos = leerAccesor(p.attributes.POSITION);
		const nor = leerAccesor(p.attributes.NORMAL);
		const ind = leerAccesor(p.indices);
		const cantidad = pos.datos.length / 3;
		const min = [Infinity, Infinity, Infinity];
		const max = [-Infinity, -Infinity, -Infinity];
		for (let k = 0; k < cantidad; k++)
			for (let e = 0; e < 3; e++) {
				min[e] = Math.min(min[e], pos.datos[k * 3 + e]);
				max[e] = Math.max(max[e], pos.datos[k * 3 + e]);
			}
		const centro = min.map((m, e) => (m + max[e]) / 2);
		const medio = min.map((m, e) => Math.max((max[e] - m) / 2, 1e-6));
		// Posición: 4 componentes int16 (el cuarto de relleno, alineado a 4 bytes).
		const q = new Int16Array(cantidad * 4);
		const qmin = [32767, 32767, 32767];
		const qmax = [-32767, -32767, -32767];
		for (let k = 0; k < cantidad; k++)
			for (let e = 0; e < 3; e++) {
				const v = Math.round(((pos.datos[k * 3 + e] - centro[e]) / medio[e]) * 32767);
				q[k * 4 + e] = v;
				qmin[e] = Math.min(qmin[e], v);
				qmax[e] = Math.max(qmax[e], v);
			}
		const qn = new Int8Array(cantidad * 4);
		for (let k = 0; k < cantidad; k++) {
			const x = nor.datos[k * 3], y = nor.datos[k * 3 + 1], z = nor.datos[k * 3 + 2];
			const l = Math.hypot(x, y, z) || 1;
			qn[k * 4] = Math.round((x / l) * 127);
			qn[k * 4 + 1] = Math.round((y / l) * 127);
			qn[k * 4 + 2] = Math.round((z / l) * 127);
		}
		const maxIndice = Math.max(...Array.from(ind.datos));
		const indices = maxIndice < 65536 ? Uint16Array.from(ind.datos) : Uint32Array.from(ind.datos);

		const vPos = agregarVista(q, 34962);
		vistas[vPos].byteStride = 8;
		accesores.push({ bufferView: vPos, componentType: 5122, normalized: true, count: cantidad, type: 'VEC3', min: qmin, max: qmax });
		const aPos = accesores.length - 1;
		const vNor = agregarVista(qn, 34962);
		vistas[vNor].byteStride = 4;
		accesores.push({ bufferView: vNor, componentType: 5120, normalized: true, count: cantidad, type: 'VEC3' });
		const aNor = accesores.length - 1;
		accesores.push({ bufferView: agregarVista(indices, 34963), componentType: indices instanceof Uint16Array ? 5123 : 5125, count: indices.length, type: 'SCALAR' });
		const aInd = accesores.length - 1;
		mallas.push({ name: doc.meshes[i].name, primitives: [{ attributes: { POSITION: aPos, NORMAL: aNor }, indices: aInd, material: material(p.material) }] });
		return { malla: mallas.length - 1, translation: centro, scale: medio };
	}

	function nodo(i: number): number {
		const n = doc.nodes[i];
		const nuevo: Json = { name: n.name };
		for (const k of ['translation', 'rotation', 'scale', 'matrix', 'extras']) if (n[k] !== undefined) nuevo[k] = n[k];
		nodos.push(nuevo);
		const indice = nodos.length - 1;
		const hijos: number[] = [];
		if (n.mesh !== undefined) {
			// La malla cuelga de un hijo que deshace la cuantización (no toca la escala del nodo).
			const m = malla(n.mesh);
			nodos.push({ name: `${n.name}·malla`, mesh: m.malla, translation: m.translation, scale: m.scale });
			hijos.push(nodos.length - 1);
		}
		for (const c of n.children ?? []) hijos.push(nodo(c));
		if (hijos.length) nuevo.children = hijos;
		return indice;
	}

	nodo(raiz);
	const json: Json = {
		asset: { version: '2.0', generator: 'Myria separar-armario (de Myria-Armario.glb de Arais)' },
		extensionsUsed: ['KHR_mesh_quantization'],
		extensionsRequired: ['KHR_mesh_quantization'],
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: nodos,
		meshes: mallas,
		materials: materiales,
		accessors: accesores,
		bufferViews: vistas,
		buffers: [{ byteLength: largo }]
	};
	const textoJson = Buffer.from(JSON.stringify(json));
	const jsonRelleno = Buffer.concat([textoJson, Buffer.alloc((4 - (textoJson.length % 4)) % 4, 0x20)]);
	const binario = Buffer.concat(trozos);
	const binRelleno = Buffer.concat([binario, Buffer.alloc((4 - (binario.length % 4)) % 4)]);
	const cabecera = Buffer.alloc(12);
	cabecera.writeUInt32LE(0x46546c67, 0);
	cabecera.writeUInt32LE(2, 4);
	cabecera.writeUInt32LE(12 + 8 + jsonRelleno.length + 8 + binRelleno.length, 8);
	const trozo = (tipo: number, datos: Buffer) => {
		const c = Buffer.alloc(8);
		c.writeUInt32LE(datos.length, 0);
		c.writeUInt32LE(tipo, 4);
		return Buffer.concat([c, datos]);
	};
	return Buffer.concat([cabecera, trozo(0x4e4f534a, jsonRelleno), trozo(0x004e4942, binRelleno)]);
}

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
let total = 0;
for (const raiz of doc.scenes[0].nodes as number[]) {
	const extras = doc.nodes[raiz].extras ?? {};
	const nombre =
		extras.kind === 'body'
			? `base-${String(extras.label).toLowerCase()}`
			: `${extras.slot}-${String(extras.index).padStart(2, '0')}`;
	const gz = gzipSync(separar(raiz), { level: 9 });
	writeFileSync(`${destino}/${nombre}.glb.gz`, gz);
	total += gz.length;
}
console.log(`${readdirSync(destino).length} piezas, ${(total / 1024).toFixed(0)} KB en total`);
