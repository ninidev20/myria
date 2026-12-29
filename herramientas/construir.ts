// Construye Myria dos veces en una sola carpeta `build/`, que publica el mismo Worker:
//   build/         raíz, para myria.ninidev20.dev (sin cambios para quien ya juega ahí)
//   build/myria/   con base /myria, para ninidev20.dev/myria (ruta del Worker en esa zona)
// Primero la raíz: el adaptador vacía su carpeta de salida, y la segunda vive dentro.
//
// Con EN_PAUSA en true publica la página «Próximamente» (pausa/) en lugar del juego. Pedido de Ricardo,
// 2026-12-28. Para volver a abrir Myria: ponerlo en false y fusionar; después, la web (ninidev20.dev,
// src/lib/juegos.ts). Las pruebas construyen siempre el juego con MYRIA_JUEGO=1.
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const EN_PAUSA = true;

/** Las páginas del juego. Todas responden «Próximamente»; cualquier otra dirección, también, por el 404. */
export const PAGINAS = ['index', '404', 'explorar', 'mods', 'mundos', 'galeria', 'armario', 'aventura', 'jugar', 'partida'];
/** Lo que sigue haciendo falta: la portada, la imagen de los enlaces compartidos y el ícono de quien instaló la app. */
const SIGUEN = ['portada', 'iconos', 'compartir.jpg', 'favicon.svg', 'apple-touch-icon.png', 'manifest.webmanifest', 'robots.txt'];

export const SITIOS = [
	{ base: '', salida: 'build' },
	{ base: '/myria', salida: 'build/myria' }
] as const;

export function construirPausa(raiz: string) {
	rmSync(raiz, { recursive: true, force: true });
	for (const { salida } of SITIOS) {
		const carpeta = join(raiz, salida.replace(/^build\/?/, ''));
		mkdirSync(carpeta, { recursive: true });
		for (const p of PAGINAS) copyFileSync('pausa/index.html', join(carpeta, `${p}.html`));
		copyFileSync('pausa/service-worker.js', join(carpeta, 'service-worker.js'));
		for (const f of SIGUEN) cpSync(join('static', f), join(carpeta, f), { recursive: true });
	}
}

if (import.meta.main && EN_PAUSA && !process.env.MYRIA_JUEGO) {
	construirPausa('build');
	console.log('▸ Myria en pausa: build/ lleva la página «Próximamente».');
} else if (import.meta.main) {
	for (const { base, salida } of SITIOS) {
		console.log(`\n▸ Myria con base «${base || '/'}» en ${salida}/`);
		const r = spawnSync('bunx', ['vite', 'build'], {
			stdio: 'inherit',
			env: { ...process.env, MYRIA_BASE: base, MYRIA_SALIDA: salida }
		});
		if (r.status !== 0) process.exit(r.status ?? 1);
	}
}
