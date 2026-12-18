import { faro } from '@myria/nucleo';
import type { ModuloJuego } from '../juegos';
import Pantalla from './Faro.svelte';
import { faroSolo } from './faro-solo';

export const modulo: ModuloJuego = { reglas: faro, reglasSolo: faroSolo, Pantalla };
