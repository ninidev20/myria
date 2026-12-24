// Quién juega en este navegador, sin cuenta (ADR 0008). Por ahora es solo un identificador al azar:
// alcanza para que un mundo propio sepa qué es de quién. La clave que prueba la identidad (firma)
// llega con el servidor (T11 de docs/specs/mundo-principal.md) y podrá reemplazarlo.
import { idValido } from '@myria/nucleo';

export const CLAVE_JUGADOR = 'myria.jugador';
export const CLAVE_APODO = 'myria.apodo';

type Guardar = Pick<Storage, 'getItem' | 'setItem'>;

/** El identificador de este navegador; lo crea la primera vez. */
export function idDeJugador(almacen: Guardar | undefined, nuevo: () => string = () => crypto.randomUUID()): string {
	let guardado: string | null = null;
	try {
		guardado = almacen?.getItem(CLAVE_JUGADOR) ?? null;
	} catch {
		guardado = null;
	}
	if (idValido(guardado)) return guardado;
	const id = nuevo();
	try {
		almacen?.setItem(CLAVE_JUGADOR, id);
	} catch {
		// Modo privado: el mundo igual guarda qué personaje es suyo.
	}
	return id;
}

export function leerApodo(almacen: Guardar | undefined): string {
	try {
		return almacen?.getItem(CLAVE_APODO) ?? '';
	} catch {
		return '';
	}
}

export function guardarApodo(almacen: Guardar | undefined, apodo: string): void {
	try {
		almacen?.setItem(CLAVE_APODO, apodo);
	} catch {
		// Vale solo esta vez.
	}
}
