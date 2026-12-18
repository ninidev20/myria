// Variantes: copias de un juego del catálogo con datos propios (nombre, tema, tiempo, tamaño…),
// sin código. Se guardan en este dispositivo, aparte de los mundos (otra clave de localStorage:
// no tocan la base de mundos guardados), y se juegan o comparten como el juego original. Cada
// dato pasa por `configurar` del juego, así que llega acotado aunque el archivo se edite a mano.
import { buscaminas, construye, faro, type CualquierReglas } from '@myria/nucleo';

export type Variante = {
	id: string;
	/** Id del juego en el catálogo (el mismo que va en el link). */
	juego: string;
	/** La configuración, ya validada por el juego. */
	datos: Record<string, unknown>;
	creada: number;
	editada: number;
};

export type Campo =
	| { clave: string; etiqueta: string; tipo: 'texto'; max: number; ayuda?: string; vacio?: string }
	| { clave: string; etiqueta: string; tipo: 'opciones'; opciones: { valor: number; texto: string }[]; ayuda?: string };

export type Editable = {
	reglas: CualquierReglas;
	nombre: string;
	campos: Campo[];
	/** Una línea con lo que cambia en esta variante. */
	resumen(datos: Record<string, unknown>): string;
};

const minutos = [1, 2, 3, 4, 5].map((m) => ({ valor: m * 60, texto: m === 1 ? '1 minuto' : `${m} minutos` }));

/** Lo que se puede cambiar de cada juego, sin código. */
export const EDITABLES: Record<string, Editable> = {
	construye: {
		reglas: construye,
		nombre: 'Construye en 3 minutos',
		campos: [
			{ clave: 'titulo', etiqueta: 'Nombre', tipo: 'texto', max: 40 },
			{ clave: 'tema', etiqueta: 'Tema', tipo: 'texto', max: 60, vacio: 'Sorpresa en cada ronda', ayuda: 'Si lo dejas vacío, sale uno distinto en cada ronda.' },
			{ clave: 'duracion', etiqueta: 'Tiempo para construir', tipo: 'opciones', opciones: minutos }
		],
		resumen: (d) => `${(d.tema as string) || 'Tema sorpresa'} · ${minutos.find((m) => m.valor === d.duracion)?.texto ?? ''}`
	},
	buscaminas: {
		reglas: buscaminas,
		nombre: 'Buscaminas cooperativo',
		campos: [
			{ clave: 'titulo', etiqueta: 'Nombre', tipo: 'texto', max: 40 },
			{
				clave: 'lado',
				etiqueta: 'Tablero',
				tipo: 'opciones',
				opciones: [5, 6, 8, 10, 12].map((n) => ({ valor: n, texto: `${n} × ${n}` }))
			},
			{
				clave: 'minas',
				etiqueta: 'Minas',
				tipo: 'opciones',
				opciones: [3, 4, 6, 8, 10, 12, 16, 20, 26].map((n) => ({ valor: n, texto: `${n}` })),
				ayuda: 'En un tablero chico, las minas se ajustan para que el primer clic siga siendo seguro.'
			}
		],
		resumen: (d) => `${d.lado} × ${d.lado} · ${d.minas} minas`
	},
	'vuelta-al-faro': {
		reglas: faro,
		nombre: 'Vuelta al Faro',
		campos: [
			{ clave: 'titulo', etiqueta: 'Nombre', tipo: 'texto', max: 40 },
			{
				clave: 'vueltas',
				etiqueta: 'Vueltas',
				tipo: 'opciones',
				opciones: [1, 2, 3, 4, 5].map((n) => ({ valor: n, texto: n === 1 ? '1 vuelta' : `${n} vueltas` }))
			}
		],
		resumen: (d) => `${d.vueltas} ${d.vueltas === 1 ? 'vuelta' : 'vueltas'}`
	}
};

export const CLAVE_VARIANTES = 'myria.variantes';
const MAXIMO = 50;

type AlmacenTexto = Pick<Storage, 'getItem' | 'setItem'>;

/** Los datos de una variante, pasados por las reglas del juego (acotados y con lo que falte). */
export function validar(juego: string, datos: unknown): Record<string, unknown> | null {
	const e = EDITABLES[juego];
	return e ? (e.reglas.configurar(datos) as Record<string, unknown>) : null;
}

export function leerVariantes(almacen: AlmacenTexto): Variante[] {
	let crudo: unknown;
	try {
		crudo = JSON.parse(almacen.getItem(CLAVE_VARIANTES) ?? '[]');
	} catch {
		return [];
	}
	if (!Array.isArray(crudo)) return [];
	const lista: Variante[] = [];
	for (const v of crudo.slice(0, MAXIMO)) {
		if (!v || typeof v !== 'object') continue;
		const { id, juego, datos, creada, editada } = v as Record<string, unknown>;
		if (typeof id !== 'string' || !/^[a-z0-9]{6,20}$/.test(id) || typeof juego !== 'string') continue;
		const limpios = validar(juego, datos);
		if (!limpios) continue;
		const fecha = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
		lista.push({ id, juego, datos: limpios, creada: fecha(creada), editada: fecha(editada) });
	}
	return lista;
}

function escribir(almacen: AlmacenTexto, lista: Variante[]) {
	almacen.setItem(CLAVE_VARIANTES, JSON.stringify(lista.slice(0, MAXIMO)));
}

const nuevoId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);

/** Guarda una variante nueva o la cambia (si ya existe su id). Devuelve la guardada. */
export function guardarVariante(almacen: AlmacenTexto, juego: string, datos: unknown, id?: string, ahora = Date.now()): Variante | null {
	const limpios = validar(juego, datos);
	if (!limpios) return null;
	const lista = leerVariantes(almacen);
	const vieja = id ? lista.find((v) => v.id === id) : undefined;
	const v: Variante = vieja
		? { ...vieja, datos: limpios, editada: ahora }
		: { id: nuevoId(), juego, datos: limpios, creada: ahora, editada: ahora };
	escribir(almacen, vieja ? lista.map((x) => (x.id === v.id ? v : x)) : [v, ...lista]);
	return v;
}

export function borrarVariante(almacen: AlmacenTexto, id: string) {
	escribir(almacen, leerVariantes(almacen).filter((v) => v.id !== id));
}

/** Los datos para empezar una variante nueva: los del juego original, con otro nombre. */
export function datosIniciales(juego: string, nombreBase: string): Record<string, unknown> | null {
	const datos = validar(juego, {});
	return datos ? { ...datos, titulo: `Mi ${nombreBase}`.slice(0, 40) } : null;
}
