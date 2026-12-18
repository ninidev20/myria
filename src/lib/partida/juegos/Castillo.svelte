<script lang="ts">
	// Castillo de la Última Campana (paquete 03 de Arais): una sala en tercera persona. Un
	// entrenamiento corto (esquiva, parada, especial), la horda de duendes (tres oleadas, con
	// Asalto y Tijera) y el Guardián del Andén (Barrido, Quiebrasala y Campana partida). Se juega
	// solo en este equipo: la sala se simula aquí a 60 pasos por segundo y a la mesa solo llega el
	// resultado.
	//
	// Todo se explica en pantalla: qué ataque viene y cómo salir, cuándo parar («¡Para ahora!»),
	// los tres pasos del remate con su botón, y cuándo están listos tus especiales.
	import { onMount } from 'svelte';
	import {
		avisoGuardian,
		FILO,
		momentoDeParar,
		nuevoCastillo,
		OLEADAS,
		pasoCastillo,
		POSTURA,
		REMATE,
		REMOLINO,
		saltarTutorial,
		SELLO_GUARDIAN,
		VIDA_HEROE,
		CARGA,
		type AtaqueGuardian,
		type Castillo,
		type EntradaCastillo,
		type EstadoRondaCastillo,
		type Suceso,
		type VistaMesa
	} from '@myria/nucleo';
	import AyudaControles from '#lib/juego/AyudaControles.svelte';
	import type { DatosAyuda } from '#lib/juego/ayuda.ts';
	import { calidadInicial } from '#lib/juego/calidad.ts';
	import { vectorDePalanca } from '#lib/juego/controles.ts';
	import type { EscenaCastillo } from '#lib/juego/escena-castillo.ts';
	import { crearSonido, type Sonido } from '#lib/juego/sonido-castillo.ts';
	import Espera from '../vista/Espera.svelte';
	import type { PropsJuego } from '../juegos';

	let { sesion, enlace, modo, salir }: PropsJuego = $props();

	const PASO = 1 / 60;
	const titulo = 'Castillo de la Última Campana';
	const CLAVE_TUTORIAL = 'myria.castillo.tutorial';
	const CLAVE_SILENCIO = 'myria.castillo.silencio';

	// svelte-ignore state_referenced_locally
	const s = sesion;
	let mesa = $state<VistaMesa | null>(s.mesa());
	const ronda = $derived(mesa?.fase === 'ronda' ? (mesa.estado as EstadoRondaCastillo | null) : null);
	const espera = $derived(!mesa || mesa.fase === 'espera');

	let lienzo = $state<HTMLCanvasElement>();
	let palancaEl = $state<HTMLDivElement>();
	let escena: EscenaCastillo | undefined;
	let sonido: Sonido | undefined;
	let tactil = $state(false);
	let ayudaAbierta = $state(false);
	let pausa = $state(false);
	let cargado = $state(0);
	let silencio = $state(false);

	// La sala que se ve (se copia a $state solo lo que pinta el HUD).
	let sala: Castillo = nuevoCastillo();
	let hud = $state(resumen(sala));
	let aviso = $state('');
	let avisoHasta = 0;
	let rondaVista = -1;
	let enviado = false;
	/** Pausa cortita en los golpes grandes (para que se sientan). */
	let congelaHasta = 0;

	function resumen(c: Castillo) {
		const g = c.guardian;
		const r = c.remate;
		const estado = c.fase === 'duelo' ? avisoGuardian(g) : null;
		return {
			fase: c.fase,
			vida: c.heroe.vida,
			caido: c.heroe.accion === 'caido',
			oleada: c.oleada,
			sello: g.sello,
			postura: Math.round(g.postura),
			guardian: estado,
			ataque: estado === 'prepara' || estado === 'golpe' ? g.ataque : null,
			golpeado: c.t - g.golpeado < 0.18,
			carga: Math.round(c.heroe.carga),
			parar: !r && momentoDeParar(c, 0.2),
			remate: r ? { paso: r.paso, toques: r.toques, sostenido: Math.round((r.sostenido / REMATE.sostener) * 20) / 20, queda: Math.max(0, Math.round((1 - r.en / (r.paso === 3 ? REMATE.final : REMATE.ventana)) * 40) / 40) } : null,
			tutorial: c.tutorial?.paso ?? null,
			segundos: Math.floor(c.t)
		};
	}

	function igual(a: ReturnType<typeof resumen>, b: ReturnType<typeof resumen>) {
		for (const k of Object.keys(a) as (keyof typeof a)[]) {
			if (k === 'remate') {
				const x = a.remate;
				const y = b.remate;
				if (!x || !y) {
					if (x !== y) return false;
				} else if (x.paso !== y.paso || x.toques !== y.toques || x.sostenido !== y.sostenido || x.queda !== y.queda) return false;
			} else if (a[k] !== b[k]) return false;
		}
		return true;
	}

	// --- Entrada: teclado, mouse y pantalla táctil. ---
	const teclas = new Set<string>();
	let palanca = $state({ x: 0, y: 0 });
	let perilla = $state({ x: 0, y: 0 });
	type Pedido = 'tajo' | 'esquiva' | 'parada' | 'remolino' | 'filo';
	let pedido: Partial<Record<Pedido, boolean>> = {};
	/** El ataque sigue apretado (mouse o botón): para el paso 3 del remate. */
	let tajoApretado = false;

	function pedir(que: Pedido) {
		if (!jugando()) return;
		pedido[que] = true;
	}

	const jugando = () => !!ronda && ronda.fase === 'juego' && !pausa && !ayudaAbierta;

	function entrada(): EntradaCastillo {
		let x = palanca.x;
		let z = -palanca.y;
		if (teclas.has('KeyA') || teclas.has('ArrowLeft')) x -= 1;
		if (teclas.has('KeyD') || teclas.has('ArrowRight')) x += 1;
		if (teclas.has('KeyW') || teclas.has('ArrowUp')) z -= 1;
		if (teclas.has('KeyS') || teclas.has('ArrowDown')) z += 1;
		const largo = Math.hypot(x, z);
		if (largo > 1) (x /= largo), (z /= largo);
		// Correr: Shift mantenido, o la palanca empujada hasta el borde.
		const correr = teclas.has('ShiftLeft') || teclas.has('ShiftRight') || Math.hypot(palanca.x, palanca.y) > 0.93;
		const e: EntradaCastillo = { x, z, ...pedido, correr, tajoSostenido: tajoApretado || teclas.has('KeyJ') };
		pedido = {};
		return e;
	}

	function alPulsar(e: KeyboardEvent) {
		sonido?.despertar();
		if (e.code === 'Escape') {
			if (ronda?.fase === 'juego' && !ayudaAbierta) pausa = !pausa;
			return;
		}
		if (!jugando() || e.repeat) {
			if (jugando()) teclas.add(e.code);
			return;
		}
		teclas.add(e.code);
		if (e.code === 'KeyJ') pedir('tajo');
		else if (e.code === 'KeyK' || e.code === 'Space') pedir('esquiva');
		else if (e.code === 'KeyL') pedir('parada');
		else if (e.code === 'KeyQ') pedir('remolino');
		else if (e.code === 'KeyE') pedir('filo');
		else if (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') return;
		e.preventDefault();
	}

	function alSoltar(e: KeyboardEvent) {
		teclas.delete(e.code);
	}

	function soltarTodo() {
		teclas.clear();
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
		dedoPalanca = null;
		tajoApretado = false;
	}

	function alClic(e: PointerEvent) {
		sonido?.despertar();
		if (e.pointerType !== 'mouse') return;
		if (e.button === 0) {
			tajoApretado = true;
			pedir('tajo');
		} else if (e.button === 2) pedir('parada');
	}

	function alSoltarClic(e: PointerEvent) {
		if (e.button === 0) tajoApretado = false;
	}

	let dedoPalanca: number | null = null;

	function moverPalanca(e: PointerEvent) {
		if (!palancaEl) return;
		const r = palancaEl.getBoundingClientRect();
		const radio = r.width / 2;
		const v = vectorDePalanca(e.clientX - (r.left + radio), e.clientY - (r.top + radio), radio);
		palanca = v;
		perilla = { x: v.x * radio * 0.6, y: -v.y * radio * 0.6 };
	}

	function alTocarPalanca(e: PointerEvent) {
		if (dedoPalanca !== null) return;
		e.preventDefault();
		sonido?.despertar();
		dedoPalanca = e.pointerId;
		palancaEl?.setPointerCapture(e.pointerId);
		moverPalanca(e);
	}

	function alArrastrarPalanca(e: PointerEvent) {
		if (e.pointerId === dedoPalanca) moverPalanca(e);
	}

	function alSoltarPalanca(e: PointerEvent) {
		if (e.pointerId !== dedoPalanca) return;
		dedoPalanca = null;
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
	}

	function boton(que: Pedido) {
		return (e: PointerEvent) => {
			e.preventDefault();
			sonido?.despertar();
			if (que === 'tajo') tajoApretado = true;
			pedir(que);
		};
	}

	// --- Lo que pasó en cada paso, en palabras cortas. ---
	const TEXTO: Partial<Record<Suceso['t'], string>> = {
		caes: 'Caíste. Te levantas en un momento.',
		'te-levantas': 'De pie otra vez.',
		esquivaste: 'Esquivado.',
		'sello-resiste': 'El sello resiste: rómpelo con el remate.',
		'guardia-rota': '¡Guardia rota! Sigue los pasos.',
		'remate-falla': 'Se te escapó. Rompe su guardia otra vez.',
		asalto: '¡Asalto de duendes! Sal del anillo de brasa.',
		tijera: '¡Tijera! Sal de la línea rosa de costado.',
		fin: '¡El guardián cayó!'
	};

	function contar(sucesos: Suceso[], ahora: number) {
		for (const su of sucesos) {
			let texto = TEXTO[su.t];
			if (su.t === 'oleada') texto = `Oleada ${su.n + 1} de ${OLEADAS.length}`;
			if (su.t === 'parada') texto = su.contra === 'guardian' ? '¡Parada perfecta!' : '¡Parada!';
			if (su.t === 'carga-llena') texto = su.nivel === 2 ? `¡Filo relámpago listo! Pulsa ${tecla('filo')}.` : `Remolino de hierro listo: pulsa ${tecla('remolino')}.`;
			if (su.t === 'sello-estalla') texto = su.final ? undefined : `¡Sello roto! Le quitaste ${REMATE.daño}.`;
			if (texto) {
				aviso = texto;
				avisoHasta = ahora + 1900;
			}
			// Los golpes grandes congelan la sala un instante.
			const pausaCorta =
				su.t === 'sello-estalla' ? 120 : su.t === 'guardia-rota' ? 90 : su.t === 'impacto-guardian' && su.ataque === 'quiebrasala' ? 80 : su.t === 'golpe-guardian' ? 45 : su.t === 'parada' && su.contra === 'guardian' ? 70 : 0;
			if (pausaCorta) congelaHasta = Math.max(congelaHasta, ahora + pausaCorta);
		}
	}

	function nuevaRonda() {
		const conTutorial = typeof localStorage !== 'undefined' && !localStorage.getItem(CLAVE_TUTORIAL);
		sala = nuevoCastillo({ tutorial: conTutorial });
		hud = resumen(sala);
		enviado = false;
		aviso = conTutorial ? 'Entrenamiento: tres pasos cortos antes de la horda.' : 'Oleada 1 de 3';
		avisoHasta = performance.now() + 2200;
	}

	function tutorialHecho() {
		try {
			localStorage.setItem(CLAVE_TUTORIAL, '1');
		} catch {
			// Sin almacenamiento se vuelve a ofrecer la próxima vez: no pasa nada.
		}
	}

	function saltar() {
		saltarTutorial(sala);
		tutorialHecho();
		hud = resumen(sala);
		aviso = 'Oleada 1 de 3';
		avisoHasta = performance.now() + 1800;
	}

	function repetirTutorial() {
		sala = nuevoCastillo({ tutorial: true });
		hud = resumen(sala);
		pausa = false;
	}

	function cambiarSilencio() {
		silencio = !silencio;
		sonido?.despertar();
		sonido?.silencio(silencio);
		try {
			localStorage.setItem(CLAVE_SILENCIO, silencio ? '1' : '0');
		} catch {
			// Se queda solo en esta partida.
		}
	}

	function alCambiar() {
		mesa = s.mesa();
		if (mesa && mesa.fase === 'ronda' && mesa.ronda !== rondaVista) {
			rondaVista = mesa.ronda;
			nuevaRonda();
		}
	}

	onMount(() => {
		const quitar = s.alCambiar(alCambiar);
		alCambiar();
		tactil = matchMedia('(pointer: coarse)').matches;
		const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const calidad = calidadInicial(null, localStorage.getItem('myria.calidad'), tactil);
		silencio = localStorage.getItem(CLAVE_SILENCIO) === '1';
		sonido = crearSonido(silencio);

		let vivo = true;
		let cuadro = 0;
		let sobra = 0;
		let antes = performance.now();
		const medir = new ResizeObserver(() => {
			if (lienzo && escena) escena.tamaño(lienzo.clientWidth, lienzo.clientHeight);
		});

		import('#lib/juego/escena-castillo.ts').then(({ crearEscenaCastillo }) => {
			if (!vivo || !lienzo) return;
			escena = crearEscenaCastillo(lienzo, calidad, reducido);
			escena.tamaño(lienzo.clientWidth, lienzo.clientHeight);
			medir.observe(lienzo);
		});

		const ocultar = () => {
			if (document.hidden && ronda?.fase === 'juego') pausa = true;
		};
		document.addEventListener('visibilitychange', ocultar);
		const soltarPuntero = () => (tajoApretado = false);
		window.addEventListener('pointerup', soltarPuntero);
		window.addEventListener('pointercancel', soltarPuntero);

		function vuelta(ahora: number) {
			if (!vivo) return;
			cuadro = requestAnimationFrame(vuelta);
			const dt = Math.min(0.1, (ahora - antes) / 1000);
			antes = ahora;
			let moviendo = false;
			const congelado = ahora < congelaHasta;
			if (jugando() && !congelado) {
				sobra += dt;
				let pasos = 0;
				while (sobra >= PASO && pasos < 6) {
					const e = entrada();
					moviendo = Math.hypot(e.x, e.z) > 0.15;
					const antesFase = sala.fase;
					pasoCastillo(sala, e, PASO);
					contar(sala.sucesos, ahora);
					escena?.efectos(sala.sucesos, sala);
					sonido?.tocar(sala.sucesos);
					if (antesFase === 'tutorial' && sala.fase !== 'tutorial') {
						tutorialHecho();
						aviso = 'Oleada 1 de 3';
						avisoHasta = ahora + 1800;
					}
					sobra -= PASO;
					pasos += 1;
				}
				if (pasos === 6) sobra = 0;
				const r = resumen(sala);
				if (r.fase === 'duelo' && hud.fase === 'horda') {
					aviso = 'El guardián despierta. Para sus golpes o pégale hasta romper su guardia.';
					avisoHasta = ahora + 3200;
				}
				if (!igual(r, hud)) hud = r;
				if (sala.fase === 'fin' && !enviado) {
					enviado = true;
					s.accion({ t: 'fin', segundos: Math.round(sala.t), caidas: sala.caidas });
				}
			} else if (!congelado) {
				sobra = 0;
			}
			if (aviso && ahora > avisoHasta) aviso = '';
			cargado = escena?.progreso() ?? 0;
			escena?.dibujar(sala, moviendo, jugando() && !congelado ? dt : 0);
		}
		cuadro = requestAnimationFrame(vuelta);

		return () => {
			vivo = false;
			cancelAnimationFrame(cuadro);
			medir.disconnect();
			document.removeEventListener('visibilitychange', ocultar);
			window.removeEventListener('pointerup', soltarPuntero);
			window.removeEventListener('pointercancel', soltarPuntero);
			quitar();
			escena?.dispose();
			sonido?.dispose();
		};
	});

	/** El nombre del botón o la tecla, según el equipo. */
	function tecla(que: Pedido): string {
		if (tactil) return { tajo: 'Tajo', esquiva: 'Esquiva', parada: 'Parada', remolino: 'Remolino', filo: 'Filo' }[que];
		return { tajo: 'J', esquiva: 'K', parada: 'L', remolino: 'Q', filo: 'E' }[que];
	}

	const ayuda: DatosAyuda = $derived({
		tactil,
		vistaFija: true,
		acciones: { primario: 'Tajo', secundario: 'Parada' },
		mover: [
			{ teclas: 'WASD o flechas', texto: 'Moverte (Shift mantenido: correr)' },
			{ teclas: 'J o clic izquierdo', texto: 'Tajo (encadena hasta tres)' },
			{ teclas: 'K o Espacio', texto: 'Esquiva: pasas a través del golpe' },
			{ teclas: 'L o clic derecho', texto: 'Parada: justo cuando dice «¡Para ahora!» rompe su guardia' },
			{ teclas: 'Q', texto: 'Remolino de hierro (media barra de Ímpetu)' },
			{ teclas: 'E', texto: 'Filo relámpago: salto y tres cruces (barra llena)' }
		],
		moverTactil: [
			{ teclas: 'Palanca', texto: 'Moverte (hasta el borde: correr)' },
			{ teclas: 'Tajo', texto: 'Ataca adelante (encadena hasta tres)' },
			{ teclas: 'Esquiva', texto: 'Pasas a través del golpe' },
			{ teclas: 'Parada', texto: 'Justo cuando dice «¡Para ahora!» rompe su guardia' },
			{ teclas: 'Remolino y Filo', texto: 'Aparecen cuando tu Ímpetu alcanza' }
		]
	});

	const ATAQUE: Record<AtaqueGuardian, { nombre: string; salir: string }> = {
		barrido: { nombre: 'Barrido', salir: 'aléjate del anillo o para' },
		quiebrasala: { nombre: 'Quiebrasala', salir: 'sal de los anillos o para' },
		campana: { nombre: 'Campana partida', salir: 'sal de costado o para' }
	};

	const PASOS_REMATE = [
		{ verbo: 'Pulsa', accion: 'Esquiva', que: 'esquiva' },
		{ verbo: 'Pulsa', accion: 'Ataque', que: 'tajo' },
		{ verbo: 'Repite', accion: 'Rompe el sello', que: 'tajo' }
	] as const;

	const TUTORIAL = {
		esquiva: { titulo: '1 de 3 · Esquiva', texto: () => `Cuando un duende muestre su anillo ámbar, pulsa ${tactil ? 'Esquiva' : 'K o Espacio'} para pasar a través del golpe.` },
		parada: { titulo: '2 de 3 · Parada', texto: () => `Pulsa ${tactil ? 'Parada' : 'L (o clic derecho)'} justo cuando veas «¡Para ahora!». Así se rompe la guardia del guardián.` },
		especial: { titulo: '3 de 3 · Especial', texto: () => `Tu Ímpetu está lleno. Pulsa ${tecla('filo')} para el Filo relámpago o ${tecla('remolino')} para el Remolino de hierro.` },
		listo: { titulo: '¡Listo!', texto: () => 'Ahora viene la horda. Llenas el Ímpetu pegando, parando y esquivando.' }
	} as const;

	const listoRemolino = $derived(hud.carga >= REMOLINO.coste);
	const listoFilo = $derived(hud.carga >= FILO.coste);
	const enCombate = $derived(!hud.remate && (hud.fase === 'horda' || hud.fase === 'duelo' || hud.fase === 'tutorial'));

	const reloj = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
</script>

<svelte:window onkeydown={alPulsar} onkeyup={alSoltar} onblur={soltarTodo} />

<main class="castillo pantalla-de-juego">
	<canvas
		bind:this={lienzo}
		aria-label="Sala del castillo"
		onpointerdown={alClic}
		onpointerup={alSoltarClic}
		oncontextmenu={(e) => e.preventDefault()}
	></canvas>

	{#if cargado < 1 && ronda}
		<p class="carga" aria-live="polite">Bajando el arte del castillo… {Math.round(cargado * 100)} %. Ya puedes jugar.</p>
	{/if}

	{#if espera && mesa}
		<div class="capa">
			<Espera {sesion} {mesa} {enlace} {modo} {titulo} {salir}>
				{#snippet detalles()}
					<dl class="datos">
						<div><dt>Entrenamiento</dt><dd>La primera vez: esquiva, parada y especial, en un minuto. Se puede saltar.</dd></div>
						<div><dt>Horda</dt><dd>Tres oleadas de duendes. Saltan sobre ti (anillo de brasa) y cruzan en tijera (línea rosa).</dd></div>
						<div><dt>Guardián</dt><dd>Barrido, Quiebrasala y Campana partida: cada uno se anuncia en el piso y arriba. Para en el momento justo o pégale hasta romper su guardia, y remata en tres pasos.</dd></div>
						<div><dt>Tus especiales</dt><dd>Llenas el Ímpetu pegando, parando y esquivando: media barra da el Remolino de hierro y la barra llena el Filo relámpago.</dd></div>
						<div><dt>Si caes</dt><dd>Te levantas en la misma sala. Nada se pierde.</dd></div>
					</dl>
					<p class="nota">En PC: WASD mueve (Shift corre), J o clic izquierdo da un tajo, K o Espacio esquiva, L o clic derecho para, Q Remolino y E Filo. En el celular: palanca y botones.</p>
					<p class="nota">Con sonido: se apaga con el botón del parlante.</p>
				{/snippet}
			</Espera>
		</div>
	{:else if ronda}
		<header class="arriba">
			<p class="vida" aria-label="Vida: {hud.vida} de {VIDA_HEROE}">
				{#each Array.from({ length: VIDA_HEROE }, (_, i) => i) as i (i)}
					<i class:llena={i < hud.vida} aria-hidden="true"></i>
				{/each}
			</p>
			{#if hud.fase === 'horda'}
				<p class="etapa">Oleada <b>{hud.oleada + 1}/{OLEADAS.length}</b></p>
			{:else if hud.fase === 'tutorial'}
				<p class="etapa">Entrenamiento</p>
			{/if}
			<p class="tiempo">{reloj(hud.segundos)}</p>
			<div class="botones-arriba">
				<button type="button" onclick={cambiarSilencio} aria-pressed={!silencio} aria-label={silencio ? 'Activar sonido' : 'Silenciar'}>{silencio ? '🔇' : '🔊'}</button>
				<button type="button" onclick={() => (ayudaAbierta = true)}>Controles</button>
				<button type="button" onclick={() => (pausa = true)} aria-label="Pausa">❚❚</button>
			</div>
		</header>

		{#if hud.fase === 'duelo' || hud.remate}
			<section class="jefe" class:golpeado={hud.golpeado} class:quebrado={hud.guardian === 'quebrado' || !!hud.remate} aria-label="Guardián del Andén">
				<p class="nombre">Guardián del Andén</p>
				<div class="sello" aria-label="Sello: {hud.sello} de {SELLO_GUARDIAN}">
					{#each Array.from({ length: SELLO_GUARDIAN }, (_, i) => i) as i (i)}
						<i class:lleno={i < hud.sello} aria-hidden="true"></i>
					{/each}
				</div>
				<div class="postura" aria-label="Guardia rota al {hud.postura} %">
					<span class="rotulo">Guardia</span>
					<span class="barra-postura"><span style="width: {(100 * hud.postura) / POSTURA.max}%"></span></span>
				</div>
			</section>
		{/if}

		{#if hud.fase === 'duelo' && !hud.remate && hud.guardian}
			<p class="ataque {hud.guardian}" role="status">
				{#if hud.ataque && hud.guardian === 'prepara'}
					<b>¡{ATAQUE[hud.ataque].nombre}!</b> {ATAQUE[hud.ataque].salir}
				{:else if hud.ataque && hud.guardian === 'golpe'}
					<b>{ATAQUE[hud.ataque].nombre}</b>
				{:else if hud.guardian === 'repone'}
					<b>Se repone:</b> ¡pégale ahora!
				{:else if hud.guardian === 'quebrado'}
					<b>¡Guardia rota!</b>
				{/if}
			</p>
		{/if}

		{#if hud.parar && ronda.fase === 'juego'}
			<p class="parar" aria-live="assertive"><span>¡Para ahora!</span> <kbd>{tecla('parada')}</kbd></p>
		{/if}

		{#if hud.remate}
			<section class="remate" aria-live="assertive" aria-label="Remate: paso {hud.remate.paso} de 3">
				<ol class="pasos">
					{#each PASOS_REMATE as p, i (i)}
						<li class:hecho={hud.remate.paso > i + 1} class:activo={hud.remate.paso === i + 1}>{i + 1}</li>
					{/each}
				</ol>
				{#each [PASOS_REMATE[hud.remate.paso - 1]] as p (hud.remate.paso)}
					<p class="orden">
						<span class="num">Paso {hud.remate.paso}/3</span>
						<kbd>{tecla(p.que)}</kbd>
						<span class="verbo">{p.verbo}</span>
						<b>{p.accion}</b>
					</p>
				{/each}
				{#if hud.remate.paso === 3}
					<p class="toques">
						{hud.remate.toques}/{REMATE.toques} · o mantén {tecla('tajo')}
					</p>
					<span class="llenado"><span style="width: {100 * Math.max(hud.remate.toques / REMATE.toques, hud.remate.sostenido)}%"></span></span>
				{/if}
				<span class="queda" aria-hidden="true"><span style="width: {100 * hud.remate.queda}%"></span></span>
			</section>
		{/if}

		{#if hud.tutorial}
			<section class="tutorial" aria-live="polite">
				<p class="titulo-tutorial">{TUTORIAL[hud.tutorial].titulo}</p>
				<p>{TUTORIAL[hud.tutorial].texto()}</p>
				{#if hud.tutorial !== 'listo'}
					<button type="button" onclick={saltar}>Saltar entrenamiento</button>
				{/if}
			</section>
		{/if}

		<p class="aviso" role="status">{aviso}</p>

		{#if ronda.fase === 'juego' && enCombate}
			<div class="impetu" class:medio={listoRemolino} class:lleno={listoFilo} aria-label="Ímpetu: {hud.carga} de {CARGA.max}">
				<span class="rotulo">Ímpetu</span>
				<span class="barra-impetu">
					<span style="width: {(100 * hud.carga) / CARGA.max}%"></span>
					<i style="left: {(100 * REMOLINO.coste) / CARGA.max}%" aria-hidden="true"></i>
				</span>
				{#if !tactil}
					<button type="button" class="chip" class:listo={listoRemolino} onpointerdown={boton('remolino')} disabled={!listoRemolino}><kbd>Q</kbd> Remolino</button>
					<button type="button" class="chip" class:listo={listoFilo} onpointerdown={boton('filo')} disabled={!listoFilo}><kbd>E</kbd> Filo relámpago</button>
				{/if}
			</div>
		{/if}

		{#if ronda.fase === 'juego'}
			<div class="tactil" class:visible={tactil}>
				<div
					bind:this={palancaEl}
					class="palanca"
					role="slider"
					tabindex="-1"
					aria-label="Moverte"
					aria-valuenow={0}
					onpointerdown={alTocarPalanca}
					onpointermove={alArrastrarPalanca}
					onpointerup={alSoltarPalanca}
					onpointercancel={alSoltarPalanca}
				>
					<span style="transform: translate({perilla.x}px, {perilla.y}px)"></span>
				</div>
				<div class="acciones">
					{#if listoRemolino && enCombate}
						<button type="button" class="especial remolino" onpointerdown={boton('remolino')}>Remolino</button>
					{/if}
					{#if listoFilo && enCombate}
						<button type="button" class="especial filo" onpointerdown={boton('filo')}>Filo</button>
					{/if}
					<button type="button" class="parada" class:ahora={hud.parar} onpointerdown={boton('parada')}>Parada</button>
					<button type="button" class="esquiva" class:ahora={hud.remate?.paso === 1} onpointerdown={boton('esquiva')}>Esquiva</button>
					<button type="button" class="tajo" class:ahora={!!hud.remate && hud.remate.paso > 1} onpointerdown={boton('tajo')}>Tajo</button>
				</div>
			</div>
		{:else if ronda.resultado}
			<section class="panel" aria-labelledby="fin-castillo" aria-live="polite">
				<h2 id="fin-castillo">¡El guardián cayó!</h2>
				<p>
					Tiempo <b>{reloj(ronda.resultado.segundos)}</b> ·
					{ronda.resultado.caidas === 0 ? 'sin caer ni una vez' : `caíste ${ronda.resultado.caidas} ${ronda.resultado.caidas === 1 ? 'vez' : 'veces'}`}
				</p>
				<div class="fila">
					<button type="button" class="principal" onclick={() => s.revancha()}>Otra vez</button>
					<button type="button" onclick={salir}>Salir</button>
				</div>
			</section>
		{/if}

		{#if pausa}
			<section class="panel" aria-labelledby="pausa-castillo">
				<h2 id="pausa-castillo">Pausa</h2>
				<div class="fila">
					<button type="button" class="principal" onclick={() => (pausa = false)}>Seguir</button>
					<button type="button" onclick={() => (ayudaAbierta = true)}>Controles</button>
					<button type="button" onclick={repetirTutorial}>Entrenamiento</button>
					<button type="button" onclick={salir}>Salir</button>
				</div>
			</section>
		{/if}
	{/if}

	<AyudaControles datos={ayuda} listo={!!ronda && ronda.fase === 'juego'} bind:abierta={ayudaAbierta} />
</main>

<style>
	:global(html:has(.pantalla-de-juego)),
	:global(body:has(.pantalla-de-juego)) {
		height: 100%;
		overflow: hidden;
		overscroll-behavior: none;
		background: #251e35;
	}

	.castillo {
		position: fixed;
		inset: 0;
		overflow: hidden;
		color: #f8f0dc;
		font-family: inherit;
		user-select: none;
		-webkit-user-select: none;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
	}

	.capa {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 16px;
		background: #150f22b3;
		overflow-y: auto;
	}

	.datos {
		display: grid;
		gap: 8px;
		margin: 0 0 10px;
	}

	.datos div {
		display: grid;
		gap: 2px;
	}

	.datos dt {
		font-weight: 700;
		color: #e2b95e;
	}

	.datos dd {
		margin: 0;
	}

	.nota {
		margin: 6px 0 0;
		font-size: 13px;
		color: #cbc2dc;
	}

	.arriba {
		position: absolute;
		top: max(10px, env(safe-area-inset-top));
		left: max(10px, env(safe-area-inset-left));
		right: max(10px, env(safe-area-inset-right));
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		pointer-events: none;
	}

	.arriba > * {
		margin: 0;
		padding: 6px 10px;
		border-radius: 10px;
		background: #150f22d9;
	}

	.vida {
		display: flex;
		gap: 4px;
	}

	.vida i {
		width: 14px;
		height: 14px;
		border-radius: 3px;
		border: 1px solid #ff8f7e;
		transform: rotate(45deg);
	}

	.vida i.llena {
		background: #ff6b5a;
	}




	.tiempo {
		font-variant-numeric: tabular-nums;
	}

	.botones-arriba {
		margin-left: auto !important;
		display: flex;
		gap: 6px;
		padding: 0 !important;
		background: none !important;
		pointer-events: auto;
	}

	button {
		font: inherit;
		color: inherit;
		background: #2b2240;
		border: 1px solid #ffffff33;
		border-radius: 10px;
		padding: 8px 12px;
		min-height: 40px;
		cursor: pointer;
	}

	button.principal {
		background: #e2b95e;
		color: #1b1626;
		border-color: transparent;
		font-weight: 700;
	}






	.aviso {
		position: absolute;
		top: calc(max(10px, env(safe-area-inset-top)) + 160px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 28px);
		padding: 0 12px;
		border-radius: 10px;
		background: #150f22d9;
		font-size: 14px;
		line-height: 30px;
		text-align: center;
		pointer-events: none;
	}

	.aviso:empty {
		display: none;
	}

	.carga {
		position: absolute;
		left: 50%;
		bottom: max(12px, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		margin: 0;
		padding: 4px 10px;
		border-radius: 8px;
		background: #150f22b3;
		font-size: 12px;
		color: #cbc2dc;
		pointer-events: none;
		white-space: nowrap;
	}

	.tactil {
		display: none;
		position: absolute;
		left: max(14px, env(safe-area-inset-left));
		right: max(14px, env(safe-area-inset-right));
		bottom: max(30px, calc(env(safe-area-inset-bottom) + 24px));
		justify-content: space-between;
		align-items: flex-end;
		pointer-events: none;
	}

	.tactil.visible {
		display: flex;
	}

	.palanca {
		width: 112px;
		height: 112px;
		border-radius: 50%;
		background: #150f22b8;
		border: 1px solid #d6e4f059;
		display: grid;
		place-items: center;
		touch-action: none;
		pointer-events: auto;
	}

	.palanca span {
		width: 46px;
		height: 46px;
		background: #b9c5d6aa;
		border-radius: 50%;
		border: 1px solid white;
		pointer-events: none;
	}

	.acciones {
		position: relative;
		display: grid;
		grid-template-columns: 64px 76px;
		grid-template-rows: 64px 76px;
		gap: 10px;
		pointer-events: auto;
	}

	.acciones button {
		border-radius: 50%;
		padding: 0;
		font-size: 13px;
		font-weight: 700;
		touch-action: none;
	}

	.acciones .parada {
		grid-column: 2;
		grid-row: 1;
		background: #3a4f8f;
	}

	.acciones .esquiva {
		grid-column: 1;
		grid-row: 2;
		background: #2e6e5f;
	}

	.acciones .tajo {
		grid-column: 2;
		grid-row: 2;
		background: #a8463b;
		font-size: 15px;
	}

	.panel {
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		width: min(360px, calc(100% - 32px));
		padding: 18px;
		border-radius: 16px;
		background: #1b1430f2;
		border: 1px solid #ffffff22;
		text-align: center;
	}

	.panel h2 {
		margin: 0 0 8px;
		font-size: 20px;
	}

	.panel p {
		margin: 0 0 14px;
	}

	.fila {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
	}

	kbd {
		display: inline-grid;
		place-items: center;
		min-width: 1.7em;
		padding: 0 0.35em;
		border-radius: 6px;
		background: #f8f0dc;
		color: #1b1626;
		font-weight: 700;
		font-size: 0.95em;
		line-height: 1.5;
		box-shadow: 0 2px 0 #00000055;
	}

	/* --- El guardián: nombre, sello (diez rombos) y guardia --- */
	.jefe {
		position: absolute;
		top: calc(max(10px, env(safe-area-inset-top)) + 54px);
		left: 50%;
		transform: translateX(-50%);
		width: min(440px, calc(100% - 24px));
		padding: 8px 12px 10px;
		border-radius: 12px;
		background: #150f22e0;
		border: 1px solid #ffffff1f;
		pointer-events: none;
		transition: box-shadow 0.12s;
	}

	.jefe.golpeado {
		box-shadow: 0 0 0 2px #fff1d6, 0 0 24px #ffb075aa;
		animation: tiembla 0.16s linear;
	}

	.jefe.quebrado {
		border-color: #b98cff;
		box-shadow: 0 0 20px #b98cff88;
	}

	@keyframes tiembla {
		25% { transform: translateX(calc(-50% - 4px)); }
		75% { transform: translateX(calc(-50% + 4px)); }
	}

	.jefe .nombre {
		margin: 0 0 6px;
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: #e2b95e;
		text-align: center;
	}

	.jefe .sello {
		display: grid;
		grid-template-columns: repeat(10, 1fr);
		gap: 4px;
	}

	.jefe .sello i {
		height: 12px;
		border-radius: 3px;
		background: #ffffff1c;
		border: 1px solid #b98cff66;
	}

	.jefe .sello i.lleno {
		background: linear-gradient(135deg, #cc63a6, #6658c9 55%, #8cecff);
		border-color: #f5e7ff;
	}

	.postura {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 7px;
		font-size: 12px;
		color: #cbc2dc;
	}

	.barra-postura {
		flex: 1;
		height: 7px;
		border-radius: 4px;
		background: #ffffff1c;
		overflow: hidden;
	}

	.barra-postura span {
		display: block;
		height: 100%;
		background: linear-gradient(90deg, #f6b05f, #ff6b5a);
		transition: width 0.1s;
	}

	/* --- Qué ataque viene y cómo salir --- */
	.ataque {
		position: absolute;
		top: calc(max(10px, env(safe-area-inset-top)) + 122px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 24px);
		padding: 5px 14px;
		border-radius: 10px;
		font-size: 15px;
		text-align: center;
		color: #1b1626;
		pointer-events: none;
		white-space: nowrap;
	}

	.ataque.prepara {
		background: #f2b84b;
	}

	.ataque.golpe {
		background: #ff6b5a;
	}

	.ataque.repone {
		background: #7fe0b8;
	}

	.ataque.quebrado {
		background: #b98cff;
	}

	/* --- ¡Para ahora! --- */
	.parar {
		position: absolute;
		top: 36%;
		left: 50%;
		transform: translate(-50%, -50%);
		margin: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 20px;
		border-radius: 14px;
		background: #fff6d6;
		color: #1b1626;
		font-size: clamp(22px, 6vw, 36px);
		font-weight: 800;
		letter-spacing: 0.02em;
		text-transform: uppercase;
		box-shadow: 0 0 0 4px #ffc06a, 0 0 40px #ffc06acc;
		pointer-events: none;
		animation: aparece 0.12s ease-out;
	}

	.parar kbd {
		font-size: 0.7em;
		background: #1b1626;
		color: #fff6d6;
	}

	@keyframes aparece {
		from { transform: translate(-50%, -50%) scale(1.3); opacity: 0; }
	}

	/* --- El remate en tres pasos --- */
	.remate {
		position: absolute;
		left: 50%;
		bottom: max(90px, calc(env(safe-area-inset-bottom) + 90px));
		transform: translateX(-50%);
		width: min(420px, calc(100% - 24px));
		padding: 12px 14px 10px;
		border-radius: 14px;
		background: #150f22eb;
		border: 2px solid #b98cff;
		box-shadow: 0 0 28px #b98cff77;
		text-align: center;
		pointer-events: none;
	}

	.remate .pasos {
		display: flex;
		justify-content: center;
		gap: 8px;
		margin: 0 0 8px;
		padding: 0;
		list-style: none;
	}

	.remate .pasos li {
		width: 26px;
		height: 26px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: #ffffff1c;
		font-size: 13px;
		font-weight: 700;
		color: #9d93b2;
	}

	.remate .pasos li.hecho {
		background: #7cddbb;
		color: #1b1626;
	}

	.remate .pasos li.activo {
		background: #b98cff;
		color: #1b1626;
		box-shadow: 0 0 12px #b98cff;
	}

	.remate .orden {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 10px;
		margin: 0;
		font-size: clamp(18px, 5vw, 26px);
		animation: aparece-remate 0.18s ease-out;
	}

	@keyframes aparece-remate {
		from { transform: scale(1.25); opacity: 0; }
	}

	.remate .num {
		font-size: 13px;
		color: #cbc2dc;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.remate .verbo {
		text-transform: uppercase;
		color: #bca1dd;
		font-weight: 700;
	}

	.remate kbd {
		font-size: 0.95em;
		padding: 0 0.5em;
	}

	.remate .toques {
		margin: 6px 0 4px;
		font-size: 14px;
		color: #f8f0dc;
	}

	.llenado,
	.queda {
		display: block;
		height: 8px;
		border-radius: 4px;
		background: #ffffff1c;
		overflow: hidden;
	}

	.llenado span {
		display: block;
		height: 100%;
		background: #f6b05f;
	}

	.queda {
		height: 4px;
		margin-top: 8px;
	}

	.queda span {
		display: block;
		height: 100%;
		background: #7cddbb;
	}

	/* --- Entrenamiento --- */
	.tutorial {
		position: absolute;
		top: calc(max(10px, env(safe-area-inset-top)) + 56px);
		left: 50%;
		transform: translateX(-50%);
		width: min(440px, calc(100% - 24px));
		padding: 10px 14px 12px;
		border-radius: 12px;
		background: #150f22eb;
		border: 1px solid #7cddbb88;
		text-align: center;
	}

	.tutorial p {
		margin: 0 0 6px;
		font-size: 15px;
		line-height: 1.35;
	}

	.tutorial .titulo-tutorial {
		font-weight: 800;
		color: #7cddbb;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-size: 13px;
	}

	.tutorial button {
		min-height: 32px;
		padding: 4px 10px;
		font-size: 13px;
	}

	/* --- Ímpetu y especiales --- */
	.impetu {
		position: absolute;
		left: 50%;
		bottom: max(16px, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 10px;
		border-radius: 12px;
		background: #150f22d9;
		font-size: 13px;
	}

	.barra-impetu {
		position: relative;
		width: 140px;
		height: 10px;
		border-radius: 5px;
		background: #ffffff1c;
		overflow: hidden;
	}

	.barra-impetu span {
		display: block;
		height: 100%;
		background: #7df8dc;
		transition: width 0.15s;
	}

	.impetu.lleno .barra-impetu span {
		background: linear-gradient(90deg, #7df8dc, #8dfff4);
		box-shadow: 0 0 10px #8dfff4;
	}

	.barra-impetu i {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		background: #f8f0dc;
	}

	.chip {
		min-height: 32px;
		padding: 3px 10px;
		font-size: 13px;
		opacity: 0.45;
	}

	.chip.listo {
		opacity: 1;
		background: #1f4f4a;
		border-color: #8dfff4;
		box-shadow: 0 0 12px #8dfff488;
	}

	.acciones .especial {
		position: absolute;
		bottom: calc(100% + 10px);
		width: 62px;
		height: 62px;
		font-size: 12px;
		border-color: #8dfff4;
		animation: aparece-boton 0.2s ease-out;
	}

	.acciones .remolino {
		left: 0;
		background: #1f5b4f;
		box-shadow: 0 0 14px #7df8dc99;
	}

	.acciones .filo {
		right: 0;
		background: #1d5a6b;
		box-shadow: 0 0 16px #8dfff4cc;
	}

	@keyframes aparece-boton {
		from { transform: scale(0.4); opacity: 0; }
	}

	.acciones button.ahora {
		box-shadow: 0 0 0 3px #fff6d6, 0 0 22px #ffc06a;
		transform: scale(1.1);
	}

	@media (pointer: coarse) {
		.impetu {
			left: max(14px, env(safe-area-inset-left));
			transform: none;
			bottom: max(160px, calc(env(safe-area-inset-bottom) + 154px));
		}

		.barra-impetu {
			width: 90px;
		}

		.remate {
			bottom: max(200px, calc(env(safe-area-inset-bottom) + 196px));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.jefe.golpeado,
		.parar,
		.remate .orden,
		.acciones .especial {
			animation: none;
		}
	}
</style>
