<script lang="ts">
	import { skinFaro } from '../../juego/arte-faro';
	// Vuelta al Faro, en pantalla. Cada quien conduce su coche aquí mismo (sin esperar a la red) y
	// avisa al anfitrión cuando cruza la puerta que sigue; las vueltas y el orden los decide la mesa.
	// La pista es nueva en cada partida y no escribe bloques ni toca mundos guardados.
	import { onMount } from 'svelte';
	import {
		arenaFaro,
		conducir,
		cruzaPuerta,
		enPista,
		FARO_POR_DEFECTO,
		giroDe,
		Partida,
		PISTA,
		posiciones,
		puerta,
		reaparecer,
		salida,
		siguientePuerta,
		vueltaDe,
		type Coche,
		type ConfigFaro,
		type Entrada,
		type EstadoFaro,
		type VistaMesa
	} from '@myria/nucleo';
	import type { Escena, Pieza } from '#lib/juego/escena.ts';
	import { COLORES_AVATAR } from '#lib/juego/avatar.ts';
	import Explorador from '../vista/Explorador.svelte';
	import Espera from '../vista/Espera.svelte';
	import type { PropsJuego } from '../juegos';
	import { reloj } from '../tiempo';
	import { crearPoses } from '../poses';
	import { cocheRivalVisual, type EstadoFaroSolo } from './faro-solo';

	let { sesion, enlace, modo, salir }: PropsJuego = $props();

	/** Segundos fuera del asfalto antes de volver solo a la última puerta. */
	const FUERA_MAXIMO = 3;

	// svelte-ignore state_referenced_locally
	const s = sesion;
	let mesa = $state<VistaMesa | null>(s.mesa());
	let ahora = $state(Date.now());
	let aviso = $state('');
	/** Hacia dónde queda la próxima puerta, respecto a la marcha (radianes; 0 = de frente). */
	let rumbo = $state(0);
	let escena: Escena | undefined;

	const estado = $derived(mesa?.fase === 'ronda' ? (mesa.estado as EstadoFaro | null) : null);
	const config = $derived({ ...FARO_POR_DEFECTO, ...((mesa?.config ?? {}) as Partial<ConfigFaro>) });
	const juego = $derived(!!estado && mesa!.enRonda.includes(s.yo));
	const espera = $derived(!mesa || mesa.fase === 'espera');
	const apodos = $derived(new Map((estado?.jugadores ?? mesa?.jugadores ?? []).map((j) => [j.id, j])));
	const mio = $derived(estado?.progreso[s.yo] ?? null);
	const quedan = $derived(estado && estado.fase === 'cuenta' ? Math.max(0, Math.ceil((estado.hasta - ahora) / 1000)) : 0);
	const orden = $derived(estado ? posiciones(estado) : []);

	const partida = new Partida({ armada: arenaFaro(), permiso: () => false });
	let coche: Coche = salida(0);
	let fuera = 0;
	/** Puertas que este coche ya cruzó (puede ir un poco por delante de lo que confirmó la mesa). */
	let pasadasLocal = 1;
	let desdeAviso = 0;
	let rondaVista = 0;

	function colocar() {
		partida.jugador.pos = { x: coche.x, y: 1, z: coche.z };
		partida.jugador.vel = { x: 0, y: 0, z: 0 };
		// Sentado en el coche: el avatar va agachado.
		partida.jugador.agachado = true;
		partida.mirar(coche.giro, -0.2);
	}
	colocar();

	function alCambiar() {
		mesa = s.mesa();
		if (estado && mesa && mesa.ronda !== rondaVista) {
			// Ronda nueva (o revancha): a la salida, en el carril propio.
			rondaVista = mesa.ronda;
			coche = salida(estado.carriles[s.yo] ?? 0);
			pasadasLocal = 1;
			fuera = 0;
			colocar();
		}
		if (mio && mio.pasadas > pasadasLocal) pasadasLocal = mio.pasadas;
	}

	onMount(() => {
		const quitar = s.alCambiar(alCambiar);
		alCambiar();
		const tic = reloj(() => (ahora = Date.now() + s.desfase()), 100);
		return () => {
			quitar();
			tic();
		};
	});

	const corriendo = () =>
		!!estado && estado.fase === 'juego' && juego && !!mio && mio.llegada === null && Date.now() + s.desfase() >= estado.inicio;

	function volverALaPista() {
		if (!mio) return;
		coche = reaparecer((mio.pasadas - 1) % PISTA.puertas);
		pasadasLocal = mio.pasadas;
		fuera = 0;
		colocar();
	}

	function avisar(texto: string) {
		aviso = texto;
		setTimeout(() => aviso === texto && (aviso = ''), 2400);
	}

	function mando(entrada: Omit<Entrada, 'giro'>, dt: number) {
		const antes = coche;
		const vale = corriendo();
		coche = conducir(coche, vale ? { acelerar: entrada.adelante, girar: entrada.derecha } : { acelerar: 0, girar: 0 }, dt);
		if (!vale) coche = { ...coche, vel: estado?.fase === 'cuenta' ? 0 : coche.vel };

		if (vale && mio) {
			// La mesa no aceptó un aviso (raro): se vuelve a lo confirmado y hay que cruzar otra vez.
			if (pasadasLocal > mio.pasadas && performance.now() - desdeAviso > 3000) pasadasLocal = mio.pasadas;
			const n = pasadasLocal % PISTA.puertas;
			if (cruzaPuerta(n, antes.x, antes.z, coche.x, coche.z)) {
				s.accion({ t: 'puerta', n });
				pasadasLocal++;
				desdeAviso = performance.now();
			}
			fuera = enPista(coche.x, coche.z) ? 0 : fuera + dt;
			if (fuera > FUERA_MAXIMO) {
				volverALaPista();
				avisar('Te saliste: vuelves a la última puerta.');
			}
		}
		colocar();
	}

	// --- Cada cuadro: poses, coches, puertas y la flecha hacia la próxima. ---
	const poses = crearPoses(s, partida);
	function alCuadro(_dt: number, e: Escena) {
		// Los karts de los demás, suavizados (no saltan a cada pose que llega).
		const otros = poses(e, apodos);
		// La cámara va detrás del kart propio; la de caminar de Myria no cambia.
		e.seguir({ x: coche.x, y: 1, z: coche.z, giro: coche.giro });
		const piezas: Pieza[] = [];
		const proxima = pasadasLocal % PISTA.puertas;
		for (let n = 0; n < PISTA.puertas; n++) {
			const p = puerta(n);
			const toca = n === proxima && !!estado && estado.fase !== 'fin';
			piezas.push({ tipo: 'puerta', x: p.x, y: 1, z: p.z, giro: giroDe(p.tx, p.tz), ancho: PISTA.ancho + 1, color: toca ? '#f4b81c' : n === 0 ? '#fbf6e8' : '#d6e4f0', tenue: !toca, id: `p${n}` });
		}
		const color = (id: string) => COLORES_AVATAR[(apodos.get(id)?.color ?? 0) % COLORES_AVATAR.length];
		piezas.push({ tipo: 'coche', x: coche.x, y: 1, z: coche.z, giro: coche.giro, color: color(s.yo), id: s.yo, kart: skinFaro(s.yo, modo === 'solo', apodos.get(s.yo)?.color ?? 0) });
		for (const [id, v] of otros)
			if (apodos.has(id)) piezas.push({ tipo: 'coche', x: v.pos.x, y: 1, z: v.pos.z, giro: v.giro, color: color(id), id, kart: skinFaro(id, false, apodos.get(id)?.color ?? 0) });
		if (modo === 'solo' && estado && 'rivales' in estado) {
			const solo = estado as EstadoFaroSolo;
			for (const r of solo.rivales) {
				const pose = cocheRivalVisual(r, solo, Date.now() + s.desfase());
				piezas.push({ tipo: 'coche', x: pose.x, y: 1, z: pose.z, giro: pose.giro, color: color(r.piloto.id), id: r.piloto.id, kart: skinFaro(r.piloto.id, true, 0) });
			}
		}
		e.piezas(piezas);

		const p = puerta(proxima);
		const dif = giroDe(p.x - coche.x, p.z - coche.z) - coche.giro;
		const r = Math.atan2(Math.sin(dif), Math.cos(dif));
		if (Math.abs(r - rumbo) > 0.03) rumbo = r;
	}

	function alTecla(e: KeyboardEvent) {
		if (e.code === 'KeyR') {
			if (corriendo()) volverALaPista();
			return true;
		}
		return false;
	}

	const nombre = (id: string) => (id === s.yo ? 'Tú' : (apodos.get(id)?.apodo ?? 'Alguien'));
	const tiempo = (ms: number) => {
		const t = Math.max(0, ms) / 1000;
		return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
	};
	const colorDe = (id: string) => COLORES_AVATAR[(apodos.get(id)?.color ?? 0) % COLORES_AVATAR.length];
	const titulo = $derived(config.titulo || 'Vuelta al Faro');
	const lugar = $derived(orden.indexOf(s.yo) + 1);
	const esperaLlegada = $derived.by(() => {
		if (!estado) return 0;
		const llegadas = Object.values(estado.progreso)
			.map((p) => p.llegada)
			.filter((t): t is number => t !== null);
		return llegadas.length ? Math.max(0, Math.ceil((Math.min(...llegadas) + 45_000 - ahora) / 1000)) : 0;
	});
</script>

<Explorador
	{partida}
	{titulo}
	etiqueta={modo === 'solo' ? 'CARRERAS · CONTRA 3 PILOTOS' : 'CARRERAS · PARTIDA POR ENLACE'}
	acciones={{ primario: 'Volver a la pista', secundario: 'Volver a la pista' }}
	primario={() => corriendo() && volverALaPista()}
	secundario={() => {}}
	{alTecla}
	alEscena={(e) => (escena = e)}
	{alCuadro}
	{mando}
	ayuda="W o ↑ · Acelerar / S o ↓ · Frenar y reversa / A D · Girar / R · Volver a la pista"
	vistaFija
	mover={{
		pc: [
			{ teclas: 'W o ↑', texto: 'Acelerar' },
			{ teclas: 'S o ↓', texto: 'Frenar y reversa' },
			{ teclas: 'A y D', texto: 'Girar' },
			{ teclas: 'R', texto: 'Volver a la pista' }
		],
		tactil: [
			{ teclas: 'Palanca adelante', texto: 'Acelerar' },
			{ teclas: 'Palanca de lado', texto: 'Girar' },
			{ teclas: 'Volver a la pista', texto: 'Si te sales del asfalto' }
		]
	}}
	quieto={espera}
>
	{#snippet botones()}
		{#if estado?.fase === 'juego' && juego}
			<button type="button" class="grande grande" onclick={() => corriendo() && volverALaPista()}>Volver a la pista</button>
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
							<div><dt>Vueltas</dt><dd>{config.vueltas} alrededor del faro</dd></div>
							<div><dt>Puertas</dt><dd>{PISTA.puertas} por vuelta, en orden: la que sigue brilla en ámbar</dd></div>
							<div><dt>Jugadores</dt><dd>{modo === 'solo' ? 'tú y tres pilotos' : `hasta ${mesa?.max ?? 4}`}</dd></div>
						</dl>
						<p class="nota">En PC: W o ↑ acelera, S frena, A y D giran. En el celular: la palanca adelante acelera y de lado gira.</p>
					{/snippet}
				</Espera>
			</div>
		{:else if estado && mio}
			{#if estado.fase === 'cuenta'}
				<div class="cuenta" aria-live="assertive">
					<p class="numero">{quedan || '¡Ya!'}</p>
					<p>{config.vueltas} {config.vueltas === 1 ? 'vuelta' : 'vueltas'} · pasa por las puertas en orden</p>
				</div>
			{:else if estado.fase === 'juego'}
				<div class="cinta marcador" role="status">
					<span>Vuelta <b>{vueltaDe(mio, estado.vueltas)}/{estado.vueltas}</b></span>
					<strong>{tiempo((mio.llegada ?? ahora) - estado.inicio)}</strong>
					{#if estado.jugadores.length > 1}<span>Lugar <b>{lugar}/{estado.jugadores.length}</b></span>{/if}
				</div>
				{#if mio.llegada === null}
					<div class="brujula" aria-label="Próxima puerta: {siguientePuerta(mio) || 'la meta'}">
						<svg viewBox="0 0 40 40" aria-hidden="true" style="transform: rotate({-rumbo}rad)"><path d="M20 4 32 30 20 24 8 30Z" /></svg>
						<span>{siguientePuerta(mio) === 0 ? 'Meta' : `Puerta ${siguientePuerta(mio)}/${PISTA.puertas - 1}`}</span>
					</div>
				{:else}
					<p class="cinta abajo">¡Llegaste en el lugar {lugar}! Los demás tienen {esperaLlegada} s para terminar.</p>
				{/if}
			{:else}
				<section class="panel lateral" aria-labelledby="fin-titulo" aria-live="polite">
					<h2 id="fin-titulo">
						{#if estado.jugadores.length < 2}
							{mio.llegada !== null ? `Tu tiempo: ${tiempo(mio.llegada - estado.inicio)}` : 'Carrera sin terminar'}
						{:else if orden[0] && estado.progreso[orden[0]].llegada !== null}
							{orden[0] === s.yo ? '¡Ganaste!' : `Ganó ${nombre(orden[0])}`}
						{:else}
							Nadie llegó a la meta
						{/if}
					</h2>
					<ol class="resultado">
						{#each orden as id (id)}
							{@const p = estado.progreso[id]}
							<li>
								<i style="background: {colorDe(id)}" aria-hidden="true"></i>
								<span>{nombre(id)}</span>
								<b>{p.llegada !== null ? tiempo(p.llegada - estado.inicio) : `sin terminar (vuelta ${vueltaDe(p, estado.vueltas)})`}</b>
							</li>
						{/each}
					</ol>
					<div class="fila">
						{#if s.esAnfitrion}
							<button type="button" class="principal" onclick={() => s.revancha()}>Revancha</button>
							{#if modo !== 'solo'}<button type="button" onclick={() => s.aLaEspera()}>Volver a esperar</button>{/if}
						{:else}
							<p class="nota">Esperando a que {nombre(mesa?.anfitrion ?? '')} elija la revancha.</p>
						{/if}
						<button type="button" onclick={salir}>Salir</button>
					</div>
				</section>
			{/if}
		{:else if estado}
			<p class="cinta abajo">La carrera ya empezó: entras en la revancha. Mientras, puedes mirar.</p>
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
		align-items: baseline;
		white-space: nowrap;
	}

	.marcador b {
		font-size: 17px;
	}

	.marcador strong {
		font: 700 20px ui-monospace, monospace;
		color: #f4b81c;
	}

	.brujula {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 104px);
		left: 50%;
		transform: translateX(-50%);
		display: grid;
		justify-items: center;
		gap: 2px;
		pointer-events: none;
		text-shadow: 0 1px 6px #0b1422;
		font-size: 13px;
		font-weight: 600;
	}

	.brujula svg {
		width: 40px;
		height: 40px;
		fill: #f4b81c;
		stroke: #0b1422;
		stroke-width: 1.5;
		filter: drop-shadow(0 2px 4px #0b1422aa);
	}

	.cuenta {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 4px;
		text-align: center;
		pointer-events: none;
		text-shadow: 0 2px 12px #0b1422;
	}

	.cuenta p {
		margin: 0;
	}

	.cuenta .numero {
		font: 800 clamp(64px, 18vw, 120px) / 1 system-ui, sans-serif;
		color: #f4b81c;
	}

	.lateral {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		right: max(14px, env(safe-area-inset-right));
		width: min(340px, calc(100vw - 28px));
	}

	.resultado {
		display: grid;
		gap: 4px;
		margin: 0;
		padding-left: 1.4em;
	}

	.resultado li > * {
		vertical-align: middle;
	}

	.resultado i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 6px;
		border-radius: 3px;
	}

	.resultado b {
		float: right;
		font-family: ui-monospace, monospace;
	}

	.grande.grande {
		grid-column: span 2;
		min-height: 56px;
		padding: 0 14px;
		font-size: 15px;
		font-weight: 700;
	}

	@media (max-width: 750px), (pointer: coarse) {
		.lateral {
			top: auto;
			right: auto;
			left: 50%;
			transform: translateX(-50%);
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 150px);
			max-height: 45vh;
			overflow: auto;
		}
	}
</style>
