import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'node:http';
import { existsSync, statSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
mkdirSync('fotos', { recursive: true });
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json' };
const dirs = {};
const es = (f) => existsSync(f) && statSync(f).isFile();
const servir = (n, puerto) => createServer((q, r) => {
	const raiz = dirs[n], p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
	const b = join(raiz, p), f = [b, b.replace(/\/$/, '') + '.html', join(b, 'index.html')].find(es);
	r.writeHead(f ? 200 : 404, { 'content-type': tipos[extname(f ?? '.html')] ?? 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' });
	r.end(readFileSync(f ?? join(raiz, 'myria/404.html')));
}).listen(puerto);
const lineas = [];
const di = (t) => (console.log(t), lineas.push(t), writeFileSync('fotos/informe.txt', lineas.join('\n')));
const estado = (p) => p.evaluate(async () => {
	const mundos = await new Promise((si) => { const o = indexedDB.open('myria'); o.onsuccess = () => { const b = o.result; if (!b.objectStoreNames.contains('mundos')) return si('sin tabla'); const g = b.transaction('mundos').objectStore('mundos').getAll(); g.onsuccess = () => { b.close(); si(g.result.map((m) => m.nombre)); }; }; });
	return { titulo: document.title, sw: (await navigator.serviceWorker.getRegistrations()).length, caches: await caches.keys(), mundos };
});
await Promise.all([[chromium, 'chromium', 4181], [firefox, 'firefox', 4182], [webkit, 'webkit', 4183]].map(async ([m, n, puerto]) => {
	dirs[n] = '/tmp/juego'; const s = servir(n, puerto), u = `http://localhost:${puerto}`;
	const nav = await m.launch();
	try {
		const c = await nav.newContext({ viewport: { width: 1366, height: 768 } });
		let p = await c.newPage();
		await p.goto(`${u}/myria/mundos`);
		await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
		await p.getByRole('button', { name: 'Probar Isla Umbral' }).click({ timeout: 15000 });
		await p.waitForTimeout(3000);
		di(`${n} antes: ${JSON.stringify(await estado(p))}`);
		await p.close();
		dirs[n] = '/tmp/pausa';
		p = await c.newPage();
		await p.goto(`${u}/myria/mundos`);
		await p.waitForTimeout(4000);
		di(`${n} pausa: ${JSON.stringify(await estado(p))}`);
		await p.close(); p = await c.newPage();
		await p.goto(`${u}/myria/jugar?mundo=x`);
		di(`${n} otra visita: ${JSON.stringify(await estado(p))}`);
		await p.close();
		dirs[n] = '/tmp/juego'; p = await c.newPage();
		await p.goto(`${u}/myria/mundos`); await p.waitForTimeout(2000);
		di(`${n} al reabrir: ${JSON.stringify(await estado(p))}`);
		await c.close(); dirs[n] = '/tmp/pausa';
	} catch (e) { di(`${n} FALLÓ ${e.message}`); }
	try {
		for (const [w, h] of [[320, 640], [360, 800], [390, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
			const c = await nav.newContext({ viewport: { width: w, height: h } });
			const p = await c.newPage(); let bytes = 0;
			p.on('response', (r) => r.url().startsWith(u) && r.body().then((b) => (bytes += b.length), () => {}));
			const t = Date.now(); await p.goto(`${u}/myria/partida?j=construye`); const ms = Date.now() - t;
			await p.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => 0))), new Promise((s) => setTimeout(s, 6000))]); });
			const r = await p.evaluate(() => ({ sale: document.documentElement.scrollWidth - innerWidth, rotas: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src) }));
			di(`${n} ${w}: ${ms} ms, ${Math.round(bytes / 1024)} KB, ${JSON.stringify(r)}`);
			if (n === 'chromium' || w === 390 || w === 1366) await p.screenshot({ path: `fotos/myria-${n}-${w}.jpg`, type: 'jpeg', quality: 70, fullPage: true });
			await c.close();
		}
	} catch (e) { di(`${n} FALLÓ ${e.message}`); }
	await nav.close(); s.close();
}));
process.exit(0);
