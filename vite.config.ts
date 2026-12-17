import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vite';

// Myria se sirve en dos lugares con el mismo Worker: en la raíz de myria.ninidev20.dev y bajo
// /myria en ninidev20.dev. `herramientas/construir.ts` construye dos veces: sin base en build/ y
// con MYRIA_BASE=/myria en build/myria/. Ver docs/adr/0015-myria-bajo-ninidev20.md.
const base = (process.env.MYRIA_BASE ?? '') as '' | `/${string}`;
const salida = process.env.MYRIA_SALIDA ?? 'build';

export default defineConfig({
	plugins: [
		sveltekit({
			// Todo se prerenderiza a HTML estático, que sirve Cloudflare Workers (assets).
			adapter: adapter({ pages: salida, assets: salida, strict: true }),
			// Rutas absolutas (con la base): el 404 se sirve a cualquier profundidad y debe hallar sus archivos.
			paths: { base, relative: false }
		})
	]
});
