// Íconos PNG para instalar Myria como app (PWA), a partir de static/favicon.svg.
// Escribe static/iconos/icono-192.png, icono-512.png e icono-maskable-512.png.
// Necesita @resvg/resvg-js, que no es dependencia del sitio: instálalo en una carpeta aparte y
// corre este archivo desde ahí, pasando la raíz del repo: `bun iconos.mjs /ruta/a/myria`.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const raiz = process.argv[2] ?? process.cwd();
const favicon = fs.readFileSync(path.join(raiz, 'static/favicon.svg'), 'utf8');
const fondo = '<rect width="128" height="128" rx="28" fill="#faf5ef"/>';
if (!favicon.includes(fondo)) throw new Error('static/favicon.svg cambió: revisa el fondo del ícono');

// Maskable: fondo crema a sangre y el dibujo al 72 %, dentro de la zona segura (círculo del 80 %).
const escala = 0.72;
const margen = (128 * (1 - escala)) / 2;
const maskable = favicon
	.replace(fondo, `<rect width="128" height="128" fill="#faf5ef"/><g transform="translate(${margen} ${margen}) scale(${escala})">`)
	.replace(/<\/svg>\s*$/, '</g></svg>');

const salida = path.join(raiz, 'static/iconos');
fs.mkdirSync(salida, { recursive: true });
const png = (svg, lado) => new Resvg(svg, { fitTo: { mode: 'width', value: lado } }).render().asPng();
fs.writeFileSync(path.join(salida, 'icono-192.png'), png(favicon, 192));
fs.writeFileSync(path.join(salida, 'icono-512.png'), png(favicon, 512));
fs.writeFileSync(path.join(salida, 'icono-maskable-512.png'), png(maskable, 512));
console.log('listo: static/iconos');
