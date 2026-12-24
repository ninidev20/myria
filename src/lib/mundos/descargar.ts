// Descargar un mundo como archivo .myria (Mis mundos y la pausa de la aventura).
import { aArchivo, nombreDeArchivo, type MundoGuardado } from './mundo';

/** Baja el archivo y devuelve su nombre. */
export function descargarMundo(mundo: MundoGuardado, bloques?: Uint8Array): string {
	const archivo = new Blob([aArchivo(mundo, bloques)], { type: 'application/json' });
	const enlace = document.createElement('a');
	enlace.href = URL.createObjectURL(archivo);
	enlace.download = nombreDeArchivo(mundo.nombre);
	enlace.click();
	setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
	return enlace.download;
}
