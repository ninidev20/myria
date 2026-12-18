import { castillo } from '@myria/nucleo';
import type { ModuloJuego } from '../juegos';
import Pantalla from './Castillo.svelte';

export const modulo: ModuloJuego = { reglas: castillo, Pantalla };
