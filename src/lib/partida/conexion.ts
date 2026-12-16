// Conexiones de una partida por enlace. El anfitrión abre una «puerta» y recibe una conexión por
// invitado; el invitado recibe una sola. Hay tres formas, con la misma interfaz:
// - en memoria (pruebas),
// - en este mismo equipo (BroadcastChannel: dos pestañas o ventanas, sin red),
// - entre redes (WebRTC con la señalización de Myria, en red.ts).

export type Conexion = {
	enviar(texto: string): void;
	alMensaje(fn: (texto: string) => void): void;
	alCerrar(fn: () => void): void;
	cerrar(): void;
};

export type Puerta = {
	alConectar(fn: (c: Conexion) => void): void;
	cerrar(): void;
};

/** Por qué no se pudo entrar: cada uno tiene su mensaje y su salida en la pantalla. */
export type FalloDeEntrada = 'caducado' | 'llena' | 'sin-senal' | 'red' | 'ocupado';

export class ErrorDeEntrada extends Error {
	constructor(readonly motivo: FalloDeEntrada) {
		super(motivo);
	}
}

/** Una conexión simple a partir de funciones; avisa del cierre una sola vez. */
export function crearConexion(enviar: (t: string) => void, cerrarOtro: () => void): Conexion & {
	recibir(t: string): void;
	cerrada(): void;
} {
	const oyentes: ((t: string) => void)[] = [];
	const cierres: (() => void)[] = [];
	let abierta = true;
	const cerrada = () => {
		if (!abierta) return;
		abierta = false;
		for (const f of cierres) f();
	};
	return {
		enviar: (t) => abierta && enviar(t),
		alMensaje: (fn) => void oyentes.push(fn),
		alCerrar: (fn) => void cierres.push(fn),
		cerrar() {
			if (!abierta) return;
			cerrarOtro();
			cerrada();
		},
		recibir: (t) => {
			if (abierta) for (const f of oyentes) f(t);
		},
		cerrada
	};
}

/** Dos extremos unidos en memoria (pruebas). Entrega en la siguiente vuelta, como la red. */
export function parEnMemoria(): [Conexion, Conexion] {
	let b!: ReturnType<typeof crearConexion>;
	const a = crearConexion(
		(t) => queueMicrotask(() => b.recibir(t)),
		() => queueMicrotask(() => b.cerrada())
	);
	b = crearConexion(
		(t) => queueMicrotask(() => a.recibir(t)),
		() => queueMicrotask(() => a.cerrada())
	);
	return [a, b];
}

/** Puerta en memoria: cada `entrar()` devuelve el lado del invitado (pruebas). */
export function puertaEnMemoria(): Puerta & { entrar(): Conexion } {
	let alConectar: (c: Conexion) => void = () => {};
	const abiertas: Conexion[] = [];
	return {
		alConectar: (fn) => void (alConectar = fn),
		cerrar: () => abiertas.splice(0).forEach((c) => c.cerrar()),
		entrar() {
			const [anf, inv] = parEnMemoria();
			abiertas.push(anf);
			alConectar(anf);
			return inv;
		}
	};
}

// --- En este mismo equipo: BroadcastChannel entre pestañas del mismo sitio. ---

type Sobre = { de: string; para: string; tipo: 'tocar' | 'abrir' | 'texto' | 'cerrar' | 'sin-anfitrion'; texto?: string };

const canalDe = (codigo: string) => new BroadcastChannel(`myria-partida-${codigo}`);
const idAzar = () => Math.random().toString(36).slice(2, 10);

export function abrirLocal(codigo: string): Puerta {
	const canal = canalDe(codigo);
	const conexiones = new Map<string, ReturnType<typeof crearConexion>>();
	let alConectar: (c: Conexion) => void = () => {};
	const enviar = (s: Omit<Sobre, 'de'>) => canal.postMessage({ ...s, de: 'anfitrion' });
	canal.onmessage = (e: MessageEvent<Sobre>) => {
		const s = e.data;
		if (!s || s.para !== 'anfitrion') return;
		if (s.tipo === 'tocar') {
			if (conexiones.has(s.de)) return;
			const c = crearConexion(
				(texto) => enviar({ para: s.de, tipo: 'texto', texto }),
				() => enviar({ para: s.de, tipo: 'cerrar' })
			);
			conexiones.set(s.de, c);
			c.alCerrar(() => conexiones.delete(s.de));
			enviar({ para: s.de, tipo: 'abrir' });
			alConectar(c);
		} else if (s.tipo === 'texto' && typeof s.texto === 'string') conexiones.get(s.de)?.recibir(s.texto);
		else if (s.tipo === 'cerrar') conexiones.get(s.de)?.cerrada();
	};
	return {
		alConectar: (fn) => void (alConectar = fn),
		cerrar() {
			for (const c of [...conexiones.values()]) c.cerrar();
			canal.close();
		}
	};
}

export function unirseLocal(codigo: string, espera = 3000): Promise<Conexion> {
	const canal = canalDe(codigo);
	const yo = idAzar();
	return new Promise((resolver, rechazar) => {
		const enviar = (s: Omit<Sobre, 'de'>) => canal.postMessage({ ...s, de: yo });
		const c = crearConexion(
			(texto) => enviar({ para: 'anfitrion', tipo: 'texto', texto }),
			() => {
				enviar({ para: 'anfitrion', tipo: 'cerrar' });
				canal.close();
			}
		);
		const reloj = setTimeout(() => {
			canal.close();
			rechazar(new ErrorDeEntrada('caducado'));
		}, espera);
		canal.onmessage = (e: MessageEvent<Sobre>) => {
			const s = e.data;
			if (!s || s.para !== yo) return;
			if (s.tipo === 'abrir') {
				clearTimeout(reloj);
				resolver(c);
			} else if (s.tipo === 'texto' && typeof s.texto === 'string') c.recibir(s.texto);
			else if (s.tipo === 'cerrar') {
				c.cerrada();
				canal.close();
			}
		};
		enviar({ para: 'anfitrion', tipo: 'tocar' });
	});
}
