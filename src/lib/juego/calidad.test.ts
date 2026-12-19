/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
	AjusteAutomatico,
	calidadInicial,
	calidadPorEquipo,
	CALENTAR,
	claseDeGpu,
	escalonAbajo,
	ESCALA_MINIMA,
	leerAprendido,
	PERFILES,
	resolucion,
	VENTANA
} from './calidad';

describe('perfiles de calidad', () => {
	test('sin saber nada del equipo: el celular y la compu empiezan en medio (nunca alto a ciegas)', () => {
		expect(calidadInicial(null, null, true)).toEqual({ calidad: 'medio', escala: 1, fija: false });
		expect(calidadInicial(null, null, false).calidad).toBe('medio');
	});

	test('lo que eligió el jugador gana, y el enlace gana sobre todo; esas no se ajustan solas', () => {
		expect(calidadInicial(null, 'bajo', false)).toEqual({ calidad: 'bajo', escala: 1, fija: true });
		expect(calidadInicial('alto', 'bajo', true).calidad).toBe('alto');
		expect(calidadInicial('ultra', 'otra', true)).toEqual({ calidad: 'medio', escala: 1, fija: false });
	});

	test('bajo no descarga relieve, plantas ni sombras, y nunca más de 512 px de textura', () => {
		expect(PERFILES.bajo.relieve).toBe(false);
		expect(PERFILES.bajo.plantas).toBe(false);
		expect(PERFILES.bajo.sombras).toBe(0);
		expect(PERFILES.bajo.antialias).toBe(false);
		expect(PERFILES.bajo.texturas).toBe(512);
		expect(PERFILES.medio.texturas).toBe(512);
		expect(PERFILES.alto.texturas).toBe(1024);
	});

	test('todos tienen pasto, flores y nubes, y crecen con la calidad', () => {
		expect(PERFILES.bajo.pasto).toBeGreaterThan(0);
		expect(PERFILES.bajo.pasto).toBeLessThan(PERFILES.medio.pasto);
		expect(PERFILES.medio.pasto).toBeLessThan(PERFILES.alto.pasto);
		expect(PERFILES.bajo.flores).toBeLessThan(PERFILES.alto.flores);
		expect(PERFILES.bajo.nubes).toBeLessThan(PERFILES.alto.nubes);
	});

	test('el césped con volumen se redondea más con la calidad', () => {
		expect(PERFILES.bajo.cesped).toBe('bajo');
		expect(PERFILES.medio.cesped).toBe('medio');
		expect(PERFILES.alto.cesped).toBe('alto');
	});
});

describe('tarjeta de video', () => {
	test('reconoce software, integradas (Intel, APU de AMD, celulares) y dedicadas', () => {
		expect(claseDeGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe('software');
		expect(claseDeGpu('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe('software');
		expect(claseDeGpu('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('integrada');
		expect(claseDeGpu('Intel(R) HD Graphics, or similar')).toBe('integrada');
		expect(claseDeGpu('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('integrada');
		expect(claseDeGpu('AMD Radeon Vega 8 Graphics')).toBe('integrada');
		expect(claseDeGpu('Mali-G78 MP14')).toBe('integrada');
		expect(claseDeGpu('Adreno (TM) 660')).toBe('integrada');
		expect(claseDeGpu('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('dedicada');
		expect(claseDeGpu('AMD Radeon RX 7600 (radeonsi, navi33, LLVM 18.1.8, DRM 3.57)')).toBe('dedicada');
		expect(claseDeGpu('Radeon R9 200 Series, or similar')).toBe('dedicada');
		expect(claseDeGpu('')).toBe('desconocida');
		expect(claseDeGpu(null)).toBe('desconocida');
	});

	test('una PC con gráficos integrados empieza en bajo, aunque no sea táctil', () => {
		expect(calidadPorEquipo({ tactil: false, gpu: 'Intel(R) UHD Graphics 620', nucleos: 8 })).toBe('bajo');
		expect(calidadPorEquipo({ tactil: false, gpu: 'AMD Radeon(TM) Graphics', nucleos: 12 })).toBe('bajo');
		expect(calidadPorEquipo({ tactil: false, gpu: 'SwiftShader', nucleos: 16 })).toBe('bajo');
	});

	test('alto solo con tarjeta dedicada y procesador de 6 núcleos o más', () => {
		expect(calidadPorEquipo({ tactil: false, gpu: 'AMD Radeon RX 7600', nucleos: 12 })).toBe('alto');
		expect(calidadPorEquipo({ tactil: false, gpu: 'NVIDIA GeForce GTX 1050', nucleos: 4 })).toBe('medio');
		expect(calidadPorEquipo({ tactil: false, gpu: 'NVIDIA GeForce GTX 1050', nucleos: 8, memoria: 4 })).toBe('bajo');
		expect(calidadPorEquipo({ tactil: false, gpu: 'algo raro', nucleos: 8 })).toBe('medio');
		expect(calidadPorEquipo({ tactil: false, gpu: null, nucleos: 4 })).toBe('bajo');
	});

	test('celular: medio, y bajo si tiene poco procesador o memoria', () => {
		expect(calidadPorEquipo({ tactil: true, gpu: 'Mali-G78', nucleos: 8, memoria: 8 })).toBe('medio');
		expect(calidadPorEquipo({ tactil: true, gpu: 'Mali-G52', nucleos: 4 })).toBe('bajo');
		expect(calidadPorEquipo({ tactil: true, gpu: 'Adreno 610', nucleos: 8, memoria: 3 })).toBe('bajo');
	});

	test('lo aprendido en este equipo solo baja, nunca sube', () => {
		const rx = { tactil: false, gpu: 'AMD Radeon RX 7600', nucleos: 12 };
		expect(calidadInicial(null, null, rx, JSON.stringify({ calidad: 'bajo', escala: 0.65 }))).toEqual({ calidad: 'bajo', escala: 0.65, fija: false });
		expect(calidadInicial(null, null, { tactil: false, gpu: 'Intel HD Graphics' }, JSON.stringify({ calidad: 'alto', escala: 1 })).calidad).toBe('bajo');
		expect(calidadInicial(null, null, rx, '{roto')).toEqual({ calidad: 'alto', escala: 1, fija: false });
		expect(leerAprendido(JSON.stringify({ calidad: 'bajo', escala: 9 }))).toEqual({ calidad: 'bajo', escala: 1 });
	});
});

describe('resolución', () => {
	test('respeta el tope de píxeles del perfil y el de la pantalla', () => {
		expect(resolucion(1, 1280, 720, PERFILES.bajo)).toBe(1);
		expect(resolucion(3, 400, 800, PERFILES.medio)).toBe(1.5);
		expect(resolucion(1, 400, 800, PERFILES.alto)).toBe(1);
	});

	test('en una pantalla grande, bajo dibuja como mucho unos 1 megapíxel', () => {
		const r = resolucion(1, 1920, 1080, PERFILES.bajo);
		expect(1920 * r * 1080 * r).toBeLessThanOrEqual(1e6 + 1);
		const k = resolucion(1, 3840, 2160, PERFILES.bajo);
		expect(3840 * k * 2160 * k).toBeLessThanOrEqual(1e6 + 1);
		// 4K en bajo: unos 1333 × 750 estirados a la pantalla.
		expect(3840 * k).toBeGreaterThan(1300);
	});

	test('la escala automática baja todavía más, pero nunca de la mitad del tope', () => {
		expect(resolucion(1, 1280, 720, PERFILES.bajo, 0.65)).toBeCloseTo(0.65);
		expect(resolucion(1, 1280, 720, PERFILES.bajo, 0.1)).toBe(ESCALA_MINIMA);
		expect(resolucion(1, 1280, 720, PERFILES.bajo, 2)).toBe(1);
	});
});

describe('calidad automática mientras se juega', () => {
	test('escalones: alto → medio → bajo → bajo a menos resolución → nada más', () => {
		expect(escalonAbajo('alto', 1)).toEqual({ calidad: 'medio', escala: 1 });
		expect(escalonAbajo('medio', 1)).toEqual({ calidad: 'bajo', escala: 1 });
		expect(escalonAbajo('bajo', 1)).toEqual({ calidad: 'bajo', escala: 0.8 });
		expect(escalonAbajo('bajo', 0.8)).toEqual({ calidad: 'bajo', escala: 0.65 });
		expect(escalonAbajo('bajo', ESCALA_MINIMA)).toBeNull();
	});

	const correr = (a: AjusteAutomatico, fps: number, segundos: number) => {
		const cambios = [];
		for (let t = 0; t < segundos; t += 1 / fps) {
			const c = a.cuadro(1 / fps);
			if (c) cambios.push(c);
		}
		return cambios;
	};

	test('a 60 cuadros no cambia nada', () => {
		expect(correr(new AjusteAutomatico('alto'), 60, 30)).toEqual([]);
	});

	test('a 25 cuadros baja de alto a medio tras calentar y medir, y sigue bajando si no alcanza', () => {
		const a = new AjusteAutomatico('alto');
		expect(correr(a, 25, CALENTAR + VENTANA - 0.2)).toEqual([]);
		const cambios = correr(a, 25, 30);
		expect(cambios[0]).toEqual({ calidad: 'medio', escala: 1 });
		expect(cambios.at(-1)).toEqual({ calidad: 'bajo', escala: ESCALA_MINIMA });
	});

	test('los tirones largos (pestaña escondida, carga) no cuentan', () => {
		const a = new AjusteAutomatico('medio');
		for (let i = 0; i < 200; i++) expect(a.cuadro(0.5)).toBeNull();
	});
});
