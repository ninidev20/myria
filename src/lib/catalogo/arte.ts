// Arte conceptual de los mundos de EJEMPLO (de Arais y Ricardo). Son ilustraciones de cómo podría
// verse un mundo, no capturas de Myria: se muestran siempre junto a la etiqueta «Ejemplo» o como
// «Conceptos de mundos». Un mundo sin arte usa la escena de bloques dibujada en código.

export type Arte = { src: string; ancho: number; alto: number };

const ARTE: Record<string, Arte> = {
	'islas-del-alba': { src: '/arte/mundos/islas-del-alba.webp', ancho: 1440, alto: 810 },
	'circuito-celeste': { src: '/arte/mundos/circuito-celeste.webp', ancho: 960, alto: 540 },
	'ruinas-de-cobalto': { src: '/arte/mundos/ruinas-de-cobalto.webp', ancho: 960, alto: 540 },
	'puerto-boreal': { src: '/arte/mundos/puerto-boreal.webp', ancho: 960, alto: 540 },
	'taller-abierto': { src: '/arte/mundos/taller-abierto.webp', ancho: 960, alto: 540 },
	'vuelta-al-faro': { src: '/arte/mundos/vuelta-al-faro.webp', ancho: 960, alto: 540 }
};

export function arteDe(id: string): Arte | undefined {
	return ARTE[id];
}
