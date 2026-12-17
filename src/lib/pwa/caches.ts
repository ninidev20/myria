// Nombres de las cachés del service worker de Myria. El mismo sitio vive en la raíz de
// myria.ninidev20.dev y bajo /myria en ninidev20.dev, donde hay otras apps del mismo origen:
// cada copia solo crea y borra cachés con su propio prefijo, nunca las de nadie más.

/** Prefijo según el alcance del service worker: «myria-» en la raíz (el de siempre), y
 * «myria@/myria/-» bajo /myria, que el de la raíz no toca. */
export function prefijoDeCache(alcance: string): string {
	return alcance === '/' ? 'myria-' : `myria@${alcance}-`;
}

/** Cachés de versiones anteriores de esta misma copia de Myria, que se pueden borrar. */
export function cachesViejas(nombres: readonly string[], actual: string, prefijo: string): string[] {
	return nombres.filter((n) => n !== actual && n.startsWith(prefijo));
}
