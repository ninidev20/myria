// Abre un Chromium de verdad para las pruebas. Lo busca solo; CHROMIUM=/ruta manda.
// Por defecto dibuja por software (sirve en cualquier servidor); GPU=1 usa la tarjeta del equipo,
// que es la única forma de que los FPS digan algo sobre un equipo real.
import { existsSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';

export const CON_GPU = process.env.GPU === '1';

const NOMBRES = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'brave'];

export function buscarChromium(): string {
	const dado = process.env.CHROMIUM;
	if (dado) {
		if (!existsSync(dado)) throw new Error(`CHROMIUM apunta a ${dado}, que no existe.`);
		return dado;
	}
	for (const nombre of NOMBRES) {
		const ruta = Bun.which(nombre);
		if (ruta) return ruta;
	}
	throw new Error('No encontré Chromium ni Chrome. Pásalo con CHROMIUM=/ruta/al/ejecutable.');
}

export function abrirNavegador(): Promise<Browser> {
	const software = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'];
	return chromium.launch({
		executablePath: buscarChromium(),
		args: ['--ignore-gpu-blocklist', ...(CON_GPU ? [] : software)]
	});
}
