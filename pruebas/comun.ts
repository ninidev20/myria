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

/**
 * Cuenta los cuadros que salen vacíos: al cambiar de tamaño, un lienzo se borra, y si nadie dibuja
 * después en ese mismo cuadro se ve un destello. Una captura casi nunca cae justo ahí. De paso
 * cuenta cuánto se le manda a la tarjeta, que sí se puede comparar entre equipos.
 */
export function vigilarLienzo() {
	const w = window as unknown as { destellos: number; peso: { dibujos: number; triangulos: number } };
	w.destellos = 0;
	let peso = { dibujos: 0, triangulos: 0 };
	const dibujados = new WeakSet<object>();
	const borrados = new Set<unknown>();
	for (const lado of ['width', 'height'] as const) {
		const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, lado)!;
		Object.defineProperty(HTMLCanvasElement.prototype, lado, {
			...original,
			set(valor: number) {
				if (dibujados.has(this)) borrados.add(this);
				original.set!.call(this, valor);
			}
		});
	}
	const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
	for (const nombre of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
		const original = gl[nombre];
		gl[nombre] = function (this: WebGL2RenderingContext, ...datos: unknown[]) {
			dibujados.add(this.canvas);
			borrados.delete(this.canvas);
			// (modo, cuántos, tipo, desde, instancias) o (modo, primero, cuántos, instancias)
			const indices = nombre.startsWith('drawElements');
			peso.dibujos++;
			peso.triangulos += (Number(datos[indices ? 1 : 2]) / 3) * (nombre.endsWith('Instanced') ? Number(datos[indices ? 4 : 3]) : 1);
			return original.apply(this, datos);
		};
	}
	// Se registra antes que el juego, así que en cada cuadro mira cómo quedó el anterior.
	const mirar = () => {
		if (borrados.size) w.destellos++;
		borrados.clear();
		w.peso = peso;
		peso = { dibujos: 0, triangulos: 0 };
		requestAnimationFrame(mirar);
	};
	requestAnimationFrame(mirar);
}

/** Dibujos y miles de triángulos del último cuadro (con `vigilarLienzo` puesto). */
export const pesoDelCuadro = (p: Page) =>
	p.evaluate(() => {
		const { dibujos, triangulos } = (window as unknown as { peso: { dibujos: number; triangulos: number } }).peso;
		return { dibujos, milesDeTriangulos: Math.round(triangulos / 1000) };
	});
