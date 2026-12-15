// Caja alineada a los ejes: [mínimo, máximo] en coordenadas del mundo (1 = un bloque).
export type Vec3 = { x: number; y: number; z: number };
export type Caja = { min: Vec3; max: Vec3 };

export const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Caja => ({
	min: { x: x0, y: y0, z: z0 },
	max: { x: x1, y: y1, z: z1 }
});

export const seTocan = (a: Caja, b: Caja, holgura = 0) =>
	a.min.x < b.max.x - holgura &&
	a.max.x > b.min.x + holgura &&
	a.min.y < b.max.y - holgura &&
	a.max.y > b.min.y + holgura &&
	a.min.z < b.max.z - holgura &&
	a.max.z > b.min.z + holgura;

export const cajaDeCelda = (x: number, y: number, z: number): Caja => caja(x, y, z, x + 1, y + 1, z + 1);
