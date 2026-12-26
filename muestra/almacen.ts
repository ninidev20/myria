// Un solo mundo, en memoria: Isla Umbral con una casita y una fila de bloques de cada material.
import { AMBAR, BASALTO, JADE, MARFIL, Partida, PIZARRA, VIDRIO } from '@myria/nucleo';
import { codificar } from '../paquetes/nucleo/src/codigo';

function bloques(): Uint8Array {
	const t = new Partida({ plantilla: 'isla-umbral-kit' }).terreno;
	// Casita a la derecha del camino.
	for (let x = 4; x <= 8; x++)
		for (let z = 4; z <= 8; z++) {
			const [bx, bz] = [x === 4 || x === 8, z === 4 || z === 8];
			t.poner(x, -1, z, MARFIL);
			if (!bx && !bz) continue;
			for (let y = 0; y < 3; y++) {
				const puerta = x === 4 && z === 6 && y < 2;
				const ventana = y === 1 && ((bz && x === 6) || (x === 8 && z === 6) || (x === 4 && (z === 5 || z === 7)));
				if (!puerta) t.poner(x, y, z, bx && bz ? AMBAR : ventana ? VIDRIO : y === 0 ? BASALTO : MARFIL);
			}
		}
	for (let k = 0; k < 3; k++) for (let x = 3; x <= 9; x++) for (let z = 3 + k; z <= 9 - k; z++) if (k === 2 || z === 3 + k || z === 9 - k) t.poner(x, 3 + k, z, PIZARRA);
	for (const x of [4, 8]) for (const z of [5, 6, 7]) t.poner(x, 3, z, MARFIL);
	for (const x of [4, 8]) t.poner(x, 4, 6, MARFIL);
	for (let y = 5; y < 7; y++) t.poner(7, y, 7, BASALTO);
	// Muestrario a la izquierda: un poste de dos por material.
	[MARFIL, PIZARRA, JADE, AMBAR, BASALTO, VIDRIO].forEach((m, i) => {
		t.poner(-9 + i, 0, 5 + (i % 2), m);
		if (m !== JADE) t.poner(-9 + i, 1, 5 + (i % 2), m);
	});
	return codificar(t);
}

export type Almacen = ReturnType<typeof almacenIndexedDB>;
export function almacenIndexedDB() {
	return {
		listar: async () => [{ id: null, nombre: 'Isla Umbral', creado: 0, editado: 0, plantilla: 'isla-umbral-kit' }],
		guardar: async () => {},
		borrar: async () => {},
		leerBloques: async () => bloques(),
		guardarBloques: async () => {}
	};
}
