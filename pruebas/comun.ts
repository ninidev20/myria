// Lo que comparten los recorridos del probador: capturas, esperas y medidas.
import { resolve } from 'node:path';
import type { BrowserContext, BrowserContextOptions, Page } from 'playwright-core';
import { archivoDe } from './servidor';

export const SALIDA = resolve(import.meta.dir, '../capturas/probador');
export const ESPERA = 60_000;

export type Recorrido = {
	nombre: string;
	/** Otra pantalla que la de escritorio (p. ej. un celular). */
	pantalla?: BrowserContextOptions;
	correr: (ctx: BrowserContext, base: string) => Promise<Record<string, unknown>>;
};

export const captura = (p: Page, nombre: string) => p.screenshot({ path: `${SALIDA}/${nombre}.png` });

export function exigir(vale: unknown, mensaje: string): asserts vale {
	if (!vale) throw new Error(mensaje);
}

/** Cierra la ayuda de controles, que sale al entrar y tapa el juego (y frena los controles). */
export async function cerrarAyuda(p: Page) {
	await p.getByRole('button', { name: '¡A jugar!' }).click({ timeout: ESPERA });
	await p.locator('dialog[open]').waitFor({ state: 'hidden' });
}

/** Una captura casi de un solo color es un cuadro vacío: el juego no se dibujó. */
export async function exigirDibujo(p: Page, imagen: Buffer, cual: string) {
	const variacion = await p.evaluate(async (datos) => {
		const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${datos}`)).blob());
		const lienzo = new OffscreenCanvas(64, 36).getContext('2d')!;
		lienzo.drawImage(mapa, 0, 0, 64, 36);
		const { data } = lienzo.getImageData(0, 0, 64, 36);
		const luz = Array.from({ length: data.length / 4 }, (_, i) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3);
		const media = luz.reduce((a, b) => a + b, 0) / luz.length;
		// Mediana del desvío: los botones ocupan poco y no la mueven.
		return luz.map((l) => Math.abs(l - media)).sort((a, b) => a - b)[luz.length >> 1];
	}, imagen.toString('base64'));
	exigir(variacion > 3, `${cual}: el juego no se dibujó (pantalla de un solo color)`);
}

/** Cuadros por segundo durante `ms`, contados por la propia página. */
export const medirFps = (p: Page, ms = 3000) =>
	p.evaluate(
		(duracion) =>
			new Promise<number>((listo) => {
				let cuadros = 0;
				const desde = performance.now();
				const paso = () => {
					const pasado = performance.now() - desde;
					if (pasado >= duracion) return listo(Math.round((cuadros * 1000) / pasado));
					cuadros++;
					requestAnimationFrame(paso);
				};
				requestAnimationFrame(paso);
			}),
		ms
	);

/** Lo que tardó y bajó la página hasta poder moverse (regla de carga instantánea de Ricardo). */
export async function medirCarga(p: Page) {
	const { jugable, archivos } = await p.evaluate(() => {
		const marca = performance.getEntriesByName('myria:jugable')[0]?.startTime ?? null;
		const recursos = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
		const antes = recursos.filter((r) => marca !== null && r.responseEnd <= marca).map((r) => r.name);
		return { jugable: marca, archivos: [location.href, ...antes] };
	});
	exigir(jugable !== null, 'la página no marcó el momento en que se puede jugar');
	let bytes = 0;
	for (const camino of new Set(archivos.map((u) => new URL(u).pathname))) {
		const archivo = archivoDe(camino);
		if (archivo) bytes += Bun.gzipSync(new Uint8Array(await Bun.file(archivo).arrayBuffer())).length;
	}
	return { msHastaJugar: Math.round(jugable), kbHastaJugar: Math.round(bytes / 1024) };
}
