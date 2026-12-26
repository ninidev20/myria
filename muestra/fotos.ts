// Abre la muestra en un Chrome de verdad y fotografía los mismos sitios antes y ahora, en PC y en
// celular. De paso prueba el interruptor, caminar y poner un bloque.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pesoDelCuadro, vigilarLienzo } from '../pruebas/comun';
import { abrirNavegador } from '../pruebas/navegador';

const SALIDA = resolve(import.meta.dir, '../capturas/muestra');
mkdirSync(SALIDA, { recursive: true });
const pagina = Bun.file(resolve(import.meta.dir, 'salida/index.html'));
const servidor = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response(pagina, { headers: { 'content-type': 'text/html' } }) });
const navegador = await abrirNavegador();

type Sitio = [nombre: string, x: number, y: number, z: number, giro: number, inclinacion: number];
const SITIOS: Sitio[] = [
	['inicio', 0, 0, 10.65, -0.09, 0],
	['casita', -0.9, 0, 9.2, -1.05, 0.12],
	['muestrario', -6.3, 0, 9.3, 0, -0.12],
	['de-cerca', 2.4, 0, 7, -1.5, 0.05],
	['arbol-y-arco', -2.2, 1, -1.2, 0.35, 0.1],
	['desde-arriba', -0.6, 2, -5.6, 3.5, -0.18]
];
const PUEBLO: Sitio[] = [
	['puesto', -11, 0, -2.6, 0, 0.02],
	['puente', 5, 0, 0.6, -1.55, -0.12],
	['rio', 9.4, 0, 1.2, -2.5, -0.45],
	['cascada', 14.5, 0, -1.2, 0, -0.2],
	['placa', 5.6, 0, 2.4, -1.6, 0.02],
	['cartel', -12.6, 0, 8, 1.57, 0.02],
	['solar', -16, 0, 4, 0.6, -0.05]
];
const PANTALLAS = [
	{ nombre: 'pc', calidad: 'alto', sitios: SITIOS, o: { viewport: { width: 1280, height: 720 } } },
	{ nombre: 'cel', calidad: 'medio', sitios: SITIOS.slice(0, 5), o: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
	{ nombre: 'cel-acostado', calidad: 'medio', sitios: SITIOS.slice(0, 2), o: { viewport: { width: 780, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
	{ nombre: 'cel-320', calidad: 'bajo', sitios: SITIOS.slice(0, 1), o: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } }
];
/** Milisegundos por cuadro (mediana): por software son pocos cuadros y contarlos por segundo no afina. */
const medirMs = (p: import('playwright-core').Page) =>
	p.evaluate(
		() =>
			new Promise<number>((listo) => {
				const t: number[] = [];
				const paso = (a: number) => {
					t.push(a);
					if (t.length < 22) return requestAnimationFrame(paso);
					const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
					listo(Math.round(d[d.length >> 1]));
				};
				requestAnimationFrame(paso);
			})
	);
/** Ancho y alto de lo pintado en cada cubo, en píxeles de pantalla, y si algo lo corta o lo pisa. */
const medirCubos = (p: import('playwright-core').Page, donde: string) =>
	p.locator(`${donde} canvas`).evaluateAll((lista) =>
		(lista as HTMLCanvasElement[]).map((c) => {
			const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
			let [x0, x1, y0, y1] = [1e9, -1, 1e9, -1];
			for (let i = 0; i < c.width * c.height; i++) if (data[i * 4 + 3]) [x0, x1, y0, y1] = [Math.min(x0, i % c.width), Math.max(x1, i % c.width), Math.min(y0, Math.floor(i / c.width)), Math.max(y1, Math.floor(i / c.width))];
			const r = c.getBoundingClientRect();
			const b = c.parentElement!.getBoundingClientRect();
			const texto = c.parentElement!.querySelector('small')?.getBoundingClientRect();
			const [w, h] = [((x1 - x0 + 1) * r.width) / c.width, ((y1 - y0 + 1) * r.height) / c.height];
			return { ancho: +w.toFixed(1), alto: +h.toFixed(1), razon: +(h / w).toFixed(3), dentro: r.top >= b.top + 1 && r.bottom <= b.bottom - 1, aire: texto ? +(texto.top - r.bottom).toFixed(1) : null, textoDentro: texto ? texto.bottom <= b.bottom - 1 : null };
		})
	);
const informe: Record<string, unknown> = {};
let mal = 0;
for (const { nombre, calidad, sitios, o } of PANTALLAS) {
	const errores: string[] = [];
	const ctx = await navegador.newContext(o);
	ctx.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/PCFSoftShadowMap|GPU stall/.test(m.text()) && errores.length < 6 && errores.push(m.text().slice(0, 400)));
	ctx.on('weberror', (e) => errores.push(String(e.error())));
	await ctx.addInitScript((c) => {
		if (!location.protocol.startsWith('http')) return;
		localStorage.setItem('myria.calidad', c);
		localStorage.setItem('myria.ayuda-al-entrar', 'no');
	}, calidad);
	await ctx.addInitScript(vigilarLienzo);
	const p = await ctx.newPage();
	const datos: Record<string, unknown> = {};
	try {
		await p.goto(`http://127.0.0.1:${servidor.port}/`);
		await p.waitForFunction(() => performance.getEntriesByName('myria:jugable').length > 0, null, { timeout: 60_000 });
		datos.msHastaJugar = await p.evaluate(() => Math.round(performance.getEntriesByName('myria:jugable')[0].startTime));
		await p.screenshot({ path: `${SALIDA}/${nombre}-0-primer-cuadro.png` });
		for (const cual of ['Antes', 'Pixel art'] as const) {
			if (process.env.SOLO_BARRA) break;
			await p.getByRole('button', { name: cual, exact: true }).click();
			const clave = cual === 'Antes' ? 'antes' : 'ahora';
			await p.waitForFunction((c) => (window as any).muestra.lista?.[c], clave, { timeout: 90_000 });
			for (const [sitio, x, y, z, giro, incl] of sitios) {
				await p.evaluate(
					([x, y, z, giro, incl]) => {
						const { partida } = (window as any).muestra;
						Object.assign(partida.jugador.pos, { x, y, z });
						Object.assign(partida.jugador.vel, { x: 0, y: 0, z: 0 });
						partida.mirar(giro, incl);
					},
					[x, y, z, giro, incl]
				);
				await p.waitForTimeout(1500);
				await p.screenshot({ path: `${SALIDA}/${nombre}-${sitio}-${clave}.png` });
				if (sitio === 'inicio' || sitio === 'casita') datos[`${clave} ${sitio}`] = { msPorCuadro: await medirMs(p), ...(await pesoDelCuadro(p)) };
			}
		}
		if (o.viewport.width < 800) {
			// En celular la barra es un botón: el material en la mano y la cuadrícula para elegir.
			await p.locator('button.modo').click();
			await p.getByRole('button', { name: /^Material:/ }).click();
			await p.waitForTimeout(600);
			await p.screenshot({ path: `${SALIDA}/${nombre}-materiales-ahora.png` });
			datos.cuadricula = await medirCubos(p, '.cuadricula');
			datos.boton = await medirCubos(p, 'button.material');
			await p.locator('.cuadricula').getByRole('button', { name: 'Cerámica ámbar' }).click();
			await p.waitForTimeout(600);
			await p.screenshot({ path: `${SALIDA}/${nombre}-material-en-mano-ahora.png` });
		}
		if (process.env.SOLO_BARRA) await p.waitForTimeout(2500), await p.screenshot({ path: `${SALIDA}/${nombre}-inicio-ahora.png` });
		if (nombre === 'pc') {
			datos.barra = await medirCubos(p, '.bandeja');
			await p.locator('.bandeja').screenshot({ path: `${SALIDA}/pc-barra-ahora.png` });
			if (process.env.SOLO_BARRA) {
				// Cada bloque suelto, puesto sobre una tarima al sol, visto desde donde se dibuja el icono.
				for (let id = 1; id <= 6; id++) {
					await p.evaluate((id) => {
						const { partida } = (window as any).muestra;
						for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) partida.cambiar(x, 10, z, 1);
						partida.cambiar(0, 11, 0, id);
						Object.assign(partida.jugador.pos, { x: 0.5 - 1.5, y: 11, z: 0.5 + 1.5 });
						Object.assign(partida.jugador.vel, { x: 0, y: 0, z: 0 });
						partida.mirar(-Math.PI / 4, -0.48);
					}, id);
					await p.waitForTimeout(2500);
					await p.screenshot({ path: `${SALIDA}/pc-suelto-${id}.png` });
				}
				await p.locator('.bandeja').screenshot({ path: `${SALIDA}/pc-barra-ahora.png` });
				throw 'fin';
			}
			// Poner un bloque de cada material frente a la casita y tercera persona.
			await p.keyboard.press('KeyV');
			await p.waitForTimeout(6000);
			await p.screenshot({ path: `${SALIDA}/pc-tercera-ahora.png` });
			const antes = await p.evaluate(() => ({ ...(window as any).muestra.partida.jugador.pos }));
			await p.keyboard.down('KeyW');
			await p.waitForTimeout(1500);
			await p.keyboard.up('KeyW');
			const despues = await p.evaluate(() => ({ ...(window as any).muestra.partida.jugador.pos }));
			datos.camino = Math.hypot(despues.x - antes.x, despues.z - antes.z).toFixed(1);
		}
		if (nombre !== 'cel-acostado') {
			await p.getByRole('button', { name: 'Ir al pueblo' }).click();
			await p.waitForFunction(() => (window as any).muestra.lista?.ahora, null, { timeout: 60_000 });
			await p.waitForTimeout(1500);
			await p.screenshot({ path: `${SALIDA}/${nombre}-pueblo-inicio-ahora.png` });
			if (process.env.SOLO_BARRA) throw 'fin';
			for (const cual of nombre === 'pc' ? (['ahora', 'antes'] as const) : (['ahora'] as const)) {
				if (cual === 'antes') await p.getByRole('button', { name: 'Antes', exact: true }).click();
				await p.waitForFunction((c) => (window as any).muestra.lista?.[c], cual, { timeout: 60_000 });
				for (const [sitio, x, y, z, giro, incl] of nombre === 'pc' ? PUEBLO : PUEBLO.slice(0, 2)) {
					await p.evaluate(
						([x, y, z, giro, incl]) => {
							const { partida } = (window as any).muestra;
							Object.assign(partida.jugador.pos, { x, y, z });
							Object.assign(partida.jugador.vel, { x: 0, y: 0, z: 0 });
							partida.mirar(giro, incl);
						},
						[x, y, z, giro, incl]
					);
					await p.waitForTimeout(1500);
					await p.screenshot({ path: `${SALIDA}/${nombre}-pueblo-${sitio}-${cual}.png` });
					if (sitio === 'puente') datos[`${cual} pueblo ${sitio}`] = { msPorCuadro: await medirMs(p), ...(await pesoDelCuadro(p)) };
				}
			}
		}
	} catch (e) {
		if (e !== 'fin') {
			errores.push(String(e));
			await p.screenshot({ path: `${SALIDA}/${nombre}-falla.png` }).catch(() => {});
		}
	}
	await ctx.close();
	informe[nombre] = { ...datos, errores };
	if (errores.length) mal++;
	console.log(nombre, JSON.stringify(informe[nombre]));
}
await navegador.close();
await servidor.stop(true);
await Bun.write(`${SALIDA}/informe.json`, JSON.stringify(informe, null, '\t'));
process.exit(mal ? 1 : 0);
