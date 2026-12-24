// La aventura a solas, jugada de verdad: crear el mundo, seguir la flecha, recoger, comprar,
// construir, pelear, reparar y leer la placa. El piloto juega con lo mismo que ve una persona (la
// flecha, el botón de usar y los avisos de la pelea), así que también prueba que la guía sirve.
//
// Para no caminar cinco minutos en cada parte, algunas empiezan importando un archivo .myria: es
// también la prueba de que un mundo exportado se abre en otro navegador.
import type { BrowserContext, Page } from 'playwright-core';
import { guardianVencido, MAPA_AVENTURA as MAPA, type EstadoAventura } from '@myria/nucleo';
import { aArchivo, conAventura, crearAventura } from '../src/lib/mundos/mundo';
import { captura, cerrarAyuda, ESPERA, exigir, exigirDibujo, medirCarga, medirFps, pesoDelCuadro, SALIDA, vigilarLienzo, type Recorrido } from './comun';

const YO = 'ana-de-prueba';
const HORA = Date.UTC(2026, 11, 24, 15);

/** Un archivo .myria con la aventura en el punto que haga falta. */
function archivoCon(nombre: string, cambiar: (e: EstadoAventura) => EstadoAventura) {
	const mundo = crearAventura(nombre, { id: YO, apodo: 'Ana' }, { ahora: HORA, id: 'mundo-de-prueba' });
	const texto = aArchivo(conAventura(mundo, { estado: cambiar(mundo.aventura!.estado), personaje: YO }));
	return { name: `${nombre}.myria`, mimeType: 'application/json', buffer: Buffer.from(texto) };
}

const conBolsa = (recursos: number, saldo: number) => (e: EstadoAventura): EstadoAventura => ({
	...e,
	personajes: { ...e.personajes, [YO]: { ...e.personajes[YO], recursos, saldo } }
});

const conSolar = (e: EstadoAventura): EstadoAventura => ({ ...e, solares: { [MAPA.solares[0].id]: YO } });

async function importar(p: Page, base: string, archivo: ReturnType<typeof archivoCon>) {
	await p.goto(`${base}/mundos`);
	const nombre = archivo.name.replace('.myria', '');
	await p.locator('input[type=file]').setInputFiles(archivo);
	await p.getByRole('link', { name: `Abrir ${nombre}` }).click({ timeout: ESPERA });
	await p.waitForURL(/aventura\?mundo=/);
	await entrar(p);
}

async function entrar(p: Page) {
	await p.waitForFunction(() => performance.getEntriesByName('myria:jugable').length > 0, null, { timeout: ESPERA });
	await p.waitForFunction(() => performance.getEntriesByName('myria:aventura').length > 0, null, { timeout: ESPERA });
	const ayuda = p.getByRole('button', { name: '¡A jugar!' });
	if (await ayuda.isVisible()) await cerrarAyuda(p);
	await p.waitForSelector('canvas[data-kit="listo"]', { timeout: ESPERA });
}

/** Lo que se ve en pantalla. */
const ver = (p: Page) =>
	p.evaluate(() => {
		const t = (s: string) => document.querySelector(s)?.textContent?.trim() ?? '';
		return {
			giro: Number(/rotate\((-?[\d.e-]+)rad/.exec(document.querySelector('.flecha')?.getAttribute('style') ?? '')?.[1] ?? 0),
			metros: Number(/\d+/.exec(t('.objetivo b'))?.[0] ?? 0),
			frase: t('.objetivo span'),
			accion: t('.usar').replace(/^E\s*/, '') || t('.ancho.lista'),
			aviso: t('p.aviso'),
			cristales: Number(t('.bolsa span:nth-child(1) b')),
			monedas: Number(t('.bolsa span:nth-child(2) b')),
			vida: document.querySelectorAll('.vida i.lleno').length,
			pelea: t('.duelo .barra span')
		};
	});
type Vista = Awaited<ReturnType<typeof ver>>;

/** Gira arrastrando con el botón derecho (cursor libre) hasta que la flecha apunte adelante. */
async function encarar(p: Page, giro: number) {
	const falta = Math.atan2(Math.sin(giro), Math.cos(giro));
	if (Math.abs(falta) < 0.14) return;
	const { width, height } = p.viewportSize()!;
	const [x, y] = [width / 2, height * 0.6];
	// Un arrastre no cabe en un celular si hay que dar media vuelta: se hace en varios.
	let quedan = falta / 0.0045;
	while (Math.abs(quedan) > 20) {
		const tramo = Math.sign(quedan) * Math.min(Math.abs(quedan), width * 0.42);
		await p.mouse.move(x - tramo / 2, y);
		await p.mouse.down({ button: 'right' });
		await p.mouse.move(x + tramo / 2, y, { steps: 6 });
		await p.mouse.up({ button: 'right' });
		quedan -= tramo;
	}
}

/** Camina hacia donde diga la flecha hasta que se cumpla `listo`. Si se traba, salta y se corre. */
async function seguirFlecha(p: Page, listo: (v: Vista) => boolean, que: string, segundos = 120): Promise<Vista> {
	const fin = Date.now() + segundos * 1000;
	let mejor = Infinity;
	let desde = Date.now();
	let lado = 'KeyD';
	try {
		while (Date.now() < fin) {
			const v = await ver(p);
			if (listo(v)) return v;
			await encarar(p, v.giro);
			await p.keyboard.down('KeyW');
			if (v.metros < mejor - 0.5 || v.metros > mejor + 6) [mejor, desde] = [v.metros, Date.now()];
			else if (Date.now() - desde > 2500) {
				await p.keyboard.down(lado);
				await p.keyboard.down('Space');
				await p.waitForTimeout(1500);
				await p.keyboard.up('Space');
				await p.keyboard.up(lado);
				lado = lado === 'KeyD' ? 'KeyA' : 'KeyD';
				[mejor, desde] = [Infinity, Date.now()];
			}
			await p.waitForTimeout(120);
		}
	} finally {
		await p.keyboard.up('KeyW');
	}
	await captura(p, 'aventura-perdido');
	throw new Error(`siguiendo la flecha no se llegó a: ${que} (${JSON.stringify(await ver(p))})`);
}

const usar = (p: Page) => p.keyboard.press('KeyE', { delay: 60 });
/** Espera un aviso en pantalla; si no sale, dice cuáles sí salieron. */
async function esperarAviso(p: Page, texto: RegExp) {
	const vistos = new Set<string>();
	const fin = Date.now() + 15_000;
	while (Date.now() < fin) {
		const { aviso } = await ver(p);
		if (texto.test(aviso)) return;
		vistos.add(aviso);
		await p.waitForTimeout(80);
	}
	throw new Error(`no salió el aviso ${texto}; salieron: ${[...vistos].join(' | ')}`);
}
const panel = (p: Page) => p.locator('dialog.dialogo[open]');

/** Corre dentro de la página, cuadro a cuadro: se aparta con el aviso y pega cuando se repone. */
function pilotoDePelea() {
	const w = window as unknown as { pararPelea?: () => void };
	const tecla = (code: string, baja: boolean) => dispatchEvent(new KeyboardEvent(baja ? 'keydown' : 'keyup', { code, bubbles: true }));
	let quiere = '';
	const mover = (codes: string) => {
		if (codes === quiere) return;
		for (const c of quiere.split(' ').filter(Boolean)) tecla(c, false);
		for (const c of codes.split(' ').filter(Boolean)) tecla(c, true);
		quiere = codes;
	};
	const lienzo = document.querySelector('canvas')!;
	let id = 0;
	let antes = '';
	const paso = () => {
		const t = document.querySelector('.duelo .barra span')?.textContent?.trim() ?? '';
		if (!t) mover('');
		else if (t.startsWith('¡Sal')) {
			mover('KeyS KeyD');
			if (antes !== t) setTimeout(() => tecla('KeyQ', true), 500);
		} else {
			mover('KeyW');
			const { innerWidth: x, innerHeight: y } = window;
			lienzo.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, clientX: x / 2, clientY: y / 2, bubbles: true }));
		}
		antes = t;
		id = requestAnimationFrame(paso);
	};
	id = requestAnimationFrame(paso);
	w.pararPelea = () => (cancelAnimationFrame(id), mover(''));
}

/** Mira alrededor, sin caminar, hasta tener eso al alcance. */
async function girarHasta(p: Page, accion: string) {
	for (let i = 0; i < 12; i++) {
		if ((await ver(p)).accion === accion) return;
		await encarar(p, 0.55);
		await p.waitForTimeout(700);
	}
	await captura(p, 'aventura-perdido');
	throw new Error(`mirando alrededor no apareció: ${accion}`);
}

/** Nada se sale de la pantalla ni queda más chico que un dedo. */
async function exigirQueQuepa(p: Page, donde: string) {
	const malos = await p.evaluate(() => {
		const lista: string[] = [];
		if (document.documentElement.scrollWidth > innerWidth + 1) lista.push(`la página mide ${document.documentElement.scrollWidth} de ancho`);
		const abierto = document.querySelector('dialog[open]');
		for (const el of (abierto ?? document.querySelector('main')!).querySelectorAll<HTMLElement>('button, .objetivo, .bolsa, .duelo, p.aviso')) {
			const r = el.getBoundingClientRect();
			if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
			const nombre = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30);
			if (r.left < -1 || r.right > innerWidth + 1 || (!abierto && (r.top < -1 || r.bottom > innerHeight + 1))) lista.push(`«${nombre}» se sale`);
			if (el.tagName === 'BUTTON' && (r.width < 40 || r.height < 40)) lista.push(`«${nombre}» mide ${Math.round(r.width)}×${Math.round(r.height)}`);
		}
		return lista;
	});
	exigir(!malos.length, `${donde}: ${malos.join('; ')}`);
}

const TELEFONOS = [
	{ ancho: 390, alto: 844 },
	{ ancho: 360, alto: 740 },
	{ ancho: 320, alto: 568 }
];

const conCursorLibre = (ctx: BrowserContext) =>
	ctx.addInitScript(() => {
		if (location.protocol.startsWith('http')) localStorage.setItem('myria.controles', JSON.stringify({ v: 1, vista: 'primera', puntero: 'libre' }));
	});

/** T4: crear el mundo, caminar, recoger, volver al pueblo y encontrarlo igual al volver. */
const empezar: Recorrido = {
	nombre: 'aventura',
	async correr(ctx, base) {
		await conCursorLibre(ctx);
		await ctx.addInitScript(vigilarLienzo);
		const p = await ctx.newPage();
		const datos: Record<string, unknown> = {};
		await p.goto(`${base}/mundos`);
		await p.getByRole('button', { name: 'Empezar una aventura' }).click();
		await p.getByLabel('Tu apodo').fill('Ana');
		await captura(p, 'aventura-01-crear');
		await p.getByRole('button', { name: 'Empezar', exact: true }).click();
		await p.waitForURL(/aventura\?mundo=/);
		await entrar(p);
		// Otra vez desde cero: lo que siente quien entra directo a su mundo.
		await p.reload();
		await p.waitForFunction(() => performance.getEntriesByName('myria:jugable').length > 0, null, { timeout: ESPERA });
		Object.assign(datos, await medirCarga(p));
		await captura(p, 'aventura-02-jugable');
		await entrar(p);
		await p.waitForTimeout(4000);
		await exigirDibujo(p, await captura(p, 'aventura-03-pueblo'), 'el pueblo');
		datos.fps = await medirFps(p);
		datos.porCuadro = await pesoDelCuadro(p);

		await seguirFlecha(p, (v) => v.accion === 'Recoger cristal', 'un cristal');
		await captura(p, 'aventura-04-cristal');
		await usar(p);
		await p.waitForFunction(() => document.querySelector('.bolsa b')?.textContent === '1', null, { timeout: ESPERA });
		await p.keyboard.press('Escape');
		await p.getByRole('button', { name: 'Volver al pueblo' }).waitFor();
		await captura(p, 'aventura-05-pausa');
		await p.getByRole('button', { name: 'Volver al pueblo' }).click();
		await p.waitForTimeout(800);
		await p.reload();
		await entrar(p);
		exigir((await ver(p)).cristales === 1, 'al volver a abrir el mundo se perdió el cristal');
		return datos;
	}
};

/** T5: vender, comprar una sola vez, construir solo en el solar propio. */
const comprar: Recorrido = {
	nombre: 'aventura-solar',
	async correr(ctx, base) {
		await conCursorLibre(ctx);
		const p = await ctx.newPage();
		const datos: Record<string, unknown> = {};
		await importar(p, base, archivoCon('Compras', conBolsa(12, 0)));
		await seguirFlecha(p, (v) => v.accion === 'Hablar', 'el comerciante');
		await captura(p, 'aventura-06-comerciante');
		await usar(p);
		await panel(p).waitFor();
		await captura(p, 'aventura-07-tienda');
		await panel(p).getByRole('button', { name: /^Vender 12/ }).click();
		await panel(p).getByRole('button', { name: /^Comprar solar/ }).dblclick();
		await panel(p).waitFor({ state: 'hidden' });
		const v = await ver(p);
		exigir(v.monedas === 0 && v.cristales === 0, `tras comprar quedaron ${v.monedas} monedas y ${v.cristales} cristales`);

		// Fuera del solar se dice por qué no.
		await p.waitForTimeout(700);
		await p.mouse.click(640, 480, { button: 'right' });
		await esperarAviso(p, /Solo puedes construir dentro de tu solar/);
		await captura(p, 'aventura-08-fuera-no');

		// El solar queda al sur de la plaza: de espaldas al guardián, que es a donde apunta la flecha.
		await p.keyboard.press('Escape');
		await p.getByRole('button', { name: 'Volver al pueblo' }).click();
		await irAlSolar(p);
		await p.mouse.click(900, 440, { button: 'right' });
		await esperarAviso(p, /Apunta más cerca/);
		for (const [i, x] of [660, 860, 1060].entries()) {
			await p.keyboard.press(`Digit${i + 2}`);
			await p.mouse.click(x, 585, { button: 'right' });
			await p.waitForTimeout(600);
		}
		await p.waitForTimeout(1500);
		await captura(p, 'aventura-09-solar');
		datos.bloquesPuestos = await bloquesGuardados(p);
		exigir((datos.bloquesPuestos as number) > 0, 'poner un bloque en el solar no quedó guardado');
		await p.reload();
		await entrar(p);
		exigir((await bloquesGuardados(p)) === datos.bloquesPuestos, 'al volver a abrir cambiaron los bloques del solar');
		return datos;
	}
};

/** T6: vencer al guardián con lo que se ve en pantalla. */
const pelea: Recorrido = {
	nombre: 'aventura-pelea',
	async correr(ctx, base) {
		await conCursorLibre(ctx);
		const p = await ctx.newPage();
		const datos: Record<string, unknown> = {};
		await p.setViewportSize({ width: 960, height: 540 });
		await importar(p, base, archivoCon('Pelea', conSolar));
		await seguirFlecha(p, (v) => !!v.pelea, 'el claro');
		await p.waitForTimeout(300);
		await captura(p, 'aventura-10-claro');
		// En tercera persona también se tiene que ver la espada y el guardián.
		await p.keyboard.press('KeyV');
		await p.waitForTimeout(900);
		await captura(p, 'aventura-10-tercera');
		await p.keyboard.press('KeyV');
		await p.evaluate(pilotoDePelea);
		const fin = Date.now() + 6 * 60_000;
		let fotos = 0;
		let caidas = 0;
		let v = await ver(p);
		let antes = '';
		while (Date.now() < fin && !v.frase.startsWith('Lleva')) {
			if (v.pelea) await encarar(p, v.giro);
			else {
				caidas++;
				await p.evaluate(() => (window as unknown as { pararPelea: () => void }).pararPelea());
				await seguirFlecha(p, (x) => !!x.pelea || x.frase.startsWith('Lleva'), 'volver al claro');
				await p.evaluate(pilotoDePelea);
			}
			if (v.pelea !== antes && fotos < 5 && v.pelea.startsWith('¡')) await captura(p, `aventura-11-pelea-${++fotos}`);
			antes = v.pelea;
			await p.waitForTimeout(60);
			v = await ver(p);
		}
		await p.evaluate(() => (window as unknown as { pararPelea: () => void }).pararPelea());
		await captura(p, 'aventura-12-tras-la-pelea');
		datos.caidasDelPiloto = caidas;
		exigir(v.frase.startsWith('Lleva'), `el piloto no venció al guardián en 6 minutos (cayó ${caidas} veces)`);
		return datos;
	}
};

/** T6 y T7: llevar el rombo, la placa, el libro y cruzar. */
const reparar: Recorrido = {
	nombre: 'aventura-puente',
	async correr(ctx, base) {
		await conCursorLibre(ctx);
		const p = await ctx.newPage();
		const datos: Record<string, unknown> = {};
		await importar(p, base, archivoCon('Puente', (e) => guardianVencido(conSolar(e), [YO], HORA)));
		await seguirFlecha(p, (v) => v.accion === 'Reparar el puente', 'el puente roto');
		await captura(p, 'aventura-13-puente-roto');
		await usar(p);
		await p.waitForTimeout(1200);
		await captura(p, 'aventura-14-reparando');
		await p.getByRole('heading', { name: 'El puente está entero' }).waitFor({ timeout: ESPERA });
		await captura(p, 'aventura-15-entero');
		await p.getByRole('button', { name: 'Contar cómo fue' }).click();
		await panel(p).locator('textarea').fill('Me caí dos veces, pero el puente quedó como nuevo.');
		await captura(p, 'aventura-16-libro');
		await p.getByRole('button', { name: 'Guardar en el libro' }).click();
		await panel(p).waitFor({ state: 'hidden' });
		await p.waitForTimeout(3000);
		await captura(p, 'aventura-17-puente-y-placa');
		// Un par de pasos a la derecha y la placa queda a mano.
		await p.keyboard.press('KeyD', { delay: 900 });
		await girarHasta(p, 'Leer la placa');
		await captura(p, 'aventura-19-placa');
		await usar(p);
		await panel(p).getByText('El puente fue reparado').waitFor();
		exigir((await panel(p).innerText()).includes('Ana'), 'la placa no nombra a quien reparó el puente');
		await captura(p, 'aventura-20-placa-leida');
		await panel(p).getByRole('button', { name: 'Cerrar' }).click();
		await seguirFlecha(p, (v) => v.metros > 0 && v.metros < 24, 'cruzar el puente', 60);
		await captura(p, 'aventura-18-cruzando');
		await p.waitForTimeout(500);
		await p.reload();
		await entrar(p);
		exigir((await ver(p)).frase.startsWith('Cruza'), 'al volver a abrir, el puente ya no estaba reparado');
		return datos;
	}
};

/** Lo mismo en un celular; cada ancho es un recorrido, para correrlos a la vez. */
const enCelular = ({ ancho, alto }: (typeof TELEFONOS)[number]): Recorrido => ({
	nombre: `aventura-${ancho}`,
	pantalla: { viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 },
	async correr(ctx, base) {
		await conCursorLibre(ctx);
		const m = await ctx.newPage();
		const foto = (n: string) => captura(m, `aventura-cel${ancho}-${n}`);
		await m.goto(`${base}/mundos`);
		await m.getByRole('button', { name: 'Empezar una aventura' }).click();
		await exigirQueQuepa(m, `crear a ${ancho} px`);
		await foto('1-crear');
		await importar(m, base, archivoCon('Bolsillo', conBolsa(12, 0)));
		await m.waitForTimeout(3000);
		await exigirQueQuepa(m, `el pueblo a ${ancho} px`);
		await foto('2-pueblo');
		await seguirFlecha(m, (v) => v.accion === 'Hablar', 'el comerciante en el celular');
		await exigirQueQuepa(m, `junto al comerciante a ${ancho} px`);
		await foto('3-hablar');
		await m.locator('.ancho.lista').tap();
		await panel(m).waitFor();
		await exigirQueQuepa(m, `la tienda a ${ancho} px`);
		await foto('4-tienda');
		if (ancho !== 390) return {};
		await importar(m, base, archivoCon('Pelea', conSolar));
		await seguirFlecha(m, (v) => v.pelea.startsWith('¡'), 'el claro en el celular', 180);
		await exigirQueQuepa(m, 'la pelea a 390 px');
		await foto('5-pelea');
		await importar(m, base, archivoCon('Puente', (e) => guardianVencido(conSolar(e), [YO], HORA)));
		await seguirFlecha(m, (v) => v.accion === 'Reparar el puente', 'el puente en el celular', 180);
		await m.locator('.ancho.lista').tap();
		await m.getByRole('heading', { name: 'El puente está entero' }).waitFor({ timeout: ESPERA });
		await exigirQueQuepa(m, 'el puente reparado a 390 px');
		await foto('6-puente');
		return {};
	}
});

export const AVENTURA: Recorrido[] = [empezar, comprar, pelea, reparar, ...TELEFONOS.map(enCelular)];

/** Camina al solar propio: hasta el cartel, siguiendo la flecha prestada de un punto conocido. */
async function irAlSolar(p: Page) {
	// En la plaza se mira hacia el norte del mapa; el solar está al oeste-sur. La flecha apunta al
	// claro (norte), así que se le da la espalda y se camina hasta que aparece la bandeja.
	const fin = Date.now() + 90_000;
	while (Date.now() < fin) {
		if (await p.locator('.bandeja').isVisible()) {
			await p.keyboard.up('KeyW');
			return;
		}
		const v = await ver(p);
		await encarar(p, v.giro - Math.PI);
		await p.keyboard.down('KeyW');
		await p.waitForTimeout(200);
	}
	await p.keyboard.up('KeyW');
	await captura(p, 'aventura-perdido');
	throw new Error('no se llegó al solar');
}

/** Cuántos bloques del solar guardado no son aire, leídos de lo que quedó en el dispositivo. */
async function bloquesGuardados(p: Page): Promise<number> {
	const [descarga] = await Promise.all([
		p.waitForEvent('download'),
		(async () => {
			await p.keyboard.press('Escape');
			await p.getByRole('button', { name: /Descargar una copia/ }).click();
		})()
	]);
	const ruta = `${SALIDA}/../aventura.myria`;
	await descarga.saveAs(ruta);
	const { desdeArchivo } = await import('../src/lib/mundos/mundo');
	const { Partida } = await import('@myria/nucleo');
	const { mundo, bloques } = desdeArchivo(await Bun.file(ruta).text(), { ahora: HORA, id: 'copia' });
	const partida = new Partida({ plantilla: mundo.plantilla, bloques });
	const { min, max } = MAPA.solares[0].caja;
	let n = 0;
	for (let x = min.x; x < max.x; x++) for (let y = min.y; y < max.y; y++) for (let z = min.z; z < max.z; z++) if (partida.terreno.leer(x, y, z)) n++;
	return n;
}
