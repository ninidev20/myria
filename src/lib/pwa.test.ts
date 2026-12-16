/// <reference types="bun" />
// La app se puede instalar: el manifiesto es válido, sus íconos existen con el tamaño que dice
// y la página lo enlaza.
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';

const manifiesto = JSON.parse(readFileSync('static/manifest.webmanifest', 'utf8'));

function ladoPng(ruta: string): [number, number] {
	const datos = readFileSync(ruta);
	return [datos.readUInt32BE(16), datos.readUInt32BE(20)];
}

describe('manifiesto de la app', () => {
	test('tiene lo que piden los navegadores para instalar', () => {
		expect(manifiesto.name).toBe('Myria');
		// Rutas relativas al manifiesto: la misma app vale en la raíz del subdominio y bajo /myria.
		// Sin «id», la identidad es start_url: la de myria.ninidev20.dev no cambia (antes id «/»).
		expect(manifiesto.start_url).toBe('./');
		expect(manifiesto.scope).toBe('./');
		expect(manifiesto.id).toBeUndefined();
		expect(manifiesto.display).toBe('standalone');
		const tamanos = manifiesto.icons.map((i: { sizes: string }) => i.sizes);
		expect(tamanos).toContain('192x192');
		expect(tamanos).toContain('512x512');
		expect(manifiesto.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
	});

	test('cada ícono existe y mide lo que dice', () => {
		for (const icono of manifiesto.icons) {
			expect(icono.src.startsWith('/')).toBe(false);
			const ruta = `static/${icono.src}`;
			expect(existsSync(ruta)).toBe(true);
			if (icono.type === 'image/png') {
				const [ancho, alto] = ladoPng(ruta);
				expect(`${ancho}x${alto}`).toBe(icono.sizes);
			}
		}
	});

	test('la página enlaza el manifiesto', () => {
		expect(readFileSync('src/app.html', 'utf8')).toContain('rel="manifest"');
	});
});
