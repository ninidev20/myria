<script lang="ts">
	// Castillo de la Última Campana (paquete 03 de Arais): una sala en tercera persona. Primero la
	// horda de duendes (tres oleadas), después el Guardián del Andén. Se juega solo en este equipo:
	// la sala se simula aquí a 60 pasos por segundo y a la mesa solo llega el resultado.
	//
	// Caer no castiga: te levantas en la misma sala (la oleada vuelve a empezar, el sello del
	// guardián se queda donde iba). Todo golpe se anuncia en el piso y en la barra de arriba.
	import { onMount } from 'svelte';
	import {
		avisoGuardian,
		nuevoCastillo,
		OLEADAS,
		pasoCastillo,
		SELLO_GUARDIAN,
		VIDA_HEROE,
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
	import Espera from '../vista/Espera.svelte';
	import type { PropsJuego } from '../juegos';

	let { sesion, enlace, modo, salir }: PropsJuego = $props();

	const PASO = 1 / 60;
	const titulo = 'Castillo de la Última Campana';

	// svelte-ignore state_referenced_locally
	const s = sesion;
	let mesa = $state<VistaMesa | null>(s.mesa());
	const ronda = $derived(mesa?.fase === 'ronda' ? (mesa.estado as EstadoRondaCastillo | null) : null);
	const espera = $derived(!mesa || mesa.fase === 'espera');

	let lienzo = $state<HTMLCanvasElement>();
	let palancaEl = $state<HTMLDivElement>();
	let escena: EscenaCastillo | undefined;
	let tactil = $state(false);
	let ayudaAbierta = $state(false);
	let pausa = $state(false);
	let cargado = $state(0);

	// La sala que se ve (se copia a $state solo lo que pinta el HUD).
	let sala: Castillo = nuevoCastillo();
	let hud = $state(resumen(sala));
	let aviso = $state('');
	let avisoHasta = 0;
	let rondaVista = -1;
	let enviado = false;

	function resumen(c: Castillo) {
		return {
			fase: c.fase,
			vida: c.heroe.vida,
			caido: c.heroe.accion === 'caido',
			oleada: c.oleada,
			sello: c.guardian.sello,
			guardian: c.fase === 'duelo' ? avisoGuardian(c.guardian) : null,
			segundos: Math.floor(c.t)
		};
	}

	// --- Entrada: teclado, mouse y pantalla táctil. ---
	const teclas = new Set<string>();
	let palanca = $state({ x: 0, y: 0 });
	let perilla = $state({ x: 0, y: 0 });
	let pedido: { tajo?: boolean; esquiva?: boolean; parada?: boolean } = {};

	function pedir(que: 'tajo' | 'esquiva' | 'parada') {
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
		const e: EntradaCastillo = { x, z, ...pedido };
		pedido = {};
		return e;
	}

	function alPulsar(e: KeyboardEvent) {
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
		else if (e.code === 'KeyK' || e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') pedir('esquiva');
		else if (e.code === 'KeyL') pedir('parada');
		else return;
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
	}

	function alClic(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		if (e.button === 0) pedir('tajo');
		else if (e.button === 2) pedir('parada');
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

	// --- Lo que pasó en cada paso, en palabras cortas. ---
	const TEXTO: Partial<Record<Suceso['t'], string>> = {
		caes: 'Caíste. Te levantas en un momento.',
		'te-levantas': 'De pie otra vez.',
		parada: '¡Parada! El guardián quedó aturdido.',
		rebota: 'Rebota: espera a que se reponga.',
		esquivaste: 'Esquivado.',
		fin: '¡El guardián cayó!'
	};

	function contar(sucesos: Suceso[], ahora: number) {
		for (const su of sucesos) {
			let texto = TEXTO[su.t];
			if (su.t === 'oleada') texto = `Oleada ${su.n} de ${OLEADAS.length}`;
			if (su.t === 'sello') texto = su.quedan > 0 ? `Le quedan ${su.quedan} al sello` : undefined;
			if (texto) {
				aviso = texto;
				avisoHasta = ahora + 1800;
			}
		}
	}

	function nuevaRonda() {
		sala = nuevoCastillo();
		hud = resumen(sala);
		enviado = false;
		aviso = 'Oleada 1 de 3';
		avisoHasta = performance.now() + 1800;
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

		function vuelta(ahora: number) {
			if (!vivo) return;
			cuadro = requestAnimationFrame(vuelta);
			const dt = Math.min(0.1, (ahora - antes) / 1000);
			antes = ahora;
			let moviendo = false;
			if (jugando()) {
				sobra += dt;
				let pasos = 0;
				while (sobra >= PASO && pasos < 6) {
					const e = entrada();
					moviendo = Math.hypot(e.x, e.z) > 0.15;
					pasoCastillo(sala, e, PASO);
					contar(sala.sucesos, ahora);
					sobra -= PASO;
					pasos += 1;
				}
				if (pasos === 6) sobra = 0;
				const r = resumen(sala);
				if (r.fase === 'duelo' && hud.fase === 'horda') {
					aviso = 'El guardián despierta. Pégale cuando se reponga.';
					avisoHasta = ahora + 3000;
				}
				if (r.vida !== hud.vida || r.fase !== hud.fase || r.oleada !== hud.oleada || r.sello !== hud.sello || r.guardian !== hud.guardian || r.segundos !== hud.segundos || r.caido !== hud.caido)
					hud = r;
				if (sala.fase === 'fin' && !enviado) {
					enviado = true;
					s.accion({ t: 'fin', segundos: Math.round(sala.t), caidas: sala.caidas });
				}
			} else {
				sobra = 0;
			}
			if (aviso && ahora > avisoHasta) aviso = '';
			cargado = escena?.progreso() ?? 0;
			escena?.dibujar(sala, moviendo, jugando() ? dt : 0);
		}
		cuadro = requestAnimationFrame(vuelta);

		return () => {
			vivo = false;
			cancelAnimationFrame(cuadro);
			medir.disconnect();
			document.removeEventListener('visibilitychange', ocultar);
			quitar();
			escena?.dispose();
		};
	});

	const ayuda: DatosAyuda = $derived({
		tactil,
		vistaFija: true,
		acciones: { primario: 'Tajo', secundario: 'Parada' },
		mover: [
			{ teclas: 'WASD o flechas', texto: 'Moverte' },
			{ teclas: 'J o clic izquierdo', texto: 'Tajo (encadena hasta tres)' },
			{ teclas: 'K, Espacio o Shift', texto: 'Esquiva: pasas a través del golpe' },
			{ teclas: 'L o clic derecho', texto: 'Parada: justo antes del golpe del guardián lo aturde' }
		],
		moverTactil: [
			{ teclas: 'Palanca', texto: 'Moverte' },
			{ teclas: 'Tajo', texto: 'Ataca adelante (encadena hasta tres)' },
			{ teclas: 'Esquiva', texto: 'Pasas a través del golpe' },
			{ teclas: 'Parada', texto: 'Justo antes del golpe del guardián lo aturde' }
		]
	});

	const AVISOS = [
		['prepara', 'Prepara'],
		['golpe', 'Golpe'],
		['repone', 'Se repone']
	] as const;

	const reloj = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
</script>

<svelte:window onkeydown={alPulsar} onkeyup={alSoltar} onblur={soltarTodo} />

<main class="castillo pantalla-de-juego">
	<canvas
		bind:this={lienzo}
		aria-label="Sala del castillo"
		onpointerdown={alClic}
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
						<div><dt>Horda</dt><dd>Tres oleadas de duendes. El anillo ámbar avisa que van a golpear.</dd></div>
						<div><dt>Guardián</dt><dd>Barre todo a su alrededor. Le haces daño cuando se repone o si lo aturdes con una parada.</dd></div>
						<div><dt>Si caes</dt><dd>Te levantas en la misma sala. Nada se pierde.</dd></div>
					</dl>
					<p class="nota">En PC: WASD mueve, J o clic izquierdo da un tajo, K o Espacio esquiva, L o clic derecho para. En el celular: palanca y tres botones.</p>
					<p class="nota">Todavía sin sonido.</p>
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
			{:else}
				<div class="etapa sello" aria-label="Sello del guardián: {hud.sello} de {SELLO_GUARDIAN}">
					<span>Sello</span>
					<span class="barra"><span style="width: {(100 * hud.sello) / SELLO_GUARDIAN}%"></span></span>
				</div>
			{/if}
			<p class="tiempo">{reloj(hud.segundos)}</p>
			<div class="botones-arriba">
				<button type="button" onclick={() => (ayudaAbierta = true)}>Controles</button>
				<button type="button" onclick={() => (pausa = true)} aria-label="Pausa">❚❚</button>
			</div>
		</header>

		{#if hud.fase === 'duelo'}
			<ol class="ritmo" aria-label="Qué hace el guardián">
				{#each AVISOS as [clave, texto] (clave)}
					<li class={clave} class:activo={hud.guardian === clave || (clave === 'repone' && hud.guardian === 'aturdido')}>
						{clave === 'repone' && hud.guardian === 'aturdido' ? 'Aturdido' : texto}
					</li>
				{/each}
			</ol>
		{/if}

		<p class="aviso" role="status">{aviso}</p>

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
					<button type="button" class="parada" onpointerdown={(e) => (e.preventDefault(), pedir('parada'))}>Parada</button>
					<button type="button" class="esquiva" onpointerdown={(e) => (e.preventDefault(), pedir('esquiva'))}>Esquiva</button>
					<button type="button" class="tajo" onpointerdown={(e) => (e.preventDefault(), pedir('tajo'))}>Tajo</button>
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

	.sello {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.barra {
		display: block;
		width: 110px;
		height: 8px;
		border-radius: 4px;
		background: #ffffff26;
		overflow: hidden;
	}

	.barra span {
		display: block;
		height: 100%;
		background: #7fe0b8;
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

	.ritmo {
		position: absolute;
		top: calc(max(10px, env(safe-area-inset-top)) + 52px);
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
		pointer-events: none;
	}

	.ritmo li {
		padding: 4px 10px;
		border-radius: 8px;
		background: #150f22d9;
		color: #9d93b2;
		font-size: 13px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		border: 2px solid transparent;
	}

	.ritmo li.prepara.activo {
		color: #1b1626;
		background: #f2b84b;
	}

	.ritmo li.golpe.activo {
		color: #1b1626;
		background: #ff6b5a;
	}

	.ritmo li.repone.activo {
		color: #1b1626;
		background: #7fe0b8;
	}

	.aviso {
		position: absolute;
		top: calc(max(10px, env(safe-area-inset-top)) + 92px);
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
</style>
