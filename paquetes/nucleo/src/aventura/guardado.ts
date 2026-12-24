// Leer una aventura guardada (IndexedDB) o importada (archivo .myria). Lo guardado es un dato que
// pudo dañarse o editarse a mano: se revisa entero y, si algo no cuadra, se dice en vez de abrir el
// mundo a medias. Nunca se «arregla» un saldo ni se inventa un dueño.
import { idValido, LARGO_CRONICA, VERSION_AVENTURA, type Cronica, type EstadoAventura, type Hecho, type Participante, type Personaje } from './reglas';

/** El estado del mundo y qué personaje lleva quien tiene este mundo en su equipo. */
export type AventuraGuardada = { estado: EstadoAventura; personaje: string };

export type LecturaAventura = { ok: true; aventura: AventuraGuardada } | { ok: false; motivo: 'nueva' | 'danada' };

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const natural = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const corto = (v: unknown, largo: number): v is string => typeof v === 'string' && v.length <= largo;
const LARGO_APODO = 64;

class Danada extends Error {}

function exigir(vale: unknown): asserts vale {
	if (!vale) throw new Danada();
}

/** Copia un registro con claves válidas, leyendo cada valor. */
function registro<T>(v: unknown, leer: (x: unknown) => T): Record<string, T> {
	exigir(esObjeto(v));
	const salida: Record<string, T> = {};
	for (const [clave, valor] of Object.entries(v)) {
		exigir(idValido(clave) && !(clave in Object.prototype));
		salida[clave] = leer(valor);
	}
	return salida;
}

function lista<T>(v: unknown, leer: (x: unknown) => T): T[] {
	exigir(Array.isArray(v));
	return v.map(leer);
}

function participante(v: unknown): Participante {
	exigir(esObjeto(v) && idValido(v.id) && corto(v.apodo, LARGO_APODO));
	return { id: v.id, apodo: v.apodo };
}

function personaje(v: unknown): Personaje {
	exigir(esObjeto(v) && corto(v.apodo, LARGO_APODO) && natural(v.saldo) && natural(v.recursos) && natural(v.ultima));
	return { apodo: v.apodo, saldo: v.saldo, recursos: v.recursos, ultima: v.ultima };
}

function hecho(v: unknown): Hecho {
	exigir(esObjeto(v) && natural(v.id) && natural(v.cuando));
	exigir(v.tipo === 'guardian-vencido' || v.tipo === 'puente-reparado');
	return { id: v.id, tipo: v.tipo, cuando: v.cuando, participantes: lista(v.participantes, participante) };
}

function cronica(v: unknown): Cronica {
	exigir(esObjeto(v) && natural(v.hecho) && corto(v.texto, LARGO_CRONICA) && natural(v.cuando));
	return { hecho: v.hecho, autor: participante(v.autor), texto: v.texto, cuando: v.cuando };
}

export function leerAventura(v: unknown): LecturaAventura {
	try {
		exigir(esObjeto(v) && esObjeto(v.estado) && idValido(v.personaje));
		const e = v.estado;
		exigir(Number.isSafeInteger(e.v) && (e.v as number) >= 1);
		if ((e.v as number) > VERSION_AVENTURA) return { ok: false, motivo: 'nueva' };
		exigir(e.pieza === 'guardian' || e.pieza === 'disponible' || e.pieza === 'puesta');
		const personajes = registro(e.personajes, personaje);
		const solares = registro(e.solares, (d) => {
			exigir(idValido(d) && Object.hasOwn(personajes, d));
			return d;
		});
		const hechos = lista(e.hechos, hecho);
		// Los hechos van en orden y sin repetir: de su número cuelgan las crónicas.
		hechos.forEach((h, i) => exigir(i === 0 || h.id > hechos[i - 1].id));
		const cronicas = lista(e.cronicas, cronica);
		for (const c of cronicas) exigir(hechos.some((h) => h.id === c.hecho));
		// El puente y su crédito van juntos o no van.
		exigir((e.pieza === 'puesta') === hechos.some((h) => h.tipo === 'puente-reparado'));
		const estado: EstadoAventura = {
			v: VERSION_AVENTURA,
			personajes,
			agotados: registro(e.agotados, (n) => (exigir(natural(n)), n)),
			solares,
			pieza: e.pieza,
			hechos,
			cronicas
		};
		return { ok: true, aventura: { estado, personaje: v.personaje } };
	} catch (error) {
		if (error instanceof Danada) return { ok: false, motivo: 'danada' };
		throw error;
	}
}
