// Entre redes: WebRTC (canal de datos directo entre navegadores) con la señalización de Myria
// para encontrarse (ADR 0012). Sin relé (TURN): en algunas redes estrictas no conecta, y se dice.
import { crearConexion, ErrorDeEntrada, type Conexion, type Puerta } from './conexion';

export const SENAL = 'https://senal.myria.ninidev20.dev';
const ICE: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];

/** La dirección de la señalización (se puede cambiar en este dispositivo para probar). */
export function urlSenal(): string {
	try {
		return localStorage.getItem('myria.senal') || SENAL;
	} catch {
		return SENAL;
	}
}

const aWs = (base: string, codigo: string, rol: string) => `${base.replace(/^http/, 'ws')}/c/${codigo}?rol=${rol}`;

/** ¿Responde la señalización? Para decir la verdad en el catálogo antes de invitar. */
export async function senalDisponible(base = urlSenal(), espera = 4000): Promise<boolean> {
	try {
		const r = await fetch(`${base}/salud`, { signal: AbortSignal.timeout(espera), cache: 'no-store' });
		return r.ok && (await r.text()) === 'ok';
	} catch {
		return false;
	}
}

function canalAConexion(canal: RTCDataChannel, pc: RTCPeerConnection): Conexion {
	const c = crearConexion(
		(t) => canal.readyState === 'open' && canal.send(t),
		() => {
			canal.close();
			pc.close();
		}
	);
	canal.onmessage = (e) => typeof e.data === 'string' && c.recibir(e.data);
	canal.onclose = () => c.cerrada();
	pc.onconnectionstatechange = () => {
		if (pc.connectionState === 'failed' || pc.connectionState === 'closed') c.cerrada();
	};
	return c;
}

/** Candidatos que llegan antes que la descripción remota: se guardan y se aplican después. */
function conCola(pc: RTCPeerConnection) {
	const cola: RTCIceCandidateInit[] = [];
	return {
		async descripcion(sdp: RTCSessionDescriptionInit) {
			await pc.setRemoteDescription(sdp);
			for (const c of cola.splice(0)) await pc.addIceCandidate(c).catch(() => {});
		},
		async candidato(c: RTCIceCandidateInit) {
			if (!pc.remoteDescription) cola.push(c);
			else await pc.addIceCandidate(c).catch(() => {});
		}
	};
}

function ws(url: string): Promise<WebSocket> {
	return new Promise((resolver, rechazar) => {
		let s: WebSocket;
		try {
			s = new WebSocket(url);
		} catch {
			return rechazar(new ErrorDeEntrada('sin-senal'));
		}
		const reloj = setTimeout(() => (s.close(), rechazar(new ErrorDeEntrada('sin-senal'))), 8000);
		s.onopen = () => (clearTimeout(reloj), resolver(s));
		s.onerror = () => (clearTimeout(reloj), rechazar(new ErrorDeEntrada('sin-senal')));
	});
}

export async function abrirRed(codigo: string, base = urlSenal()): Promise<Puerta> {
	const s = await ws(aWs(base, codigo, 'anfitrion'));
	const pares = new Map<string, RTCPeerConnection>();
	const colas = new Map<string, ReturnType<typeof conCola>>();
	let alConectar: (c: Conexion) => void = () => {};
	let cerrada = false;
	const latido = setInterval(() => s.readyState === 1 && s.send('ping'), 20000);
	const primero = await new Promise<string | null>((r) => {
		// Si el código ya está en uso, la señal lo dice enseguida.
		const t = setTimeout(() => r(null), 600);
		s.onmessage = (e) => {
			clearTimeout(t);
			r(String(e.data));
		};
	});
	if (primero && primero.includes('"ocupado"')) {
		s.close();
		throw new ErrorDeEntrada('ocupado');
	}
	const manejar = async (texto: string) => {
		let m: { t?: string; id?: string; de?: string; datos?: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit } };
		try {
			m = JSON.parse(texto);
		} catch {
			return;
		}
		if (m.t === 'llega' && m.id) {
			const id = m.id;
			const pc = new RTCPeerConnection({ iceServers: ICE });
			pares.set(id, pc);
			colas.set(id, conCola(pc));
			const canal = pc.createDataChannel('myria', { ordered: true });
			pc.onicecandidate = (e) => e.candidate && s.send(JSON.stringify({ t: 'senal', para: id, datos: { ice: e.candidate.toJSON() } }));
			canal.onopen = () => alConectar(canalAConexion(canal, pc));
			await pc.setLocalDescription(await pc.createOffer());
			s.send(JSON.stringify({ t: 'senal', para: id, datos: { sdp: pc.localDescription } }));
		} else if (m.t === 'senal' && m.de) {
			const cola = colas.get(m.de);
			if (!cola || !m.datos) return;
			if (m.datos.sdp) await cola.descripcion(m.datos.sdp).catch(() => {});
			if (m.datos.ice) await cola.candidato(m.datos.ice);
		} else if (m.t === 'se-fue' && m.id) {
			const pc = pares.get(m.id);
			// Si ya hay canal abierto, el invitado sigue; solo se olvida la negociación.
			if (pc && pc.connectionState !== 'connected') pc.close();
			pares.delete(m.id);
			colas.delete(m.id);
		}
	};
	s.onmessage = (e) => void manejar(String(e.data));
	if (primero) void manejar(primero);
	s.onclose = () => clearInterval(latido);
	return {
		alConectar: (fn) => void (alConectar = fn),
		cerrar() {
			if (cerrada) return;
			cerrada = true;
			clearInterval(latido);
			s.close();
			for (const pc of pares.values()) pc.close();
		}
	};
}

export async function unirseRed(codigo: string, base = urlSenal(), espera = 20000): Promise<Conexion> {
	const s = await ws(aWs(base, codigo, 'invitado'));
	return new Promise((resolver, rechazar) => {
		let pc: RTCPeerConnection | null = null;
		const pendientes: RTCIceCandidateInit[] = [];
		const fallar = (motivo: ErrorDeEntrada['motivo']) => {
			clearTimeout(reloj);
			s.close();
			pc?.close();
			rechazar(new ErrorDeEntrada(motivo));
		};
		// Sin canal a tiempo: las dos redes no se pudieron ver directo (falta un relé).
		const reloj = setTimeout(() => fallar('red'), espera);
		s.onclose = () => !pc && fallar('caducado');
		s.onmessage = async (e) => {
			let m: { t?: string; datos?: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit } };
			try {
				m = JSON.parse(String(e.data));
			} catch {
				return;
			}
			if (m.t === 'sin-anfitrion' || m.t === 'cerrada') return fallar('caducado');
			if (m.t === 'llena') return fallar('llena');
			if (m.t !== 'senal' || !m.datos) return;
			if (m.datos.sdp) {
				pc = new RTCPeerConnection({ iceServers: ICE });
				const actual = pc;
				actual.onicecandidate = (ev) => ev.candidate && s.send(JSON.stringify({ t: 'senal', datos: { ice: ev.candidate.toJSON() } }));
				actual.ondatachannel = (ev) => {
					const canal = ev.channel;
					canal.onopen = () => {
						clearTimeout(reloj);
						s.onclose = null;
						s.close();
						resolver(canalAConexion(canal, actual));
					};
				};
				await actual.setRemoteDescription(m.datos.sdp);
				for (const c of pendientes.splice(0)) await actual.addIceCandidate(c).catch(() => {});
				await actual.setLocalDescription(await actual.createAnswer());
				s.send(JSON.stringify({ t: 'senal', datos: { sdp: actual.localDescription } }));
			} else if (m.datos.ice) {
				if (pc?.remoteDescription) await pc.addIceCandidate(m.datos.ice).catch(() => {});
				else pendientes.push(m.datos.ice);
			}
		};
	});
}
