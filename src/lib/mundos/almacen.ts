// Dónde viven los mundos de este dispositivo. En el navegador, IndexedDB (aguanta mundos grandes
// cuando lleguen los bloques); en las pruebas, memoria. Nada sale del dispositivo.
import type { MundoGuardado } from './mundo';

export interface Almacen {
	/** Del editado más reciente al más viejo. */
	listar(): Promise<MundoGuardado[]>;
	guardar(mundo: MundoGuardado): Promise<void>;
	/** Borra el mundo y sus bloques. */
	borrar(id: string): Promise<void>;
	/** Bloques del mundo (formato del núcleo), o nada si nunca se jugó: empieza como la plantilla. */
	leerBloques(id: string): Promise<Uint8Array | undefined>;
	/** Guarda los bloques y marca el mundo como editado. */
	guardarBloques(mundo: MundoGuardado, bloques: Uint8Array, ahora: number): Promise<void>;
}

const ordenar = (lista: MundoGuardado[]) => lista.sort((a, b) => b.editado - a.editado);

export function almacenEnMemoria(): Almacen {
	const mundos = new Map<string, MundoGuardado>();
	const bloques = new Map<string, Uint8Array>();
	return {
		async listar() {
			return ordenar([...mundos.values()].map((m) => structuredClone(m)));
		},
		async guardar(mundo) {
			mundos.set(mundo.id, structuredClone(mundo));
		},
		async borrar(id) {
			mundos.delete(id);
			bloques.delete(id);
		},
		async leerBloques(id) {
			const b = bloques.get(id);
			return b && b.slice();
		},
		async guardarBloques(mundo, datos, ahora) {
			bloques.set(mundo.id, datos.slice());
			mundos.set(mundo.id, { ...structuredClone(mundo), editado: ahora });
		}
	};
}

const BASE = 'myria';
const TABLA = 'mundos';
// Versión 2 de la base: los bloques van en su propia tabla, para que la lista no los cargue.
const BLOQUES = 'bloques';
type FilaBloques = { id: string; datos: Uint8Array };

export function almacenIndexedDB(): Almacen {
	let abierta: Promise<IDBDatabase> | undefined;
	const db = () =>
		(abierta ??= new Promise((resolver, fallar) => {
			const pedido = indexedDB.open(BASE, 2);
			pedido.onupgradeneeded = () => {
				const base = pedido.result;
				if (!base.objectStoreNames.contains(TABLA)) base.createObjectStore(TABLA, { keyPath: 'id' });
				if (!base.objectStoreNames.contains(BLOQUES)) base.createObjectStore(BLOQUES, { keyPath: 'id' });
			};
			pedido.onsuccess = () => resolver(pedido.result);
			pedido.onerror = () => fallar(pedido.error);
		}));

	/** Una transacción sobre una o dos tablas; termina cuando el navegador confirma que guardó. */
	async function operar<T>(
		tablas: string[],
		modo: IDBTransactionMode,
		hacer: (t: (nombre: string) => IDBObjectStore) => IDBRequest<T> | void
	) {
		const base = await db();
		return new Promise<T | undefined>((resolver, fallar) => {
			const tx = base.transaction(tablas, modo);
			const pedido = hacer((nombre) => tx.objectStore(nombre));
			tx.oncomplete = () => resolver(pedido ? pedido.result : undefined);
			tx.onerror = () => fallar(tx.error);
			tx.onabort = () => fallar(tx.error);
		});
	}

	return {
		async listar() {
			return ordenar((await operar([TABLA], 'readonly', (t) => t(TABLA).getAll() as IDBRequest<MundoGuardado[]>)) ?? []);
		},
		async guardar(mundo) {
			await operar([TABLA], 'readwrite', (t) => t(TABLA).put(structuredClone(mundo)));
		},
		async borrar(id) {
			await operar([TABLA, BLOQUES], 'readwrite', (t) => {
				t(TABLA).delete(id);
				t(BLOQUES).delete(id);
			});
		},
		async leerBloques(id) {
			const fila = await operar([BLOQUES], 'readonly', (t) => t(BLOQUES).get(id) as IDBRequest<FilaBloques | undefined>);
			return fila?.datos;
		},
		async guardarBloques(mundo, datos, ahora) {
			await operar([TABLA, BLOQUES], 'readwrite', (t) => {
				t(BLOQUES).put({ id: mundo.id, datos } satisfies FilaBloques);
				t(TABLA).put({ ...structuredClone(mundo), editado: ahora });
			});
		}
	};
}
