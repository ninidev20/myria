// @ts-nocheck -- IndexedDB a medias, solo para pruebas: no imita los tipos del navegador.
// IndexedDB mínimo en memoria para las pruebas de la mudanza: cada llamada a indexedDBFalso() es un
// origen distinto. Solo lo que usa static/mudanza.js: open (con versión y onupgradeneeded),
// databases, objectStoreNames, createObjectStore, transaction, getAll y add (falla si el id existe).
const tarde = (f) => setTimeout(f, 0);

function pedido() {
	return { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
}

export function indexedDBFalso() {
	const bases = new Map(); // nombre → { version, tablas: Map<nombre, Map<id, fila>> }
	function db(nombre) {
		const b = bases.get(nombre);
		return {
			objectStoreNames: { contains: (t) => b.tablas.has(t) },
			createObjectStore(t) {
				b.tablas.set(t, new Map());
			},
			close() {},
			transaction(nombres) {
				const lista = [].concat(nombres);
				const tx = { oncomplete: null, onerror: null, onabort: null, error: null, pendientes: 0 };
				const terminar = () => {
					if (tx.pendientes === 0) tarde(() => tx.oncomplete && tx.oncomplete());
				};
				tx.objectStore = (t) => {
					if (!lista.includes(t)) throw new Error(`Tabla fuera de la transacción: ${t}`);
					const tabla = b.tablas.get(t);
					const operar = (hacer) => {
						const p = pedido();
						tx.pendientes++;
						tarde(() => {
							try {
								p.result = hacer();
								p.onsuccess && p.onsuccess({ target: p });
							} catch (error) {
								p.error = error;
								let evitado = false;
								p.onerror && p.onerror({ target: p, preventDefault: () => (evitado = true), stopPropagation() {} });
								if (!evitado) {
									tx.error = error;
									tx.onabort && tx.onabort();
									return;
								}
							}
							tx.pendientes--;
							terminar();
						});
						return p;
					};
					return {
						getAll: () => operar(() => [...tabla.values()].map((f) => structuredClone(f))),
						add: (fila) =>
							operar(() => {
								if (tabla.has(fila.id)) throw Object.assign(new Error('Ya existe'), { name: 'ConstraintError' });
								tabla.set(fila.id, structuredClone(fila));
								return fila.id;
							})
					};
				};
				tarde(terminar);
				return tx;
			}
		};
	}
	return {
		bases,
		async databases() {
			return [...bases.entries()].map(([name, b]) => ({ name, version: b.version }));
		},
		open(nombre, version) {
			const p = pedido();
			tarde(() => {
				const existente = bases.get(nombre);
				if (existente && version !== undefined && version < existente.version) {
					p.error = Object.assign(new Error('Versión vieja'), { name: 'VersionError' });
					p.onerror && p.onerror({ preventDefault() {} });
					return;
				}
				const b = existente ?? { version: 0, tablas: new Map() };
				bases.set(nombre, b);
				const nueva = version ?? Math.max(b.version, 1);
				p.result = db(nombre);
				if (nueva > b.version) {
					b.version = nueva;
					p.onupgradeneeded && p.onupgradeneeded();
				}
				p.onsuccess && p.onsuccess();
			});
			return p;
		}
	};
}
