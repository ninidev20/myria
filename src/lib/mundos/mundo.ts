// Un mundo guardado en este dispositivo y su archivo `.myria`.
//
// Formato provisional (versión 0): solo guarda el nombre y el crédito, porque el juego todavía no
// tiene bloques que guardar. El ticket #10 lo reemplaza por el formato real con bloques, reglas y
// mods; un archivo de versión 0 se podrá seguir abriendo como un mundo vacío.

export const FORMATO = 'myria.mundo';
export const VERSION = 0;
export const LARGO_MAXIMO = 60;

/** De dónde viene una copia, para mostrar el crédito (ADR 0010). */
export type Origen = { nombre: string; autor?: string };

export type MundoGuardado = {
	id: string;
	nombre: string;
	creado: number;
	editado: number;
	origen?: Origen;
};

type Opciones = { ahora: number; id: string };

export class ErrorDeArchivo extends Error {}

export function limpiarNombre(nombre: string): string {
	const limpio = nombre.replace(/\s+/g, ' ').trim().slice(0, LARGO_MAXIMO).trim();
	if (!limpio) throw new Error('El mundo necesita un nombre.');
	return limpio;
}

export function crearMundo(nombre: string, { ahora, id }: Opciones): MundoGuardado {
	return { id, nombre: limpiarNombre(nombre), creado: ahora, editado: ahora };
}

export function renombrarMundo(mundo: MundoGuardado, nombre: string, ahora: number): MundoGuardado {
	return { ...mundo, nombre: limpiarNombre(nombre), editado: ahora };
}

type Archivo = {
	formato: typeof FORMATO;
	version: number;
	nombre: string;
	creado: number;
	origen?: Origen;
};

export function aArchivo(mundo: MundoGuardado): string {
	const archivo: Archivo = { formato: FORMATO, version: VERSION, nombre: mundo.nombre, creado: mundo.creado };
	if (mundo.origen) archivo.origen = mundo.origen;
	return JSON.stringify(archivo, null, 2) + '\n';
}

/** Abrir un archivo siempre da una copia propia: id nuevo, y el crédito del primer mundo. */
export function desdeArchivo(texto: string, { ahora, id }: Opciones): MundoGuardado {
	let datos: unknown;
	try {
		datos = JSON.parse(texto);
	} catch {
		throw new ErrorDeArchivo('Ese archivo no es un mundo de Myria.');
	}
	if (!esObjeto(datos) || datos.formato !== FORMATO || typeof datos.version !== 'number') {
		throw new ErrorDeArchivo('Ese archivo no es un mundo de Myria.');
	}
	if (datos.version > VERSION) {
		throw new ErrorDeArchivo('Ese mundo se guardó con una versión de Myria más nueva que esta.');
	}
	if (typeof datos.nombre !== 'string') throw new ErrorDeArchivo('Al mundo le falta el nombre.');

	let nombre: string;
	try {
		nombre = limpiarNombre(datos.nombre);
	} catch {
		throw new ErrorDeArchivo('Al mundo le falta el nombre.');
	}
	const origen = leerOrigen(datos.origen) ?? { nombre };
	return { id, nombre, creado: ahora, editado: ahora, origen };
}

function leerOrigen(valor: unknown): Origen | undefined {
	if (!esObjeto(valor) || typeof valor.nombre !== 'string' || !valor.nombre.trim()) return undefined;
	const origen: Origen = { nombre: valor.nombre.trim().slice(0, LARGO_MAXIMO) };
	if (typeof valor.autor === 'string' && valor.autor.trim()) origen.autor = valor.autor.trim().slice(0, LARGO_MAXIMO);
	return origen;
}

function esObjeto(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function nombreDeArchivo(nombre: string): string {
	const base = nombre
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return `${base || 'mundo'}.myria`;
}
