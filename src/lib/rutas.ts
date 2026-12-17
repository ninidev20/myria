// Rutas que respetan dónde se sirve Myria: en la raíz de myria.ninidev20.dev o bajo /myria en
// ninidev20.dev (paths.base, ver vite.config.ts). Todo enlace interno o archivo de static/ pasa
// por aquí; un "/explorar" escrito a mano llevaría a la raíz de ninidev20.dev.
import { asset, resolve } from '$app/paths';

type Archivo = Parameters<typeof asset>[0];
type Argumentos = Parameters<typeof resolve>;

/** Página de la app, con su consulta si la lleva: pagina('/jugar', { mundo: id }). */
export function pagina(ruta: string, consulta?: Record<string, string>): string {
	// «/» es la ruta de la portada; lo demás va como camino ('explorar'), que resolve() solo
	// antepone con la base. Las páginas de (app) no tienen un id de ruta igual a su camino.
	const argumentos = (ruta === '/' ? ['/'] : [ruta.replace(/^\//, '')]) as unknown as Argumentos;
	const camino = resolve(...argumentos);
	if (!consulta) return camino;
	return `${camino}?${new URLSearchParams(consulta)}`;
}

/** Archivo de static/ (imágenes, kit 3D). */
export function archivo(ruta: string): string {
	return asset(ruta as Archivo);
}

/** srcset de varias resoluciones del mismo archivo: srcset('/portada/myria', 'webp', [640, 1024]). */
export function srcset(raiz: string, formato: string, anchos: number[]): string {
	return anchos.map((a) => `${archivo(`${raiz}-${a}.${formato}`)} ${a}w`).join(', ');
}
