<script lang="ts">
	// La vista 3D de los juegos del catálogo: caminar, mirar y apuntar con los mismos controles de
	// Mis mundos (vista 1.ª/3.ª, mira fija o cursor libre, agacharse, palanca táctil). Cada juego
	// decide qué hacen sus dos acciones y pone sus botones y su información encima.
	import { onMount, type Snippet } from 'svelte';
	import type { Entrada, Partida } from '@myria/nucleo';
	import type { Escena } from '#lib/juego/escena.ts';
	import type { Calidad } from '#lib/juego/calidad.ts';
	import { ControlCalidad, NOMBRE_CALIDAD } from '#lib/juego/equipo.ts';
	import { DobleToque, entradaDe, mirarCon, vectorDePalanca, type Palanca } from '#lib/juego/controles.ts';
	import { GestoDedo, GestoDerecho, TOQUE_LARGO } from '#lib/juego/gesto.ts';
	import { capturarRaton, GIRO_RATON, MiradaCapturada } from '#lib/juego/raton.ts';
	import {
		guardarPreferencias,
		fallaMiraFija,
		leerPreferencias,
		punteroInicial,
		otraVista,
		otroPuntero,
		type Puntero,
		type Vista
	} from '#lib/juego/preferencias.ts';
	import AyudaControles from '#lib/juego/AyudaControles.svelte';
	import { avisoDeModo, type LineaAyuda } from '#lib/juego/ayuda.ts';

	type Props = {
		partida: Partida;
		titulo: string;
		etiqueta: string;
		/** Qué hacen el clic izquierdo y el derecho (para la ayuda en pantalla). El derecho puede ir vacío. */
		acciones: { primario: string; secundario: string };
		/** Lo mismo para la ayuda grande, si las acciones cambian según dónde se está. */
		accionesAyuda?: { primario: string; secundario: string };
		/** Muestra el bloque fantasma (juegos de construir). */
		construir?: boolean;
		primario: () => void;
		secundario: () => void;
		/** Teclas propias del juego; devuelve true si la usó. */
		alTecla?: (e: KeyboardEvent) => boolean;
		alEscena?: (escena: Escena) => void;
		/** `detenido`: hay una pausa, una ayuda o un panel encima (a solas, el mundo espera). */
		alCuadro?: (dt: number, escena: Escena, detenido: boolean) => void;
		/** Si la pantalla de arriba (sala, resultado) tapa el juego: no se mueve ni se apunta. */
		quieto?: boolean;
		/**
		 * Para los juegos que no se caminan (un coche): recibe la palanca o las teclas de cada cuadro
		 * y mueve a la partida por su cuenta, en lugar de la física de caminar.
		 */
		mando?: (entrada: Omit<Entrada, 'giro'>, dt: number) => void;
		/** Ayuda propia de los controles, en lugar de la de caminar y apuntar. */
		ayuda?: string;
		/** La cámara la pone el juego (p. ej. detrás del coche): sin V ni opción de vista. */
		vistaFija?: boolean;
		/** Para la ayuda grande: cómo se mueve en este juego si no se camina (PC y celular). */
		mover?: { pc: LineaAyuda[]; tactil: LineaAyuda[] };
		/** Teclas propias del juego para la ayuda grande. */
		extra?: LineaAyuda[];
		extraTactil?: LineaAyuda[];
		hud?: Snippet;
		botones?: Snippet;
		barra?: Snippet;
		menu?: Snippet;
	};

	let { partida, titulo, etiqueta, acciones, accionesAyuda, construir = false, primario, secundario, alTecla, alEscena, alCuadro, quieto = false, mando, ayuda, vistaFija = false, mover: moverAyuda, extra, extraTactil, hud, botones, barra, menu }: Props = $props();

	let lienzo = $state<HTMLCanvasElement>();
	let dialogoPausa = $state<HTMLDialogElement>();
	let palancaEl = $state<HTMLElement>();

	let estado = $state<'cargando' | 'jugando' | 'error'>('cargando');
	let pausa = $state(false);
	let capturado = $state(false);
	let sensibilidad = $state(1);
	let calidad = $state<Calidad>('medio');
	/** true = la elegida a mano; false = automática (se baja sola si no alcanza). */
	let calidadFija = $state(false);
	let control: ControlCalidad | undefined;
	let perilla = $state({ x: 0, y: 0 });
	let vista = $state<Vista>('primera');
	let puntero = $state<Puntero>('fija');
	/** Firefox en Linux gira mal con la mira fija: se avisa en la pausa. */
	let miraFijaFalla = $state(false);
	let agacharTactil = $state(false);
	let ayudaAbierta = $state(false);
	let avisoModo = $state('');
	let relojAviso: ReturnType<typeof setTimeout> | undefined;
	let agachado = $state(false);
	/** Volando (solo donde la partida lo permite: los juegos de construir). */
	let volando = $state(false);
	/** En el celular, volando: el botón ↓ baja mientras se mantiene. */
	let bajarTactil = $state(false);
	const dobleEspacio = new DobleToque();
	const dobleSalto = new DobleToque();
	let tactil = $state(false);
	/**
	 * Hay ratón. No basta con «no táctil»: una PC con pantalla táctil, o un Firefox en Linux con
	 * tableta de dibujo, puede decir que su puntero es «grueso» y esconder el cursor libre. Con
	 * cualquier puntero fino, o al primer movimiento de un ratón, se ofrecen las opciones de ratón.
	 */
	let hayRaton = $state(false);
	/** El dedo apuntó a un lugar: el fantasma va ahí y la mira del centro se esconde. */
	let apuntandoDedo = $state(false);
	const gesto = new GestoDerecho();
	const dedo = new GestoDedo();
	let relojLargo: ReturnType<typeof setTimeout> | undefined;
	const mirada = new MiradaCapturada();

	let escena: Escena | undefined;
	const teclas = new Set<string>();
	let palanca: Palanca = { x: 0, y: 0 };
	let saltoTactil = false;

	const detenido = () => pausa || quieto || ayudaAbierta;

	onMount(() => {
		const guardada = Number(localStorage.getItem('myria.sensibilidad'));
		if (guardada >= 0.4 && guardada <= 2.5) sensibilidad = guardada;
		const preferencias = leerPreferencias(localStorage, punteroInicial(navigator.userAgent));
		miraFijaFalla = fallaMiraFija(navigator.userAgent);
		vista = preferencias.vista;
		puntero = preferencias.puntero;
		tactil = matchMedia('(pointer: coarse)').matches;
		hayRaton = !tactil || matchMedia('(any-pointer: fine)').matches;

		let cerrado = false;
		let cuadro = 0;
		let quitar: (() => void) | undefined;

		(async () => {
			if (!lienzo) return;
			const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
			control = new ControlCalidad(tactil);
			calidad = control.eleccion.calidad;
			calidadFija = control.eleccion.fija;
			try {
				const { crearEscena } = await import('#lib/juego/escena.ts');
				escena = crearEscena(lienzo, partida, calidad, reducido, control.eleccion.escala);
			} catch {
				estado = 'error';
				return;
			}
			if (cerrado) return escena.destruir();
			escena.vista(vista);
			escena.enfocar(null, construir);
			estado = 'jugando';
			performance.mark('myria:jugable');
			alEscena?.(escena);

			const medir = () => escena?.tamano(innerWidth, innerHeight);
			medir();
			addEventListener('resize', medir);
			quitar = () => removeEventListener('resize', medir);

			let antes = performance.now();
			const bucle = (ahora: number) => {
				const dt = Math.min(0.1, (ahora - antes) / 1000);
				antes = ahora;
				if (escena) {
					const entrada = detenido() ? { adelante: 0, derecha: 0, saltar: false } : entradaDe(teclas, palanca, saltoTactil, agacharTactil || bajarTactil);
					if (mando) mando(entrada, dt);
					else {
						partida.mover(entrada);
						partida.avanzar(dt);
					}
					const cambios = partida.cambios();
					if (cambios.length) escena.actualizar(cambios);
					alCuadro?.(dt, escena, detenido());
					// Calidad automática: si no alcanzan los cuadros, baja un escalón (y lo recuerda).
					// Va antes de dibujar: cambiar la resolución borra el lienzo y el cuadro saldría vacío.
					if (!pausa && !document.hidden) {
						const abajo = control?.cuadro(dt);
						if (abajo) {
							calidad = abajo.calidad;
							escena.cambiarCalidad(abajo.calidad, abajo.escala);
						}
					}
					escena.dibujar(dt);
					if (partida.agachado !== agachado) agachado = partida.agachado;
					if (partida.volando !== volando) volando = partida.volando;
				}
				cuadro = requestAnimationFrame(bucle);
			};
			cuadro = requestAnimationFrame(bucle);
		})();

		document.addEventListener('pointerlockchange', alCambiarCaptura);
		const alGirar = () => soltarDedos();
		screen.orientation?.addEventListener('change', alGirar);

		return () => {
			cerrado = true;
			cancelAnimationFrame(cuadro);
			quitar?.();
			document.removeEventListener('pointerlockchange', alCambiarCaptura);
			screen.orientation?.removeEventListener('change', alGirar);
			if (document.pointerLockElement) document.exitPointerLock();
			escena?.destruir();
		};
	});

	// Cuando aparece una pantalla encima (sala, resultado), se suelta todo y el ratón.
	$effect(() => {
		if (quieto) {
			soltarDedos();
			if (document.pointerLockElement) document.exitPointerLock();
		}
	});

	$effect(() => {
		escena?.enfocar(null, construir);
	});

	function soltarDedos() {
		teclas.clear();
		bajarTactil = false;
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
		saltoTactil = false;
		dedoMirada = null;
		dedoPalanca = null;
		gesto.cancelar();
		dedo.cancelar();
		clearTimeout(relojLargo);
	}

	function guardarControles() {
		guardarPreferencias(localStorage, { v: 1, vista, puntero });
	}

	function avisarModo(texto: string) {
		avisoModo = texto;
		clearTimeout(relojAviso);
		relojAviso = setTimeout(() => (avisoModo = ''), 2600);
	}

	function abrirAyuda() {
		soltarDedos();
		ayudaAbierta = true;
	}

	function cambiarVista(nueva: Vista) {
		vista = nueva;
		avisarModo(avisoDeModo({ vista: nueva }));
		escena?.vista(nueva);
		guardarControles();
	}

	function cambiarPuntero(nuevo: Puntero) {
		puntero = nuevo;
		if (hayRaton) avisarModo(avisoDeModo({ puntero: nuevo }));
		gesto.cancelar();
		escena?.apuntar(null);
		if (nuevo === 'libre' && document.pointerLockElement) {
			capturado = false;
			document.exitPointerLock();
		}
		guardarControles();
	}

	function hacerPrimario() {
		if (!detenido()) primario();
	}

	function hacerSecundario() {
		if (!detenido()) secundario();
	}

	function girar(dx: number, dy: number, factor: number) {
		if (detenido()) return;
		const [giro, inclinacion] = mirarCon(partida.giro, partida.inclinacion, dx, dy, factor * sensibilidad);
		partida.mirar(giro, inclinacion);
	}

	function pausar() {
		if (pausa || estado !== 'jugando') return;
		pausa = true;
		soltarDedos();
		if (document.pointerLockElement) document.exitPointerLock();
		dialogoPausa?.showModal();
	}

	function continuar() {
		dialogoPausa?.close();
	}

	function elegirCalidad(nueva: Calidad | 'auto') {
		if (!control) return;
		const e = control.elegir(nueva, tactil);
		calidad = e.calidad;
		calidadFija = e.fija;
		escena?.cambiarCalidad(e.calidad, e.escala);
	}

	function alCerrarPausa() {
		pausa = false;
		control?.esperar();
		localStorage.setItem('myria.sensibilidad', String(sensibilidad));
	}

	function capturar() {
		if (!lienzo || detenido() || document.pointerLockElement) return;
		void capturarRaton(lienzo);
	}

	function alPulsar(e: KeyboardEvent) {
		if (estado !== 'jugando' || pausa || ayudaAbierta) return;
		if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
		if (e.key === 'Escape') {
			if (quieto) return;
			e.preventDefault();
			requestAnimationFrame(pausar);
			return;
		}
		if (quieto) return;
		if (alTecla?.(e)) return;
		if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyV' || e.code === 'KeyC')) {
			if (e.repeat) return;
			if (e.code === 'KeyV') {
				if (!vistaFija) cambiarVista(otraVista(vista));
			} else cambiarPuntero(otroPuntero(puntero));
			return;
		}
		// H: el avatar saluda (se ve en tercera persona; los demás no lo ven, no viaja por la red).
		if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey) {
			if (!e.repeat) escena?.saludar();
			return;
		}
		// Volar: F, o Espacio dos veces seguidas.
		if (partida.puedeVolar && !mando && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
			if (e.code === 'KeyF') return alternarVuelo();
			if (e.code === 'Space' && dobleEspacio.pulsar(performance.now())) alternarVuelo();
		}
		if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
		teclas.add(e.code);
	}

	function alternarVuelo() {
		if (detenido()) return;
		volando = partida.alternarVuelo();
		agacharTactil = false;
		bajarTactil = false;
		avisarModo(volando ? (tactil ? 'Volando · ↑ sube, ↓ baja · ↑ dos veces para bajar' : 'Volando · Espacio sube, Shift baja · F para dejar de volar') : 'Dejaste de volar');
	}

	function saltarTactil(e: PointerEvent) {
		e.preventDefault();
		saltoTactil = true;
		if (partida.puedeVolar && dobleSalto.pulsar(performance.now())) alternarVuelo();
	}

	function alSoltar(e: KeyboardEvent) {
		teclas.delete(e.code);
	}

	function alCambiarCaptura() {
		const ahora = document.pointerLockElement === lienzo;
		if (ahora && !capturado) mirada.capturado();
		if (capturado && !ahora && !quieto) pausar();
		capturado = ahora;
	}

	function alMoverRaton(e: MouseEvent) {
		if (document.pointerLockElement !== lienzo) return;
		const m = mirada.mover(e.movementX, e.movementY, { ancho: innerWidth, alto: innerHeight });
		if (m) girar(m.dx, m.dy, GIRO_RATON);
	}

	let dedoMirada: number | null = null;
	let ultimo = { x: 0, y: 0 };

	function seguirCursor(e: PointerEvent) {
		if (!lienzo || !escena) return;
		if (e.pointerType !== 'mouse') apuntandoDedo = true;
		const r = lienzo.getBoundingClientRect();
		escena.apuntar({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 });
	}

	/** Un ratón de verdad se movió: aunque el equipo diga «táctil», se ofrece el cursor libre. */
	function notarRaton(e: PointerEvent) {
		if (e.pointerType === 'mouse' && !hayRaton) hayRaton = true;
	}

	function alTocarLienzo(e: PointerEvent) {
		notarRaton(e);
		if (detenido()) return;
		if (e.pointerType === 'mouse' && puntero === 'libre') {
			seguirCursor(e);
			if (e.button === 0) hacerPrimario();
			else if (e.button === 2) {
				gesto.empezar(e.clientX, e.clientY);
				lienzo?.setPointerCapture(e.pointerId);
			}
			return;
		}
		if (e.pointerType === 'mouse') {
			if (document.pointerLockElement !== lienzo) return capturar();
			if (e.button === 0) hacerPrimario();
			else if (e.button === 2) hacerSecundario();
			return;
		}
		if (dedoMirada !== null) return;
		dedoMirada = e.pointerId;
		ultimo = { x: e.clientX, y: e.clientY };
		lienzo?.setPointerCapture(e.pointerId);
		// Construir con el dedo: apunta donde tocó; tocar pone, mantener quieto quita.
		if (construir) {
			seguirCursor(e);
			dedo.empezar(e.clientX, e.clientY);
			clearTimeout(relojLargo);
			relojLargo = setTimeout(() => {
				if (!dedo.quieto || detenido()) return;
				dedo.usar();
				hacerPrimario();
				navigator.vibrate?.(25);
			}, TOQUE_LARGO);
		}
	}

	function alArrastrarLienzo(e: PointerEvent) {
		notarRaton(e);
		if (e.pointerType === 'mouse' && puntero === 'libre') {
			if (detenido()) return;
			const giro = gesto.mover(e.clientX, e.clientY);
			if (giro) girar(giro.dx, giro.dy, GIRO_RATON);
			else seguirCursor(e);
			return;
		}
		if (e.pointerId !== dedoMirada) return;
		if (dedo.activo) {
			// Mientras el dedo casi no se mueve, todavía puede ser tocar o mantener.
			const giro = dedo.mover(e.clientX, e.clientY);
			if (giro) girar(giro.dx, giro.dy, 0.0065);
			return;
		}
		girar(e.clientX - ultimo.x, e.clientY - ultimo.y, 0.0065);
		ultimo = { x: e.clientX, y: e.clientY };
	}

	function alSoltarLienzo(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button === 2 && gesto.activo) {
			if (gesto.soltar() === 'accion') hacerSecundario();
			return;
		}
		if (e.pointerId === dedoMirada) {
			dedoMirada = null;
			clearTimeout(relojLargo);
			if (dedo.soltar() === 'toque') hacerSecundario();
		}
	}

	function alCancelarLienzo(e: PointerEvent) {
		if (e.pointerType === 'mouse') gesto.cancelar();
		if (e.pointerId === dedoMirada) {
			dedoMirada = null;
			dedo.cancelar();
			clearTimeout(relojLargo);
		}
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
		if (detenido() || dedoPalanca !== null) return;
		e.preventDefault();
		dedoPalanca = e.pointerId;
		palancaEl?.setPointerCapture(e.pointerId);
		moverPalanca(e);
	}

	function alArrastrarPalanca(e: PointerEvent) {
		if (e.pointerId === dedoPalanca && !detenido()) moverPalanca(e);
	}

	function alSoltarPalanca(e: PointerEvent) {
		if (e.pointerId !== dedoPalanca) return;
		dedoPalanca = null;
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
	}
</script>

<svelte:window onkeydown={alPulsar} onkeyup={alSoltar} onblur={soltarDedos} />
<svelte:document onmousemove={alMoverRaton} />

<main class="juego pantalla-de-juego" class:libre={puntero === 'libre' && hayRaton} class:apuntando={apuntandoDedo && construir}>
	<canvas
		bind:this={lienzo}
		aria-label="Vista de {titulo}"
		onpointerdown={alTocarLienzo}
		onpointermove={alArrastrarLienzo}
		onpointerup={alSoltarLienzo}
		onpointercancel={alCancelarLienzo}
		onlostpointercapture={(e) => e.pointerType === 'mouse' && gesto.cancelar()}
		oncontextmenu={(e) => e.preventDefault()}
	></canvas>

	{#if estado === 'error'}
		<div class="fallo">
			<h1>Este navegador no puede dibujar el juego en 3D (hace falta WebGL 2).</h1>
			{@render menu?.()}
		</div>
	{:else}
		<header>
			<div class="mundo">
				<strong>{titulo}</strong>
				<small>{estado === 'cargando' ? 'CARGANDO…' : etiqueta}</small>
			</div>
			<div class="botones-cabecera">
			<button type="button" class="menu controles" aria-label="Controles" aria-expanded={ayudaAbierta} onclick={abrirAyuda} disabled={quieto}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.2v.6M12 18h.01" /></svg>
			</button>
			{#if hayRaton && !mando}
				<button
					type="button"
					class="menu puntero"
					aria-label={puntero === 'libre' ? 'Cursor libre (C). Cambiar a mira fija' : 'Mira fija (C). Cambiar a cursor libre'}
					aria-pressed={puntero === 'libre'}
					title={puntero === 'libre' ? 'Cursor libre · C' : 'Mira fija · C'}
					onclick={(e) => (cambiarPuntero(otroPuntero(puntero)), (e.currentTarget as HTMLElement).blur())}
					disabled={quieto}
				>
					{#if puntero === 'libre'}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l12 7-5.5 1.5L10 18z" /></svg>
					{:else}
						<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></svg>
					{/if}
				</button>
			{/if}
			<button type="button" class="menu" aria-label="Pausa" aria-expanded={pausa} onclick={pausar} disabled={quieto}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" /></svg>
			</button>
			</div>
		</header>

		{#if volando && !quieto}<p class="estado-agachado" role="status">Volando</p>
		{:else if agachado && !quieto}<p class="estado-agachado" role="status">Agachado</p>{/if}
		<p class="aviso-modo" role="status">{avisoModo}</p>

		{#if !quieto}
			<span class="mira" aria-hidden="true">
				<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
			</span>

			{#if ayuda}
				<p class="pista">{ayuda}</p>
			{:else if puntero === 'libre'}
				<p class="pista">
					Clic izquierdo · {acciones.primario} <span>/</span> Clic derecho · {acciones.secundario ? `${acciones.secundario}, arrastra para girar` : 'Arrastra para girar'} <span>/</span> V · Vista <span>/</span> C · Mira fija
				</p>
			{:else if !capturado}
				<p class="pista">WASD · Caminar <span>/</span> Espacio · Saltar <span>/</span> Clic · Mirar <span>/</span> C · Cursor libre</p>
			{:else}
				<p class="pista">
					Clic izquierdo · {acciones.primario} <span>/</span> {#if acciones.secundario}Clic derecho · {acciones.secundario} <span>/</span>{/if} V · Vista <span>/</span> C · Cursor <span>/</span> Esc · Pausa
				</p>
			{/if}

			<div class="tactil">
				<div
					bind:this={palancaEl}
					class="palanca"
					role="slider"
					tabindex="-1"
					aria-label="Caminar"
					aria-valuenow={0}
					onpointerdown={alTocarPalanca}
					onpointermove={alArrastrarPalanca}
					onpointerup={alSoltarPalanca}
					onpointercancel={alSoltarPalanca}
				>
					<span style="transform: translate({perilla.x}px, {perilla.y}px)"></span>
				</div>
				<div class="acciones">
					{#if !mando}
					{#if volando}
						<button
							type="button"
							class="agachar"
							aria-label="Bajar"
							aria-pressed={bajarTactil}
							onpointerdown={(e) => (e.preventDefault(), (bajarTactil = true))}
							onpointerup={() => (bajarTactil = false)}
							onpointercancel={() => (bajarTactil = false)}
							onpointerleave={() => (bajarTactil = false)}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7 7 7-7m-7 7V4" /></svg>
						</button>
					{:else}
						<button type="button" class="agachar" aria-label="Agacharse" aria-pressed={agacharTactil} onclick={() => (agacharTactil = !agacharTactil)}>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7 7 7-7m-7 7V4" /></svg>
						</button>
					{/if}
					<button
						type="button"
						class:vuelo={volando}
						aria-label={volando ? 'Subir (dos veces: dejar de volar)' : partida.puedeVolar ? 'Saltar (dos veces: volar)' : 'Saltar'}
						onpointerdown={saltarTactil}
						onpointerup={() => (saltoTactil = false)}
						onpointercancel={() => (saltoTactil = false)}
						onpointerleave={() => (saltoTactil = false)}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7m-7-7v15" /></svg>
					</button>
					{/if}
					{@render botones?.()}
				</div>
			</div>

			{@render barra?.()}
		{/if}

		{@render hud?.()}
	{/if}
</main>

<AyudaControles
	bind:abierta={ayudaAbierta}
	listo={estado === 'jugando' && !quieto}
	datos={{ tactil, vistaFija, acciones: accionesAyuda ?? acciones, mover: moverAyuda?.pc, moverTactil: moverAyuda?.tactil, extra, extraTactil, tocarParaConstruir: construir, volar: partida.puedeVolar && !mando }}
/>

<dialog bind:this={dialogoPausa} aria-labelledby="pausa-titulo" onclose={alCerrarPausa}>
	<h1 id="pausa-titulo">En pausa</h1>
	<p>{titulo}</p>
	<!-- svelte-ignore a11y_autofocus -->
	<button type="button" class="continuar" autofocus onclick={continuar}>Continuar</button>
	<div class="opciones">
		<label>
			Sensibilidad de la mirada
			<input type="range" min="0.4" max="2.5" step="0.1" bind:value={sensibilidad} />
		</label>
		{#if !vistaFija}
		<fieldset class="calidad">
			<legend>Vista (V)</legend>
			{#each [['primera', 'Primera persona'], ['tercera', 'Tercera persona']] as const as [valor, texto] (valor)}
				<label>
					<input type="radio" name="vista" value={valor} checked={vista === valor} onchange={() => cambiarVista(valor)} />
					<span>{texto}</span>
				</label>
			{/each}
		</fieldset>
		{/if}
		{#if hayRaton}
			<fieldset class="calidad">
				<legend>Puntero (C)</legend>
				{#each [['fija', 'Mira fija'], ['libre', 'Cursor libre']] as const as [valor, texto] (valor)}
					<label>
						<input type="radio" name="puntero" value={valor} checked={puntero === valor} onchange={() => cambiarPuntero(valor)} />
						<span>{texto}</span>
					</label>
				{/each}
			</fieldset>
			{#if miraFijaFalla && puntero === 'fija'}
				<p class="aviso-puntero">En Firefox con Linux la mira fija puede girar raro por una falla del navegador. Si te pasa, usa el cursor libre.</p>
			{/if}
		{/if}
		<fieldset class="calidad">
			<legend>Calidad de imagen</legend>
			<label class="auto">
				<input type="radio" name="calidad" value="auto" checked={!calidadFija} onchange={() => elegirCalidad('auto')} />
				<span>Automática{calidadFija ? '' : ` (${NOMBRE_CALIDAD[calidad]})`}</span>
			</label>
			{#each [['bajo', 'Baja'], ['medio', 'Media'], ['alto', 'Alta']] as const as [valor, texto] (valor)}
				<label>
					<input type="radio" name="calidad" value={valor} checked={calidadFija && calidad === valor} onchange={() => elegirCalidad(valor)} />
					<span>{texto}</span>
				</label>
			{/each}
		</fieldset>
		{@render menu?.()}
	</div>
</dialog>

<style>
	/* Solo mientras se juega: una clase única, porque «juego» también la usan las tarjetas de Explorar
	   y este CSS se queda cargado al volver a otra página (o al precargar el juego). */
	:global(html:has(.pantalla-de-juego)),
	:global(body:has(.pantalla-de-juego)) {
		height: 100%;
		overflow: hidden;
		overscroll-behavior: none;
		background: #0b1422;
	}

	.juego {
		position: fixed;
		inset: 0;
		overflow: hidden;
		color: #f8f0dc;
		font: 15px/1.25 system-ui, sans-serif;
		background: #b2a0cf;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
		cursor: crosshair;
	}

	:where(.juego) :global(button) {
		font: inherit;
		color: inherit;
		cursor: pointer;
		border: 1px solid #d6e4f059;
		background: #0b1422ec;
		box-shadow: 0 5px 18px #0004;
		min-height: 44px;
		min-width: 44px;
		border-radius: 13px;
		touch-action: manipulation;
	}

	:where(.juego) :global(button:disabled) {
		opacity: 0.45;
		cursor: default;
	}

	:where(.juego) :global(button:focus-visible),
	:where(dialog) :global(button:focus-visible) {
		outline: 3px solid white;
		outline-offset: 2px;
	}

	svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	header {
		position: absolute;
		top: max(13px, env(safe-area-inset-top));
		left: max(14px, env(safe-area-inset-left));
		right: max(14px, env(safe-area-inset-right));
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
		pointer-events: none;
	}

	.botones-cabecera {
		display: flex;
		gap: 8px;
	}

	header > * {
		pointer-events: auto;
	}

	.mundo {
		min-width: 0;
		max-width: 60vw;
		padding: 8px 11px;
		background: #0b1422ec;
		border: 1px solid #d6e4f059;
		border-radius: 12px;
	}

	.mundo strong,
	.mundo small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mundo small {
		font-size: 9px;
		letter-spacing: 0.08em;
		margin-top: 4px;
		color: #c0cfdf;
	}

	.menu {
		display: grid;
		place-items: center;
		padding: 0;
	}

	.mira {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		pointer-events: none;
		filter: drop-shadow(0 0 2px #111);
	}

	.mira svg {
		width: 20px;
		height: 20px;
		stroke-width: 1.6;
	}

	.libre canvas {
		cursor: crosshair;
	}

	.libre .mira,
	.apuntando .mira {
		display: none;
	}

	.estado-agachado {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + 74px);
		margin: 0;
		padding: 4px 10px;
		border-radius: 999px;
		background: #0b1422d9;
		border: 1px solid #e9b23c;
		font-size: 12px;
		font-weight: 600;
		pointer-events: none;
	}

	.acciones .vuelo {
		border-color: #9fd8ff;
		box-shadow: 0 0 0 2px #9fd8ff66;
	}

	.acciones .agachar[aria-pressed='true'] {
		background: #e9b23c;
		color: #0b1422;
		border-color: #fff3c4;
	}

	.aviso-modo {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 28px);
		padding: 6px 12px;
		border-radius: 10px;
		background: #0b1422eb;
		font-size: 14px;
		text-align: center;
		pointer-events: none;
	}

	.aviso-modo:empty {
		display: none;
	}

	.pista {
		position: absolute;
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + 66px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		padding: 6px 10px;
		border-radius: 8px;
		background: #0b1422eb;
		white-space: nowrap;
		font-size: 12px;
		pointer-events: none;
	}

	.pista span {
		color: #e2b95e;
	}

	.tactil {
		display: none;
	}

	.palanca {
		width: 70px;
		height: 70px;
		border-radius: 50%;
		background: #0b1422b8;
		border: 1px solid #d6e4f059;
		display: grid;
		place-items: center;
		touch-action: none;
	}

	.palanca span {
		width: 30px;
		height: 30px;
		background: #b9c5d6aa;
		border-radius: 50%;
		border: 1px solid white;
		pointer-events: none;
	}

	.acciones {
		display: grid;
		grid-template-columns: repeat(2, 56px);
		gap: 6px;
	}

	.acciones :global(button) {
		display: grid;
		place-items: center;
		padding: 0;
		min-width: 56px;
		min-height: 56px;
		touch-action: none;
	}

	dialog {
		border: 1px solid #a5b1bb;
		border-radius: 18px;
		background: #0b1422;
		color: #f8f0dc;
		padding: 24px 28px;
		min-width: 226px;
		max-width: calc(100vw - 32px);
		box-shadow: 0 10px 38px #0007;
		font: 15px/1.25 system-ui, sans-serif;
	}

	dialog::backdrop {
		background: #0b14227a;
	}

	dialog h1 {
		font-size: 25px;
		margin: 0;
	}

	dialog > p:first-of-type {
		margin: 6px 0 16px;
		font-size: 16px;
	}

	:where(dialog) :global(button) {
		font: inherit;
		color: inherit;
		cursor: pointer;
		min-height: 44px;
		border-radius: 13px;
		border: 1px solid #d6e4f059;
		background: #0b1422;
		padding: 0 14px;
	}

	.continuar {
		background: #f4b81c;
		color: #0b1422;
		padding: 0 15px;
		font-weight: 700;
	}

	.opciones {
		display: grid;
		gap: 10px;
		margin-top: 16px;
		font-size: 13px;
		color: #bdcadd;
	}

	.opciones label {
		display: grid;
		gap: 4px;
	}

	.opciones input {
		min-height: 44px;
		accent-color: #f4b81c;
	}

	.calidad {
		display: flex;
		gap: 6px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.calidad legend {
		margin-bottom: 4px;
		padding: 0;
	}

	.calidad {
		flex-wrap: wrap;
	}

	.calidad label {
		flex: 1;
		display: block;
	}

	/* «Automática (baja)» va en su propia fila, encima de las tres fijas. */
	.calidad label.auto {
		flex-basis: 100%;
	}

	.calidad input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.calidad span {
		display: grid;
		place-items: center;
		min-height: 44px;
		border: 1px solid #3a4a63;
		border-radius: 10px;
		color: #f8f0dc;
	}

	.calidad input:checked + span {
		border-color: #f4b81c;
		background: rgb(244 184 28 / 0.14);
	}

	.calidad input:focus-visible + span {
		outline: 2px solid #f4b81c;
		outline-offset: 2px;
	}

	.fallo {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 16px;
		padding: 24px;
		text-align: center;
		background: #0b1422;
	}

	.fallo h1 {
		font-size: 20px;
		margin: 0;
	}

	@media (max-width: 750px), (pointer: coarse) {
		.pista {
			display: none;
		}

		.tactil {
			display: flex;
			position: absolute;
			left: max(14px, env(safe-area-inset-left));
			right: max(14px, env(safe-area-inset-right));
			bottom: max(16px, env(safe-area-inset-bottom));
			justify-content: space-between;
			align-items: flex-end;
			pointer-events: none;
		}

		.tactil > * {
			pointer-events: auto;
		}

		.juego :global(.solo-pc) {
			display: none;
		}
	}

	@media (min-width: 751px) and (pointer: fine) {
		.juego :global(.solo-tactil) {
			display: none;
		}
	}

	.aviso-puntero {
		margin: 0;
		font-size: 0.85rem;
		opacity: 0.85;
	}
</style>
