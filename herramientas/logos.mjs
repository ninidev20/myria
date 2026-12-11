// Logo de Myria: una puerta en arco rodeada de pétalos de colores. Vectorizado a mano a partir
// del logo que Ricardo generó con IA. Cada pieza es su propio path con clase e id, para animarla.
// Uso: node herramientas/logos.mjs
// Escribe static/marca/*.svg, static/favicon.svg y src/lib/marca/piezas.ts (datos para Svelte).
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const C = { coral: '#e9573f', amarillo: '#f4b81c', verde: '#1e7c6f', crema: '#faf5ef', tinta: '#1d2330', noche: '#0c0b1d', luna: '#f1efff' };
const f = (n) => +n.toFixed(2);
const rad = (g) => (g * Math.PI) / 180;

// Pétalo en forma de almendra (dos arcos de Bézier), de la base a la punta.
function petalo(bx, by, tx, ty, ancho) {
  const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy);
  const nx = -dy / l, ny = dx / l, k = ancho * 0.68;
  const a = [bx + dx * 0.3 + nx * k, by + dy * 0.3 + ny * k], b = [bx + dx * 0.72 + nx * k, by + dy * 0.72 + ny * k];
  const c = [bx + dx * 0.72 - nx * k, by + dy * 0.72 - ny * k], d = [bx + dx * 0.3 - nx * k, by + dy * 0.3 - ny * k];
  return `M${f(bx)} ${f(by)}C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(tx)} ${f(ty)}C${f(c[0])} ${f(c[1])} ${f(d[0])} ${f(d[1])} ${f(bx)} ${f(by)}Z`;
}
// Anillo parcial entre dos ángulos (en grados, 0 = derecha, sentido antihorario).
function arco(cx, cy, r1, r2, a0, a1) {
  const p = (r, a) => `${f(cx + r * Math.cos(rad(a)))} ${f(cy - r * Math.sin(rad(a)))}`;
  const g = Math.abs(a1 - a0) > 180 ? 1 : 0, s = a1 > a0 ? 0 : 1;
  return `M${p(r2, a0)}A${r2} ${r2} 0 ${g} ${s} ${p(r2, a1)}L${p(r1, a1)}A${r1} ${r1} 0 ${g} ${1 - s} ${p(r1, a0)}Z`;
}
const loma = (cx, r, base) => `M${f(cx - r)} ${base}A${r} ${r} 0 0 1 ${f(cx + r)} ${base}Z`;
const circulo = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const espejar = (d, ancho) => d.replace(/([MLCAQ])([^MLCAQZa-z]*)/g, (_, cmd, nums) => {
  const v = nums.trim().split(/[\s,]+/).map(Number);
  if (cmd === 'A') { v[4] = 1 - v[4]; v[5] = f(ancho - v[5]); }
  else for (let i = 0; i < v.length; i += 2) v[i] = f(ancho - v[i]);
  return cmd + v.join(' ');
});

// Símbolo completo en un lienzo de 240 × 200. La puerta queda al centro, abajo.
const ANCHO = 240, BASE = 196, CENTRO = [120, 116];
function piezasSimbolo() {
  const piezas = [];
  const lado = (id, colores, mirror) => {
    const m = (d) => (mirror ? espejar(d, ANCHO) : d);
    const giro = mirror ? -1 : 1;
    const add = (tipo, nombre, d, fill) => piezas.push({ id: `${nombre}-${id}`, tipo, d: m(d), fill, giro });
    add('arco', 'arco-fuera', arco(53, 64, 28, 40, 188, 38), colores.arcoFuera);
    add('arco', 'arco-dentro', arco(53, 64, 12, 22, 186, 44), colores.arcoDentro);
    add('petalo', 'petalo-alto', petalo(118, 118, 76, 33, 34), colores.alto);
    add('petalo', 'petalo-hoja', petalo(118, 120, 46, 56, 34), colores.hoja);
    add('petalo', 'petalo-ala', petalo(104, 112, 12, 74, 30), colores.ala);
    add('petalo', 'petalo-bajo', petalo(98, 132, 10, 108, 26), colores.bajo);
    add('petalo', 'petalo-frente', petalo(120, 132, 62, 80, 34), colores.frente);
    add('petalo', 'petalo-chico', petalo(112, 124, 84, 98, 18), colores.chico);
    add('petalo', 'petalo-suelo', petalo(104, 156, 42, 118, 24), colores.suelo);
    add('hoja', 'hojita', petalo(36, 154, 10, 154, 12), C.coral);
    add('loma', 'loma-fuera', loma(60, 46, BASE), C.verde);
    add('loma', 'loma-medio', loma(76, 36, BASE), C.amarillo);
    add('loma', 'loma-dentro', loma(88, 26, BASE), C.coral);
  };
  piezas.push({ id: 'centro', tipo: 'petalo', d: petalo(120, 128, 120, 66, 62), fill: C.amarillo, giro: 0 });
  lado('izq', { arcoFuera: C.coral, arcoDentro: C.amarillo, alto: C.amarillo, hoja: C.verde, ala: C.coral, bajo: C.amarillo, frente: C.coral, chico: C.amarillo, suelo: C.verde }, false);
  lado('der', { arcoFuera: C.amarillo, arcoDentro: C.verde, alto: C.coral, hoja: C.verde, ala: C.coral, bajo: C.amarillo, frente: C.coral, chico: C.amarillo, suelo: C.verde }, true);
  // Orden de pintura: arcos y pétalos de atrás primero; lomas al final, delante de todo menos la puerta.
  const orden = ['arco-fuera', 'arco-dentro', 'centro', 'petalo-alto', 'petalo-ala', 'petalo-bajo', 'petalo-hoja', 'petalo-frente', 'petalo-chico', 'petalo-suelo', 'hojita', 'loma-fuera', 'loma-medio', 'loma-dentro'];
  piezas.sort((a, b) => orden.indexOf(a.id.replace(/-(izq|der)$/, '')) - orden.indexOf(b.id.replace(/-(izq|der)$/, '')));
  piezas.splice(piezas.findIndex((p) => p.id.startsWith('petalo-frente')), 0, { id: 'sol', tipo: 'sol', d: circulo(120, 118, 24), fill: C.amarillo, giro: 0 });
  return piezas.map((p, i) => ({ ...p, i }));
}
const PUERTA = {
  marco: `M88 ${BASE}V124a32 32 0 0 1 64 0V${BASE}Z`,
  hoja: `M97 ${BASE}V126a23 23 0 0 1 46 0V${BASE}Z`,
  luz: `M103 ${BASE}V128a17 17 0 0 1 34 0V${BASE}Z`
};

// Ícono simplificado para 16 a 32 px, en un lienzo de 128 sobre crema: puerta, sol y dos pétalos por lado.
function piezasIcono() {
  return [
    { id: 'centro', tipo: 'petalo', d: petalo(64, 76, 64, 6, 40), fill: C.amarillo, giro: 0 },
    { id: 'petalo-alto-izq', tipo: 'petalo', d: petalo(62, 82, 12, 24, 36), fill: C.coral, giro: 1 },
    { id: 'petalo-alto-der', tipo: 'petalo', d: petalo(66, 82, 116, 24, 36), fill: C.coral, giro: -1 },
    { id: 'petalo-ala-izq', tipo: 'petalo', d: petalo(58, 100, 2, 84, 28), fill: C.verde, giro: 1 },
    { id: 'petalo-ala-der', tipo: 'petalo', d: petalo(70, 100, 126, 84, 28), fill: C.verde, giro: -1 },
    { id: 'loma-izq', tipo: 'loma', d: loma(24, 24, 120), fill: C.amarillo, giro: 1 },
    { id: 'loma-der', tipo: 'loma', d: loma(104, 24, 120), fill: C.amarillo, giro: -1 }
  ].map((p, i) => ({ ...p, i }));
}
const PUERTA_ICONO = { marco: 'M40 120V78a24 24 0 0 1 48 0v42Z', hoja: 'M48 120V79a16 16 0 0 1 32 0v41Z' };

// Nombre «myria» en minúsculas geométricas, dibujado con trazos (sin fuente).
const NOMBRE = {
  trazos: 'M9.5 62V29.75M9.5 47a11.75 11.75 0 0 1 23.5 0v15M33 47a11.75 11.75 0 0 1 23.5 0v15M73.5 29.75V45a11.75 11.75 0 0 0 23.5 0V29.75M97 45v24a13 13 0 0 1-13 13h-9M113.5 62V29.75M113.5 47a11.75 11.75 0 0 1 11.75-11.75h4.5M143.5 62V29.75M188.5 29.75V62',
  anillo: 'M172 46m-10.5 0a10.5 10.5 0 1 0 21 0a10.5 10.5 0 1 0-21 0',
  punto: circulo(143.5, 15, 6.75)
};

const svg = (vb, cuerpo, titulo = 'Myria') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${titulo}">${cuerpo}</svg>\n`;
const pieza = (p, hueco, grosor) => `<path id="${p.id}" class="${p.tipo}" d="${p.d}" fill="${p.fill}" stroke="${hueco}" stroke-width="${grosor}" stroke-linejoin="round"/>`;
function simbolo(hueco) {
  return `<g id="petalos">${piezasSimbolo().map((p) => pieza(p, hueco, 2.6)).join('')}</g>` +
    `<g id="puerta"><path id="marco" d="${PUERTA.marco}" fill="${hueco}"/><path id="hoja" d="${PUERTA.hoja}" fill="${C.verde}"/></g>`;
}
function nombre(tinta) {
  return `<g id="nombre"><path d="${NOMBRE.trazos}" fill="none" stroke="${tinta}" stroke-width="11"/><path d="${NOMBRE.anillo}" fill="none" stroke="${tinta}" stroke-width="11"/><path d="${NOMBRE.punto}" fill="${tinta}"/></g>`;
}
function icono() {
  return `<rect width="128" height="128" rx="28" fill="${C.crema}"/><g id="petalos">${piezasIcono().map((p) => pieza(p, C.crema, 5)).join('')}</g>` +
    `<g id="puerta"><path d="${PUERTA_ICONO.marco}" fill="${C.crema}"/><path d="${PUERTA_ICONO.hoja}" fill="${C.verde}"/></g>`;
}
const apilado = (hueco, tinta) => svg('0 0 240 286', `${simbolo(hueco)}<g transform="translate(23 198)">${nombre(tinta)}</g>`);

export { piezasSimbolo, piezasIcono, PUERTA, PUERTA_ICONO, NOMBRE, C, simbolo, icono, apilado };

if (import.meta.url === `file://${process.argv[1]}`) {
  const marca = path.join(raiz, 'static/marca');
  fs.mkdirSync(marca, { recursive: true });
  fs.writeFileSync(path.join(marca, 'logo.svg'), apilado(C.crema, C.tinta));
  fs.writeFileSync(path.join(marca, 'logo-oscuro.svg'), apilado(C.noche, C.luna));
  fs.writeFileSync(path.join(marca, 'simbolo.svg'), svg('0 0 240 200', simbolo(C.crema)));
  fs.writeFileSync(path.join(raiz, 'static/favicon.svg'), svg('0 0 128 128', icono()));
  const ts = `// Generado por herramientas/logos.mjs. No lo edites a mano.\n` +
    `export type Pieza = { id: string; tipo: string; d: string; fill: string; giro: number; i: number };\n` +
    `export const COLORES = ${JSON.stringify(C)} as const;\n` +
    `export const SIMBOLO: Pieza[] = ${JSON.stringify(piezasSimbolo())};\n` +
    `export const PUERTA = ${JSON.stringify(PUERTA)};\n` +
    `export const ICONO: Pieza[] = ${JSON.stringify(piezasIcono())};\n` +
    `export const PUERTA_ICONO = ${JSON.stringify(PUERTA_ICONO)};\n`;
  fs.mkdirSync(path.join(raiz, 'src/lib/marca'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'src/lib/marca/piezas.ts'), ts);
  console.log('listo: static/marca, static/favicon.svg, src/lib/marca/piezas.ts');
}
