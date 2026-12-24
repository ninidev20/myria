// Un mundo guardado en este dispositivo y su archivo `.myria`.
//
// Versión 1: además del nombre y el crédito, la plantilla de la que sale el mundo y sus bloques,
// en base64. Hay dos plantillas: la primera Isla Umbral ('isla-umbral') y la armada con el kit 3D
// ('isla-umbral-kit'), que es la de los mundos nuevos. Un mundo o archivo sin plantilla es de la
// primera, así nada de lo ya guardado cambia. Un archivo de versión 0 (sin bloques) se abre como la
// isla recién hecha. El progreso de «Despierta el Umbral» (`umbral`) es opcional y lleva su propia
// versión: sin él, el estado inicial; se copia tal cual al exportar e importar, aunque sea de una
// versión más nueva, para no perderlo. Un mundo de aventura ('aventura-v1') lleva además su estado
// (`aventura`: saldos, solares, historia y qué personaje es el tuyo), también con versión propia. Ese
// no se descarta si viene dañado o de una versión más nueva: el archivo se rechaza y lo dice, porque
// abrirlo sin él sería perder lo ganado. No hizo falta subir la versión del archivo: un Myria anterior
// no conoce esa plantilla y ya lo rechaza. Las reglas y los mods llegan con el ticket #10 y los mods de la fase 0.
import {
	aBase64,
	apodoLimpio,
	aventuraNueva,
	CLAVE_AVENTURA,
	decodificar,
	desdeBase64,
	entrarAventura,
	ErrorDeTerreno,
	leerAventura,
	PLANTILLA_NUEVA,
	PLANTILLAS,
	type AventuraGuardada
} from '@myria/nucleo';

export const FORMATO = 'myria.mundo';
export const VERSION = 1;
/** Plantilla de los mundos guardados antes de que existiera el campo. */
export const PLANTILLA_ANTERIOR = 'isla-umbral';
export const LARGO_MAXIMO = 60;

/** De dónde viene una copia, para mostrar el crédito (ADR 0010). */
export type Origen = { nombre: string; autor?: string };

export type MundoGuardado = {
	id: string;
	nombre: string;
	creado: number;
	editado: number;
	origen?: Origen;
	/** De qué plantilla sale; sin ella, de la primera Isla Umbral. */
	plantilla?: string;
	/** Progreso de las manzanitas ({ v, ... }); se guarda y se copia sin tocar lo que no se entiende. */
	umbral?: Record<string, unknown>;
	/** Solo en los mundos de aventura: su estado y qué personaje lleva quien lo tiene. */
	aventura?: AventuraGuardada;
};

export const plantillaDe = (mundo: MundoGuardado) => mundo.plantilla ?? PLANTILLA_ANTERIOR;

export const esAventura = (mundo: MundoGuardado) => plantillaDe(mundo) === CLAVE_AVENTURA;

type Opciones = { ahora: number; id: string };

export class ErrorDeArchivo extends Error {}

export function limpiarNombre(nombre: string): string {
	const limpio = nombre.replace(/\s+/g, ' ').trim().slice(0, LARGO_MAXIMO).trim();
	if (!limpio) throw new Error('El mundo necesita un nombre.');
	return limpio;
}

export function crearMundo(nombre: string, { ahora, id }: Opciones): MundoGuardado {
	return { id, nombre: limpiarNombre(nombre), creado: ahora, editado: ahora, plantilla: PLANTILLA_NUEVA };
}

/** Un mundo de aventura propio, con su primer habitante ya adentro. */
export function crearAventura(nombre: string, jugador: { id: string; apodo: string }, opciones: Opciones): MundoGuardado {
	const estado = entrarAventura(aventuraNueva(), jugador.id, apodoLimpio(jugador.apodo));
	return { ...crearMundo(nombre, opciones), plantilla: CLAVE_AVENTURA, aventura: { estado, personaje: jugador.id } };
}

/** El mismo mundo con la aventura como va ahora. Se guarda junto con los bloques, en una sola escritura. */
export function conAventura(mundo: MundoGuardado, aventura: AventuraGuardada): MundoGuardado {
	return { ...mundo, aventura };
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
	plantilla?: string;
	/** Bloques del mundo (formato del núcleo), en base64. Sin ellos, la plantilla tal cual. */
	bloques?: string;
	umbral?: Record<string, unknown>;
	aventura?: AventuraGuardada;
};

export function aArchivo(mundo: MundoGuardado, bloques?: Uint8Array): string {
	const archivo: Archivo = { formato: FORMATO, version: VERSION, nombre: mundo.nombre, creado: mundo.creado };
	if (mundo.origen) archivo.origen = mundo.origen;
	archivo.plantilla = plantillaDe(mundo);
	if (mundo.umbral) archivo.umbral = mundo.umbral;
	if (mundo.aventura) archivo.aventura = mundo.aventura;
	if (bloques) archivo.bloques = aBase64(bloques);
	return JSON.stringify(archivo, null, 2) + '\n';
}

export type MundoAbierto = { mundo: MundoGuardado; bloques?: Uint8Array };

/** Abrir un archivo siempre da una copia propia: id nuevo, y el crédito del primer mundo. */
export function desdeArchivo(texto: string, { ahora, id }: Opciones): MundoAbierto {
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
	const plantilla = datos.plantilla ?? PLANTILLA_ANTERIOR;
	if (typeof plantilla !== 'string' || !Object.hasOwn(PLANTILLAS, plantilla)) {
		throw new ErrorDeArchivo('Ese mundo usa una plantilla que esta versión de Myria no conoce.');
	}
	let bloques: Uint8Array | undefined;
	if (datos.bloques !== undefined) {
		try {
			if (typeof datos.bloques !== 'string') throw new ErrorDeTerreno();
			bloques = desdeBase64(datos.bloques);
			decodificar(bloques);
		} catch {
			throw new ErrorDeArchivo('Los bloques de ese mundo están dañados.');
		}
	}
	const origen = leerOrigen(datos.origen) ?? { nombre };
	const mundo: MundoGuardado = { id, nombre, creado: ahora, editado: ahora, origen, plantilla };
	const umbral = leerProgreso(datos.umbral);
	if (umbral) mundo.umbral = umbral;
	if (esAventura(mundo)) {
		const leida = leerAventura(datos.aventura);
		if (!leida.ok)
			throw new ErrorDeArchivo(
				leida.motivo === 'nueva'
					? 'Esa aventura se guardó con una versión de Myria más nueva que esta.'
					: 'La aventura de ese mundo está dañada.'
			);
		mundo.aventura = leida.aventura;
	}
	return bloques ? { mundo, bloques } : { mundo };
}

/** El progreso del Umbral se conserva si es un objeto con versión numérica; lo demás se descarta. */
function leerProgreso(valor: unknown): Record<string, unknown> | undefined {
	if (!esObjeto(valor) || typeof valor.v !== 'number') return undefined;
	try {
		return structuredClone(valor);
	} catch {
		return undefined;
	}
}

/** El mismo mundo con el progreso nuevo (para guardarlo al recoger o activar). */
export function conProgreso(mundo: MundoGuardado, umbral: Record<string, unknown>): MundoGuardado {
	return { ...mundo, umbral: structuredClone(umbral) };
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
