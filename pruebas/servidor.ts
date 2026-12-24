// Sirve `build/` como lo hace Cloudflare (/explorar → explorar.html, 404.html si no existe), con
// las dos copias a la vez: la raíz y /myria. `vite preview` no sirve para esto: muestra solo la
// última compilada (/myria) en la raíz y todos sus archivos dan 404.
// Uso suelto: bun pruebas/servidor.ts [puerto]
import { existsSync, statSync } from 'node:fs';
import { join, normalize, resolve } from 'node:path';

const CARPETA = resolve(import.meta.dir, '../build');

const esArchivo = (ruta: string) => existsSync(ruta) && statSync(ruta).isFile();

/** El archivo que responde a un camino, o null. Nunca sale de `build/`. */
export function archivoDe(camino: string, carpeta = CARPETA): string | null {
	let limpio: string;
	try {
		limpio = normalize(decodeURIComponent(camino));
	} catch {
		return null;
	}
	const base = join(carpeta, limpio);
	if (base !== carpeta && !base.startsWith(carpeta + '/')) return null;
	const sinBarra = base.replace(/\/$/, '');
	return [base, `${sinBarra}.html`, join(base, 'index.html')].find(esArchivo) ?? null;
}

export function servir(puerto = 0) {
	if (!existsSync(join(CARPETA, 'index.html'))) throw new Error('Falta build/. Corre antes `bun run build`.');
	return Bun.serve({
		port: puerto,
		hostname: '127.0.0.1',
		fetch(pedido) {
			const archivo = archivoDe(new URL(pedido.url).pathname);
			if (archivo) return new Response(Bun.file(archivo));
			return new Response(Bun.file(join(CARPETA, '404.html')), { status: 404 });
		}
	});
}

if (import.meta.main) console.log(`Myria en http://127.0.0.1:${servir(Number(process.argv[2]) || 4173).port}`);
