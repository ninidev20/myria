// Los números de la aventura en un solo lugar: se ajustan jugando, sin tocar las reglas.
// Todos son una primera propuesta para la Parada 1 (docs/specs/mundo-principal.md, sección 5).

export const ECONOMIA = {
	/** Monedas por cada cristal. */
	precioRecurso: 5,
	/** Un viaje trae ocho cristales (40 monedas): el solar se paga con dos viajes. */
	precioSolar: 60,
	/** Milisegundos hasta que un cristal recogido vuelve a salir. */
	reaparicion: 60_000,
	/** Metros: a esta distancia se recoge, se habla, se compra y se repara. */
	alcance: 3
} as const;

/** Lado del solar en bloques, y cuánto se puede construir hacia arriba. */
export const SOLAR = { lado: 12, alto: 12 } as const;

export const PELEA = {
	/** Vida de cada jugador. Se llena al volver al pueblo o cuando el guardián se duerme. */
	vidaJugador: 5,
	/** Vida del guardián con un jugador, y cuánta más por cada otro que esté en el claro. */
	vidaGuardian: 60,
	vidaPorJugador: 34,
	/** Lo que quita un tajo con la guardia alta y cuando se está reponiendo. */
	tajo: 1,
	tajoAbierto: 2,
	/** Segundos entre un tajo y el siguiente. */
	ritmo: 0.5,
	/** Cuánto más largos son los avisos que en el Castillo: aquí también juega quien recién empieza. */
	aviso: 1.25,
	/** Por debajo de esta fracción de vida suma la Campana partida a sus ataques. */
	furia: 0.5,
	/** Segundos sin nadie en el claro hasta que se vuelve a dormir. */
	calma: 3,
	/** Dormido recupera uno de vida cada tantos segundos, no de golpe: volver a intentarlo sirve. */
	repone: 4,
	/** Segundos en el piso antes de aparecer en el pueblo. */
	caido: 1.6
} as const;
