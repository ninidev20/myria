// El sonido del Castillo: todo sintetizado con WebAudio (no baja nada, así carga al instante).
// `sonidoDe` es puro (qué suena para cada suceso) y se prueba sin navegador; `crearSonido` lo toca.
// El audio solo arranca después de un toque o una tecla (regla de los navegadores).
import type { Suceso } from '@myria/nucleo';

/** Un golpe de sonido: tono (o ruido), cuánto dura, cuánto pesa y hacia dónde se va el tono. */
export type Nota = {
	tipo: 'seno' | 'cuadrada' | 'sierra' | 'triangulo' | 'ruido';
	hz: number;
	/** Tono al final (para que caiga o suba); igual a `hz` si no cambia. */
	hasta?: number;
	dura: number;
	volumen: number;
	/** Segundos de espera antes de sonar (para acordes y redobles). */
	tras?: number;
	/** Filtro pasabajos para el ruido (golpes sordos). */
	corte?: number;
};

const C = (hz: number) => hz;

/** Qué suena para cada suceso de la partida (vacío = nada). */
export function sonidoDe(s: Suceso): Nota[] {
	switch (s.t) {
		case 'tajo':
			return [{ tipo: 'ruido', hz: 0, dura: 0.09, volumen: 0.16, corte: 3200 + s.cadena * 900 }];
		case 'golpe-guardian':
			return [
				{ tipo: 'ruido', hz: 0, dura: 0.14, volumen: 0.35, corte: 1400 },
				{ tipo: 'triangulo', hz: s.abierto ? 330 : 220, hasta: s.abierto ? 180 : 140, dura: 0.16, volumen: 0.22 }
			];
		case 'rebota':
			return [{ tipo: 'cuadrada', hz: 1760, hasta: 1320, dura: 0.08, volumen: 0.08 }];
		case 'sello':
			return [
				{ tipo: 'seno', hz: 1568, dura: 0.25, volumen: 0.14 },
				{ tipo: 'seno', hz: 2093, dura: 0.2, volumen: 0.08, tras: 0.03 }
			];
		case 'sello-resiste':
			return [{ tipo: 'seno', hz: 520, hasta: 500, dura: 0.3, volumen: 0.1 }];
		case 'duende-cae':
			return [{ tipo: 'ruido', hz: 0, dura: 0.22, volumen: 0.25, corte: 700 }, { tipo: 'cuadrada', hz: 300, hasta: 90, dura: 0.18, volumen: 0.07 }];
		case 'te-pegan':
			return s.sinDaño ? [{ tipo: 'triangulo', hz: 300, dura: 0.08, volumen: 0.08 }] : [{ tipo: 'sierra', hz: 180, hasta: 70, dura: 0.22, volumen: 0.2 }];
		case 'caes':
			return [{ tipo: 'sierra', hz: 220, hasta: 55, dura: 0.7, volumen: 0.2 }];
		case 'te-levantas':
			return acorde([C(392), C(523)], 0.25, 0.1);
		case 'oleada':
			return [{ tipo: 'cuadrada', hz: 392, dura: 0.12, volumen: 0.08 }, { tipo: 'cuadrada', hz: 523, dura: 0.18, volumen: 0.08, tras: 0.12 }];
		case 'parada':
			// El parry suena como una campanita clara: es la buena noticia.
			return [
				{ tipo: 'seno', hz: 1318, dura: 0.35, volumen: 0.2 },
				{ tipo: 'seno', hz: 1976, dura: 0.3, volumen: 0.12, tras: 0.02 },
				{ tipo: 'ruido', hz: 0, dura: 0.05, volumen: 0.2, corte: 6000 }
			];
		case 'esquivaste':
			return [{ tipo: 'ruido', hz: 0, dura: 0.16, volumen: 0.12, corte: 2200 }];
		case 'carga-llena':
			return s.nivel === 2 ? acorde([C(659), C(880), C(1175)], 0.4, 0.09) : acorde([C(523), C(784)], 0.3, 0.09);
		case 'remolino':
			return [{ tipo: 'ruido', hz: 0, dura: 0.9, volumen: 0.18, corte: 1800 }, { tipo: 'sierra', hz: 160, hasta: 320, dura: 0.9, volumen: 0.06 }];
		case 'remolino-golpe':
			return [{ tipo: 'ruido', hz: 0, dura: 0.12, volumen: 0.22, corte: 2600 }];
		case 'filo':
			return [{ tipo: 'seno', hz: 440, hasta: 1760, dura: 0.3, volumen: 0.14 }];
		case 'filo-cruce':
			return [{ tipo: 'ruido', hz: 0, dura: 0.08, volumen: 0.25, corte: 7000 }, { tipo: 'seno', hz: 2637, hasta: 1760, dura: 0.18, volumen: 0.1 }];
		case 'asalto':
			return [{ tipo: 'cuadrada', hz: 220, hasta: 440, dura: 0.3, volumen: 0.08 }];
		case 'aterriza':
			return [{ tipo: 'ruido', hz: 0, dura: 0.2, volumen: 0.3, corte: 500 }];
		case 'tijera':
			return [{ tipo: 'sierra', hz: 880, hasta: 660, dura: 0.12, volumen: 0.07 }, { tipo: 'sierra', hz: 880, hasta: 660, dura: 0.12, volumen: 0.07, tras: 0.14 }];
		case 'aviso-guardian':
			if (s.ataque === 'campana')
				// La campana suena antes de soltar: dos golpes graves que avisan.
				return [
					{ tipo: 'seno', hz: 196, dura: 1.2, volumen: 0.22 },
					{ tipo: 'seno', hz: 392, dura: 0.9, volumen: 0.1 },
					{ tipo: 'seno', hz: 587, dura: 0.6, volumen: 0.05 }
				];
			if (s.ataque === 'quiebrasala') return [{ tipo: 'sierra', hz: 70, hasta: 140, dura: 1.2, volumen: 0.12 }];
			return [{ tipo: 'sierra', hz: 110, hasta: 160, dura: 0.8, volumen: 0.1 }];
		case 'impacto-guardian':
			if (s.ataque === 'quiebrasala')
				return [
					{ tipo: 'ruido', hz: 0, dura: 0.7, volumen: 0.5, corte: 400 },
					{ tipo: 'seno', hz: 70, hasta: 35, dura: 0.6, volumen: 0.45 }
				];
			if (s.ataque === 'campana') return [{ tipo: 'ruido', hz: 0, dura: 0.35, volumen: 0.35, corte: 3000 }, { tipo: 'seno', hz: 196, dura: 0.6, volumen: 0.2 }];
			return [{ tipo: 'ruido', hz: 0, dura: 0.3, volumen: 0.35, corte: 1200 }];
		case 'guardia-rota':
			return [{ tipo: 'ruido', hz: 0, dura: 0.3, volumen: 0.3, corte: 2500 }, ...acorde([C(392), C(494), C(587)], 0.6, 0.1, 0.08)];
		case 'remate-paso':
			return [{ tipo: 'triangulo', hz: 440 + s.paso * 110, dura: 0.15, volumen: 0.14 }];
		case 'remate-toque':
			return [{ tipo: 'seno', hz: 880 + s.n * 110, dura: 0.12, volumen: 0.12 }];
		case 'remate-falla':
			return [{ tipo: 'triangulo', hz: 330, hasta: 220, dura: 0.4, volumen: 0.12 }];
		case 'sello-estalla':
			return [
				{ tipo: 'ruido', hz: 0, dura: 0.9, volumen: 0.45, corte: 5000 },
				...acorde(s.final ? [C(523), C(659), C(784), C(1047)] : [C(587), C(740), C(880)], s.final ? 1.6 : 0.9, 0.1, 0.06)
			];
		case 'tutorial':
			return [{ tipo: 'seno', hz: 784, dura: 0.12, volumen: 0.1 }, { tipo: 'seno', hz: 1047, dura: 0.18, volumen: 0.1, tras: 0.1 }];
		case 'despierta':
			return [{ tipo: 'sierra', hz: 55, hasta: 110, dura: 1.4, volumen: 0.2 }, { tipo: 'seno', hz: 196, dura: 1.6, volumen: 0.12, tras: 0.4 }];
		case 'fin':
			return acorde([C(523), C(659), C(784), C(1047)], 1.8, 0.09, 0.12);
	}
}

function acorde(hz: number[], dura: number, volumen: number, paso = 0): Nota[] {
	return hz.map((h, i) => ({ tipo: 'triangulo', hz: h, dura, volumen, tras: i * paso }));
}

export type Sonido = {
	tocar(sucesos: Suceso[]): void;
	/** Despierta el audio (llamar desde un toque o una tecla). */
	despertar(): void;
	silencio(si: boolean): void;
	dispose(): void;
};

export function crearSonido(silencioInicial: boolean): Sonido {
	let ctx: AudioContext | null = null;
	let salida: GainNode | null = null;
	let ruido: AudioBuffer | null = null;
	let callado = silencioInicial;

	function abrir() {
		if (ctx || typeof AudioContext === 'undefined') return;
		ctx = new AudioContext();
		salida = ctx.createGain();
		salida.gain.value = callado ? 0 : 0.7;
		// Un compresor suave para que los golpes grandes no saturen el parlante del celular.
		const comp = ctx.createDynamicsCompressor();
		comp.threshold.value = -14;
		comp.ratio.value = 4;
		salida.connect(comp).connect(ctx.destination);
		ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
		const d = ruido.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	}

	function nota(n: Nota) {
		if (!ctx || !salida || !ruido) return;
		const t0 = ctx.currentTime + (n.tras ?? 0);
		const env = ctx.createGain();
		env.gain.setValueAtTime(0.0001, t0);
		env.gain.exponentialRampToValueAtTime(n.volumen, t0 + 0.008);
		env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dura);
		env.connect(salida);
		let fuente: AudioScheduledSourceNode;
		if (n.tipo === 'ruido') {
			const b = ctx.createBufferSource();
			b.buffer = ruido;
			const f = ctx.createBiquadFilter();
			f.type = 'lowpass';
			f.frequency.value = n.corte ?? 2000;
			b.connect(f).connect(env);
			fuente = b;
		} else {
			const o = ctx.createOscillator();
			o.type = n.tipo === 'seno' ? 'sine' : n.tipo === 'cuadrada' ? 'square' : n.tipo === 'sierra' ? 'sawtooth' : 'triangle';
			o.frequency.setValueAtTime(n.hz, t0);
			if (n.hasta && n.hasta !== n.hz) o.frequency.exponentialRampToValueAtTime(n.hasta, t0 + n.dura);
			o.connect(env);
			fuente = o;
		}
		fuente.start(t0);
		fuente.stop(t0 + n.dura + 0.05);
	}

	return {
		tocar(sucesos) {
			if (callado || !ctx || ctx.state !== 'running') return;
			for (const s of sucesos) for (const n of sonidoDe(s)) nota(n);
		},
		despertar() {
			abrir();
			if (ctx && ctx.state === 'suspended') void ctx.resume();
		},
		silencio(si) {
			callado = si;
			if (salida && ctx) salida.gain.setTargetAtTime(si ? 0 : 0.7, ctx.currentTime, 0.02);
		},
		dispose() {
			void ctx?.close();
			ctx = null;
		}
	};
}
