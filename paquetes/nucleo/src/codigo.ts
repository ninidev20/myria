// Bloques del mundo a bytes y de vuelta. Mismo terreno, mismos bytes: el orden es fijo
// (y, luego z, luego x, dentro de la caja que ocupa el terreno) y las corridas iguales se
// comprimen. Así guardar y volver a abrir da el mismo hash.
import { esMaterial } from './bloques';
import { Terreno } from './terreno';

const MAGIA = [0x4d, 0x59, 0x54]; // "MYT"
export const VERSION_TERRENO = 1;

export class ErrorDeTerreno extends Error {}

export function codificar(terreno: Terreno): Uint8Array {
	const salida: number[] = [...MAGIA, VERSION_TERRENO];
	const limites = terreno.limites();
	if (!limites) {
		for (let i = 0; i < 6; i++) escribirEntero(salida, 0);
		return Uint8Array.from(salida);
	}
	const [min, max] = limites;
	for (const v of min) escribirEntero(salida, v);
	for (let i = 0; i < 3; i++) escribirEntero(salida, max[i] - min[i] + 1);

	let actual = -1;
	let cuenta = 0;
	const cerrar = () => {
		if (cuenta) {
			escribirNatural(salida, cuenta);
			salida.push(actual);
		}
	};
	for (let y = min[1]; y <= max[1]; y++)
		for (let z = min[2]; z <= max[2]; z++)
			for (let x = min[0]; x <= max[0]; x++) {
				const v = terreno.leer(x, y, z);
				if (v === actual) cuenta++;
				else {
					cerrar();
					actual = v;
					cuenta = 1;
				}
			}
	cerrar();
	return Uint8Array.from(salida);
}

const LIMITE_CELDAS = 4_000_000;

export function decodificar(bytes: Uint8Array): Terreno {
	if (bytes.length < 4 || MAGIA.some((b, i) => bytes[i] !== b)) throw new ErrorDeTerreno('No son bloques de Myria.');
	if (bytes[3] > VERSION_TERRENO) throw new ErrorDeTerreno('Bloques guardados con una versión de Myria más nueva.');
	const lector = { pos: 4 };
	const min = [leerEntero(bytes, lector), leerEntero(bytes, lector), leerEntero(bytes, lector)];
	const tam = [leerEntero(bytes, lector), leerEntero(bytes, lector), leerEntero(bytes, lector)];
	const terreno = new Terreno();
	if (tam.some((t) => t < 0)) throw new ErrorDeTerreno('Bloques dañados.');
	const total = tam[0] * tam[1] * tam[2];
	if (total > LIMITE_CELDAS) throw new ErrorDeTerreno('El mundo es demasiado grande.');

	let i = 0;
	while (i < total) {
		const cuenta = leerNatural(bytes, lector);
		if (lector.pos >= bytes.length) throw new ErrorDeTerreno('Bloques dañados.');
		const valor = bytes[lector.pos++];
		if (cuenta < 1 || i + cuenta > total || (valor !== 0 && !esMaterial(valor))) throw new ErrorDeTerreno('Bloques dañados.');
		if (valor !== 0) {
			for (let k = i; k < i + cuenta; k++) {
				const x = k % tam[0];
				const z = Math.floor(k / tam[0]) % tam[2];
				const y = Math.floor(k / (tam[0] * tam[2]));
				terreno.poner(min[0] + x, min[1] + y, min[2] + z, valor);
			}
		}
		i += cuenta;
	}
	if (lector.pos !== bytes.length) throw new ErrorDeTerreno('Bloques dañados.');
	return terreno;
}

/** Huella corta (FNV-1a de 32 bits, en hexadecimal) para comparar dos guardados. */
export function huella(bytes: Uint8Array): string {
	let h = 0x811c9dc5;
	for (const b of bytes) {
		h ^= b;
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h.toString(16).padStart(8, '0');
}

export function aBase64(bytes: Uint8Array): string {
	let texto = '';
	for (const b of bytes) texto += String.fromCharCode(b);
	return btoa(texto);
}

export function desdeBase64(texto: string): Uint8Array {
	try {
		return Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
	} catch {
		throw new ErrorDeTerreno('Bloques dañados.');
	}
}

function escribirNatural(salida: number[], n: number) {
	while (n >= 0x80) {
		salida.push((n & 0x7f) | 0x80);
		n = Math.floor(n / 128);
	}
	salida.push(n);
}

const escribirEntero = (salida: number[], n: number) => escribirNatural(salida, n >= 0 ? n * 2 : -n * 2 - 1);

function leerNatural(bytes: Uint8Array, lector: { pos: number }): number {
	let n = 0;
	let escala = 1;
	for (let i = 0; i < 6; i++) {
		if (lector.pos >= bytes.length) throw new ErrorDeTerreno('Bloques dañados.');
		const b = bytes[lector.pos++];
		n += (b & 0x7f) * escala;
		if (!(b & 0x80)) return n;
		escala *= 128;
	}
	throw new ErrorDeTerreno('Bloques dañados.');
}

function leerEntero(bytes: Uint8Array, lector: { pos: number }) {
	const n = leerNatural(bytes, lector);
	return n % 2 ? -(n + 1) / 2 : n / 2;
}
