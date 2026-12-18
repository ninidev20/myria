// Armario local: atuendos para el avatar propio, guardados solo en este equipo (localStorage),
// aparte de los mundos y de las partidas. Un atuendo es una base y una opción por prenda; las
// piezas viven en static/arte/armario como GLB sueltos, así se bajan solo las que se ponen.
// No cambia el tamaño del jugador ni viaja por la red: los demás siguen viendo el avatar de bloques.

export const RUTA_ARMARIO = '/arte/armario';

export type Base = 'corredora' | 'corredor';
export const BASES: { id: Base; nombre: string }[] = [
	{ id: 'corredora', nombre: 'Corredora' },
	{ id: 'corredor', nombre: 'Corredor' }
];

export const PRENDAS = ['pelo', 'chaqueta', 'panuelo', 'capa', 'cinto', 'pantalon', 'botas'] as const;
export type Prenda = (typeof PRENDAS)[number];

/** Opciones de cada prenda; la 0 es la del Correcaminos original. */
export const CATALOGO: Record<Prenda, { titulo: string; opciones: string[]; opcional?: boolean }> = {
	pelo: {
		titulo: 'Pelo',
		opciones: ['Fleco original', 'Coleta alta', 'Bob angular', 'Coleta baja', 'Trenza lateral', 'Corte al ras', 'Ondas cortas', 'Raya al medio', 'Moño doble', 'Cresta ladeada']
	},
	chaqueta: {
		titulo: 'Chaqueta',
		opciones: ['Camino verde', 'Lino de puerto', 'Bomber de bosque', 'Suéter alto', 'Abrigo asimétrico', 'Cuero de viaje', 'Chaquetón de lluvia', 'Chaleco de taller', 'Uniforme de guardia', 'Túnica cruzada']
	},
	panuelo: {
		titulo: 'Pañuelo',
		opciones: ['Mostaza del camino', 'Corbata corta', 'Cuello alto', 'Bufanda larga', 'Nudo lateral', 'Cuello marinero', 'Dos puntas', 'Pañuelo de seda', 'Lazo ancho', 'Cuello tejido']
	},
	capa: {
		titulo: 'Capa',
		opcional: true,
		opciones: ['De un hombro', 'Ala corta', 'Cuero reforzado', 'Media luna', 'Capelina de lluvia', 'Bandolera frontal', 'Ala larga', 'Cuello de abrigo', 'Doble panel', 'Mantón triangular']
	},
	cinto: {
		titulo: 'Cinto',
		opciones: ['Mapa al cinto', 'Doble bolsita', 'Bolsillo fino', 'Frasco de viaje', 'Farol de paso', 'Estuche largo', 'Bolsas de herramientas', 'Libro de ruta', 'Brújula', 'Cinto sencillo']
	},
	pantalon: {
		titulo: 'Pantalón',
		opciones: ['Ruta clásica', 'Cargo', 'Bombacho', 'Patrulla', 'Pescador', 'Taller', 'Patinador', 'Montaña', 'Vanguardia', 'Carretera']
	},
	botas: {
		titulo: 'Botas',
		opciones: ['Correcaminos', 'Botín corto', 'Rastreadores', 'Lluvia', 'Placa de viaje', 'Andarín', 'Sendero', 'Taller reforzado', 'Nieve', 'Zapatilla veloz']
	}
};

/** -1 solo vale en las prendas opcionales (hoy, la capa): "sin capa". */
export const SIN_PRENDA = -1;

export type Piezas = Record<Prenda, number>;
export type Atuendo = { id: string; nombre: string; base: Base; piezas: Piezas };
export type Armario = { v: 1; atuendos: Atuendo[]; /** null: avatar de bloques. */ activo: string | null };

export const CLAVE_ARMARIO = 'myria.armario';
export const MAX_ATUENDOS = 8;
export const LARGO_NOMBRE = 24;

export const PIEZAS_ORIGINALES: Piezas = { pelo: 0, chaqueta: 0, panuelo: 0, capa: 0, cinto: 0, pantalon: 0, botas: 0 };

/** El atuendo completo de la lámina aprobada; se ofrece al abrir el armario por primera vez. */
export function correcaminos(id = 'correcaminos'): Atuendo {
	return { id, nombre: 'Correcaminos', base: 'corredora', piezas: { ...PIEZAS_ORIGINALES } };
}

/** Sin nada guardado el jugador sigue con el avatar de bloques: vestirse es algo que se elige. */
export const ARMARIO_INICIAL: Armario = { v: 1, atuendos: [correcaminos()], activo: null };

const nn = (n: number) => String(n).padStart(2, '0');
export const archivoBase = (b: Base) => `base-${b}.glb.gz`;
export const archivoPieza = (p: Prenda, n: number) => `${p}-${nn(n)}.glb.gz`;

/** Los archivos que hay que bajar para ponerse un atuendo, base primero. */
export function archivosDe(a: Atuendo): string[] {
	const lista = [archivoBase(a.base)];
	for (const p of PRENDAS) if (a.piezas[p] !== SIN_PRENDA) lista.push(archivoPieza(p, a.piezas[p]));
	return lista;
}

/** Todos los archivos que el armario puede pedir (para la prueba de que existen y nada más). */
export function todosLosArchivos(): string[] {
	const lista = BASES.map((b) => archivoBase(b.id));
	for (const p of PRENDAS) CATALOGO[p].opciones.forEach((_, n) => lista.push(archivoPieza(p, n)));
	return lista;
}

export const nombreDeOpcion = (p: Prenda, n: number) => (n === SIN_PRENDA ? `Sin ${CATALOGO[p].titulo.toLowerCase()}` : CATALOGO[p].opciones[n]);

/** Siguiente o anterior opción de una prenda, dando la vuelta; en las opcionales pasa por "sin". */
export function otraOpcion(p: Prenda, actual: number, paso: 1 | -1): number {
	const minimo = CATALOGO[p].opcional ? SIN_PRENDA : 0;
	const cuantas = CATALOGO[p].opciones.length - minimo;
	return ((((actual - minimo + paso) % cuantas) + cuantas) % cuantas) + minimo;
}

const limpiarNombre = (n: unknown) => (typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, LARGO_NOMBRE) : '');

function leerAtuendo(crudo: unknown): Atuendo | null {
	if (!crudo || typeof crudo !== 'object') return null;
	const a = crudo as Partial<Record<keyof Atuendo, unknown>>;
	if (typeof a.id !== 'string' || !a.id || a.id.length > 64) return null;
	const base: Base = a.base === 'corredor' ? 'corredor' : 'corredora';
	const crudas = (a.piezas && typeof a.piezas === 'object' ? a.piezas : {}) as Record<string, unknown>;
	const piezas = { ...PIEZAS_ORIGINALES };
	for (const p of PRENDAS) {
		const n = crudas[p];
		const minimo = CATALOGO[p].opcional ? SIN_PRENDA : 0;
		if (Number.isInteger(n) && (n as number) >= minimo && (n as number) < CATALOGO[p].opciones.length) piezas[p] = n as number;
	}
	return { id: a.id, nombre: limpiarNombre(a.nombre) || 'Atuendo', base, piezas };
}

type Guardar = Pick<Storage, 'getItem' | 'setItem'>;

/** Lee el armario; lo dañado o de otra versión se descarta y queda el inicial (avatar de bloques). */
export function leerArmario(almacen: Guardar | undefined): Armario {
	let crudo: unknown;
	try {
		crudo = JSON.parse(almacen?.getItem(CLAVE_ARMARIO) ?? 'null');
	} catch {
		crudo = null;
	}
	if (!crudo || typeof crudo !== 'object' || (crudo as { v?: unknown }).v !== 1) return structuredClone(ARMARIO_INICIAL);
	const c = crudo as { atuendos?: unknown; activo?: unknown };
	const atuendos: Atuendo[] = [];
	for (const a of Array.isArray(c.atuendos) ? c.atuendos : []) {
		const bueno = leerAtuendo(a);
		if (bueno && !atuendos.some((x) => x.id === bueno.id) && atuendos.length < MAX_ATUENDOS) atuendos.push(bueno);
	}
	const activo = typeof c.activo === 'string' && atuendos.some((a) => a.id === c.activo) ? c.activo : null;
	return { v: 1, atuendos, activo };
}

/** Guarda; devuelve false si el navegador no deja (sin espacio o en modo privado). */
export function guardarArmario(almacen: Guardar | undefined, a: Armario): boolean {
	try {
		if (!almacen) return false;
		almacen.setItem(CLAVE_ARMARIO, JSON.stringify(leerArmario({ getItem: () => JSON.stringify(a), setItem() {} })));
		return true;
	} catch {
		return false;
	}
}

/** El atuendo que lleva puesto el jugador, o null si va con el avatar de bloques. */
export function atuendoActivo(a: Armario): Atuendo | null {
	return a.atuendos.find((x) => x.id === a.activo) ?? null;
}
