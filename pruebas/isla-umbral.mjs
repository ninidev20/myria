// Prueba en navegador de Isla Umbral (paquete de Arais, tickets #7, #8, #10, #11 y #22, y
// «Despierta el Umbral»: mochila con B y Esc, modo Explorar / Construir en el celular).
// Sirve `build/` y busca Chromium por su cuenta (CHROMIUM=/ruta para elegirlo, BASE=url para otro sitio):
//   bun run build && bun run prueba:navegador
// Revisa: abrir desde Mis mundos, pausa con Esc, poner/quitar con los botones táctiles,
// que lo construido se guarde y siga al reabrir, y que a 320/360/390 (vertical y horizontal)
// los controles midan 44 px o más, no se encimen, no salgan de la pantalla ni tapen el centro.
// Deja capturas en CAPTURAS (por defecto, capturas/).
import { mkdirSync } from 'node:fs';
import { abrirNavegador } from './navegador.ts';
import { servir } from './servidor.ts';
const servidor = process.env.BASE ? null : servir();
const BASE = process.env.BASE ?? `http://127.0.0.1:${servidor.port}`;
const OUT = process.env.CAPTURAS ?? 'capturas';
mkdirSync(OUT, { recursive: true });
const navegador = await abrirNavegador();
const errores = [];
// La ayuda de controles sale al entrar (PR 49) y tapa los botones hasta cerrarla.
async function cerrarAyuda(p) {
  await p.getByRole('button', { name: '¡A jugar!' }).click();
  await p.locator('dialog[open]').waitFor({ state: 'hidden' });
}
async function nuevoMundo(ctx) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await p.goto(BASE + '/mundos');
  await p.getByRole('button', { name: 'Probar Isla Umbral' }).click();
  await p.waitForURL(/jugar\?mundo=/);
  await p.getByText('ISLA UMBRAL · LOCAL').waitFor({ timeout: 30000 });
  await cerrarAyuda(p);
  await p.waitForTimeout(1500);
  return p;
}
const leerBloques = (p) => p.evaluate(async () => {
  const id = new URLSearchParams(location.search).get('mundo');
  const db = await new Promise((ok, mal) => { const r = indexedDB.open('myria'); r.onsuccess = () => ok(r.result); r.onerror = mal; });
  return new Promise((ok) => { const r = db.transaction('bloques').objectStore('bloques').get(id); r.onsuccess = () => { db.close(); ok(r.result ? Array.from(r.result.datos).join(',') : null); }; });
});
const resultado = {};

// Escritorio
{
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 768 } });
  const p = await nuevoMundo(ctx);
  // Carga por etapas: primero jugable, después el kit 3D (texturas, piezas, cielo).
  resultado.tiempos = await p.evaluate(() => {
    const t = (n) => performance.getEntriesByName(n)[0]?.startTime ?? null;
    return { jugable: t('myria:jugable') };
  });
  await p.waitForSelector('canvas[data-kit="listo"]', { timeout: 60000 });
  resultado.tiempos.kit = await p.evaluate(() => performance.getEntriesByName('myria:kit')[0]?.startTime ?? null);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/escritorio-inicio.png` });
  await p.keyboard.down('KeyW'); await p.waitForTimeout(2500); await p.keyboard.up('KeyW');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/escritorio-camino.png` });
  await p.keyboard.press('3');
  resultado.ranuraEscritorio = await p.locator('.ranura.activa').getAttribute('aria-label');
  // B abre la mochila; Esc la cierra primero, sin pausar.
  await p.keyboard.press('KeyB');
  await p.waitForTimeout(300);
  resultado.mochilaAbierta = await p.locator('dialog.dialogo-mochila[open]').count();
  await p.screenshot({ path: `${OUT}/escritorio-mochila.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  resultado.mochilaCerroSinPausa = (await p.locator('dialog[open]').count()) === 0;
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  resultado.pausaAbierta = await p.locator('dialog[open]').count();
  await p.screenshot({ path: `${OUT}/escritorio-pausa.png` });
  await ctx.close();
}

// Persistencia y poner/quitar con los botones táctiles
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await nuevoMundo(ctx);
  resultado.antes = await leerBloques(p);
  // Arrastrar el dedo hacia abajo sobre la vista: mira hacia el piso.
  const cdp = await ctx.newCDPSession(p);
  const toque = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] });
  await toque('touchStart', 380);
  for (let y = 390; y <= 500; y += 10) { await toque('touchMove', y); await p.waitForTimeout(16); }
  await toque('touchEnd');
  await p.waitForTimeout(300);
  // En el celular se empieza explorando: se pasa a Construir y se elige el material en la cuadrícula.
  resultado.explorarSinPoner = (await p.getByRole('button', { name: 'Poner bloque' }).count()) === 0;
  await p.getByRole('button', { name: /^Modo: Explorar/ }).tap();
  await p.getByRole('button', { name: /^Material:/ }).tap();
  await p.getByRole('button', { name: 'Pizarra azul' }).tap();
  await p.getByRole('button', { name: 'Poner bloque' }).tap();
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Poner bloque' }).tap();
  await p.waitForTimeout(1500);
  const despues = await leerBloques(p);
  resultado.guardoAlPoner = despues !== null && despues !== resultado.antes;
  await p.screenshot({ path: `${OUT}/movil-390-bloques-puestos.png` });
  await p.reload();
  await p.getByText('ISLA UMBRAL · LOCAL').waitFor({ timeout: 30000 });
  await cerrarAyuda(p);
  await p.waitForTimeout(1500);
  resultado.persisteAlReabrir = (await leerBloques(p)) === despues;
  await p.screenshot({ path: `${OUT}/movil-390-reabierto.png` });
  const cdp2 = await ctx.newCDPSession(p);
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 380 }] });
  for (let y = 390; y <= 500; y += 10) { await cdp2.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y }] }); await p.waitForTimeout(16); }
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: /^Modo: Explorar/ }).tap();
  await p.getByRole('button', { name: 'Quitar bloque' }).tap();
  await p.waitForTimeout(1500);
  resultado.quitarCambia = (await leerBloques(p)) !== despues;
  await ctx.close();
}

// Tamaños táctiles: 320/360/390 en vertical y horizontal
const tamanos = [[320,568],[360,640],[390,844],[568,320],[640,360],[844,390]];
resultado.tamanos = {};
for (const [w,h] of tamanos) {
  const ctx = await navegador.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await nuevoMundo(ctx);
  const info = await p.evaluate(() => {
    const els = [...document.querySelectorAll('.juego button, .palanca, .mundo')].filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
    const cajas = els.map((e) => { const r = e.getBoundingClientRect(); return { n: e.getAttribute('aria-label') || e.className, x: r.left, y: r.top, w: r.width, h: r.height, objetivo: !e.classList.contains('mundo') }; });
    const chicos = cajas.filter((c) => c.objetivo && (c.w < 44 || c.h < 44)).map((c) => c.n);
    const choques = [];
    for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
      const a = cajas[i], b = cajas[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) choques.push(a.n + ' / ' + b.n);
    }
    const cx = innerWidth / 2, cy = innerHeight / 2, m = 48;
    const centro = cajas.filter((c) => c.x < cx + m && cx - m < c.x + c.w && c.y < cy + m && cy - m < c.y + c.h).map((c) => c.n);
    const fuera = cajas.filter((c) => c.x < 0 || c.y < 0 || c.x + c.w > innerWidth || c.y + c.h > innerHeight).map((c) => c.n);
    return { objetivos: cajas.length, chicos, choques, centro, fuera, tactil: getComputedStyle(document.querySelector('.tactil')).display };
  });
  resultado.tamanos[`${w}x${h}`] = info;
  await p.screenshot({ path: `${OUT}/movil-${w}x${h}.png` });
  await ctx.close();
}
resultado.errores = errores;
console.log(JSON.stringify(resultado, null, 1));
await navegador.close();
await servidor?.stop(true);

const fallas = [];
if (resultado.tiempos?.jugable == null) fallas.push('no se marcó el momento jugable');
if (!resultado.pausaAbierta) fallas.push('Esc no abrió la pausa');
if (!resultado.mochilaAbierta) fallas.push('B no abrió la mochila');
if (!resultado.mochilaCerroSinPausa) fallas.push('Esc no cerró primero la mochila');
if (!resultado.explorarSinPoner) fallas.push('el celular no empezó en Explorar');
if (!resultado.guardoAlPoner) fallas.push('poner bloques no se guardó');
if (!resultado.persisteAlReabrir) fallas.push('lo construido no siguió al reabrir');
if (!resultado.quitarCambia) fallas.push('quitar un bloque no cambió el mundo');
for (const [tam, r] of Object.entries(resultado.tamanos)) {
  if (r.tactil !== 'flex') fallas.push(`${tam}: no se ven los controles táctiles`);
  for (const clave of ['chicos', 'choques', 'centro', 'fuera']) if (r[clave].length) fallas.push(`${tam}: ${clave} → ${r[clave].join(', ')}`);
}
if (errores.length) fallas.push(`errores en la consola: ${errores.join(' | ')}`);
if (fallas.length) {
  console.error('\nFalló:\n- ' + fallas.join('\n- '));
  process.exit(1);
}
console.log('\nTodo en orden.');
