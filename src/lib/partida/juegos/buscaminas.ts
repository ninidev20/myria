import { buscaminas, tutorialBuscaminas } from '@myria/nucleo';
import type { ModuloJuego } from '../juegos';
import Pantalla from './Buscaminas.svelte';

export const modulo: ModuloJuego = { reglas: buscaminas, reglasTutorial: tutorialBuscaminas, Pantalla };
