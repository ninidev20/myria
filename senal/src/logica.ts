// Reglas del encuentro, sin Cloudflare para poder probarlas: quién entra, a quién se reenvía
// cada mensaje y qué pasa cuando alguien se va. No guarda ni mira la partida: solo pasa las
// ofertas y candidatos de WebRTC entre el anfitrión y cada invitado (ADR 0012).

export type Rol = { rol: 'anfitrion' } | { rol: 'invitado'; id: string };

/** Hacia quién va un texto: el anfitrión o un invitado por su id. */
export type Envio = { para: 'anfitrion' | { invitado: string }; texto: string };

export const MAX_INVITADOS = 8;
export const MAX_MENSAJE = 16 * 1024;

const json = (x: unknown) => JSON.stringify(x);

export type Entrada =
	| { ok: true; envios: Envio[]; rol: Rol }
	| { ok: false; motivo: 'ocupado' | 'sin-anfitrion' | 'llena' };

/** Alguien abre el socket. El primero con rol anfitrión manda; los invitados necesitan uno. */
export function entrar(pedido: 'anfitrion' | 'invitado', hayAnfitrion: boolean, invitados: number, nuevoId: string): Entrada {
	if (pedido === 'anfitrion') {
		if (hayAnfitrion) return { ok: false, motivo: 'ocupado' };
		return { ok: true, rol: { rol: 'anfitrion' }, envios: [] };
	}
	if (!hayAnfitrion) return { ok: false, motivo: 'sin-anfitrion' };
	if (invitados >= MAX_INVITADOS) return { ok: false, motivo: 'llena' };
	return {
		ok: true,
		rol: { rol: 'invitado', id: nuevoId },
		envios: [
			{ para: { invitado: nuevoId }, texto: json({ t: 'hola', id: nuevoId }) },
			{ para: 'anfitrion', texto: json({ t: 'llega', id: nuevoId }) }
		]
	};
}

/** Reenvía solo mensajes de señal bien formados y de tamaño razonable. */
export function reenviar(de: Rol, texto: string, existe: (id: string) => boolean): Envio[] {
	if (texto.length > MAX_MENSAJE) return [];
	let m: unknown;
	try {
		m = JSON.parse(texto);
	} catch {
		return [];
	}
	if (!m || typeof m !== 'object') return [];
	const { t, para, datos } = m as { t?: unknown; para?: unknown; datos?: unknown };
	if (t !== 'senal' || datos === undefined) return [];
	if (de.rol === 'invitado') return [{ para: 'anfitrion', texto: json({ t: 'senal', de: de.id, datos }) }];
	if (typeof para !== 'string' || !existe(para)) return [];
	return [{ para: { invitado: para }, texto: json({ t: 'senal', datos }) }];
}

/** Se va alguien. Si es el anfitrión, el link deja de servir: se avisa y se cierra todo. */
export function salir(quien: Rol, invitados: string[]): { envios: Envio[]; cerrarTodo: boolean } {
	if (quien.rol === 'invitado') return { envios: [{ para: 'anfitrion', texto: json({ t: 'se-fue', id: quien.id }) }], cerrarTodo: false };
	return { envios: invitados.map((id) => ({ para: { invitado: id }, texto: json({ t: 'cerrada' }) })), cerrarTodo: true };
}

export const codigoValido = (c: string) => /^[a-z0-9]{8,32}$/.test(c);

export const ORIGENES = ['https://myria.ninidev20.dev', 'https://ninidev20.dev', 'http://localhost:5173', 'http://localhost:4173'];
