// Construye Myria dos veces en una sola carpeta `build/`, que publica el mismo Worker:
//   build/         raíz, para myria.ninidev20.dev (sin cambios para quien ya juega ahí)
//   build/myria/   con base /myria, para ninidev20.dev/myria (ruta del Worker en esa zona)
// Primero la raíz: el adaptador vacía su carpeta de salida, y la segunda vive dentro.
import { spawnSync } from 'node:child_process';

export const SITIOS = [
	{ base: '', salida: 'build' },
	{ base: '/myria', salida: 'build/myria' }
] as const;

if (import.meta.main) {
	for (const { base, salida } of SITIOS) {
		console.log(`\n▸ Myria con base «${base || '/'}» en ${salida}/`);
		const r = spawnSync('bunx', ['vite', 'build'], {
			stdio: 'inherit',
			env: { ...process.env, MYRIA_BASE: base, MYRIA_SALIDA: salida }
		});
		if (r.status !== 0) process.exit(r.status ?? 1);
	}
}
