// Traducción de teclas, palanca y arrastres a lo que entiende la partida. Sin DOM, para probarla.
import { MANZANAS, type Entrada, type EstadoUmbral, type IdUmbral, type Lugar, type Toque } from '@myria/nucleo';

export type Palanca = { x: number; y: number };

const ADELANTE = ['KeyW', 'ArrowUp'];
const ATRAS = ['KeyS', 'ArrowDown'];
const DERECHA = ['KeyD', 'ArrowRight'];
const IZQUIERDA = ['KeyA', 'ArrowLeft'];
const AGACHAR = ['ShiftLeft', 'ShiftRight'];

const alguna = (teclas: ReadonlySet<string>, lista: string[]) => lista.some((t) => teclas.has(t));

/**
 * Teclas (códigos físicos, así WASD funciona en cualquier distribución) y palanca, juntas.
 * Agacharse: Shift mantenido, o el botón táctil (que se queda puesto hasta tocarlo otra vez).
 */
export function entradaDe(
	teclas: ReadonlySet<string>,
	palanca: Palanca,
	saltoTactil: boolean,
	agacharTactil = false
): Omit<Entrada, 'giro'> {
	let adelante = (alguna(teclas, ADELANTE) ? 1 : 0) - (alguna(teclas, ATRAS) ? 1 : 0) + palanca.y;
	let derecha = (alguna(teclas, DERECHA) ? 1 : 0) - (alguna(teclas, IZQUIERDA) ? 1 : 0) + palanca.x;
	// En diagonal no se camina más rápido.
	const largo = Math.hypot(adelante, derecha);
	if (largo > 1) {
		adelante /= largo;
		derecha /= largo;
	}
	return { adelante, derecha, saltar: saltoTactil || teclas.has('Space'), agachar: agacharTactil || alguna(teclas, AGACHAR) };
}

/** La palanca: desde el centro, con zona muerta pequeña; arriba en pantalla es adelante. */
export function vectorDePalanca(dx: number, dy: number, radio: number): Palanca {
	const largo = Math.hypot(dx, dy);
	if (radio <= 0 || largo < radio * 0.12) return { x: 0, y: 0 };
	const f = Math.min(1, largo / radio) / largo;
	return { x: dx * f, y: -dy * f };
}

/** Arrastrar a la derecha gira a la derecha; arrastrar hacia arriba mira arriba. */
export function mirarCon(giro: number, inclinacion: number, dx: number, dy: number, factor: number): [number, number] {
	const vuelta = Math.PI * 2;
	let nuevo = (giro - dx * factor) % vuelta;
	if (nuevo < 0) nuevo += vuelta;
	return [nuevo, Math.max(-1.5, Math.min(1.5, inclinacion - dy * factor))];
}

// --- Despierta el Umbral: qué dice el botón de acción y qué aviso sale al tocar. ---

/** En el celular: explorar (acción principal) o construir (poner, quitar y material). */
export type Modo = 'explorar' | 'construir';

/** Etiqueta del botón de acción (E en la compu) para lo que se mira; null si no hay nada que hacer. */
export function accionDe(id: IdUmbral | null, e: EstadoUmbral | null): 'Recoger' | 'Examinar' | 'Activar' | null {
	if (!id || !e || e.activo) return null;
	if (id !== 'arco') return 'Recoger';
	return e.tomadas.length === MANZANAS.length ? 'Activar' : 'Examinar';
}

const faltanTexto = (n: number) => (n === 1 ? 'Falta 1 manzanita' : `Faltan ${n} manzanitas`);

/** El aviso después de tocar. Se entiende sin sonido ni animación. */
export function avisoDe(t: Toque): string {
	const n = t.estado.tomadas.length;
	if (t.id === 'arco') {
		if (t.estado.activo) return t.cambio ? 'El Umbral despertó' : 'El portal está abierto';
		return faltanTexto(MANZANAS.length - n);
	}
	if (!t.cambio) return `Manzanitas ${n} / ${MANZANAS.length}`;
	return n === MANZANAS.length ? `Manzanitas ${n} / ${MANZANAS.length} · Vuelve al arco` : `Manzanitas ${n} / ${MANZANAS.length}`;
}

/** La pista del arco: un solo sitio pendiente, dicho como lo diría alguien de la isla. */
export const PISTAS: Record<Lugar, string> = {
	escalera: 'Busca entre las flores, junto al primer peldaño.',
	arbol: 'Rodea el tronco del árbol grande: algo brilla detrás de una raíz.',
	agua: 'Mira en la orilla, junto a la caída de agua.'
};

export const NOMBRES_LUGAR: Record<Lugar, string> = { escalera: 'Peldaños', arbol: 'Árbol', agua: 'Orilla' };

// --- Volar: F, o Espacio dos veces seguidas (como en los juegos de bloques). ---

/** Milisegundos entre dos Espacios para que cuente como doble. */
export const DOBLE_TOQUE = 320;

export class DobleToque {
	private ultimo = -Infinity;

	/** Una pulsación en el instante `t` (ms). Devuelve true si con la anterior hace un doble toque. */
	pulsar(t: number): boolean {
		const doble = t - this.ultimo <= DOBLE_TOQUE;
		this.ultimo = doble ? -Infinity : t;
		return doble;
	}
}
