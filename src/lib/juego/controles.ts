// Traducción de teclas, palanca y arrastres a lo que entiende la partida. Sin DOM, para probarla.
import type { Entrada } from '@myria/nucleo';

export type Palanca = { x: number; y: number };

const ADELANTE = ['KeyW', 'ArrowUp'];
const ATRAS = ['KeyS', 'ArrowDown'];
const DERECHA = ['KeyD', 'ArrowRight'];
const IZQUIERDA = ['KeyA', 'ArrowLeft'];

const alguna = (teclas: ReadonlySet<string>, lista: string[]) => lista.some((t) => teclas.has(t));

/** Teclas (códigos físicos, así WASD funciona en cualquier distribución) y palanca, juntas. */
export function entradaDe(teclas: ReadonlySet<string>, palanca: Palanca, saltoTactil: boolean): Omit<Entrada, 'giro'> {
	let adelante = (alguna(teclas, ADELANTE) ? 1 : 0) - (alguna(teclas, ATRAS) ? 1 : 0) + palanca.y;
	let derecha = (alguna(teclas, DERECHA) ? 1 : 0) - (alguna(teclas, IZQUIERDA) ? 1 : 0) + palanca.x;
	// En diagonal no se camina más rápido.
	const largo = Math.hypot(adelante, derecha);
	if (largo > 1) {
		adelante /= largo;
		derecha /= largo;
	}
	return { adelante, derecha, saltar: saltoTactil || teclas.has('Space') };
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
