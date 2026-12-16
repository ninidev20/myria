// Señalización de Myria (ADR 0012): un Worker pequeño con un Durable Object por link de
// invitación. Solo ayuda a dos navegadores a encontrarse; la partida va directo entre ellos.
import { DurableObject } from 'cloudflare:workers';
import { codigoValido, entrar, ORIGENES, reenviar, salir, type Envio, type Rol } from './logica';

type Env = { ENCUENTROS: DurableObjectNamespace<Encuentro> };

const cors = (origen: string | null) => ({
	'access-control-allow-origin': origen && ORIGENES.includes(origen) ? origen : ORIGENES[0],
	'cache-control': 'no-store'
});

export default {
	async fetch(pedido: Request, env: Env): Promise<Response> {
		const url = new URL(pedido.url);
		const origen = pedido.headers.get('origin');
		if (url.pathname === '/salud') return new Response('ok', { headers: cors(origen) });
		const partes = url.pathname.match(/^\/c\/([a-z0-9]+)$/);
		if (!partes || !codigoValido(partes[1])) return new Response('No encontrado', { status: 404 });
		if (pedido.headers.get('upgrade') !== 'websocket') return new Response('Se espera WebSocket', { status: 426 });
		// Solo la web de Myria usa este encuentro.
		if (!origen || !ORIGENES.includes(origen)) return new Response('Origen no permitido', { status: 403 });
		return env.ENCUENTROS.getByName(partes[1]).fetch(pedido);
	}
};

export class Encuentro extends DurableObject<Env> {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		// Mantener viva la conexión sin despertar al objeto.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	private rolDe(ws: WebSocket): Rol | null {
		return (ws.deserializeAttachment() as Rol | null) ?? null;
	}

	private invitados(): Map<string, WebSocket> {
		const m = new Map<string, WebSocket>();
		for (const ws of this.ctx.getWebSockets('invitado')) {
			const r = this.rolDe(ws);
			if (r?.rol === 'invitado') m.set(r.id, ws);
		}
		return m;
	}

	private enviar(envios: Envio[]) {
		const anfitrion = this.ctx.getWebSockets('anfitrion')[0];
		const invitados = this.invitados();
		for (const e of envios) {
			const ws = e.para === 'anfitrion' ? anfitrion : invitados.get(e.para.invitado);
			try {
				ws?.send(e.texto);
			} catch {
				// Se cerró justo ahora: lo atiende webSocketClose.
			}
		}
	}

	async fetch(pedido: Request): Promise<Response> {
		const pide = new URL(pedido.url).searchParams.get('rol') === 'anfitrion' ? 'anfitrion' : 'invitado';
		const par = new WebSocketPair();
		const [cliente, servidor] = Object.values(par);
		const hay = this.ctx.getWebSockets('anfitrion').length > 0;
		const r = entrar(pide, hay, this.invitados().size, crypto.randomUUID().slice(0, 8));
		if (!r.ok) {
			servidor.accept();
			servidor.send(JSON.stringify({ t: r.motivo }));
			servidor.close(4000, r.motivo);
			return new Response(null, { status: 101, webSocket: cliente });
		}
		this.ctx.acceptWebSocket(servidor, [r.rol.rol]);
		servidor.serializeAttachment(r.rol);
		this.enviar(r.envios);
		return new Response(null, { status: 101, webSocket: cliente });
	}

	async webSocketMessage(ws: WebSocket, mensaje: string | ArrayBuffer) {
		const rol = this.rolDe(ws);
		if (!rol || typeof mensaje !== 'string') return;
		const invitados = this.invitados();
		this.enviar(reenviar(rol, mensaje, (id) => invitados.has(id)));
	}

	async webSocketClose(ws: WebSocket) {
		const rol = this.rolDe(ws);
		if (!rol) return;
		const invitados = this.invitados();
		if (rol.rol === 'invitado') invitados.delete(rol.id);
		const s = salir(rol, [...invitados.keys()]);
		this.enviar(s.envios);
		if (s.cerrarTodo) for (const w of invitados.values()) w.close(4001, 'cerrada');
	}

	async webSocketError(ws: WebSocket) {
		await this.webSocketClose(ws);
	}
}
