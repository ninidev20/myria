// Cola de guardado de un mundo: una escritura a la vez, juntando los pedidos que llegan mientras
// tanto (la escritura lee el estado del momento, así que una basta). Si falla, avisa una vez y
// el pedido queda pendiente: se reintenta con el siguiente pedido o al pausar u ocultar la página.
export type ColaDeGuardado = {
	/** Pide guardar; termina cuando lo pedido quedó escrito o falló. */
	pedir(): Promise<void>;
	/** Vuelve a intentar si quedó algo pendiente (al pausar, al ocultar la página). */
	reintentar(): Promise<void>;
	readonly pendiente: boolean;
	readonly fallando: boolean;
};

export function colaDeGuardado(escribir: () => Promise<void>, avisar: (error: unknown) => void): ColaDeGuardado {
	let pendiente = false;
	let fallando = false;
	let corriendo: Promise<void> | null = null;

	async function vaciar() {
		while (pendiente) {
			pendiente = false;
			try {
				await escribir();
				fallando = false;
			} catch (error) {
				pendiente = true;
				if (!fallando) avisar(error);
				fallando = true;
				return;
			}
		}
	}

	const correr = () => (corriendo ??= vaciar().finally(() => (corriendo = null)));

	return {
		pedir() {
			pendiente = true;
			return correr();
		},
		reintentar() {
			return pendiente ? correr() : (corriendo ?? Promise.resolve());
		},
		get pendiente() {
			return pendiente;
		},
		get fallando() {
			return fallando;
		}
	};
}
