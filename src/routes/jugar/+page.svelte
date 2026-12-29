<script lang="ts">
	import { empezoPartida } from '#lib/latido.ts';
	import { pagina } from '#lib/rutas.ts';
	// Jugar un mundo de Mis mundos: la isla en primera persona, con los controles del paquete
	// Isla Umbral (escritorio y táctil). Las reglas viven en el núcleo (Partida); esta página solo
	// traduce teclas y toques a la partida, la dibuja y guarda los bloques en este dispositivo.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { cercaDelArco, MANZANAS, MATERIALES, Partida, pista, type IdUmbral, type Lugar, type Motivo, type Toque } from '@myria/nucleo';
	import type { Escena } from '#lib/juego/escena.ts';
	import type { Calidad } from '#lib/juego/calidad.ts';
	import { ControlCalidad, NOMBRE_CALIDAD } from '#lib/juego/equipo.ts';
	import {
		accionDe,
		avisoDe,
		DobleToque,
		entradaDe,
		mirarCon,
		NOMBRES_LUGAR,
		PISTAS,
		vectorDePalanca,
		type Modo,
		type Palanca
	} from '#lib/juego/controles.ts';
	import { GestoDerecho } from '#lib/juego/gesto.ts';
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
	import { colaDeGuardado } from '#lib/mundos/guardado.ts';
	import AyudaControles from '#lib/juego/AyudaControles.svelte';
	import { avisoDeModo } from '#lib/juego/ayuda.ts';
	import { almacenIndexedDB, type Almacen } from '#lib/mundos/almacen.ts';
	import { conProgreso, esAventura, plantillaDe, type MundoGuardado } from '#lib/mundos/mundo.ts';

	const RANURAS = MATERIALES.slice(0, 6);
	const MOTIVOS: Partial<Record<Motivo, string>> = {
		jugador: 'Ahí estás tú: no cabe un bloque.',
		obstaculo: 'Ahí ya hay algo de la isla: no cabe un bloque.',
		ocupado: 'Ese lugar ya tiene un bloque.',
		fuera: 'Ese lugar queda fuera de la isla.',
		protegido: 'El camino de inicio no se puede quitar.',
		bloqueado: 'Aquí no se puede construir.'
	};
	/** Por qué el bloque fantasma no vale, corto, para leerlo sin depender del color. */
	const NO_CABE: Partial<Record<Motivo, string>> = {
		jugador: 'No cabe: estás tú',
		obstaculo: 'No cabe: hay algo de la isla',
		ocupado: 'No cabe: ya hay un bloque',
		bloqueado: 'Aquí no se construye'
	};

	let lienzo = $state<HTMLCanvasElement>();
	let dialogoPausa = $state<HTMLDialogElement>();
	let palancaEl = $state<HTMLElement>();

	let estado = $state<'cargando' | 'jugando' | 'error'>('cargando');
	let error = $state('');
	let nombre = $state('Isla Umbral');
	let ranura = $state(0);
	let pausa = $state(false);
	let capturado = $state(false);
	let aviso = $state('');
	let sensibilidad = $state(1);
	let calidad = $state<Calidad>('medio');
	/** true = la elegida a mano o por enlace; false = automática (se baja sola si no alcanza). */
	let calidadFija = $state(false);
	let control: ControlCalidad | undefined;
	let perilla = $state({ x: 0, y: 0 });
	let fps = $state<number | null>(null);

	// Controles: ajustes de este dispositivo (no de los mundos).
	let vista = $state<Vista>('primera');
	let puntero = $state<Puntero>('fija');
	/** Firefox en Linux gira mal con la mira fija: se avisa en la pausa. */
	let miraFijaFalla = $state(false);
	let agacharTactil = $state(false);
	let agachado = $state(false);
	/** Volando: Mis mundos es para construir, así que siempre se puede (F, Espacio dos veces o ↑ dos veces). */
	let volando = $state(false);
	let bajarTactil = $state(false);
	const dobleEspacio = new DobleToque();
	const dobleSalto = new DobleToque();
	let noCabe = $state('');
	let tactil = $state(false);
	/** Hay ratón (ver Explorador): se ofrecen el cursor libre y la mira fija aunque el equipo diga «táctil». */
	let hayRaton = $state(false);
	let ayudaAbierta = $state(false);
	const gesto = new GestoDerecho();
	const mirada = new MiradaCapturada();

	// Despierta el Umbral.
	let dialogoMochila = $state<HTMLDialogElement>();
	let mochila = $state(false);
	let modo = $state<Modo>('explorar');
	let materiales = $state(false);
	let enfoque = $state<IdUmbral | null>(null);
	let accion = $state<ReturnType<typeof accionDe>>(null);
	let tomadas = $state<Lugar[]>([]);
	let activo = $state(false);
	let conUmbral = $state(false);
	let umbralFuturo = $state(false);
	let perdidas = $state<Lugar[]>([]);
	let junto = $state(false);
	let examen = $state<{ texto: string; pista: Lugar | null; vista: boolean } | null>(null);
	/** Lo que se mostraba al apretar E o el botón de acción: al soltar se revalida. */
	let apretado: IdUmbral | null = null;
	let dedoAccion: number | null = null;
	let calmaHasta = 0;

	let partida: Partida | undefined;
	let escena: Escena | undefined;
	let almacen: Almacen | undefined;
	let mundo: MundoGuardado | undefined;

	const teclas = new Set<string>();
	let palanca: Palanca = { x: 0, y: 0 };
	let saltoTactil = false;
	let guardado: ReturnType<typeof setTimeout> | undefined;
	let avisoReloj: ReturnType<typeof setTimeout> | undefined;
	let pendiente = false;

	onMount(() => {
		const parametros = new URLSearchParams(location.search);
		const id = parametros.get('mundo');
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
			try {
				almacen = almacenIndexedDB();
				mundo = (await almacen.listar()).find((m) => m.id === id);
				if (!mundo) throw new Error('sin-mundo');
				if (esAventura(mundo)) return void goto(pagina('/aventura', { mundo: mundo.id }), { replaceState: true });
				nombre = mundo.nombre;
				const bloques = await almacen.leerBloques(mundo.id);
				partida = new Partida({ bloques, plantilla: plantillaDe(mundo), umbral: mundo.umbral, vuelo: true });
				conUmbral = !!partida.umbral;
				umbralFuturo = !partida.umbral && plantillaDe(mundo) !== 'isla-umbral' && !!mundo.umbral;
				leerProgreso();
			} catch (e) {
				estado = 'error';
				error =
					e instanceof Error && e.message === 'sin-mundo'
						? 'No encontramos ese mundo en este dispositivo.'
						: 'No se pudo abrir este mundo. Sus datos pueden estar dañados.';
				return;
			}
			if (cerrado || !lienzo) return;

			const tactil = matchMedia('(pointer: coarse)').matches;
			const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
			control = new ControlCalidad(tactil, parametros.get('calidad'));
			calidad = control.eleccion.calidad;
			calidadFija = control.eleccion.fija;
			try {
				// El motor 3D llega aparte para que Mis mundos y la portada no lo descarguen. El kit
				// 3D (pasto, nubes, piezas y texturas) llega después, ya con el jugador moviéndose.
				const { crearEscena } = await import('#lib/juego/escena.ts');
				escena = crearEscena(lienzo, partida, calidad, reducido, control.eleccion.escala);
			} catch {
				estado = 'error';
				error = 'Este navegador no puede dibujar el mundo en 3D (hace falta WebGL 2).';
				return;
			}
			if (cerrado) return escena.destruir();
			escena.vista(vista);
			estado = 'jugando';
			// Para medir cuánto tarda en poder moverse (pruebas/isla-umbral.mjs).
			performance.mark('myria:jugable');
			empezoPartida();
			void escena.completa.then(() => performance.mark('myria:kit'));

			const medir = () => escena?.tamano(innerWidth, innerHeight);
			medir();
			addEventListener('resize', medir);
			quitar = () => removeEventListener('resize', medir);

			const verFps = parametros.has('fps');
			let antes = performance.now();
			let cuenta = 0;
			let desde = antes;
			const bucle = (ahora: number) => {
				const dt = Math.min(0.1, (ahora - antes) / 1000);
				antes = ahora;
				if (partida && escena) {
					if (!pausa && !mochila) {
						partida.mover(entradaDe(teclas, palanca, saltoTactil, agacharTactil || bajarTactil));
						partida.avanzar(dt);
					}
					const cambios = partida.cambios();
					if (cambios.length) {
						escena.actualizar(cambios);
						guardarPronto();
						leerProgreso();
					}
					mirarUmbral();
					// Calidad automática: si no alcanzan los cuadros, baja un escalón (y lo recuerda).
					// Va antes de dibujar: cambiar la resolución borra el lienzo y el cuadro saldría vacío.
					if (!pausa && !mochila && !document.hidden) {
						const abajo = control?.cuadro(dt);
						if (abajo) {
							calidad = abajo.calidad;
							escena.cambiarCalidad(abajo.calidad, abajo.escala);
						}
					}
					escena.dibujar(dt);
					if (partida.agachado !== agachado) agachado = partida.agachado;
					if (partida.volando !== volando) volando = partida.volando;
					const sel = escena.seleccion();
					const texto = sel && !sel.valido && sel.motivo ? (NO_CABE[sel.motivo] ?? '') : '';
					if (texto !== noCabe) noCabe = texto;
				}
				if (verFps && ++cuenta && ahora - desde > 1000) {
					fps = Math.round((cuenta * 1000) / (ahora - desde));
					cuenta = 0;
					desde = ahora;
				}
				cuadro = requestAnimationFrame(bucle);
			};
			cuadro = requestAnimationFrame(bucle);
		})();

		const alOcultar = () => {
			if (document.visibilityState === 'hidden') guardarAhora();
		};
		document.addEventListener('visibilitychange', alOcultar);
		document.addEventListener('pointerlockchange', alCambiarCaptura);
		addEventListener('pagehide', guardarAhora);
		const alGirar = () => soltarDedos();
		screen.orientation?.addEventListener('change', alGirar);

		return () => {
			cerrado = true;
			cancelAnimationFrame(cuadro);
			quitar?.();
			document.removeEventListener('visibilitychange', alOcultar);
			document.removeEventListener('pointerlockchange', alCambiarCaptura);
			removeEventListener('pagehide', guardarAhora);
			screen.orientation?.removeEventListener('change', alGirar);
			guardarAhora();
			escena?.destruir();
		};
	});

	// Guardado: poco después de cada cambio, y siempre al salir u ocultar la página.
	function guardarPronto() {
		pendiente = true;
		clearTimeout(guardado);
		guardado = setTimeout(guardarAhora, 700);
	}

	// Una escritura a la vez; lee el estado del momento (bloques y progreso del Umbral).
	const cola = colaDeGuardado(
		async () => {
			if (!partida || !almacen || !mundo) return;
			await almacen.guardarBloques(mundo, partida.guardar(), Date.now());
		},
		() => avisar('No se pudo guardar. Revisa si el navegador tiene espacio.')
	);

	async function guardarAhora() {
		clearTimeout(guardado);
		if (!pendiente) return cola.reintentar();
		pendiente = false;
		await cola.pedir();
	}

	// --- Despierta el Umbral ---
	function leerProgreso() {
		const u = partida?.umbral;
		tomadas = u ? [...u.tomadas] : [];
		activo = !!u?.activo;
		perdidas = partida ? partida.manzanas().filter((m) => !m.posicion).map((m) => m.lugar) : [];
	}

	let cruceVisto = false;
	function mirarUmbral() {
		if (!partida || !escena || !partida.umbral) return;
		const i = pausa || mochila || ayudaAbierta ? null : partida.interaccion();
		const id = i?.id ?? null;
		if (id !== enfoque) {
			enfoque = id;
			if (examen && id !== 'arco') examen = null;
		}
		const nueva = accionDe(id, partida.umbral);
		if (nueva !== accion) accion = nueva;
		escena.enfocar(id, modo === 'construir' || !tactilAhora());
		const cerca = cercaDelArco(partida.jugador.pos);
		if (cerca !== junto) junto = cerca;
		if (partida.cruzoPortal && !cruceVisto) {
			cruceVisto = true;
			escena.umbral?.cruzar();
			avisar('Cruzaste el Umbral');
		}
	}

	const tactilAhora = () => matchMedia('(pointer: coarse)').matches;

	function alTocar(t: Toque | null) {
		if (!t || !partida || !mundo) return;
		if (t.cambio) {
			if (t.id !== 'arco') escena?.umbral?.recoger(t.id);
			else if (t.estado.activo) escena?.umbral?.activar();
			mundo = conProgreso(mundo, partida.umbral!);
			pendiente = true;
			void guardarAhora();
			leerProgreso();
		}
		if (t.id === 'arco' && !t.estado.activo) {
			const resto = pista(t.estado);
			examen = { texto: avisoDe(t), pista: resto, vista: false };
		} else {
			examen = null;
			avisar(avisoDe(t));
		}
	}

	function apretarAccion() {
		if (pausa || mochila || ayudaAbierta || performance.now() < calmaHasta) return;
		apretado = enfoque;
	}

	function soltarAccion() {
		const esperado = apretado;
		apretado = null;
		if (!esperado || !partida || pausa || mochila || ayudaAbierta) return;
		alTocar(partida.interactuar(esperado));
	}

	function desdeMochila(id: IdUmbral) {
		if (!partida) return;
		alTocar(partida.desdeMochila(id));
	}

	function abrirMochila() {
		if (estado !== 'jugando' || pausa || mochila || ayudaAbierta) return;
		mochila = true;
		materiales = false;
		soltarDedos();
		leerProgreso();
		if (document.pointerLockElement) document.exitPointerLock();
		dialogoMochila?.showModal();
	}

	function cerrarMochila() {
		dialogoMochila?.close();
	}

	function alCerrarMochila() {
		mochila = false;
		// Que el toque que cerró la mochila no recoja ni construya.
		calmaHasta = performance.now() + 300;
	}

	/** Suelta todos los dedos y teclas (pausa, mochila, giro de pantalla, perder el foco). */
	function soltarDedos() {
		teclas.clear();
		bajarTactil = false;
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
		saltoTactil = false;
		dedoMirada = null;
		dedoPalanca = null;
		dedoAccion = null;
		apretado = null;
		gesto.cancelar();
	}

	// --- Vista y puntero: se cambian por separado y en cualquier momento, sin mover al jugador. ---
	function guardarControles() {
		guardarPreferencias(localStorage, { v: 1, vista, puntero });
	}

	function cambiarVista(nueva: Vista) {
		vista = nueva;
		avisar(avisoDeModo({ vista: nueva }));
		escena?.vista(nueva);
		guardarControles();
	}

	function cambiarPuntero(nuevo: Puntero) {
		puntero = nuevo;
		if (hayRaton) avisar(avisoDeModo({ puntero: nuevo }));
		gesto.cancelar();
		escena?.apuntar(null);
		if (nuevo === 'libre' && document.pointerLockElement) {
			// Soltar la captura a propósito no es pausar.
			capturado = false;
			document.exitPointerLock();
		}
		guardarControles();
	}

	function avisar(texto: string) {
		aviso = texto;
		clearTimeout(avisoReloj);
		avisoReloj = setTimeout(() => (aviso = ''), 2200);
	}

	function poner() {
		if (!partida || pausa || mochila || ayudaAbierta || performance.now() < calmaHasta) return;
		const r = partida.poner(RANURAS[ranura].id);
		if (!r.ok && MOTIVOS[r.motivo]) avisar(MOTIVOS[r.motivo]!);
	}

	function quitarBloque() {
		if (!partida || pausa || mochila || ayudaAbierta || performance.now() < calmaHasta) return;
		const r = partida.quitar();
		if (!r.ok && MOTIVOS[r.motivo]) avisar(MOTIVOS[r.motivo]!);
	}

	function girar(dx: number, dy: number, factor: number) {
		if (!partida || pausa) return;
		const [giro, inclinacion] = mirarCon(partida.giro, partida.inclinacion, dx, dy, factor * sensibilidad);
		partida.mirar(giro, inclinacion);
	}

	// Pausa: Esc, perder la mirada con el ratón, o el botón de menú.
	function pausar() {
		if (pausa || estado !== 'jugando') return;
		pausa = true;
		soltarDedos();
		if (document.pointerLockElement) document.exitPointerLock();
		dialogoPausa?.showModal();
		guardarAhora();
	}

	function continuar() {
		dialogoPausa?.close();
	}

	function elegirCalidad(nueva: Calidad | 'auto') {
		if (!control) return;
		const e = control.elegir(nueva, matchMedia('(pointer: coarse)').matches);
		calidad = e.calidad;
		calidadFija = e.fija;
		escena?.cambiarCalidad(e.calidad, e.escala);
	}

	function alCerrarPausa() {
		pausa = false;
		control?.esperar();
		localStorage.setItem('myria.sensibilidad', String(sensibilidad));
	}

	async function volver() {
		await guardarAhora();
		goto(pagina('/mundos'));
	}

	function capturar() {
		if (!lienzo || pausa || document.pointerLockElement) return;
		// Si se niega (p. ej. justo tras soltarla con Esc), hace falta otro clic.
		void capturarRaton(lienzo).then((ok) => ok || avisar('Haz clic otra vez para mirar con el ratón.'));
	}

	// Teclado y ratón.
	function alPulsar(e: KeyboardEvent) {
		if (estado !== 'jugando' || pausa || ayudaAbierta) return;
		if (e.target instanceof HTMLInputElement) return;
		if (mochila) {
			// Dentro de la mochila, B la cierra; Esc la cierra solo (el diálogo).
			if (e.code === 'KeyB' && !e.repeat) cerrarMochila();
			return;
		}
		if (e.code === 'KeyE') {
			if (!e.repeat) apretarAccion();
			return;
		}
		if (e.code === 'KeyB') {
			if (!e.repeat) abrirMochila();
			return;
		}
		// V y C sin modificadores: no se pisan los atajos del navegador (Ctrl+C sigue copiando).
		if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyV' || e.code === 'KeyC')) {
			if (e.repeat) return;
			if (e.code === 'KeyV') cambiarVista(otraVista(vista));
			else cambiarPuntero(otroPuntero(puntero));
			return;
		}
		// H: el avatar saluda (se ve en tercera persona).
		if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey) {
			if (!e.repeat) escena?.saludar();
			return;
		}
		if (/^[1-6]$/.test(e.key)) {
			ranura = Number(e.key) - 1;
			return;
		}
		if (e.key === 'Escape') {
			// Si el diálogo se abre en esta misma pulsación, el navegador lo cierra con ella.
			e.preventDefault();
			requestAnimationFrame(pausar);
			return;
		}
		// Volar: F, o Espacio dos veces seguidas.
		if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
			if (e.code === 'KeyF') return alternarVuelo();
			if (e.code === 'Space' && dobleEspacio.pulsar(performance.now())) alternarVuelo();
		}
		if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
		teclas.add(e.code);
	}

	function alternarVuelo() {
		if (!partida || pausa || mochila || ayudaAbierta) return;
		volando = partida.alternarVuelo();
		agacharTactil = false;
		bajarTactil = false;
		avisar(volando ? (tactil ? 'Volando · ↑ sube, ↓ baja · ↑ dos veces para bajar' : 'Volando · Espacio sube, Shift baja · F para dejar de volar') : 'Dejaste de volar');
	}

	function saltarTactil(e: PointerEvent) {
		e.preventDefault();
		saltoTactil = true;
		if (dobleSalto.pulsar(performance.now())) alternarVuelo();
	}

	function alSoltar(e: KeyboardEvent) {
		teclas.delete(e.code);
		if (e.code === 'KeyE') soltarAccion();
	}

	function alCambiarCaptura() {
		const ahora = document.pointerLockElement === lienzo;
		if (ahora && !capturado) mirada.capturado();
		if (capturado && !ahora && !mochila) pausar();
		capturado = ahora;
	}

	function alMoverRaton(e: MouseEvent) {
		if (document.pointerLockElement !== lienzo) return;
		const m = mirada.mover(e.movementX, e.movementY, { ancho: innerWidth, alto: innerHeight });
		if (m) girar(m.dx, m.dy, GIRO_RATON);
	}

	// Sobre el lienzo: el ratón captura la mirada y usa sus botones; el dedo arrastra para mirar.
	let dedoMirada: number | null = null;
	let ultimo = { x: 0, y: 0 };

	/** Cursor libre: dónde está el ratón sobre el lienzo, de -1 a 1. */
	function seguirCursor(e: PointerEvent) {
		if (!lienzo || !escena) return;
		const r = lienzo.getBoundingClientRect();
		escena.apuntar({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 });
	}

	function alTocarLienzo(e: PointerEvent) {
		if (e.pointerType === 'mouse') hayRaton = true;
		if (pausa || mochila || ayudaAbierta) return;
		if (e.pointerType === 'mouse' && puntero === 'libre') {
			seguirCursor(e);
			if (e.button === 0) quitarBloque();
			else if (e.button === 2) {
				// No se actúa al apretar: al soltar se sabe si fue clic o giro.
				gesto.empezar(e.clientX, e.clientY);
				lienzo?.setPointerCapture(e.pointerId);
			}
			return;
		}
		if (e.pointerType === 'mouse') {
			if (document.pointerLockElement !== lienzo) return capturar();
			if (e.button === 0) quitarBloque();
			else if (e.button === 2) poner();
			return;
		}
		if (dedoMirada !== null) return;
		dedoMirada = e.pointerId;
		ultimo = { x: e.clientX, y: e.clientY };
		lienzo?.setPointerCapture(e.pointerId);
	}

	function alArrastrarLienzo(e: PointerEvent) {
		if (e.pointerType === 'mouse' && !hayRaton) hayRaton = true;
		if (e.pointerType === 'mouse' && puntero === 'libre') {
			if (pausa || mochila || ayudaAbierta) return;
			const giro = gesto.mover(e.clientX, e.clientY);
			if (giro) girar(giro.dx, giro.dy, GIRO_RATON);
			else seguirCursor(e);
			return;
		}
		if (e.pointerId !== dedoMirada) return;
		girar(e.clientX - ultimo.x, e.clientY - ultimo.y, 0.0065);
		ultimo = { x: e.clientX, y: e.clientY };
	}

	function alSoltarLienzo(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button === 2 && gesto.activo) {
			if (gesto.soltar() === 'accion') poner();
			return;
		}
		if (e.pointerId === dedoMirada) dedoMirada = null;
	}

	function alCancelarLienzo(e: PointerEvent) {
		if (e.pointerType === 'mouse') gesto.cancelar();
		if (e.pointerId === dedoMirada) dedoMirada = null;
	}

	// Botón de acción (Recoger, Examinar, Activar): se revalida al soltar, por dedo.
	function alTocarAccion(e: PointerEvent) {
		if (dedoAccion !== null) return;
		e.preventDefault();
		dedoAccion = e.pointerId;
		apretarAccion();
	}

	function alSoltarAccionTactil(e: PointerEvent) {
		if (e.pointerId !== dedoAccion) return;
		dedoAccion = null;
		soltarAccion();
	}

	function alCancelarAccion(e: PointerEvent) {
		if (e.pointerId !== dedoAccion) return;
		dedoAccion = null;
		apretado = null;
	}

	// Palanca del pulgar izquierdo.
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
		if (pausa || dedoPalanca !== null) return;
		e.preventDefault();
		dedoPalanca = e.pointerId;
		palancaEl?.setPointerCapture(e.pointerId);
		moverPalanca(e);
	}

	function alArrastrarPalanca(e: PointerEvent) {
		if (e.pointerId === dedoPalanca && !pausa) moverPalanca(e);
	}

	function alSoltarPalanca(e: PointerEvent) {
		if (e.pointerId !== dedoPalanca) return;
		dedoPalanca = null;
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
	}
</script>

<svelte:head>
	<title>{nombre} · Myria</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<svelte:window onkeydown={alPulsar} onkeyup={alSoltar} onblur={soltarDedos} />
<svelte:document onmousemove={alMoverRaton} />

<main class="juego pantalla-de-juego" class:pausa class:libre={puntero === 'libre' && hayRaton}>
	<canvas
		bind:this={lienzo}
		aria-label="Vista del mundo {nombre}"
		onpointerdown={alTocarLienzo}
		onpointermove={alArrastrarLienzo}
		onpointerup={alSoltarLienzo}
		onpointercancel={alCancelarLienzo}
		onlostpointercapture={(e) => e.pointerType === 'mouse' && gesto.cancelar()}
		oncontextmenu={(e) => e.preventDefault()}
	></canvas>

	{#if estado === 'error'}
		<div class="fallo">
			<h1>{error}</h1>
			<a class="boton-claro" href={pagina('/mundos')}>Volver a Mis mundos</a>
		</div>
	{:else}
		<header>
			<div class="mundo">
				<strong>{nombre}</strong>
				<small>{estado === 'cargando' ? 'CARGANDO…' : 'ISLA UMBRAL · LOCAL'}</small>
			</div>
			<div class="botones">
				{#if conUmbral}
					<button
						type="button"
						class="modo"
						aria-label="Modo: {modo === 'explorar' ? 'Explorar' : 'Construir'}. Cambiar"
						onclick={() => ((modo = modo === 'explorar' ? 'construir' : 'explorar'), (materiales = false))}
					>
						{modo === 'explorar' ? 'Explorar' : 'Construir'}
					</button>
				{/if}
				<button type="button" class="mochila" aria-label="Mochila (B)" aria-expanded={mochila} onclick={abrirMochila}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V6a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v2M5 9a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM9 13h6" /></svg>
					{#if conUmbral}<b class="cuenta">{tomadas.length}/3</b>{/if}
				</button>
				<button type="button" class="menu" aria-label="Controles" aria-expanded={ayudaAbierta} onclick={() => (soltarDedos(), (ayudaAbierta = true))}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.2v.6M12 18h.01" /></svg>
				</button>
				<button type="button" class="menu" aria-label="Pausa" aria-expanded={pausa} onclick={pausar}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" /></svg>
				</button>
			</div>
		</header>

		{#if volando}<p class="estado-agachado" role="status">Volando</p>
		{:else if agachado}<p class="estado-agachado" role="status">Agachado</p>{/if}
		{#if noCabe}<p class="no-cabe" aria-hidden="true">{noCabe}</p>{/if}

		<span class="mira" aria-hidden="true">
			<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
		</span>

		<p class="aviso" role="status">{aviso}</p>

		{#if accion}
			<p class="accion-pc" aria-hidden="true"><kbd>E</kbd> {accion}</p>
		{/if}

		{#if examen}
			<div class="examen" role="status">
				<p>{examen.texto}</p>
				{#if examen.pista && examen.vista}
					<p class="pista-texto">{PISTAS[examen.pista]}</p>
				{:else if examen.pista}
					<button type="button" onclick={() => examen && (examen = { ...examen, vista: true })}>Pista</button>
				{/if}
				<div class="huecos" aria-label="{tomadas.length} de 3 manzanitas">
					{#each MANZANAS as m (m)}<i class:lleno={tomadas.includes(m)}></i>{/each}
				</div>
			</div>
		{/if}

		{#if fps !== null}<p class="fps">{fps} fps</p>{/if}

		{#if puntero === 'libre'}
			<p class="pista">
				Clic izquierdo · Quitar <span>/</span> Clic derecho · Poner, arrastra para girar <span>/</span> Shift · Agacharse <span>/</span> V · Vista <span>/</span> C · Mira fija
			</p>
		{:else if !capturado}
			<p class="pista">
				WASD · Caminar <span>/</span> Espacio · Saltar <span>/</span> Shift · Agacharse <span>/</span> Clic · Mirar
			</p>
		{:else}
			<p class="pista">
				Clic izquierdo · Quitar <span>/</span> Clic derecho · Poner <span>/</span> E · Usar <span>/</span> V · Vista <span>/</span> C · Cursor <span>/</span> Esc · Pausa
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
			<div class="acciones" class:construir={modo === 'construir' || !conUmbral}>
				{#if conUmbral && modo === 'explorar'}
					<button
						type="button"
						class="accion"
						class:lista={!!accion}
						aria-label={accion ?? 'Nada que usar aquí'}
						onpointerdown={alTocarAccion}
						onpointerup={alSoltarAccionTactil}
						onpointercancel={alCancelarAccion}
						onpointerleave={alCancelarAccion}
					>
						{accion ?? 'Usar'}
					</button>
				{/if}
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
					<button
						type="button"
						class="agachar"
						aria-label="Agacharse"
						aria-pressed={agacharTactil}
						onclick={() => (agacharTactil = !agacharTactil)}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7 7 7-7m-7 7V4" /></svg>
					</button>
				{/if}
				<button
					type="button"
					class:vuelo={volando}
					aria-label={volando ? 'Subir (dos veces: dejar de volar)' : 'Saltar (dos veces: volar)'}
					onpointerdown={saltarTactil}
					onpointerup={() => (saltoTactil = false)}
					onpointercancel={() => (saltoTactil = false)}
					onpointerleave={() => (saltoTactil = false)}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7m-7-7v15" /></svg>
				</button>
				{#if modo === 'construir' || !conUmbral}
					<button type="button" aria-label="Quitar bloque" onclick={quitarBloque}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
					</button>
					<button type="button" aria-label="Poner bloque" onclick={poner}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
					</button>
					<button
						type="button"
						class="material"
						style="--color: {RANURAS[ranura].color}"
						aria-label="Material: {RANURAS[ranura].nombre}. Cambiar"
						aria-expanded={materiales}
						onclick={() => (materiales = !materiales)}
					>
						<i></i>
					</button>
				{/if}
			</div>
		</div>

		{#if materiales}
			<div class="cuadricula" role="group" aria-label="Elegir material">
				{#each RANURAS as m, i (m.id)}
					<button
						type="button"
						class="ranura"
						class:activa={i === ranura}
						style="--color: {m.color}"
						aria-label={m.nombre}
						aria-pressed={i === ranura}
						onclick={() => ((ranura = i), (materiales = false))}
					>
						<i></i><small>{m.nombre}</small>
					</button>
				{/each}
			</div>
		{/if}

		<div class="bandeja" role="group" aria-label="Material para poner">
			{#each RANURAS as m, i (m.id)}
				<button
					type="button"
					class="ranura"
					class:activa={i === ranura}
					style="--color: {m.color}"
					title={m.nombre}
					aria-label={m.nombre}
					aria-pressed={i === ranura}
					onclick={() => (ranura = i)}
				>
					<b>{i + 1}</b><i></i>
				</button>
			{/each}
		</div>
	{/if}
</main>

<dialog bind:this={dialogoMochila} class="dialogo-mochila" aria-labelledby="mochila-titulo" onclose={alCerrarMochila}>
	<h1 id="mochila-titulo">Mochila</h1>
	{#if conUmbral}
		<section class="frutas" aria-label="Manzanitas">
			<div class="huecos grandes">
				{#each MANZANAS as m (m)}<i class:lleno={tomadas.includes(m)} title={NOMBRES_LUGAR[m]}></i>{/each}
			</div>
			<p>
				{#if activo}El portal del arco está abierto.
				{:else if tomadas.length === 3}Manzanitas 3 / 3. Vuelve al arco.
				{:else}Manzanitas {tomadas.length} / 3{/if}
			</p>
			{#each perdidas as m (m)}
				<button type="button" onclick={() => desdeMochila(m)}>Recuperar la manzanita de {NOMBRES_LUGAR[m]}</button>
			{/each}
			{#if tomadas.length === 3 && !activo && junto}
				<button type="button" class="continuar" onclick={() => desdeMochila('arco')}>Activar el arco desde aquí</button>
			{/if}
		</section>
		<fieldset class="calidad modos">
			<legend>Modo</legend>
			{#each [['explorar', 'Explorar'], ['construir', 'Construir']] as const as [valor, texto] (valor)}
				<label>
					<input type="radio" name="modo" value={valor} checked={modo === valor} onchange={() => (modo = valor)} />
					<span>{texto}</span>
				</label>
			{/each}
		</fieldset>
	{:else if umbralFuturo}
		<p>Este mundo guarda progreso de una versión más nueva de Myria. Aquí no se cambia.</p>
	{:else}
		<p>Aquí no hay nada que guardar todavía.</p>
	{/if}
	<button type="button" class="continuar" onclick={cerrarMochila}>Cerrar</button>
</dialog>

<AyudaControles
	bind:abierta={ayudaAbierta}
	listo={estado === 'jugando'}
	datos={{
		tactil,
		volar: true,
		acciones: { primario: 'Quitar', secundario: 'Poner' },
		extra: [
			{ teclas: 'E', texto: 'Usar' },
			{ teclas: 'B', texto: 'Mochila' },
			{ teclas: '1–6', texto: 'Elegir material' }
		]
	}}
/>

<dialog bind:this={dialogoPausa} aria-labelledby="pausa-titulo" onclose={alCerrarPausa}>
	<h1 id="pausa-titulo">En pausa</h1>
	<p>{nombre}</p>
	<!-- svelte-ignore a11y_autofocus -->
	<button type="button" class="continuar" autofocus onclick={continuar}>Continuar</button>
	{#if vista === 'tercera'}
		<button type="button" class="volver" onclick={() => (continuar(), escena?.saludar())}>Saludar (H)</button>
	{/if}
	<div class="opciones">
		<label>
			Sensibilidad de la mirada
			<input type="range" min="0.4" max="2.5" step="0.1" bind:value={sensibilidad} />
		</label>
		<fieldset class="calidad">
			<legend>Vista (V)</legend>
			{#each [['primera', 'Primera persona'], ['tercera', 'Tercera persona']] as const as [valor, texto] (valor)}
				<label>
					<input type="radio" name="vista" value={valor} checked={vista === valor} onchange={() => cambiarVista(valor)} />
					<span>{texto}</span>
				</label>
			{/each}
		</fieldset>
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
		<button type="button" class="volver" onclick={volver}>Volver a Mis mundos</button>
	</div>
	<p class="nota">Tus cambios se guardan solos en este dispositivo.</p>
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

	button {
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

	button:focus-visible {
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

	/* Cursor libre: se apunta con el ratón, sin mira en el centro. */
	.libre canvas {
		cursor: crosshair;
	}

	.libre .mira {
		display: none;
	}

	.estado-agachado,
	.no-cabe {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		padding: 4px 10px;
		border-radius: 999px;
		background: #0b1422d9;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.02em;
		pointer-events: none;
	}

	.estado-agachado {
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + 74px);
		border: 1px solid #e9b23c;
	}

	/* Bajo la mira: por qué no cabe el bloque (con borde a rayas, igual que el fantasma). */
	.no-cabe {
		top: calc(50% + 22px);
		border: 1px dashed #ff8a7a;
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

	.aviso {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 28px);
		padding: 6px 12px;
		border-radius: 10px;
		background: #0b1422eb;
		font-size: 13px;
		text-align: center;
		pointer-events: none;
	}

	.aviso:empty {
		display: none;
	}

	.fps {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		right: max(14px, env(safe-area-inset-right));
		margin: 0;
		font: 12px ui-monospace, monospace;
		pointer-events: none;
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

	.bandeja {
		position: absolute;
		left: 50%;
		bottom: max(16px, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		display: flex;
		gap: 4px;
		padding: 4px;
		background: #0b1422e8;
		border: 1px solid #fff5;
		border-radius: 16px;
	}

	.ranura {
		width: 49px;
		height: 49px;
		position: relative;
		display: grid;
		place-items: center;
		padding: 0;
		background: #203044;
		box-shadow: none;
	}

	.ranura.activa {
		border: 2px solid #f4b81c;
		background: #374658;
	}

	.ranura b {
		position: absolute;
		top: 2px;
		left: 5px;
		font-size: 9px;
	}

	.ranura i {
		background: var(--color);
		width: 19px;
		height: 19px;
		border-radius: 4px;
		box-shadow:
			inset 2px 2px 0 #fff4,
			inset -2px -2px 0 #0004;
		transform: rotate(-10deg);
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
		display: flex;
		align-items: flex-end;
		gap: 8px;
	}

	.acciones.construir {
		display: grid;
		grid-template-columns: repeat(2, 52px);
		gap: 6px;
	}

	.acciones button {
		display: grid;
		place-items: center;
		padding: 0;
		min-width: 52px;
		min-height: 52px;
		touch-action: none;
	}

	/* La acción principal: un círculo grande al alcance del pulgar derecho. */
	.acciones .accion {
		width: 80px;
		height: 80px;
		border-radius: 50%;
		font-weight: 700;
		font-size: 14px;
		opacity: 0.55;
	}

	.acciones .accion.lista {
		opacity: 1;
		background: #e9b23c;
		color: #0b1422;
		border-color: #fff3c4;
	}

	.material i,
	.cuadricula i {
		display: block;
		width: 22px;
		height: 22px;
		border-radius: 5px;
		background: var(--color);
		box-shadow:
			inset 2px 2px 0 #fff4,
			inset -2px -2px 0 #0004;
	}

	.cuadricula {
		position: absolute;
		right: max(14px, env(safe-area-inset-right));
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + 130px);
		display: grid;
		grid-template-columns: repeat(3, 64px);
		gap: 6px;
		padding: 8px;
		background: #0b1422ee;
		border: 1px solid #fff5;
		border-radius: 16px;
	}

	.cuadricula .ranura {
		width: 64px;
		height: 64px;
		display: grid;
		gap: 2px;
		place-items: center;
		align-content: center;
	}

	.cuadricula small {
		font-size: 10px;
	}

	.botones {
		display: flex;
		gap: 8px;
		align-items: flex-start;
	}

	.botones .modo {
		display: none;
		padding: 0 12px;
		font-size: 13px;
		font-weight: 600;
	}

	.mochila {
		position: relative;
		display: grid;
		place-items: center;
		padding: 0;
	}

	.mochila .cuenta {
		position: absolute;
		bottom: -6px;
		right: -6px;
		padding: 1px 5px;
		border-radius: 8px;
		background: #e9b23c;
		color: #0b1422;
		font-size: 10px;
	}

	.accion-pc {
		position: absolute;
		top: calc(50% + 24px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		padding: 5px 10px;
		border-radius: 9px;
		background: #0b1422e0;
		font-size: 13px;
		pointer-events: none;
	}

	kbd {
		display: inline-block;
		min-width: 1.4em;
		padding: 0 4px;
		border-radius: 4px;
		background: #f8f0dc;
		color: #0b1422;
		font: 700 12px/1.4 system-ui, sans-serif;
		text-align: center;
	}

	.examen {
		position: absolute;
		left: 50%;
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + 110px);
		transform: translateX(-50%);
		max-width: min(320px, calc(100% - 28px));
		padding: 10px 14px;
		border-radius: 14px;
		background: #0b1422f0;
		border: 1px solid #d6e4f059;
		text-align: center;
	}

	.examen p {
		margin: 0 0 8px;
	}

	.examen button {
		padding: 0 14px;
		margin-bottom: 8px;
	}

	.pista-texto {
		color: #e2b95e;
	}

	.huecos {
		display: flex;
		gap: 8px;
		justify-content: center;
	}

	.huecos i {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: #4a3f52;
		border: 2px solid #d9c7a3;
	}

	.huecos i.lleno {
		background: #e9b23c;
	}

	.huecos.grandes i {
		width: 26px;
		height: 26px;
	}

	.frutas {
		margin: 12px 0;
		display: grid;
		gap: 8px;
	}

	.frutas p {
		margin: 0;
		text-align: center;
	}

	.frutas button {
		padding: 0 12px;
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

	.volver {
		justify-self: start;
		padding: 0 14px;
		color: #f8f0dc;
	}

	.nota {
		margin: 14px 0 0;
		font-size: 12px;
		color: #9fb0c4;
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

	.boton-claro {
		display: inline-grid;
		place-items: center;
		min-height: 44px;
		padding: 0 16px;
		border-radius: 13px;
		background: #f4b81c;
		color: #0b1422;
		font-weight: 700;
		text-decoration: none;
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

		/* En el celular el material se elige con su botón, en una cuadrícula: sin barra abajo. */
		.bandeja,
		.accion-pc {
			display: none;
		}

		.botones .modo {
			display: block;
		}

		.ranura {
			width: 44px;
			height: 44px;
		}

		.ranura b {
			display: none;
		}
	}

	@media (orientation: landscape) and (min-width: 620px) and (max-height: 550px) and (pointer: coarse) {
		.tactil {
			bottom: max(12px, env(safe-area-inset-bottom));
		}
	}

	.aviso-puntero {
		margin: 0;
		font-size: 0.85rem;
		opacity: 0.85;
	}
</style>
