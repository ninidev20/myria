// Arma la muestra en un solo archivo HTML: el juego primero y los modelos y texturas después, para
// que se pueda caminar mientras lo demás termina de llegar.   bun muestra/construir.ts [salida]
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';

const RAIZ = resolve(import.meta.dir, '..');
const de = (p: string) => join(RAIZ, p);
const CAMBIOS: Record<string, string> = {
	[de('src/lib/rutas.ts')]: de('muestra/rutas.ts'),
	[de('src/lib/mundos/almacen.ts')]: de('muestra/almacen.ts'),
	[de('src/lib/juego/escena.ts')]: de('muestra/doble.ts'),
	[de('src/lib/juego/escena-aventura.ts')]: de('muestra/doble-aventura.ts')
};
const r = (await build({
	root: RAIZ,
	configFile: false,
	logLevel: 'warn',
	plugins: [
		{
			name: 'muestra',
			enforce: 'pre',
			async resolveId(id, quien) {
				if (id === '$app/navigation') return '\0nav';
				if (!quien) return;
				const ruta = id.startsWith('#lib/') ? de('src/lib/' + id.slice(5)) : id.startsWith('.') ? resolve(dirname(quien), id) : null;
				if (!ruta || /muestra\/(doble|doble-aventura)\.ts$/.test(quien)) return;
				return CAMBIOS[ruta] ?? CAMBIOS[ruta + '.ts'];
			},
			load: (id) => (id === '\0nav' ? 'export const goto = () => {};' : undefined)
		},
		svelte({ configFile: false, preprocess: vitePreprocess() })
	],
	build: {
		write: false,
		cssCodeSplit: false,
		assetsInlineLimit: 1e9,
		rollupOptions: { input: de('muestra/entrada.ts'), output: { format: 'iife', inlineDynamicImports: true, name: 'muestra' } }
	}
})) as { output: { type: string; fileName: string; code?: string; source?: string }[] };
const salidas = [r].flat().flatMap((x) => x.output);
const js = salidas.find((o) => o.type === 'chunk')!.code!;
const css = salidas.filter((o) => o.fileName.endsWith('.css')).map((o) => String(o.source)).join('\n');

const lista = (carpeta: string): string[] =>
	readdirSync(carpeta).flatMap((n) => (statSync(join(carpeta, n)).isDirectory() ? lista(join(carpeta, n)) : [join(carpeta, n)]));
/** `quitar` se cambia por `poner` en la ruta con la que el juego pide el archivo. */
const paquete = async (archivos: string[], quitar: string, poner: string) => {
	const o: Record<string, string> = {};
	for (const a of archivos) {
		let b = new Uint8Array(await Bun.file(a).arrayBuffer());
		if (a.endsWith('.gz')) b = Bun.gunzipSync(b) as Uint8Array<ArrayBuffer>;
		o[a.replace(quitar, poner)] = Buffer.from(b).toString('base64');
	}
	return `<script type="application/json">${JSON.stringify(o)}</script>`;
};
const nuevas = await paquete([...lista(de('static/arte/umbral')), ...lista(de('static/arte/umbral-v2')), de('static/arte/avatar/avatar-v2.glb.gz')], de('static/'), '');
const viejas = await paquete(lista(de('muestra/antes/arte-umbral')).filter((a) => !a.endsWith('.gz')), de('muestra/antes/arte-umbral'), 'arte/umbral');

const html = `<!DOCTYPE html>
<html lang="es" data-theme="dark">
<head>
<meta charset="utf-8">
<title>Myria en pixel art</title>
<meta name="claude:search" content="Muestra jugable de Myria, un juego de mundos de bloques en el navegador. Se camina por Isla Umbral en primera persona y un interruptor cambia entre las texturas de antes y las nuevas de pixel art, en el mismo lugar. Hay una casita y una fila con los seis materiales, y se puede pasar al pueblo, con su puente y su río.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="theme-color" content="#0b1422">
<style>${css}
body{margin:0;background:#c9a6cf}</style>
</head>
<body>
<div id="app"></div>
<script>${js.replace(/<\/script/g, '<\\/script')}</script>
${nuevas}
${viejas}
</body>
</html>
`;
const salida = process.argv[2] ?? de('muestra/salida/index.html');
await Bun.write(salida, html);
const kb = (t: string) => Math.round(Bun.gzipSync(Buffer.from(t)).length / 1024);
console.log(`${salida}: juego ${kb(js + css)} KB, arte ${kb(nuevas)} KB, arte de antes ${kb(viejas)} KB (con gzip)`);
