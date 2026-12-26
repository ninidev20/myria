// En la muestra no hay servidor de archivos: cada modelo o textura viaja dentro de la página, en
// bloques de texto que llegan después del juego (ver construir.ts).
const listo = new Promise<void>((r) => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', () => r()) : r()));
let mapa: Record<string, string> | undefined;
const leer = () => (mapa ??= Object.assign({}, ...[...document.querySelectorAll('script[type="application/json"]')].map((s) => JSON.parse(s.textContent!))));

export const pagina = (ruta: string) => '#' + ruta;
export const archivo = (ruta: string) => 'https://muestra.invalid/' + ruta.replace(/^\//, '');
const datos = (url: string) => leer()[url.replace('https://muestra.invalid/', '')];

const pedir = globalThis.fetch.bind(globalThis);
globalThis.fetch = (async (url: RequestInfo | URL, o?: RequestInit) => {
	if (!String(url).startsWith('https://muestra.invalid/')) return pedir(url, o);
	await listo;
	const d = datos(String(url));
	if (!d) return new Response(null, { status: 404 });
	return new Response(Uint8Array.from(atob(d), (c) => c.charCodeAt(0)));
}) as typeof fetch;

/** Las imágenes de antes se piden con una etiqueta: se les da la imagen en texto. */
export async function imagenDe(url: string): Promise<string> {
	await listo;
	return `data:image/webp;base64,${datos(url)}`;
}
