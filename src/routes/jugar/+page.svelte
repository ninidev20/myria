<script lang="ts">
	// Jugar un mundo de Mis mundos: la isla en primera persona, con los controles del paquete
	// Isla Umbral (escritorio y táctil). Las reglas viven en el núcleo (Partida); esta página solo
	// traduce teclas y toques a la partida, la dibuja y guarda los bloques en este dispositivo.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { MATERIALES, Partida, type Motivo } from '@myria/nucleo';
	import type { Escena } from '#lib/juego/escena.ts';
	import { calidadInicial, type Calidad } from '#lib/juego/calidad.ts';
	import { entradaDe, mirarCon, vectorDePalanca, type Palanca } from '#lib/juego/controles.ts';
	import { almacenIndexedDB, type Almacen } from '#lib/mundos/almacen.ts';
	import { plantillaDe, type MundoGuardado } from '#lib/mundos/mundo.ts';

	const RANURAS = MATERIALES.slice(0, 6);
	const MOTIVOS: Partial<Record<Motivo, string>> = {
		jugador: 'Ahí estás tú: no cabe un bloque.',
		obstaculo: 'Ahí ya hay algo de la isla: no cabe un bloque.',
		ocupado: 'Ese lugar ya tiene un bloque.',
		fuera: 'Ese lugar queda fuera de la isla.',
		protegido: 'El camino de inicio no se puede quitar.'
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
	let calidad = $state<Calidad>('alto');
	let perilla = $state({ x: 0, y: 0 });
	let fps = $state<number | null>(null);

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

		let cerrado = false;
		let cuadro = 0;
		let quitar: (() => void) | undefined;

		(async () => {
			try {
				almacen = almacenIndexedDB();
				mundo = (await almacen.listar()).find((m) => m.id === id);
				if (!mundo) throw new Error('sin-mundo');
				nombre = mundo.nombre;
				const bloques = await almacen.leerBloques(mundo.id);
				partida = new Partida({ bloques, plantilla: plantillaDe(mundo) });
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
			calidad = calidadInicial(parametros.get('calidad'), localStorage.getItem('myria.calidad'), tactil);
			try {
				// El motor 3D llega aparte para que Mis mundos y la portada no lo descarguen. El kit
				// 3D (pasto, nubes, piezas y texturas) llega después, ya con el jugador moviéndose.
				const { crearEscena } = await import('#lib/juego/escena.ts');
				escena = crearEscena(lienzo, partida, calidad);
			} catch {
				estado = 'error';
				error = 'Este navegador no puede dibujar el mundo en 3D (hace falta WebGL 2).';
				return;
			}
			if (cerrado) return escena.destruir();
			estado = 'jugando';
			// Para medir cuánto tarda en poder moverse (pruebas/isla-umbral.mjs).
			performance.mark('myria:jugable');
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
					if (!pausa) {
						partida.mover(entradaDe(teclas, palanca, saltoTactil));
						partida.avanzar(dt);
					}
					const cambios = partida.cambios();
					if (cambios.length) {
						escena.actualizar(cambios);
						guardarPronto();
					}
					escena.dibujar(dt);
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

		return () => {
			cerrado = true;
			cancelAnimationFrame(cuadro);
			quitar?.();
			document.removeEventListener('visibilitychange', alOcultar);
			document.removeEventListener('pointerlockchange', alCambiarCaptura);
			removeEventListener('pagehide', guardarAhora);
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

	async function guardarAhora() {
		clearTimeout(guardado);
		if (!pendiente || !partida || !almacen || !mundo) return;
		pendiente = false;
		try {
			await almacen.guardarBloques(mundo, partida.guardar(), Date.now());
		} catch {
			pendiente = true;
			avisar('No se pudo guardar. Revisa si el navegador tiene espacio.');
		}
	}

	function avisar(texto: string) {
		aviso = texto;
		clearTimeout(avisoReloj);
		avisoReloj = setTimeout(() => (aviso = ''), 2200);
	}

	function poner() {
		if (!partida || pausa) return;
		const r = partida.poner(RANURAS[ranura].id);
		if (!r.ok && MOTIVOS[r.motivo]) avisar(MOTIVOS[r.motivo]!);
	}

	function quitarBloque() {
		if (!partida || pausa) return;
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
		teclas.clear();
		palanca = { x: 0, y: 0 };
		perilla = { x: 0, y: 0 };
		saltoTactil = false;
		if (document.pointerLockElement) document.exitPointerLock();
		dialogoPausa?.showModal();
		guardarAhora();
	}

	function continuar() {
		dialogoPausa?.close();
	}

	function elegirCalidad(nueva: Calidad) {
		calidad = nueva;
		localStorage.setItem('myria.calidad', nueva);
		escena?.cambiarCalidad(nueva);
	}

	function alCerrarPausa() {
		pausa = false;
		localStorage.setItem('myria.sensibilidad', String(sensibilidad));
	}

	async function volver() {
		await guardarAhora();
		goto('/mundos');
	}

	function capturar() {
		if (!lienzo || pausa || document.pointerLockElement) return;
		// Chrome devuelve una promesa; si se niega (p. ej. justo tras soltarla), se pide otro clic.
		const pedido = lienzo.requestPointerLock() as unknown as Promise<void> | undefined;
		pedido?.catch?.(() => {});
	}

	// Teclado y ratón.
	function alPulsar(e: KeyboardEvent) {
		if (estado !== 'jugando' || pausa) return;
		if (e.target instanceof HTMLInputElement) return;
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
		if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
		teclas.add(e.code);
	}

	function alSoltar(e: KeyboardEvent) {
		teclas.delete(e.code);
	}

	function alCambiarCaptura() {
		const ahora = document.pointerLockElement === lienzo;
		if (capturado && !ahora) pausar();
		capturado = ahora;
	}

	function alMoverRaton(e: MouseEvent) {
		if (document.pointerLockElement === lienzo) girar(e.movementX, e.movementY, 0.0024);
	}

	// Sobre el lienzo: el ratón captura la mirada y usa sus botones; el dedo arrastra para mirar.
	let dedoMirada: number | null = null;
	let ultimo = { x: 0, y: 0 };

	function alTocarLienzo(e: PointerEvent) {
		if (pausa) return;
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
		if (e.pointerId !== dedoMirada) return;
		girar(e.clientX - ultimo.x, e.clientY - ultimo.y, 0.0065);
		ultimo = { x: e.clientX, y: e.clientY };
	}

	function alSoltarLienzo(e: PointerEvent) {
		if (e.pointerId === dedoMirada) dedoMirada = null;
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

<svelte:window onkeydown={alPulsar} onkeyup={alSoltar} onblur={() => teclas.clear()} />
<svelte:document onmousemove={alMoverRaton} />

<main class="juego" class:pausa>
	<canvas
		bind:this={lienzo}
		aria-label="Vista del mundo {nombre}"
		onpointerdown={alTocarLienzo}
		onpointermove={alArrastrarLienzo}
		onpointerup={alSoltarLienzo}
		onpointercancel={alSoltarLienzo}
		oncontextmenu={(e) => e.preventDefault()}
	></canvas>

	{#if estado === 'error'}
		<div class="fallo">
			<h1>{error}</h1>
			<a class="boton-claro" href="/mundos">Volver a Mis mundos</a>
		</div>
	{:else}
		<header>
			<div class="mundo">
				<strong>{nombre}</strong>
				<small>{estado === 'cargando' ? 'CARGANDO…' : 'ISLA UMBRAL · LOCAL'}</small>
			</div>
			<button type="button" class="menu" aria-label="Pausa" aria-expanded={pausa} onclick={pausar}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" /></svg>
			</button>
		</header>

		<span class="mira" aria-hidden="true">
			<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
		</span>

		<p class="aviso" role="status">{aviso}</p>

		{#if fps !== null}<p class="fps">{fps} fps</p>{/if}

		{#if !capturado}
			<p class="pista">
				WASD · Caminar <span>/</span> Espacio · Saltar <span>/</span> Clic · Mirar
			</p>
		{:else}
			<p class="pista">
				Clic izquierdo · Quitar <span>/</span> Clic derecho · Poner <span>/</span> Esc · Pausa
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
				<button
					type="button"
					aria-label="Saltar"
					onpointerdown={(e) => (e.preventDefault(), (saltoTactil = true))}
					onpointerup={() => (saltoTactil = false)}
					onpointercancel={() => (saltoTactil = false)}
					onpointerleave={() => (saltoTactil = false)}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7m-7-7v15" /></svg>
				</button>
				<button type="button" aria-label="Quitar bloque" onclick={quitarBloque}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
				</button>
				<button type="button" aria-label="Poner bloque" onclick={poner}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
				</button>
			</div>
		</div>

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

<dialog bind:this={dialogoPausa} aria-labelledby="pausa-titulo" onclose={alCerrarPausa}>
	<h1 id="pausa-titulo">En pausa</h1>
	<p>{nombre}</p>
	<!-- svelte-ignore a11y_autofocus -->
	<button type="button" class="continuar" autofocus onclick={continuar}>Continuar</button>
	<div class="opciones">
		<label>
			Sensibilidad de la mirada
			<input type="range" min="0.4" max="2.5" step="0.1" bind:value={sensibilidad} />
		</label>
		<fieldset class="calidad">
			<legend>Calidad de imagen</legend>
			{#each [['bajo', 'Baja'], ['medio', 'Media'], ['alto', 'Alta']] as const as [valor, texto] (valor)}
				<label>
					<input type="radio" name="calidad" value={valor} checked={calidad === valor} onchange={() => elegirCalidad(valor)} />
					<span>{texto}</span>
				</label>
			{/each}
		</fieldset>
		<button type="button" class="volver" onclick={volver}>Volver a Mis mundos</button>
	</div>
	<p class="nota">Tus cambios se guardan solos en este dispositivo.</p>
</dialog>

<style>
	:global(html:has(.juego)),
	:global(body:has(.juego)) {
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
		display: grid;
		grid-template-columns: repeat(2, 44px);
		gap: 5px;
	}

	.acciones button {
		display: grid;
		place-items: center;
		padding: 0;
		touch-action: none;
	}

	.acciones button:first-child {
		grid-column: 2;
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

	.calidad label {
		flex: 1;
		display: block;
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
			bottom: calc(max(12px, env(safe-area-inset-bottom)) + 66px);
			justify-content: space-between;
			align-items: flex-end;
			pointer-events: none;
		}

		.tactil > * {
			pointer-events: auto;
		}

		.bandeja {
			bottom: max(12px, env(safe-area-inset-bottom));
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
</style>
