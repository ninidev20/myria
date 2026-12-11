import { crearMundo, mallar, PALETA } from '../src/lib/mundo/mundo.ts';
import fs from 'node:fs';
const m = crearMundo();
const malla = mallar(m);
fs.writeFileSync(process.argv[2], JSON.stringify({ paleta: PALETA, ...malla, props: m.props }));
console.log('voxeles', m.voxeles.size, 'triangulos', malla.posiciones.length / 9, 'props', m.props.length);
