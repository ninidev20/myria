// La luz de la isla, en datos: la usan la escena 3D y los cubos de la barra (cubo.ts), para que un
// bloque se vea del mismo color en la mano que puesto.
export const LUZ = {
	sol: { color: '#FFE0A3', hacia: [0.59503, 0.32557, -0.73481], intensidad: 3 },
	cielo: { arriba: '#DBD0FF', abajo: '#A78BB2', intensidad: 1.9 },
	relleno: { color: '#FFE7C7', hacia: [-0.2408, 0.4816, 0.8427], intensidad: 0.55 },
	niebla: { color: '#B2A0CF', inicio: 23, fin: 77 },
	seleccion: '#F8F0DC'
} as const;
