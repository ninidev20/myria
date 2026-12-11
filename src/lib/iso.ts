// Proyección isométrica 2:1 y figuras sencillas para la escena de la portada.
// Todo es original: bloques de formas variadas, no un estilo copiado de otro juego.

export type Material = { top: string; left: string; right: string };
export type Face = { points: string; fill: string };
export type Shape = { depth: number; faces: Face[] };

const S = 22; // tamaño de una celda en píxeles

function p(x: number, y: number, z: number): string {
	const sx = (x - y) * S;
	const sy = ((x + y) * S) / 2 - z * S;
	return `${sx.toFixed(1)},${sy.toFixed(1)}`;
}

function poly(...pts: [number, number, number][]): string {
	return pts.map(([x, y, z]) => p(x, y, z)).join(' ');
}

/** Bloque de 1×1 con altura `h` (puede ser más bajo que un cubo). */
export function block(x: number, y: number, z: number, m: Material, h = 1): Shape {
	const t = z + h;
	return {
		depth: x + y + z,
		faces: [
			{ points: poly([x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, t], [x, y + 1, t]), fill: m.left },
			{ points: poly([x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, t], [x + 1, y, t]), fill: m.right },
			{ points: poly([x, y, t], [x + 1, y, t], [x + 1, y + 1, t], [x, y + 1, t]), fill: m.top }
		]
	};
}

/** Rampa que sube a lo largo de x. */
export function ramp(x: number, y: number, z: number, m: Material): Shape {
	return {
		depth: x + y + z + 0.1,
		faces: [
			{ points: poly([x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1]), fill: m.left },
			{ points: poly([x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]), fill: m.right },
			{ points: poly([x, y, z], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z]), fill: m.top }
		]
	};
}

/** Centro en pantalla de un punto del mundo, para colocar esferas y cilindros. */
export function at(x: number, y: number, z: number): { cx: number; cy: number; r: number } {
	const [cx, cy] = p(x, y, z).split(',').map(Number);
	return { cx, cy, r: S };
}

export function sortShapes(shapes: Shape[]): Shape[] {
	return [...shapes].sort((a, b) => a.depth - b.depth);
}
