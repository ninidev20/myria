// Genera las variantes de logo de Myria (SVG) con proyección isométrica 2:1.
import fs from 'node:fs';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

const C = { menta: '#7ef0d2', mentaO: '#2a8c83', mentaD: '#1f6f6a', violeta: '#a9a3ff', violetaO: '#5246c2', violetaD: '#3d3592',
  coral: '#ff9b7f', coralO: '#b8503f', coralD: '#8f3b33', oro: '#ffd166', oroO: '#9a6b1a', oroD: '#6b4a12', tinta: '#f1efff' };

function proj(S, ox, oy) {
  return (x, y, z) => [ox + (x - y) * S, oy + ((x + y) * S) / 2 - z * S];
}
const f = (n) => +n.toFixed(2);
const poly = (P, pts, fill) => `<polygon points="${pts.map((q) => P(...q).map(f).join(',')).join(' ')}" fill="${fill}"/>`;
function box(P, x, y, z, w, d, h, m) {
  const t = z + h, X = x + w, Y = y + d;
  return [poly(P, [[x, Y, z], [X, Y, z], [X, Y, t], [x, Y, t]], m[2]),
          poly(P, [[X, y, z], [X, Y, z], [X, Y, t], [X, y, t]], m[1]),
          poly(P, [[x, y, t], [X, y, t], [X, Y, t], [x, Y, t]], m[0])].join('');
}
const menta = [C.menta, C.mentaO, C.mentaD], violeta = [C.violeta, C.violetaO, C.violetaD],
  coral = [C.coral, C.coralO, C.coralD], oro = [C.oro, C.oroO, C.oroD];

const grad = (id, a, b, c) => `<radialGradient id="${id}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;

// A · Prisma: un bloque cuyas caras son tres colores, con una esfera en órbita.
function simboloA(id) {
  const P = proj(16, 28, 28);
  return { w: 64, h: 64, defs: grad(id + 'o', '#fff3c4', C.oro, '#b07a12'),
    body: box(P, 0, 0, 0, 1, 1, 1.25, [C.menta, C.coral, C.violetaO]) +
      `<circle cx="52" cy="50" r="7.5" fill="url(#${id}o)"/>` };
}
// B · Constelación: tres formas distintas (bloque, esfera, prisma), mundos variados.
function simboloB(id) {
  const P = proj(11, 20, 30);
  const cubo = box(P, 0, 0, 0, 1, 1, 1, menta);
  // prisma triangular a la derecha
  const Q = proj(11, 44, 30);
  const pr = [poly(Q, [[0, 1, 0], [1, 1, 0], [0.5, 1, 1.25]], C.coralD), poly(Q, [[1, 0, 0], [1, 1, 0], [0.5, 1, 1.25], [0.5, 0, 1.25]], C.coralO),
    poly(Q, [[0, 0, 0], [0.5, 0, 1.25], [0.5, 1, 1.25], [0, 1, 0]], C.coral)].join('');
  return { w: 64, h: 64, defs: grad(id + 'e', '#ece9ff', C.violeta, C.violetaD),
    body: cubo + pr + `<circle cx="32" cy="14" r="10" fill="url(#${id}e)"/>` };
}
// C · Escalera infinita: bloques cada vez más pequeños, uno sobre otro, hacia arriba.
function simboloC(id) {
  const P = proj(15, 30, 40);
  const body = box(P, 0, 0, 0, 1, 1, 1, menta) + box(P, 0, 0, 1, 0.55, 0.55, 0.55, violeta) +
    box(P, 0, 0, 1.55, 0.3, 0.3, 0.3, coral);
  const top = P(0.15, 0.15, 2.05);
  return { w: 64, h: 64, defs: grad(id + 'o', '#fff3c4', C.oro, '#b07a12'),
    body: body + `<circle cx="${f(top[0])}" cy="${f(top[1] - 4)}" r="4" fill="url(#${id}o)"/>` };
}

// Wordmark geométrico «myria»: trazos redondos; el punto de la i es un pequeño bloque.
function wordmark(color, dot) {
  const s = `fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"`;
  const d = 'M4 45V22a11 11 0 0 1 22 0v23M26 22a11 11 0 0 1 22 0v23' + // m
    'M60 10v19a11 11 0 0 0 22 0V10M82 29v20a12 12 0 0 1-12 12h-5' + // y
    'M94 45V10M94 25a14 14 0 0 1 14-14h3' + // r
    'M124 45V22' + // i
    'M163 21v24'; // a (tallo)
  const dotP = proj(5.5, 124, 12);
  const cubito = box(dotP, -0.5, -0.5, 0, 1, 1, 1, dot);
  return { w: 172, body: `<path d="${d}" ${s}/><circle cx="150.5" cy="32.5" r="12.5" ${s}/>` + cubito };
}

function lockup(sym, id, color) {
  const wm = wordmark(color, [C.oro, C.oroO, C.oroD]);
  const k = 64 / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 262 74" role="img" aria-label="Myria">` +
    `<defs>${sym.defs}</defs><g>${sym.body}</g><g transform="translate(84 4)">${wm.body}</g></svg>`;
}
function solo(sym) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Myria"><defs>${sym.defs}</defs>${sym.body}</svg>`;
}

const variantes = { a: simboloA, b: simboloB, c: simboloC };
for (const [k, fn] of Object.entries(variantes)) {
  fs.writeFileSync(`${out}/simbolo-${k}.svg`, solo(fn(`s${k}`)) + '\n');
  fs.writeFileSync(`${out}/logo-${k}.svg`, lockup(fn(`l${k}`), k, C.tinta) + '\n');
}
console.log('ok', fs.readdirSync(out));
