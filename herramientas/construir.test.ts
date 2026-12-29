import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prefijoDeCache } from '../src/lib/pwa/caches';
import { construirPausa, PAGINAS } from './construir';

test('en pausa, cada página del juego responde «Próximamente» en las dos direcciones', () => {
	const raiz = mkdtempSync(join(tmpdir(), 'myria-'));
	construirPausa(raiz);
	const delJuego = ['src/routes', 'src/routes/(app)'].flatMap((d) =>
		readdirSync(d, { withFileTypes: true }).filter((f) => f.isDirectory() && f.name !== '(app)').map((f) => f.name)
	);
	expect([...PAGINAS].sort()).toEqual(['index', ...delJuego].sort());
	for (const carpeta of [raiz, join(raiz, 'myria')]) {
		for (const p of PAGINAS) expect(readFileSync(join(carpeta, `${p}.html`), 'utf8')).toContain('Próximamente');
		expect(existsSync(join(carpeta, '_app'))).toBe(false);
		for (const [, f] of readFileSync(join(carpeta, 'index.html'), 'utf8').matchAll(/"\/myria\/([^" ]+\.\w+)/g))
			expect(existsSync(join(raiz, 'myria', f)), f).toBe(true);
	}
});

test('el service worker de la pausa borra solo las copias de Myria y se quita, sin tocar los mundos', async () => {
	const codigo = readFileSync('pausa/service-worker.js', 'utf8');
	for (const alcance of ['/', '/myria/']) {
		const suya = `${prefijoDeCache(alcance)}123`;
		const hay = new Set([suya, 'pumzaka-1', 'noctara-2']);
		const oye: Record<string, (e: { waitUntil(p: Promise<unknown>): void }) => void> = {};
		let quitado = false;
		let espera: Promise<unknown> = Promise.resolve();
		const self = {
			addEventListener: (n: string, f: (typeof oye)[string]) => (oye[n] = f),
			skipWaiting() {},
			registration: { scope: `https://ninidev20.dev${alcance}`, unregister: async () => (quitado = true) }
		};
		const caches = { keys: async () => [...hay], delete: async (n: string) => hay.delete(n) };
		new Function('self', 'caches', codigo)(self, caches);
		oye.activate({ waitUntil: (p) => (espera = p) });
		await espera;
		expect([...hay]).toEqual(['pumzaka-1', 'noctara-2']);
		expect(quitado).toBe(true);
	}
	expect(codigo.replace(/\/\/.*/g, '')).not.toMatch(/indexedDB|localStorage/);
});
