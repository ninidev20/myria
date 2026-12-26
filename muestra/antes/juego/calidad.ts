// Perfiles de calidad del dibujo. Es TypeScript puro (se prueba con bun test).
//
// Regla de Myria: el juego carga al instante. Los tres perfiles arrancan igual (colores lisos y
// el mismo cielo hecho en código, sin descargar nada del kit) y cambian lo que llega después: qué
// tamaño de textura, si hay relieve (mapa normal), qué sombra, cuánto pasto, flores y nubes.
//
// Calidad automática: si el jugador no eligió una, se adivina por el equipo (la tarjeta de video
// que dice el navegador, núcleos, memoria y si es táctil) y, mientras se juega, se baja sola si
// los cuadros por segundo no alcanzan. Nunca se sube sola: así no se queda subiendo y bajando.
export type Calidad = 'bajo' | 'medio' | 'alto';

export const CALIDADES: readonly Calidad[] = ['bajo', 'medio', 'alto'];

export type Perfil = {
	/** Tope de píxeles por píxel CSS. */
	pixeles: number;
	/**
	 * Tope de píxeles dibujados, en millones. En una pantalla grande (1440p, 4K) se dibuja a menos
	 * resolución y el navegador la estira: es lo que más pesa en una tarjeta débil.
	 */
	megapixeles: number;
	antialias: boolean;
	/** Lado del mapa de sombras; 0 = sin sombras. */
	sombras: 0 | 1024 | 2048;
	sombraSuave: boolean;
	/** Lado de las texturas del kit. */
	texturas: 512 | 1024;
	/** Mapas normales (relieve fino); en bajo no se descargan. */
	relieve: boolean;
	plantas: boolean;
	/** Matas de pasto (cinco hojas cada una) por metro cuadrado de jade. */
	pasto: number;
	/** Flores por metro cuadrado de jade. */
	flores: number;
	/** Cuántas nubes, de 0 a 1. */
	nubes: number;
	/** Qué tan redondos salen los cantos del césped con volumen (más curva, más triángulos). */
	cesped: Calidad;
};

export const PERFILES: Record<Calidad, Perfil> = {
	bajo: { pixeles: 1, megapixeles: 1, antialias: false, sombras: 0, sombraSuave: false, texturas: 512, relieve: false, plantas: false, pasto: 2, flores: 0.12, nubes: 0.3, cesped: 'bajo' },
	medio: { pixeles: 1.5, megapixeles: 2, antialias: false, sombras: 1024, sombraSuave: false, texturas: 512, relieve: true, plantas: true, pasto: 11, flores: 0.6, nubes: 0.8, cesped: 'medio' },
	alto: { pixeles: 2, megapixeles: 4, antialias: true, sombras: 2048, sombraSuave: true, texturas: 1024, relieve: true, plantas: true, pasto: 22, flores: 1, nubes: 1, cesped: 'alto' }
};

export const esCalidad = (v: unknown): v is Calidad => typeof v === 'string' && (CALIDADES as readonly string[]).includes(v);

/** Lo que el navegador dice del equipo. Lo que no se sabe va vacío. */
export type Equipo = {
	tactil: boolean;
	/** Nombre de la tarjeta de video (WebGL); Firefox lo da resumido («…, or similar»). */
	gpu?: string | null;
	/** Núcleos del procesador (navigator.hardwareConcurrency). */
	nucleos?: number;
	/** Memoria en GB (navigator.deviceMemory; solo Chrome y parientes). */
	memoria?: number;
};

export type ClaseGpu = 'software' | 'integrada' | 'dedicada' | 'desconocida';

/** Qué tipo de tarjeta es, por su nombre. */
export function claseDeGpu(nombre: string | null | undefined): ClaseGpu {
	const t = (nombre ?? '').toLowerCase();
	if (!t) return 'desconocida';
	if (/swiftshader|llvmpipe|softpipe|software|basic render|lavapipe/.test(t)) return 'software';
	// Gráficos dentro del procesador: Intel, los APU de AMD («Radeon(TM) Graphics», «Vega 8 Graphics»)
	// y los de celular. Van antes que lo dedicado porque «Radeon» sale en los dos.
	if (
		/intel|iris|uhd graphics|hd graphics|mali|adreno|powervr|apple gpu|apple m\d|radeon(\(tm\))? graphics|vega \d+ graphics|radeon r[2-7] graphics|radeon 6\d0m|radeon 7\d0m|radeon 8\d0m/.test(t)
	)
		return 'integrada';
	if (/geforce|nvidia|rtx|gtx|quadro|radeon rx|radeon pro|radeon r9|radeon hd|arc a\d|arc b\d|radeon \d{3,4}/.test(t)) return 'dedicada';
	return 'desconocida';
}

/**
 * Calidad que le toca a este equipo si nadie eligió. Se va a lo seguro: alto solo con tarjeta de
 * video dedicada y procesador de 6 núcleos o más; lo que no se reconoce empieza en medio.
 */
export function calidadPorEquipo(e: Equipo): Calidad {
	const clase = claseDeGpu(e.gpu);
	if (clase === 'software') return 'bajo';
	const pocoProcesador = e.nucleos !== undefined && e.nucleos > 0 && e.nucleos <= 4;
	const pocaMemoria = e.memoria !== undefined && e.memoria > 0 && e.memoria <= 4;
	if (e.tactil) return pocoProcesador || pocaMemoria ? 'bajo' : 'medio';
	if (clase === 'integrada') return /apple m\d/i.test(e.gpu ?? '') && !pocaMemoria ? 'medio' : 'bajo';
	if (pocaMemoria) return 'bajo';
	if (clase === 'dedicada') return pocoProcesador ? 'medio' : 'alto';
	return pocoProcesador ? 'bajo' : 'medio';
}

/** Lo que la calidad automática aprendió en este equipo (se guarda para la próxima vez). */
export type Aprendido = { calidad: Calidad; escala: number };

export const CLAVE_CALIDAD = 'myria.calidad';
export const CLAVE_APRENDIDO = 'myria.calidad-auto';

/** Lee lo aprendido; si está dañado, nada. */
export function leerAprendido(crudo: string | null): Aprendido | null {
	try {
		const a = JSON.parse(crudo ?? 'null') as Partial<Aprendido> | null;
		if (!a || !esCalidad(a.calidad)) return null;
		const escala = typeof a.escala === 'number' && a.escala >= ESCALA_MINIMA && a.escala <= 1 ? a.escala : 1;
		return { calidad: a.calidad, escala };
	} catch {
		return null;
	}
}

const orden = (c: Calidad) => CALIDADES.indexOf(c);
const menor = (a: Calidad, b: Calidad) => (orden(a) <= orden(b) ? a : b);

export type Eleccion = {
	calidad: Calidad;
	/** Multiplica la resolución (1 = la del perfil); la calidad automática la baja si no alcanza. */
	escala: number;
	/** true si la eligió el jugador o el enlace: entonces no se ajusta sola. */
	fija: boolean;
};

/**
 * Calidad al abrir: la del enlace (`?calidad=`), si no la que eligió el jugador, y si no la
 * automática: la del equipo o, si ya se tuvo que bajar antes aquí, la aprendida.
 */
export function calidadInicial(enlace: string | null, guardada: string | null, equipo: Equipo | boolean, aprendido: string | null = null): Eleccion {
	if (esCalidad(enlace)) return { calidad: enlace, escala: 1, fija: true };
	if (esCalidad(guardada)) return { calidad: guardada, escala: 1, fija: true };
	const e: Equipo = typeof equipo === 'boolean' ? { tactil: equipo } : equipo;
	const porEquipo = calidadPorEquipo(e);
	const a = leerAprendido(aprendido);
	if (!a) return { calidad: porEquipo, escala: 1, fija: false };
	const calidad = menor(porEquipo, a.calidad);
	return { calidad, escala: calidad === a.calidad ? a.escala : 1, fija: false };
}

export const ESCALA_MINIMA = 0.5;

/**
 * Cuántos píxeles dibujar por píxel CSS: el tope del perfil, el de la pantalla y el de megapíxeles,
 * por la escala que haya puesto la calidad automática (que no baja de la mitad).
 */
export function resolucion(dpr: number, ancho: number, alto: number, perfil: Perfil, escala = 1): number {
	const base = Math.min(dpr > 0 ? dpr : 1, perfil.pixeles);
	const area = Math.max(1, ancho * alto);
	const porArea = Math.sqrt((perfil.megapixeles * 1e6) / area);
	return Math.min(base, porArea) * Math.max(ESCALA_MINIMA, Math.min(1, escala));
}

/** Cuadros por segundo por debajo de los cuales se baja un escalón. */
export const FPS_MINIMOS = 40;
/** Segundos que se dejan pasar al empezar (carga de texturas y modelos) antes de medir. */
export const CALENTAR = 4;
/** Segundos que se miden antes de decidir. */
export const VENTANA = 2.5;
/** Escalones de resolución en bajo cuando ni así alcanza. */
export const ESCALAS = [1, 0.8, 0.65, ESCALA_MINIMA] as const;

/** El siguiente escalón hacia abajo, o null si ya está en lo más bajo. */
export function escalonAbajo(c: Calidad, escala: number): Aprendido | null {
	if (c === 'alto') return { calidad: 'medio', escala: 1 };
	if (c === 'medio') return { calidad: 'bajo', escala: 1 };
	const siguiente = ESCALAS.find((s) => s < escala - 1e-6);
	return siguiente === undefined ? null : { calidad: 'bajo', escala: siguiente };
}

/**
 * Mide los cuadros mientras se juega y dice cuándo bajar. Sin DOM: se le pasa el tiempo de cada
 * cuadro. Los cuadros muy largos (pestaña escondida, un tirón de carga) no cuentan.
 */
export class AjusteAutomatico {
	private calentando = CALENTAR;
	private tiempo = 0;
	private cuadros = 0;

	constructor(
		private calidad: Calidad,
		private escala = 1
	) {}

	/** Volver a esperar antes de medir (p. ej. tras cambiar de calidad o volver de la pausa). */
	reiniciar(espera = 1.5): void {
		this.calentando = Math.max(this.calentando, espera);
		this.tiempo = 0;
		this.cuadros = 0;
	}

	/** Un cuadro de `dt` segundos. Devuelve el escalón al que hay que bajar, o null. */
	cuadro(dt: number): Aprendido | null {
		if (!(dt > 0) || dt > 0.25) return null;
		if (this.calentando > 0) {
			this.calentando -= dt;
			return null;
		}
		this.tiempo += dt;
		this.cuadros++;
		if (this.tiempo < VENTANA) return null;
		const fps = this.cuadros / this.tiempo;
		this.tiempo = 0;
		this.cuadros = 0;
		if (fps >= FPS_MINIMOS) return null;
		const abajo = escalonAbajo(this.calidad, this.escala);
		if (!abajo) return null;
		this.calidad = abajo.calidad;
		this.escala = abajo.escala;
		// Al cambiar se recargan cosas: se espera un poco antes de volver a juzgar.
		this.calentando = 2;
		return abajo;
	}
}
