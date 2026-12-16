// Mapa de montaje de Isla Umbral (kit 3D v1 de Arais, `mapa/isla-umbral.json`), copiado como datos.
// Ejes del kit: +Y arriba, +X este, −Z norte, 1 unidad = 1 m. Filas = z (de zMin a zMax), columnas = x.
// `alturas` es la cota del suelo de cada celda en metros (null = aire); los tercios son los peldaños.
// En `colocaciones`, x y z son el pivote de la pieza; `y` es la cota de paso (losas y peldaños),
// la del remate (bordes) o la de apoyo (arco, árbol, rocas y plantas).
export const X_MIN = -14;
export const Z_MIN = -12;
export const BASE_ACANTILADO = -5;
export const ALTURAS: readonly (readonly (number | null)[])[] = [
	[null, null, null, null, null, null, null, null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null, null, null, null, null],
	[null, null, null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null, null, null, null],
	[null, null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null, null, null],
	[null, null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null, null],
	[null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null],
	[null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, null],
	[null, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
	[null, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 5/3, 5/3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
	[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 4/3, 4/3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
	[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
	[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
	[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
	[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, null, null, null, null, null],
	[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, null, null, null, null, null],
	[null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2/3, 2/3, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null],
	[null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1/3, 1/3, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null],
	[null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null],
	[null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null],
	[null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null],
	[null, null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null],
	[null, null, null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null, null],
	[null, null, null, null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null, null, null, null, null],
];
export const INICIO = { x: 0, y: 0, z: 10.65, mirada: [0.087156, -0.996195] as const };
export const AGUA = { x0: 9, x1: 11.8, z: 1.025, arriba: 1.05, abajo: -4.8, poza: { x0: 9, x1: 11.8, z0: -1, z1: 1, y: 1.045 } };
export const EXPLANADA = { x0: 3, x1: 9, z0: -2, z1: 2, y: 1 };

export type Colocacion = {
	id: string;
	pieza: string;
	x: number;
	y: number;
	z: number;
	giro: number;
	sprite?: string;
	escalaY?: number;
};

export const COLOCACIONES: readonly Colocacion[] = [
	{ id: 'losa-entrada-10', pieza: 'losa-2x2', x: 0, y: 0, z: 10, giro: 0 },
	{ id: 'losa-baja-8', pieza: 'losa-2x2', x: 0, y: 0, z: 8, giro: 0 },
	{ id: 'losa-baja-6', pieza: 'losa-2x2', x: 0, y: 0, z: 6, giro: 0 },
	{ id: 'losa-media-1', pieza: 'losa-2x2', x: 0, y: 1, z: 1, giro: 0 },
	{ id: 'losa-media--1', pieza: 'losa-2x2', x: 0, y: 1, z: -1, giro: 0 },
	{ id: 'losa-alta--6', pieza: 'losa-2x2', x: 0, y: 2, z: -6, giro: 0 },
	{ id: 'losa-alta--8', pieza: 'losa-2x2', x: 0, y: 2, z: -8, giro: 0 },
	{ id: 'junta-2', pieza: 'losa-1x2', x: 0, y: 1, z: 2.5, giro: 90 },
	{ id: 'junta--5', pieza: 'losa-1x2', x: 0, y: 2, z: -4.5, giro: 90 },
	{ id: 'peldaño-4', pieza: 'escalon', x: 0, y: 1/3, z: 4.5, giro: 0, escalaY: 1.010101 },
	{ id: 'peldaño-3', pieza: 'escalon', x: 0, y: 2/3, z: 3.5, giro: 0, escalaY: 1.010101 },
	{ id: 'peldaño--3', pieza: 'escalon', x: 0, y: 4/3, z: -2.5, giro: 0, escalaY: 1.010101 },
	{ id: 'peldaño--4', pieza: 'escalon', x: 0, y: 5/3, z: -3.5, giro: 0, escalaY: 1.010101 },
	{ id: 'arco-principal', pieza: 'arco', x: 0, y: 2, z: -9.0, giro: 0 },
	{ id: 'arbol-guia', pieza: 'arbol', x: -7.5, y: 2, z: -7.5, giro: 0 },
	{ id: 'roca-01', pieza: 'roca-g', x: -6.5, y: 2, z: -7.2, giro: 0 },
	{ id: 'roca-02', pieza: 'roca-m', x: -3.1, y: 0, z: 7.5, giro: 0 },
	{ id: 'roca-03', pieza: 'roca-p', x: 2.5, y: 1, z: 2.45, giro: 0 },
	{ id: 'roca-04', pieza: 'roca-g', x: -9.7, y: 1, z: 1.5, giro: 0 },
	{ id: 'roca-05', pieza: 'roca-p', x: 2.1, y: 2, z: -8.4, giro: 0 },
	{ id: 'roca-06', pieza: 'roca-m', x: 11.5, y: 1, z: -2.5, giro: 0 },
	{ id: 'planta-01', pieza: 'planta', x: -3.6, y: 0, z: 8.45, giro: 0, sprite: 'roseta-jade' },
	{ id: 'planta-02', pieza: 'planta', x: 3.25, y: 0, z: 7.1, giro: 0, sprite: 'mata-lanzas' },
	{ id: 'planta-03', pieza: 'planta', x: -5.0, y: 1, z: 1.8, giro: 0, sprite: 'helecho-terraza' },
	{ id: 'planta-04', pieza: 'planta', x: 2.65, y: 1, z: 2.4, giro: 0, sprite: 'roseta-jade' },
	{ id: 'planta-05', pieza: 'planta', x: -7.8, y: 2, z: -5.9, giro: 0, sprite: 'flores-marfil' },
	{ id: 'planta-06', pieza: 'planta', x: -9.5, y: 2, z: -7.45, giro: 0, sprite: 'mata-lanzas' },
	{ id: 'planta-07', pieza: 'planta', x: -6.0, y: 2, z: -8.4, giro: 0, sprite: 'helecho-terraza' },
	{ id: 'planta-08', pieza: 'planta', x: 2.6, y: 2, z: -8.4, giro: 0, sprite: 'flores-marfil' },
	{ id: 'planta-09', pieza: 'planta', x: 10.9, y: 1, z: -2.35, giro: 0, sprite: 'roseta-jade' },
	{ id: 'planta-10', pieza: 'planta', x: 10.9, y: 1, z: 0.1, giro: 0, sprite: 'mata-lanzas' },
	{ id: 'planta-11', pieza: 'planta', x: 7.8, y: 2, z: -4.1, giro: 0, sprite: 'flores-marfil' },
	{ id: 'planta-12', pieza: 'planta', x: 2.95, y: 0, z: 4.6, giro: 0, sprite: 'helecho-terraza' },
	{ id: 'planta-13', pieza: 'planta', x: -4.4, y: 0, z: 5.3, giro: 0, sprite: 'roseta-jade' },
	{ id: 'planta-14', pieza: 'planta', x: -1.9, y: 2, z: -5.4, giro: 0, sprite: 'flores-marfil' },
	{ id: 'borde-01', pieza: 'borde-recto', x: -5, y: 1, z: 2.5, giro: 0 },
	{ id: 'borde-02', pieza: 'borde-recto', x: 3, y: 1, z: 2.5, giro: 0 },
	{ id: 'borde-03', pieza: 'borde-recto', x: 5, y: 1, z: 2.5, giro: 0 },
	{ id: 'borde-04', pieza: 'borde-exterior', x: 8.3, y: 1, z: 2.25, giro: 0 },
	{ id: 'borde-05', pieza: 'borde-interior', x: 9.4, y: 0, z: 5.1, giro: 180 },
	{ id: 'borde-06', pieza: 'borde-curvo', x: 7.4, y: 0, z: 8.2, giro: 0 },
	{ id: 'borde-07', pieza: 'borde-recto', x: -4, y: 2, z: -5.0, giro: 0 },
	{ id: 'borde-08', pieza: 'borde-recto', x: 4, y: 2, z: -5.0, giro: 0 },
	{ id: 'borde-09', pieza: 'borde-recto', x: 6, y: 2, z: -5.0, giro: 0 },
	{ id: 'borde-10', pieza: 'borde-curvo', x: -11.8, y: 2, z: -8.4, giro: 90 },
	{ id: 'borde-11', pieza: 'borde-exterior', x: -10, y: 1, z: 2.2, giro: 180 },
	{ id: 'borde-12', pieza: 'borde-interior', x: -10, y: 0, z: 6.3, giro: 0 },
];
