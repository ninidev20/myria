// Pruebas de static/redirigir.js: el subdominio manda a la misma página en ninidev20.dev.
import { describe, test } from 'bun:test';
import assert from 'node:assert/strict';
import { CONFIG, adonde, destinoDe } from '../../static/redirigir.js';

const SUB = `https://${CONFIG.subdominio}`;
const lugar = (href: string) => ({ href, hostname: new URL(href).hostname });

describe('redirección del subdominio a ninidev20.dev', () => {
	test('la misma página, con su consulta y su fragmento, bajo la ruta nueva', () => {
		assert.equal(destinoDe(`${SUB}/`), `https://ninidev20.dev${CONFIG.base}/`);
		assert.equal(
			destinoDe(`${SUB}/partida?j=abc&v=2#sala=x`),
			`https://ninidev20.dev${CONFIG.base}/partida?j=abc&v=2#sala=x`
		);
		// La copia con base que también sirve el subdominio no duplica la ruta.
		assert.equal(destinoDe(`${SUB}${CONFIG.base}/algo`), `https://ninidev20.dev${CONFIG.base}/algo`);
		assert.equal(destinoDe(`${SUB}${CONFIG.base}`), `https://ninidev20.dev${CONFIG.base}/`);
	});

	test('redirige directo desde el subdominio, sin aviso', () => {
		assert.equal(adonde(lugar(`${SUB}/x?a=1`), true), `https://ninidev20.dev${CONFIG.base}/x?a=1`);
	});

	test('sin conexión o fuera del subdominio se queda', () => {
		assert.equal(adonde(lugar(`${SUB}/x`), false), null);
		assert.equal(adonde(lugar(`https://ninidev20.dev${CONFIG.base}/x`), true), null);
		assert.equal(adonde(lugar('http://localhost:5173/'), true), null);
	});
});
