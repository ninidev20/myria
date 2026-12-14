export type Filtro<C extends string> = { texto: string; categoria: C | null };

export const normalizar = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.trim();

/** Filtra por categoría y por texto en nombre o descripción, sin importar mayúsculas ni tildes. */
export function filtrar<T extends { nombre: string; descripcion: string; categoria: string }>(
	items: readonly T[],
	{ texto, categoria }: Filtro<T['categoria']>
): T[] {
	const buscado = normalizar(texto);
	return items.filter(
		(i) =>
			(categoria === null || i.categoria === categoria) &&
			(!buscado || normalizar(`${i.nombre} ${i.descripcion}`).includes(buscado))
	);
}
