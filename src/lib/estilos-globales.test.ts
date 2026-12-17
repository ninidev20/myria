import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Un `:global(html:has(.clase))` sigue activo en todo el sitio una vez cargado su CSS (al jugar o al
// precargar la página del juego). Si la clase también aparece en otra página, esa página deja de
// hacer scroll: pasó en Explorar, cuyas tarjetas usan la clase «juego».

function svelteDe(carpeta: string): string[] {
	return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? svelteDe(join(carpeta, e.name)) : e.name.endsWith('.svelte') ? [join(carpeta, e.name)] : []
	);
}

const archivos = svelteDe('src').map((ruta) => ({ ruta, texto: readFileSync(ruta, 'utf8') }));

describe('estilos que bloquean el scroll de toda la página', () => {
	const bloqueos = archivos.flatMap(({ ruta, texto }) =>
		[...texto.matchAll(/:global\((?:html|body):has\(\.([\w-]+)\)\)/g)].map((m) => ({ ruta, clase: m[1]! }))
	);

	test('hay bloqueos que revisar (la isla y los juegos del catálogo)', () => {
		expect(bloqueos.length).toBeGreaterThan(0);
	});

	test('cada clase que bloquea el scroll solo aparece en la pantalla de juego', () => {
		for (const { clase } of bloqueos) {
			const usos = archivos.filter(({ texto }) => new RegExp(`class(?::|=["'][^"']*?)\\b${clase}\\b`).test(texto)).map((a) => a.ruta);
			const declaran = bloqueos.filter((b) => b.clase === clase).map((b) => b.ruta);
			expect(usos.sort()).toEqual([...new Set(declaran)].sort());
		}
	});
});
