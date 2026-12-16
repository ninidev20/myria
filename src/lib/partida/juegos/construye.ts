import { construye } from '@myria/nucleo';
import type { ModuloJuego } from '../juegos';
import Pantalla from './Construye.svelte';

export const modulo: ModuloJuego = { reglas: construye, Pantalla };
