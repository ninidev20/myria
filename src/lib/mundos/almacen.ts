// Dónde viven los mundos de este dispositivo. En el navegador, IndexedDB (aguanta mundos grandes
// cuando lleguen los bloques); en las pruebas, memoria. Nada sale del dispositivo.
import type { MundoGuardado } from './mundo';

export interface Almacen {
	/** Del editado más reciente al más viejo. */
	listar(): Promise<MundoGuardado[]>;
	guardar(mundo: MundoGuardado): Promise<void>;
	borrar(id: string): Promise<void>;
}

const ordenar = (lista: MundoGuardado[]) => lista.sort((a, b) => b.editado - a.editado);

export function almacenEnMemoria(): Almacen {
	const mundos = new Map<string, MundoGuardado>();
	return {
		async listar() {
			return ordenar([...mundos.values()].map((m) => structuredClone(m)));
		},
		async guardar(mundo) {
			mundos.set(mundo.id, structuredClone(mundo));
		},
		async borrar(id) {
			mundos.delete(id);
		}
	};
}

const BASE = 'myria';
const TABLA = 'mundos';

export function almacenIndexedDB(): Almacen {
	let abierta: Promise<IDBDatabase> | undefined;
	const db = () =>
		(abierta ??= new Promise((resolver, fallar) => {
			const pedido = indexedDB.open(BASE, 1);
			pedido.onupgradeneeded = () => pedido.result.createObjectStore(TABLA, { keyPath: 'id' });
			pedido.onsuccess = () => resolver(pedido.result);
			pedido.onerror = () => fallar(pedido.error);
		}));

	async function operar<T>(modo: IDBTransactionMode, hacer: (t: IDBObjectStore) => IDBRequest<T>) {
		const base = await db();
		return new Promise<T>((resolver, fallar) => {
			const tx = base.transaction(TABLA, modo);
			const pedido = hacer(tx.objectStore(TABLA));
			tx.oncomplete = () => resolver(pedido.result);
			tx.onerror = () => fallar(tx.error);
			tx.onabort = () => fallar(tx.error);
		});
	}

	return {
		async listar() {
			return ordenar(await operar('readonly', (t) => t.getAll() as IDBRequest<MundoGuardado[]>));
		},
		async guardar(mundo) {
			await operar('readwrite', (t) => t.put(structuredClone(mundo)));
		},
		async borrar(id) {
			await operar('readwrite', (t) => t.delete(id));
		}
	};
}
