// Recambios del avatar v2 que ofrece el armario, sin three.js (lo leen el armario y sus pruebas).
// Los archivos los arma herramientas/avatar-v2.ts. La opción 0 es la de la lámina de Arais; las
// demás son recambios de prueba hechos por script, no arte de Arais.

export const RECAMBIOS = {
	pelo: { titulo: 'Pelo', opciones: [{ nombre: 'Original' }, { nombre: 'Melena', archivo: 'pelo-melena.glb.gz' }] },
	chaqueta: { titulo: 'Chaqueta', opciones: [{ nombre: 'Océano' }, { nombre: 'Larga musgo', archivo: 'chaqueta-larga.glb.gz' }] }
} as const satisfies Record<string, { titulo: string; opciones: readonly { nombre: string; archivo?: string }[] }>;

export type Recambio = keyof typeof RECAMBIOS;
export const LISTA_RECAMBIOS = Object.keys(RECAMBIOS) as Recambio[];
export type OpcionesV2 = Record<Recambio, number>;
export const OPCIONES_ORIGINALES: OpcionesV2 = { pelo: 0, chaqueta: 0 };

/** Lo guardado, o la opción original si falta o no existe. */
export function leerOpcionesV2(crudo: unknown): OpcionesV2 {
	const c = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>;
	const o = { ...OPCIONES_ORIGINALES };
	for (const r of LISTA_RECAMBIOS) {
		const n = c[r];
		if (Number.isInteger(n) && (n as number) >= 0 && (n as number) < RECAMBIOS[r].opciones.length) o[r] = n as number;
	}
	return o;
}

/** Siguiente o anterior opción de un recambio, dando la vuelta. */
export function otroRecambio(r: Recambio, actual: number, paso: 1 | -1): number {
	const n = RECAMBIOS[r].opciones.length;
	return (((actual + paso) % n) + n) % n;
}

/** Los archivos de recambio que pide un juego de opciones (vacío con todo original). */
export function archivosDeOpciones(o: OpcionesV2): string[] {
	const lista: string[] = [];
	for (const r of LISTA_RECAMBIOS) {
		const op = RECAMBIOS[r].opciones[o[r]] as { archivo?: string } | undefined;
		if (op?.archivo) lista.push(op.archivo);
	}
	return lista;
}
