// La misma partida dibujada de dos formas: antes (las texturas del kit) y ahora (pixel art). Cada
// una tiene su lienzo; se ve una a la vez y la otra no gasta nada.
import type { Partida } from '@myria/nucleo';
import type { Calidad } from '../src/lib/juego/calidad';
import { crearEscena as crearAhora, type Escena } from '../src/lib/juego/escena';
import { crearEscena as crearAntes } from './antes/juego/escena';
import { montando } from './montando';

export type Cual = 'antes' | 'ahora';
type Control = { cual: Cual; ver(c: Cual): void; alCambiar?: (c: Cual) => void; partida?: Partida; lista?: Partial<Record<Cual, boolean>> };
export const control: Control = { cual: 'ahora', ver() {} };
(globalThis as unknown as { muestra: Control }).muestra = control;

export function crearEscena(lienzo: HTMLCanvasElement, partida: Partida, calidad: Calidad, reducido = false, escala = 1): Escena {
	const hacer = { antes: crearAntes as unknown as typeof crearAhora, ahora: crearAhora };
	const lienzos: Partial<Record<Cual, HTMLCanvasElement>> = {};
	const escenas: Partial<Record<Cual, Escena>> = {};
	let vista: Parameters<Escena['vista']>[0] = 'primera';
	let medida: [number, number] | undefined;
	let foco: Parameters<Escena['enfocar']> | undefined;
	const montajes: Parameters<Escena['montar']>[0][] = [];
	const montarEn = (c: Cual, crear: (typeof montajes)[number]) => ((montando.cual = c), escenas[c]!.montar(crear), (montando.cual = 'ahora'));
	Object.assign(control, { cual: 'ahora', lista: {} });
	control.alCambiar?.('ahora');
	lienzo.style.background = 'transparent';
	lienzo.style.position = 'relative';
	const abrir = (c: Cual) => {
		if (escenas[c]) return;
		const l = document.createElement('canvas');
		l.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
		lienzo.before(l);
		lienzos[c] = l;
		const e = (escenas[c] = hacer[c](l, partida, calidad, reducido, escala));
		e.vista(vista);
		if (medida) e.tamano(...medida);
		if (foco) e.enfocar(...foco);
		for (const m of montajes) montarEn(c, m);
		void e.completa.then(() => (control.lista = { ...control.lista, [c]: true }));
	};
	const mostrar = () => {
		for (const c of ['antes', 'ahora'] as const) if (lienzos[c]) lienzos[c]!.style.visibility = c === control.cual ? 'visible' : 'hidden';
	};
	control.partida = partida;
	control.ver = (c) => {
		control.cual = c;
		abrir(c);
		escenas[c]!.dibujar(0);
		mostrar();
		control.alCambiar?.(c);
	};
	abrir('ahora');
	const todas = () => Object.values(escenas) as Escena[];
	const una = () => escenas[control.cual]!;
	return {
		completa: escenas.ahora!.completa,
		get umbral() {
			return una().umbral;
		},
		enfocar: (...a) => ((foco = a), todas().forEach((e) => e.enfocar(...a))),
		vista: (v) => ((vista = v), todas().forEach((e) => e.vista(v))),
		tamano: (a, b) => ((medida = [a, b]), todas().forEach((e) => e.tamano(a, b))),
		cambiarCalidad: (c, s = 1) => ((calidad = c), (escala = s), todas().forEach((e) => e.cambiarCalidad(c, s))),
		actualizar: (l) => todas().forEach((e) => e.actualizar(l)),
		apuntar: (c) => todas().forEach((e) => e.apuntar(c)),
		seguir: (c) => una().seguir(c),
		seleccion: () => una().seleccion(),
		otros: (l) => una().otros(l),
		marcas: (l) => una().marcas(l),
		rotulos: (l) => una().rotulos(l),
		piezas: (l) => una().piezas(l),
		montar(crear) {
			montajes.push(crear);
			for (const c of ['antes', 'ahora'] as const) if (escenas[c]) montarEn(c, crear);
		},
		saludar: () => una().saludar(),
		dibujar: (dt) => una().dibujar(dt),
		destruir: () => todas().forEach((e) => e.destruir())
	};
}
