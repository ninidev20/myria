<script lang="ts">
	// Buscaminas cooperativo, en pantalla. El tablero es el piso de la arena: caminar no abre nada.
	// Se pide revelar o marcar la casilla apuntada y se dibuja lo que la mesa confirma (las minas
	// no llegan aquí hasta que termina la ronda). La arena es nueva y no toca mundos guardados.
	import { onMount } from 'svelte';
	import {
		arenaBuscaminas,
		BUSCAMINAS_POR_DEFECTO,
		casillaDeBloque,
		esquinaDeCasilla,
		materialDeCasilla,
		minasSinMarcar,
		MINA,
		Partida,
		TAM,
		TAPADA,
		type ConfigBuscaminas,
		type EstadoBuscaminas,
		type EstadoTutorial,
		type VistaMesa
	} from '@myria/nucleo';
	import type { Escena, Marca, Pieza, Rotulo } from '#lib/juego/escena.ts';
	import { COLORES_AVATAR } from '#lib/juego/avatar.ts';
	import Explorador from '../vista/Explorador.svelte';
	import Espera from '../vista/Espera.svelte';
	import type { PropsJuego } from '../juegos';
	import { reloj } from '../tiempo';
	import { crearPoses } from '../poses';

	let { sesion, enlace, modo, salir }: PropsJuego = $props();

	/** Colores de los números: oscuros, con borde claro, distintos entre sí. */
	const TINTA = ['', '#1d4fb8', '#17733a', '#b3261e', '#3f2a96', '#7c2d0c', '#0c6a6e', '#222222', '#5a5a5a'];

	// svelte-ignore state_referenced_locally
	const s = sesion;
	let mesa = $state<VistaMesa | null>(s.mesa());
	let ahora = $state(Date.now());
	let aviso = $state('');
	let apuntada = $state<number | null>(null);
	let escena: Escena | undefined;
	let tactil = $state(false);

	const estado = $derived(mesa?.fase === 'ronda' ? (mesa.estado as EstadoBuscaminas | null) : null);
	const config = $derived({ ...BUSCAMINAS_POR_DEFECTO, ...((mesa?.config ?? {}) as Partial<ConfigBuscaminas>) });
	const juego = $derived(!!estado && mesa!.enRonda.includes(s.yo));
	const espera = $derived(!mesa || mesa.fase === 'espera');
	const apodos = $derived(new Map(mesa?.jugadores.map((j) => [j.id, j]) ?? []));
	/** Solo en «Aprende a jugar»: el paso en que va y su casilla resaltada. */
	const tutorial = $derived((estado as (EstadoBuscaminas & { tutorial?: EstadoTutorial }) | null)?.tutorial ?? null);
	const segundos = $derived(estado ? Math.max(0, Math.floor(((estado.fase === 'fin' ? estado.final : ahora) - estado.inicio) / 1000)) : 0);

	// El tamaño del tablero es el de la variante y no cambia mientras dure esta pantalla.
	// svelte-ignore state_referenced_locally
	const lado = config.lado;
	const partida = new Partida({ armada: arenaBuscaminas(lado), permiso: () => false });

	// --- La mesa manda: el piso de cada casilla se pinta según lo que llegó. ---
	let pintadas: number[] = new Array(lado * lado).fill(TAPADA);

	function sincronizar() {
		const casillas = estado?.casillas ?? pintadas.map(() => TAPADA);
		for (let i = 0; i < casillas.length && i < pintadas.length; i++) {
			if (casillas[i] === pintadas[i]) continue;
			const { x, z } = esquinaDeCasilla(lado, i);
			const m = materialDeCasilla(casillas[i]);
			for (let dx = 0; dx < TAM; dx++) for (let dz = 0; dz < TAM; dz++) partida.aplicarCelda(x + dx, 0, z + dz, m);
		}
		pintadas = casillas.slice();
		dibujarTablero();
	}

	function centro(i: number) {
		const { x, z } = esquinaDeCasilla(lado, i);
		return { x: x + TAM / 2, z: z + TAM / 2 };
	}

	function dibujarTablero() {
		if (!escena) return;
		const rotulos: Rotulo[] = [];
		const piezas: Pieza[] = [];
		if (estado) {
			estado.casillas.forEach((v, i) => {
				const c = centro(i);
				if (v > 0) rotulos.push({ x: c.x, y: 1, z: c.z, texto: String(v), color: TINTA[v], tam: 1.6 });
				else if (v === MINA)
					piezas.push({ tipo: 'mina', x: c.x, y: 1, z: c.z, color: estado.estallo?.i === i ? '#e2452f' : '#2b2535' });
			});
			for (const [k, quien] of Object.entries(estado.banderas)) {
				const i = Number(k);
				const c = centro(i);
				const color = COLORES_AVATAR[(apodos.get(quien)?.color ?? 0) % COLORES_AVATAR.length];
				piezas.push({ tipo: 'bandera', x: c.x - 0.3, y: 1, z: c.z + 0.3, color });
				// Al perder se ven las banderas que estaban mal puestas.
				if (estado.resultado === 'perdio' && estado.casillas[i] !== MINA)
					rotulos.push({ x: c.x, y: 1, z: c.z, texto: '✕', color: '#c62f22', tam: 1.4 });
			}
		}
		escena.rotulos(rotulos);
		escena.piezas(piezas);
		marcarApuntada();
	}

	function marcarApuntada() {
		if (!escena) return;
		const marcas: Marca[] = [];
		// En el tutorial, la casilla del paso lleva un marco dorado que no se mueve.
		if (tutorial && tutorial.paso !== 'fin') {
			const o = esquinaDeCasilla(lado, tutorial.objetivo);
			marcas.push({ x0: o.x - 0.15, z0: o.z - 0.15, ancho: TAM + 0.3, fondo: TAM + 0.3, y: 1.12, color: 0, tono: '#F4B81C', grueso: true });
		}
		if (apuntada !== null) {
			const { x, z } = esquinaDeCasilla(lado, apuntada);
			// El marco flota un poco: se ve encima del césped de las casillas tapadas.
			marcas.push({ x0: x, z0: z, ancho: TAM, fondo: TAM, y: 1.14, color: 0, tono: '#F8F0DC', grueso: true });
		}
		escena.marcas(marcas);
	}

	onMount(() => {
		tactil = matchMedia('(pointer: coarse)').matches;
		const quitar = s.alCambiar(() => {
			mesa = s.mesa();
			sincronizar();
		});
		sincronizar();
		const tic = reloj(() => (ahora = Date.now() + s.desfase()), 500);
		return () => {
			quitar();
			tic();
		};
	});

	// --- Cada cuadro: poses, y la casilla que se apunta (solo el piso del tablero cuenta). ---
	const poses = crearPoses(s, partida);
	function alCuadro(_dt: number, e: Escena) {
		poses(e, apodos);
		const obj = espera ? null : partida.objetivo();
		const i = obj && obj.celda[1] === 0 ? casillaDeBloque(lado, obj.celda[0], obj.celda[2]) : null;
		if (i !== apuntada) {
			apuntada = i;
			marcarApuntada();
		}
	}

	let avisoReloj: ReturnType<typeof setTimeout> | undefined;
	function avisar(texto: string) {
		aviso = texto;
		clearTimeout(avisoReloj);
		avisoReloj = setTimeout(() => (aviso = ''), 2200);
	}

	function puedeJugar(): number | null {
		if (!estado || estado.fase !== 'juego' || !juego) return null;
		if (apuntada === null) {
			avisar('Apunta a una casilla del tablero.');
			return null;
		}
		if (estado.casillas[apuntada] !== TAPADA) {
			avisar('Esa casilla ya está abierta.');
			return null;
		}
		return apuntada;
	}

	function revelar() {
		const i = puedeJugar();
		if (i === null) return;
		if (estado!.banderas[i] !== undefined) return avisar('Tiene bandera: quítala primero con «Bandera».');
		s.accion({ t: 'revelar', i });
	}

	function bandera() {
		const i = puedeJugar();
		if (i === null) return;
		s.accion({ t: 'bandera', i });
	}

	function alTecla(e: KeyboardEvent) {
		if (e.key === 'f' || e.key === 'F') {
			bandera();
			return true;
		}
		return false;
	}

	const nombre = (id: string) => (id === s.yo ? 'Tú' : (apodos.get(id)?.apodo ?? 'Alguien'));
	const tiempo = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
	const titulo = $derived(config.titulo || 'Buscaminas cooperativo');

	/** Lo que hay en la casilla apuntada, dicho en palabras (también para lectores de pantalla). */
	const lectura = $derived.by(() => {
		if (!estado || apuntada === null) return '';
		const v = estado.casillas[apuntada];
		const quien = estado.banderas[apuntada];
		if (quien !== undefined) return `Bandera de ${nombre(quien) === 'Tú' ? 'ti' : nombre(quien)}`;
		if (v === TAPADA) return 'Casilla tapada';
		if (v === MINA) return estado.estallo?.i === apuntada ? 'La mina que estalló' : 'Mina';
		if (v === 0) return 'Sin minas alrededor';
		return v === 1 ? '1 mina alrededor' : `${v} minas alrededor`;
	});
</script>

<Explorador
	{partida}
	{titulo}
	etiqueta={tutorial ? 'ESTRATEGIA · APRENDE A JUGAR' : modo === 'solo' ? 'ESTRATEGIA · SOLO' : 'ESTRATEGIA · PARTIDA POR ENLACE'}
	acciones={{ primario: 'Revelar', secundario: 'Bandera' }}
	primario={revelar}
	secundario={bandera}
	{alTecla}
	alEscena={(e) => ((escena = e), dibujarTablero())}
	{alCuadro}
	quieto={espera}
>
	{#snippet botones()}
		{#if estado?.fase === 'juego' && juego}
			<button type="button" class="grande grande revelar" onclick={revelar}>Revelar</button>
			<button type="button" class="grande grande" onclick={bandera}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V4m0 1 11 4-11 4" /></svg>Bandera
			</button>
		{/if}
	{/snippet}

	{#snippet menu()}
		<button type="button" class="salir" onclick={salir}>Salir de la partida</button>
	{/snippet}

	{#snippet hud()}
		<p class="aviso" role="status">{aviso}</p>

		{#if espera && mesa}
			<div class="capa">
				<Espera {sesion} {mesa} {enlace} {modo} {titulo} {salir}>
					{#snippet detalles()}
						<dl class="datos">
							<div><dt>Tablero</dt><dd>{config.lado} × {config.lado} casillas en el piso</dd></div>
							<div><dt>Minas</dt><dd>{config.minas}, la primera casilla siempre es segura</dd></div>
							<div><dt>Equipo</dt><dd>hasta {mesa?.max ?? 4}: se gana o se pierde juntos</dd></div>
						</dl>
						<p class="nota">Caminar sobre el tablero no abre nada. Apunta a una casilla y elige Revelar o Bandera.</p>
					{/snippet}
				</Espera>
			</div>
		{:else if estado}
			{#if !juego}
				<p class="cinta abajo">La ronda ya empezó: entras en la siguiente. Mientras, puedes mirar.</p>
			{/if}

			{#if !tutorial}
			<div class="cinta marcador" role="status" aria-label="Minas sin marcar: {minasSinMarcar(estado)}. Tiempo: {tiempo(segundos)}">
				<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V4m0 1 11 4-11 4" /></svg>{minasSinMarcar(estado)}</span>
				<strong>{tiempo(segundos)}</strong>
			</div>
			{/if}

			{#if tutorial}
				{@const numero = ['revelar', 'leer', 'marcar', 'segura'].indexOf(tutorial.paso) + 1}
				<section class="panel lateral tutorial" aria-labelledby="tutorial-titulo" aria-live="polite">
					{#if numero}<p class="paso">Paso {numero} de 4</p>{/if}
					{#if tutorial.paso === 'revelar'}
						{#if apuntada === tutorial.objetivo}
							<h2 id="tutorial-titulo">¡Ahí! Ahora revélala</h2>
							<p>{tactil ? 'Toca el botón Revelar.' : 'Haz clic izquierdo.'} Al abrirla verás números en el piso.</p>
						{:else}
							<h2 id="tutorial-titulo">Apunta a la casilla dorada</h2>
							<p>
								Camina hasta el tablero y apunta a la casilla con el marco dorado.
								{tactil ? 'Mueve la vista arrastrando el dedo; camina con la palanca.' : 'Mira con el mouse y camina con WASD.'}
								Caminar encima no abre nada.
							</p>
						{/if}
					{:else if tutorial.paso === 'leer'}
						<h2 id="tutorial-titulo">Lee el número</h2>
						<p>
							El número del marco dice cuántas minas tocan su casilla. Mira las 8 de alrededor, también las diagonales. ¿Cuántas
							siguen tapadas (verdes)?
						</p>
						<div class="cuentas" role="group" aria-label="Casillas tapadas alrededor">
							{#each [0, 1, 2, 3] as n (n)}
								<button type="button" onclick={() => s.accion({ t: 'contar', n })}>{n}</button>
							{/each}
						</div>
					{:else if tutorial.paso === 'marcar'}
						<h2 id="tutorial-titulo">Marca la mina</h2>
						<p>
							El 1 solo toca una casilla tapada, así que esa es la mina. Apúntala y ponle bandera:
							{tactil ? 'toca el botón Bandera.' : 'clic derecho o la tecla F.'}
						</p>
					{:else if tutorial.paso === 'segura'}
						<h2 id="tutorial-titulo">Abre la casilla segura</h2>
						<p>
							Este 1 ya tiene su mina con bandera. Su otra casilla tapada no puede tener mina: búscala y revélala
							{tactil ? 'con el botón Revelar.' : 'con clic izquierdo.'}
						</p>
					{:else}
						<h2 id="tutorial-titulo">¡Ya sabes jugar!</h2>
						<p>Revelas, cuentas las vecinas, marcas lo que es mina y abres lo seguro. En el juego de verdad hay reloj y las minas sí estallan.</p>
						<div class="fila">
							<button type="button" class="principal" onclick={salir}>Ir a jugar</button>
							<button type="button" onclick={() => s.accion({ t: 'repetir' })}>Repetir el tutorial</button>
						</div>
					{/if}
					{#if tutorial.error}<p class="error" role="alert">{tutorial.error}</p>{/if}
				</section>
			{/if}

			{#if lectura && estado.fase === 'juego'}
				<p class="lectura" aria-live="polite">{lectura}</p>
			{/if}

			{#if estado.fase === 'fin'}
				<section class="panel lateral" aria-labelledby="fin-titulo" aria-live="polite">
					<h2 id="fin-titulo">
						{#if estado.resultado === 'gano'}
							¡Tablero limpio!
						{:else}
							¡Boom! {estado.estallo ? `${nombre(estado.estallo.quien)} abrió una mina` : 'Una mina'}
						{/if}
					</h2>
					<p class="nota">
						{#if estado.resultado === 'gano'}
							{modo === 'solo' ? 'Lo resolviste' : 'Lo resolvieron en equipo'} en {tiempo(segundos)}.
						{:else}
							Las minas quedaron a la vista. Las banderas mal puestas tienen una ✕.
						{/if}
					</p>
					<div class="fila">
						{#if s.esAnfitrion}
							<button type="button" class="principal" onclick={() => s.revancha()}>Otro tablero</button>
							{#if modo !== 'solo'}<button type="button" onclick={() => s.aLaEspera()}>Volver a esperar</button>{/if}
						{:else}
							<p class="nota">Esperando a que {nombre(mesa?.anfitrion ?? '')} elija otro tablero.</p>
						{/if}
						<button type="button" onclick={salir}>Salir</button>
					</div>
				</section>
			{/if}
		{/if}
	{/snippet}
</Explorador>

<style>
	.aviso {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 104px);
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

	.capa {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 70px 14px 14px;
		overflow: auto;
		background: #0b142266;
	}

	.datos {
		display: grid;
		gap: 4px;
		margin: 0;
	}

	.datos div {
		display: flex;
		gap: 8px;
	}

	.datos dt {
		min-width: 5.5em;
		color: #9fb0c4;
	}

	.datos dd {
		margin: 0;
	}

	.cinta {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 28px);
		padding: 6px 14px;
		border-radius: 12px;
		background: #0b1422eb;
		border: 1px solid #d6e4f059;
		font-size: 13px;
		text-align: center;
		pointer-events: none;
	}

	.cinta.abajo {
		top: calc(max(13px, env(safe-area-inset-top)) + 104px);
	}

	.marcador {
		display: flex;
		gap: 16px;
		align-items: center;
		white-space: nowrap;
	}

	.marcador span {
		display: flex;
		align-items: center;
		gap: 4px;
		font: 700 18px ui-monospace, monospace;
	}

	.marcador strong {
		font: 700 20px ui-monospace, monospace;
		color: #f4b81c;
	}

	svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* La lectura de la casilla apuntada, a la altura de la vista, justo bajo la mira. */
	.lectura {
		position: absolute;
		top: calc(50% + 26px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		padding: 4px 10px;
		border-radius: 8px;
		background: #0b1422d9;
		color: #fbf6e8;
		font-size: 15px;
		font-weight: 600;
		white-space: nowrap;
		pointer-events: none;
	}

	.tutorial h2 {
		margin: 0 0 6px;
	}

	.tutorial p {
		margin: 0 0 8px;
		line-height: 1.4;
	}

	.paso {
		color: #f4b81c;
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.cuentas {
		display: flex;
		gap: 8px;
	}

	.cuentas button {
		flex: 1;
		min-height: 48px;
		font: 700 20px ui-monospace, monospace;
	}

	.error {
		padding: 8px 10px;
		border-radius: 8px;
		background: #5c1d17;
		border: 1px solid #e2452f;
	}

	.lateral {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 104px);
		right: max(14px, env(safe-area-inset-right));
		width: min(340px, calc(100vw - 28px));
	}

	/* Acciones grandes en el celular: ocupan las dos columnas, con texto. */
	.grande.grande {
		grid-column: span 2;
		display: flex;
		gap: 8px;
		justify-content: center;
		align-items: center;
		min-height: 60px;
		padding: 0 16px;
		font-size: 17px;
		font-weight: 700;
	}

	.revelar.revelar {
		background: #f4b81c;
		color: #0b1422;
		border-color: #fff3c4;
	}

	@media (max-width: 750px), (pointer: coarse) {
		.lateral {
			top: auto;
			right: auto;
			left: 50%;
			transform: translateX(-50%);
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 200px);
			max-height: 45vh;
			overflow: auto;
		}
	}
</style>
