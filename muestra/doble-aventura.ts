// Lo que la aventura suma a la escena, también en dos versiones: la escena doble pide una por cada
// lienzo y aquí se reparte lo que diga el juego. A la que llega tarde se le cuenta lo último.
import type { Montaje } from '../src/lib/juego/escena';
import { crearEscenaAventura as crearAhora, type EscenaAventura } from '../src/lib/juego/escena-aventura';
import { crearEscenaAventura as crearAntes } from './antes/juego/escena-aventura';
import { montando } from './montando';

export type { EscenaAventura };
type Todo = Parameters<typeof crearAhora>;
let vivas: EscenaAventura[] = [];
let ultimo: Partial<Record<keyof EscenaAventura, unknown[]>> = {};
const REPETIR = ['refrescar', 'guiar', 'enfocar', 'armar'] as const;

export function crearEscenaAventura(...a: Todo): EscenaAventura {
	const esta = (montando.cual === 'antes' ? (crearAntes as unknown as typeof crearAhora) : crearAhora)(...a);
	vivas.push(esta);
	for (const k of REPETIR) if (ultimo[k]) (esta[k] as (...x: unknown[]) => void)(...ultimo[k]!);
	const atodas = (k: 'refrescar' | 'sucesos' | 'guiar' | 'enfocar' | 'repararPuente' | 'armar') =>
		((...x: unknown[]) => {
			ultimo[k] = x;
			for (const v of vivas) (v[k] as (...y: unknown[]) => void)(...x);
		}) as never;
	return {
		refrescar: atodas('refrescar'),
		sucesos: atodas('sucesos'),
		guiar: atodas('guiar'),
		enfocar: atodas('enfocar'),
		repararPuente: atodas('repararPuente'),
		armar: atodas('armar'),
		animar: (...x: Parameters<Montaje['animar']>) => esta.animar(...x),
		opciones: (o: { sencillo: boolean }) => esta.opciones?.(o),
		dispose() {
			vivas = vivas.filter((v) => v !== esta);
			if (!vivas.length) ultimo = {};
			esta.dispose();
		}
	};
}
