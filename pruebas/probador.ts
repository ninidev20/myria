// El probador: juega Myria en un navegador de verdad y deja capturas para MIRARLAS. Es la forma de
// que quien programa sin pantalla (una persona o un agente) vea lo que hizo antes de darlo por bueno.
//   bun run build && bun run probar
//   GPU=1 bun run probar          con la tarjeta del equipo: solo así los FPS sirven de medida
//   bun run probar isla           solo esos recorridos (sin nombres, todos; se listan abajo)
// Deja capturas/probador/*.png e informe.json. Falla si un recorrido no termina o si la consola
// da un error. Los FPS se informan y no hacen fallar: dependen del equipo.
import { mkdirSync, rmSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { AVENTURA } from './aventura';
import { captura, cerrarAyuda, ESPERA, exigir, exigirDibujo, medirCarga, medirFps, SALIDA, type Recorrido } from './comun';
import { abrirNavegador, CON_GPU } from './navegador';
import { servir } from './servidor';

/** Cuánto cambia de una captura a otra, de 0 a 255 por canal. */
const diferencia = (p: Page, a: Buffer, b: Buffer) =>
	p.evaluate(
		async (imagenes) => {
			const [x, y] = await Promise.all(
				imagenes.map(async (datos) => {
					const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${datos}`)).blob());
					const lienzo = new OffscreenCanvas(mapa.width, mapa.height).getContext('2d')!;
					lienzo.drawImage(mapa, 0, 0);
					return lienzo.getImageData(0, 0, mapa.width, mapa.height).data;
				})
			);
			let suma = 0;
			for (let i = 0; i < x.length; i++) suma += Math.abs(x[i] - y[i]);
			return suma / x.length;
		},
		[a.toString('base64'), b.toString('base64')]
	);

/**
 * Cuenta los cuadros que salen vacíos: al cambiar de tamaño, un lienzo se borra, y si nadie dibuja
 * después en ese mismo cuadro se ve un destello. Una captura casi nunca cae justo ahí.
 */
function vigilarDestellos() {
	const w = window as unknown as { destellos: number };
	w.destellos = 0;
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
			return original.apply(this, datos);
		};
	}
	// Se registra antes que el juego, así que en cada cuadro mira cómo quedó el anterior.
	const mirar = () => {
		if (borrados.size) w.destellos++;
		borrados.clear();
		requestAnimationFrame(mirar);
	};
	requestAnimationFrame(mirar);
}

const isla: Recorrido = {
	nombre: 'isla',
	async correr(ctx, base) {
		await ctx.addInitScript(vigilarDestellos);
		const p = await ctx.newPage();
		await p.goto(`${base}/mundos`);
		await p.getByRole('button', { name: 'Probar Isla Umbral' }).click();
		await p.waitForURL(/jugar\?mundo=/);
		// Se abre otra vez desde cero, para medir lo que siente quien entra directo a su mundo.
		await p.reload();
		await p.waitForFunction(() => performance.getEntriesByName('myria:jugable').length > 0, null, { timeout: ESPERA });
		const carga = await medirCarga(p);
		await captura(p, 'isla-1-jugable');
		await p.waitForSelector('canvas[data-kit="listo"]', { timeout: ESPERA });
		await cerrarAyuda(p);
		await p.waitForTimeout(500);
		const quieta = await captura(p, 'isla-2-completa');
		await p.waitForTimeout(3000);
		const antes = await captura(p, 'isla-3-antes-de-caminar');
		await p.keyboard.down('KeyW');
		const fps = await medirFps(p);
		await p.keyboard.up('KeyW');
		const despues = await captura(p, 'isla-4-tras-caminar');
		await exigirDibujo(p, antes, 'antes de caminar');
		await exigirDibujo(p, despues, 'tras caminar');
		// El pasto y las nubes se mueven solos: caminar tiene que cambiar la vista bastante más que eso.
		const [sola, caminando] = [await diferencia(p, quieta, antes), await diferencia(p, antes, despues)];
		exigir(caminando > sola * 2, `caminar no movió la cámara (cambio ${caminando.toFixed(1)}, quieta ${sola.toFixed(1)})`);
		// En un equipo lento la calidad baja sola: ese cambio es el que podía destellar. En uno rápido no
		// ocurre y no hay nada que mirar.
		await p.waitForFunction(() => 'myria.calidad-auto' in localStorage, null, { timeout: 12_000 }).catch(() => {});
		await p.waitForTimeout(500);
		const destellos = await p.evaluate(() => (window as unknown as { destellos: number }).destellos);
		exigir(destellos === 0, `la pantalla destelló ${destellos} veces (el lienzo se borró después de dibujar)`);
		return { ...carga, fps };
	}
};

const dos: Recorrido = {
	nombre: 'dos',
	async correr(ctx, base) {
		// Sin señalización, Myria ofrece un enlace entre pestañas: prueba las reglas y la pantalla con
		// dos jugadores, pero NO la conexión entre dos redes distintas.
		// (El guion también corre en la página en blanco del principio, que no tiene almacenamiento.)
		await ctx.addInitScript((url) => {
			if (location.protocol.startsWith('http')) localStorage.setItem('myria.senal', url);
		}, `${base}/sin-senal`);
		await ctx.route('**/sin-senal/salud', (r) => r.fulfill({ body: 'no' }));

		const anfitrion = await ctx.newPage();
		await anfitrion.goto(`${base}/partida?j=construye`);
		await anfitrion.getByLabel('Tu nombre en la partida').fill('Ana');
		await anfitrion.getByRole('button', { name: 'Invitar por enlace' }).click();
		const campo = anfitrion.locator('#enlace-partida');
		await campo.waitFor({ timeout: ESPERA });
		const enlace = await campo.inputValue();
		exigir(enlace.includes('m=local'), 'la partida no quedó en modo local');

		const invitado = await ctx.newPage();
		await invitado.goto(enlace);
		await invitado.getByLabel('Tu nombre en la partida').fill('Beto');
		await invitado.getByRole('button', { name: 'Entrar' }).click();
		await invitado.getByText('2 de 4 jugadores').waitFor({ timeout: ESPERA });
		await invitado.getByRole('button', { name: /listo/i }).first().click();
		await anfitrion.bringToFront();
		await anfitrion.getByText('2 de 4 jugadores').waitFor({ timeout: ESPERA });
		await captura(anfitrion, 'dos-1-espera');
		await anfitrion.getByRole('button', { name: 'Empezar' }).click();
		await campo.waitFor({ state: 'hidden', timeout: ESPERA });
		await cerrarAyuda(anfitrion);
		await anfitrion.waitForTimeout(4500); // cuenta 3, 2, 1
		await captura(anfitrion, 'dos-2-anfitrion');
		await invitado.bringToFront();
		// La ayuda se recuerda por equipo y los dos comparten uno: aquí puede no salir.
		if (await invitado.getByRole('button', { name: '¡A jugar!' }).isVisible()) await cerrarAyuda(invitado);
		await invitado.waitForTimeout(1000);
		await captura(invitado, 'dos-3-invitado');
		exigir((await invitado.locator('#enlace-partida').count()) === 0, 'el invitado no entró a la ronda');
		return { jugadores: 2 };
	}
};

const RECORRIDOS = [isla, dos, ...AVENTURA];

const pedidos = process.argv.slice(2);
const desconocidos = pedidos.filter((n) => !RECORRIDOS.some((r) => r.nombre === n));
if (desconocidos.length) {
	console.error(`No existe: ${desconocidos.join(', ')}. Hay: ${RECORRIDOS.map((r) => r.nombre).join(', ')}.`);
	process.exit(2);
}

rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(SALIDA, { recursive: true });
const servidor = servir();
const navegador = await abrirNavegador();
const informe: Record<string, unknown> = { fecha: new Date().toISOString(), gpu: CON_GPU };
let fallas = 0;

for (const { nombre, pantalla, correr } of RECORRIDOS.filter((r) => !pedidos.length || pedidos.includes(r.nombre))) {
	const errores: string[] = [];
	// Sin service worker, para que cada recorrido baje sus archivos y no una copia guardada.
	const ctx = await navegador.newContext({ viewport: { width: 1280, height: 720 }, ...pantalla, serviceWorkers: 'block' });
	ctx.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
	ctx.on('weberror', (e) => errores.push(String(e.error())));
	let datos: Record<string, unknown> = {};
	try {
		datos = await correr(ctx, `http://127.0.0.1:${servidor.port}/myria`);
	} catch (e) {
		errores.push(e instanceof Error ? e.message : String(e));
		for (const [i, p] of ctx.pages().entries()) await captura(p, `${nombre}-falla-${i + 1}`).catch(() => {});
	}
	await ctx.close();
	informe[nombre] = { ...datos, errores };
	if (errores.length) fallas++;
	console.log(`${errores.length ? '✗' : '✓'} ${nombre} ${JSON.stringify(datos)}`);
	for (const e of errores) console.error(`    ${e.split('\n')[0]}`);
}

await navegador.close();
await servidor.stop(true);
await Bun.write(`${SALIDA}/informe.json`, JSON.stringify(informe, null, '\t') + '\n');
console.log(`Capturas e informe en ${SALIDA}${CON_GPU ? '' : ' (dibujado por software: los FPS no miden un equipo real)'}`);
process.exit(fallas ? 1 : 0);
