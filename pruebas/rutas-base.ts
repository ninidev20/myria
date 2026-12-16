// Revisa build/ después de `bun run build`: que cada página de las dos copias (raíz y /myria)
// solo enlace archivos y páginas que existen dentro de su copia, como los serviría Cloudflare
// (assets con html_handling por defecto: /explorar → explorar.html, / → index.html).
// Uso: bun run build && bun pruebas/rutas-base.ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const COPIAS = [
	{ base: '', carpeta: 'build' },
	{ base: '/myria', carpeta: 'build/myria' }
];
// Archivos que pide el juego en tiempo de ejecución (src/lib/juego/kit.ts, al abrir un mundo).
const DEL_JUEGO = ['/arte/umbral/piezas.glb.gz'];

let fallas = 0;
const falla = (texto: string) => {
	fallas++;
	console.error(`✗ ${texto}`);
};

function existe(carpeta: string, camino: string): boolean {
	const limpio = decodeURIComponent(camino.split(/[?#]/)[0]);
	if (limpio === '' || limpio.endsWith('/')) return existsSync(join(carpeta, limpio, 'index.html'));
	return existsSync(join(carpeta, limpio)) || existsSync(join(carpeta, `${limpio}.html`));
}

for (const { base, carpeta } of COPIAS) {
	const paginas = readdirSync(carpeta).filter((f) => f.endsWith('.html'));
	let revisadas = 0;
	for (const pagina of paginas) {
		const html = readFileSync(join(carpeta, pagina), 'utf8');
		const urls = [
			...[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
			...[...html.matchAll(/\ssrcset="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((p) => p.trim().split(/\s+/)[0]))
		].filter((u) => u.startsWith('/'));
		for (const url of urls) {
			revisadas++;
			if (base && !(url === base || url.startsWith(`${base}/`))) {
				falla(`${carpeta}/${pagina} enlaza ${url}, fuera de ${base}/`);
				continue;
			}
			if (!existe(carpeta, url.slice(base.length))) falla(`${carpeta}/${pagina} enlaza ${url}, que no existe`);
		}
	}
	for (const archivo of DEL_JUEGO) if (!existe(carpeta, archivo)) falla(`${carpeta} no tiene ${archivo}`);
	const manifiesto = JSON.parse(readFileSync(join(carpeta, 'manifest.webmanifest'), 'utf8'));
	for (const icono of manifiesto.icons) if (!existe(carpeta, `/${icono.src}`)) falla(`${carpeta}: falta el ícono ${icono.src}`);
	if (!existsSync(join(carpeta, 'service-worker.js'))) falla(`${carpeta} no tiene service-worker.js`);
	console.log(`✓ ${base || '/'}: ${paginas.length} páginas, ${revisadas} enlaces revisados`);
}

if (fallas) {
	console.error(`${fallas} problemas`);
	process.exit(1);
}
