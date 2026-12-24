// Qué se le enseña a quien entra: una ayuda grande al empezar, un aviso corto al cambiar de vista
// o de puntero, y la misma ayuda a mano en el botón «Controles». Sin three.js, para probarla.
import type { Puntero, Vista } from './preferencias';

export type LineaAyuda = { teclas: string; texto: string };

export type DatosAyuda = {
	tactil: boolean;
	/** La experiencia pone la cámara (un coche): no se ofrece V. */
	vistaFija?: boolean;
	/** Qué hacen el clic izquierdo y el derecho (o los botones grandes en el celular). */
	acciones: { primario: string; secundario: string };
	/** Líneas propias de la experiencia (p. ej. «B · Mochila»). Van al final. */
	extra?: LineaAyuda[];
	/** Lo mismo, para el celular (sin nombrar teclas). */
	extraTactil?: LineaAyuda[];
	/** Para juegos con mando propio (un coche): reemplaza caminar, saltar, agacharse y los clics. */
	mover?: LineaAyuda[];
	/** Lo mismo, para el celular. */
	moverTactil?: LineaAyuda[];
	/** En el celular se construye tocando la pantalla (tocar pone, mantener quita). */
	tocarParaConstruir?: boolean;
	/** Se puede volar (modo construir). */
	volar?: boolean;
};

export const CLAVE_AYUDA = 'myria.ayuda-al-entrar';

/** Las líneas de la ayuda grande. En el celular no se nombran teclas. */
export function lineasAyuda(d: DatosAyuda): LineaAyuda[] {
	if (d.tactil) {
		const l: LineaAyuda[] = d.moverTactil?.length
			? [...d.moverTactil]
			: [
					{ teclas: 'Palanca', texto: 'Caminar' },
					{ teclas: 'Arrastra la pantalla', texto: 'Mirar alrededor' },
					{ teclas: 'Botón ↓', texto: 'Agacharse: no te caes del borde' },
					{ teclas: 'Botón ↑', texto: 'Saltar' }
				];
		if (d.tocarParaConstruir)
			l.push(
				{ teclas: 'Toca un lugar', texto: `${d.acciones.secundario} ahí` },
				{ teclas: 'Mantén el dedo', texto: d.acciones.primario }
			);
		if (!d.moverTactil?.length && d.acciones.primario !== d.acciones.secundario)
			l.push({ teclas: 'Botones grandes', texto: `${d.acciones.primario} y ${d.acciones.secundario}${d.tocarParaConstruir ? ' donde tocaste' : ''}` });
		if (d.volar) l.push({ teclas: 'Botón ↑ dos veces', texto: 'Volar: ↑ sube y ↓ baja' });
		l.push(...(d.extraTactil ?? []));
		if (!d.vistaFija) l.push({ teclas: 'Pausa', texto: 'Primera o tercera persona' });
		return l;
	}
	const l: LineaAyuda[] = d.mover?.length
		? [...d.mover]
		: [
				{ teclas: 'WASD', texto: 'Caminar' },
				{ teclas: 'Espacio', texto: 'Saltar' },
				{ teclas: 'Shift', texto: 'Agacharse: no te caes del borde' }
			];
	if (d.volar) l.push({ teclas: 'F o Espacio dos veces', texto: 'Volar: Espacio sube y Shift baja' });
	if (!d.mover?.length) {
		l.push({ teclas: 'Clic izquierdo', texto: d.acciones.primario }, { teclas: 'Clic derecho', texto: d.acciones.secundario });
	}
	if (!d.vistaFija) {
		l.push({ teclas: 'V', texto: 'Primera o tercera persona' });
		l.push({ teclas: 'C', texto: 'Mira fija o cursor libre' });
		l.push({ teclas: 'Cursor libre + clic derecho', texto: 'Mantén y arrastra para girar la cámara' });
		l.push({ teclas: 'H', texto: 'Saludar (se ve en tercera persona)' });
	}
	l.push(...(d.extra ?? []));
	l.push({ teclas: 'Esc', texto: 'Pausa y ajustes' });
	return l;
}

/** El aviso corto que confirma el cambio, con la tecla para volver. */
export function avisoDeModo(cambio: { vista: Vista } | { puntero: Puntero }): string {
	if ('vista' in cambio) return cambio.vista === 'tercera' ? 'Tercera persona · V para volver' : 'Primera persona · V para volver';
	return cambio.puntero === 'libre' ? 'Cursor libre · clic derecho y arrastra para girar · C para volver' : 'Mira fija · C para volver';
}

type Guardar = Pick<Storage, 'getItem' | 'setItem'>;

/** Se muestra al entrar, salvo que la persona marcó que ya no. */
export function mostrarAlEntrar(almacen: Guardar | undefined): boolean {
	try {
		return almacen?.getItem(CLAVE_AYUDA) !== 'no';
	} catch {
		return true;
	}
}

export function recordarAlEntrar(almacen: Guardar | undefined, mostrar: boolean): void {
	try {
		almacen?.setItem(CLAVE_AYUDA, mostrar ? 'si' : 'no');
	} catch {
		// Modo privado o sin espacio: vale solo esta vez.
	}
}
