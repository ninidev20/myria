// El pueblo de la aventura para la muestra: con el solar comprado y el puente ya reparado, para ver
// todo sin tener que ganarle antes al guardián. Vive en memoria; no se guarda nada.
import { aplicarIntencion, guardianVencido, MAPA_AVENTURA as MAPA } from '@myria/nucleo';
import { conAventura, crearAventura } from '../src/lib/mundos/mundo';
import { almacenIndexedDB } from './almacen';

export function pueblo() {
	const yo = 'visita';
	const hora = Date.now();
	const mundo = crearAventura('El pueblo', { id: yo, apodo: 'Visita' }, { ahora: hora, id: 'pueblo' });
	const inicio = mundo.aventura!.estado;
	const conSolar = { ...inicio, solares: { [MAPA.solares[0].id]: yo } };
	const r = aplicarIntencion(guardianVencido(conSolar, [yo], hora), MAPA, yo, 1, { t: 'reparar' }, MAPA.puente, hora);
	return { almacen: almacenIndexedDB() as never, mundo: conAventura(mundo, { estado: r.ok ? r.estado : conSolar, personaje: yo }) };
}
