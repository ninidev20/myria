import { faro } from '@myria/nucleo';
import type { ModuloJuego } from '../juegos';
import Pantalla from './Faro.svelte';

export const modulo: ModuloJuego = { reglas: faro, Pantalla };
