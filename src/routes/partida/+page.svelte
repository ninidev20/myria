<script lang="ts">
	import { empezoPartida } from '#lib/latido.ts';
	import { pagina } from '#lib/rutas.ts';
	// Una partida de un juego del catálogo: la ficha (jugar solo o invitar), la entrada por un
	// link de invitación y el juego. La partida vive en el navegador del anfitrión y termina
	// cuando lo cierra; nada de esto toca Mis mundos.
	import { onMount, type Component } from 'svelte';
	import { goto } from '$app/navigation';
	import '#lib/partida/vista/panel.css';
	import { CATEGORIAS, juegoDe, jugadoresDe, modosDe, revisionDe, type FichaJuego, type ModuloJuego, type PropsJuego } from '#lib/partida/juegos.ts';
	import type { MotivoCierre, Sesion } from '#lib/partida/sesion.ts';
	import { EDITABLES, leerVariantes, type Variante } from '#lib/partida/variantes.ts';

	type Pantalla = 'ficha' | 'invitacion' | 'preparando' | 'jugando' | 'error';

	let pantalla = $state<Pantalla>('ficha');
	let ficha = $state<FichaJuego>();
	let apodo = $state('');
	let mensaje = $state('');
	let preparando = $state('');
	let sesion = $state<Sesion>();
	let Juego = $state<Component<PropsJuego>>();
	let enlace = $state<string | null>(null);
	let modo = $state<PropsJuego['modo']>('solo');
	let invitacion = $state<{ codigo: string; revision: string; local: boolean; titulo: string } | null>(null);
	/** La variante guardada en este dispositivo que se juega en vez del juego original (si hay). */
	let variante = $state<Variante>();
	/** El nivel que elige quien crea la sala (si el juego tiene niveles y no es una variante). */
	let nivel = $state('');
	/** Se está jugando «Aprende a jugar»: al salir se vuelve a la ficha. */
	let enTutorial = $state(false);
	const nombre = $derived((variante?.datos.titulo as string | undefined) || invitacion?.titulo || ficha?.nombre || '');

	const ERRORES: Record<string, string> = {
		caducado: 'Este link de invitación ya no está abierto: la partida terminó o quien invitó la cerró.',
		llena: 'La partida ya está llena.',
		'sin-senal': 'No pudimos llegar al servicio que conecta las partidas. Revisa tu conexión o inténtalo más tarde.',
		red: 'No se pudo conectar con la otra persona. Algunas redes no dejan conectar directo; prueben con otra red.',
		ocupado: 'No se pudo abrir la partida. Inténtalo otra vez.',
		revision: 'Ese link es de otra versión de la partida (la cambiaron o Myria se actualizó). Pide un link nuevo.',
		juego: 'Ese link es de otro juego. Pide un link nuevo.',
		protocolo: 'Ese link es de otra versión de Myria. Recarguen la página los dos y prueben otra vez.',
		cerrada: 'Quien invitó cerró la partida.',
		desconectado: 'Se cortó la conexión mientras entrabas. Inténtalo otra vez.',
		'anfitrion-salio': 'Quien invitó cerró la partida.',
		incompleto: 'Este link de invitación no está completo. Pide que te lo manden otra vez.',
		cargar: 'No se pudo cargar el juego. Revisa tu conexión y vuelve a intentarlo.'
	};

	onMount(() => {
		const p = new URLSearchParams(location.search);
		ficha = juegoDe(p.get('j'));
		apodo = localStorage.getItem('myria.apodo') ?? '';
		if (ficha?.niveles) {
			const guardado = localStorage.getItem(`myria.nivel.${ficha.id}`);
			nivel = ficha.niveles.lista.some((n) => n.id === guardado) ? guardado! : ficha.niveles.porDefecto;
		}
		if (!ficha) {
			pantalla = 'error';
			mensaje = 'No encontramos ese juego.';
			return;
		}
		const codigo = p.get('c');
		if (codigo !== null) {
			const revision = p.get('r') ?? '';
			if (!/^[a-z0-9]{8,32}$/.test(codigo) || !/^[0-9]+-[a-z0-9]+$/.test(revision)) {
				pantalla = 'error';
				mensaje = ERRORES.incompleto;
				return;
			}
			const titulo = (p.get('t') ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
			invitacion = { codigo, revision, local: p.get('m') === 'local', titulo };
			pantalla = 'invitacion';
		} else if (p.get('v') !== null) {
			variante = leerVariantes(localStorage).find((v) => v.id === p.get('v') && v.juego === ficha!.id);
			if (!variante) {
				pantalla = 'error';
				mensaje = 'No encontramos esa variante en este dispositivo. Las variantes se guardan solo donde las creaste.';
				return;
			}
		}
		const alSalir = () => sesion?.salir();
		addEventListener('pagehide', alSalir);
		return () => {
			removeEventListener('pagehide', alSalir);
			sesion?.salir();
		};
	});

	function nombreJugador() {
		const limpio = apodo.trim().slice(0, 24);
		if (limpio) localStorage.setItem('myria.apodo', limpio);
		return limpio || 'Jugador';
	}

	/** Los datos de la sala: la variante si hay; si no, el nivel elegido. */
	function datosDeSala(): Record<string, unknown> {
		if (variante) return variante.datos;
		const elegido = ficha?.niveles?.lista.find((n) => n.id === nivel);
		if (elegido) {
			try {
				localStorage.setItem(`myria.nivel.${ficha!.id}`, elegido.id);
			} catch {
				// Sin almacenamiento solo se olvida la elección.
			}
		}
		return elegido?.datos ?? {};
	}

	async function cargar(): Promise<ModuloJuego | null> {
		try {
			return await ficha!.cargar();
		} catch {
			fallar('cargar');
			return null;
		}
	}

	function fallar(motivo: string) {
		pantalla = 'error';
		mensaje = ERRORES[motivo] ?? ERRORES.red;
	}

	function empezar(s: Sesion, P: Component<PropsJuego>) {
		s.alCerrar((m: MotivoCierre) => {
			if (m === 'salida') return;
			sesion = undefined;
			fallar(m);
		});
		sesion = s;
		Juego = P;
		pantalla = 'jugando';
		empezoPartida();
	}

	async function jugarSolo(tutorial = false) {
		pantalla = 'preparando';
		preparando = tutorial ? 'Preparando el tutorial…' : 'Preparando la partida…';
		const m = await cargar();
		if (!m) return;
		const { Anfitrion } = await import('#lib/partida/sesion.ts');
		const reglas = (tutorial && m.reglasTutorial) || m.reglasSolo || m.reglas;
		const config = reglas.configurar(tutorial ? {} : datosDeSala());
		enTutorial = tutorial;
		const s = new Anfitrion(reglas, config, revisionDe(reglas, config), nombreJugador(), null);
		s.iniciar();
		modo = 'solo';
		enlace = null;
		empezar(s, m.Pantalla);
	}

	async function invitar() {
		pantalla = 'preparando';
		preparando = 'Abriendo la partida para invitar…';
		const m = await cargar();
		if (!m) return;
		const [{ Anfitrion, nuevoCodigo }, { abrirLocal }, { abrirRed, senalDisponible }] = await Promise.all([
			import('#lib/partida/sesion.ts'),
			import('#lib/partida/conexion.ts'),
			import('#lib/partida/red.ts')
		]);
		const config = m.reglas.configurar(datosDeSala());
		enTutorial = false;
		const revision = revisionDe(m.reglas, config);
		const codigo = nuevoCodigo();
		let puerta;
		modo = 'local';
		if (await senalDisponible()) {
			try {
				puerta = await abrirRed(codigo);
				modo = 'red';
			} catch {
				// Sin la señalización se puede seguir en este dispositivo (otra pestaña).
			}
		}
		puerta ??= abrirLocal(codigo);
		const url = new URL(pagina('/partida'), location.origin);
		url.searchParams.set('j', ficha!.id);
		url.searchParams.set('c', codigo);
		url.searchParams.set('r', revision);
		if (modo === 'local') url.searchParams.set('m', 'local');
		if (variante) url.searchParams.set('t', nombre);
		enlace = url.href;
		empezar(new Anfitrion(m.reglas, config, revision, nombreJugador(), puerta), m.Pantalla);
	}

	async function entrar() {
		if (!invitacion) return;
		pantalla = 'preparando';
		preparando = 'Entrando a la partida…';
		const m = await cargar();
		if (!m) return;
		const [{ Invitado, ErrorDeRechazo }, { unirseLocal, ErrorDeEntrada }, { unirseRed }] = await Promise.all([
			import('#lib/partida/sesion.ts'),
			import('#lib/partida/conexion.ts'),
			import('#lib/partida/red.ts')
		]);
		try {
			const conexion = invitacion.local ? await unirseLocal(invitacion.codigo) : await unirseRed(invitacion.codigo);
			const s = await Invitado.entrar(conexion, { apodo: nombreJugador(), juego: ficha!.id, revision: invitacion.revision });
			modo = invitacion.local ? 'local' : 'red';
			enlace = null;
			empezar(s, m.Pantalla);
		} catch (e) {
			fallar(e instanceof ErrorDeEntrada || e instanceof ErrorDeRechazo ? e.motivo : 'red');
		}
	}

	function salir() {
		sesion?.salir();
		sesion = undefined;
		goto(pagina('/explorar'));
	}

	function aLaFicha() {
		sesion?.salir();
		sesion = undefined;
		invitacion = null;
		history.replaceState(
			history.state,
			'',
			pagina('/partida', variante ? { j: ficha?.id ?? '', v: variante.id } : { j: ficha?.id ?? '' })
		);
		pantalla = ficha ? 'ficha' : 'error';
	}
</script>

<svelte:head>
	<title>{ficha ? `${nombre} · Myria` : 'Partida · Myria'}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if pantalla === 'jugando' && sesion && Juego}
	<Juego {sesion} {enlace} {modo} salir={enTutorial ? aLaFicha : salir} />
{:else}
	<main class="fondo">
		{#if pantalla === 'ficha' && ficha}
			<section class="panel ficha" aria-labelledby="ficha-titulo">
				<span class="categoria">{CATEGORIAS[ficha.categoria]}</span>
				<h1 id="ficha-titulo">{nombre}</h1>
				{#if variante}
					<p class="variante">Variante de {ficha.nombre} · {EDITABLES[ficha.id]?.resumen(variante.datos)}</p>
				{/if}
				<p>{ficha.descripcion}</p>
				<dl>
					<div><dt>Jugadores</dt><dd>{jugadoresDe(ficha)}</dd></div>
					<div><dt>Cómo</dt><dd>{modosDe(ficha)}</dd></div>
				</dl>
				<label class="apodo">
					Tu nombre en la partida
					<input bind:value={apodo} maxlength="24" placeholder="Jugador" autocomplete="nickname" />
				</label>
				{#if ficha.niveles && !variante}
					<fieldset class="niveles">
						<legend>Nivel</legend>
						{#each ficha.niveles.lista as n (n.id)}
							<label class="nivel">
								<input type="radio" name="nivel" value={n.id} bind:group={nivel} />
								<span><strong>{n.nombre}</strong><small>{n.detalle}</small></span>
							</label>
						{/each}
					</fieldset>
				{/if}
				<div class="fila">
					<button type="button" class="principal" onclick={() => jugarSolo()}>Jugar solo</button>
					{#if ficha.enlace !== 'pronto'}<button type="button" onclick={invitar}>Invitar por enlace</button>{/if}
				</div>
				{#if ficha.tutorial}
					<button type="button" class="tutorial" onclick={() => jugarSolo(true)}>¿Primera vez? Aprende a jugar</button>
				{/if}
				{#if ficha.enlace === 'en-prueba'}
					<p class="nota">Jugar por enlace todavía está en prueba: puede que no conecte en todas las redes.</p>
				{/if}
				{#if variante}<a class="volver" href={pagina('/mundos')}>Volver a Mis mundos</a>{:else}<a class="volver" href={pagina('/explorar')}>Volver a Explorar</a>{/if}
			</section>
		{:else if pantalla === 'invitacion' && ficha}
			<section class="panel ficha" aria-labelledby="inv-titulo">
				<span class="categoria">Partida por enlace</span>
				<h1 id="inv-titulo">Te invitaron a jugar {invitacion?.titulo || ficha.nombre}</h1>
				{#if invitacion?.titulo && invitacion.titulo !== ficha.nombre}
					<p class="variante">Variante de {ficha.nombre}</p>
				{/if}
				<p>{ficha.descripcion}</p>
				<label class="apodo">
					Tu nombre en la partida
					<input bind:value={apodo} maxlength="24" placeholder="Jugador" autocomplete="nickname" />
				</label>
				<div class="fila">
					<button type="button" class="principal" onclick={entrar}>Entrar</button>
					<a class="boton" href={pagina('/explorar')}>Ahora no</a>
				</div>
			</section>
		{:else if pantalla === 'preparando'}
			<section class="panel ficha" aria-live="polite" aria-busy="true">
				<p class="cargando"><span aria-hidden="true"></span>{preparando}</p>
				<p class="nota">Si tarda más de unos segundos, te avisamos qué pasó.</p>
			</section>
		{:else if pantalla === 'error'}
			<section class="panel ficha" role="alert">
				<h1>No se pudo</h1>
				<p>{mensaje}</p>
				<div class="fila">
					{#if ficha}<button type="button" class="principal" onclick={aLaFicha}>Jugar solo</button>{/if}
					<a class="boton" href={pagina('/explorar')}>Volver a Explorar</a>
				</div>
				<p class="nota">Tus mundos y tu progreso siguen guardados en este dispositivo.</p>
			</section>
		{/if}
	</main>
{/if}

<style>
	.fondo {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 24px 14px;
		background:
			radial-gradient(circle at 70% 20%, #c9a6cf55, transparent 55%),
			linear-gradient(180deg, #1b2440, #0b1422);
	}

	.niveles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.niveles legend {
		margin-bottom: 6px;
		font-weight: 600;
	}

	.nivel {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 48px;
		padding: 8px 10px;
		border: 1px solid #d6e4f059;
		border-radius: 10px;
		cursor: pointer;
	}

	.nivel:has(input:checked) {
		border-color: #f4b81c;
		background: #f4b81c1f;
	}

	.nivel span {
		display: grid;
	}

	.nivel small {
		color: #9fb0c4;
	}

	.tutorial {
		justify-self: start;
		background: none;
		border: 0;
		padding: 6px 0;
		color: #f4b81c;
		text-decoration: underline;
		cursor: pointer;
	}

	.variante {
		margin-top: -0.4rem;
		color: #f0c95a;
		font-weight: 600;
	}

	.ficha {
		width: min(460px, 100%);
	}

	.categoria {
		justify-self: start;
		padding: 3px 10px;
		border-radius: 999px;
		background: #2e8c8633;
		border: 1px solid #2e8c86;
		font-size: 12px;
		letter-spacing: 0.04em;
	}

	dl {
		display: grid;
		gap: 4px;
		margin: 0;
	}

	dl div {
		display: flex;
		gap: 8px;
	}

	dt {
		min-width: 6em;
		color: #9fb0c4;
	}

	dd {
		margin: 0;
	}

	.apodo {
		display: grid;
		gap: 6px;
		font-size: 13px;
		color: #bdcadd;
	}

	.apodo input {
		min-height: 44px;
		padding: 0 12px;
		border-radius: 10px;
		border: 1px solid #3a4a63;
		background: #111c2d;
		color: #f8f0dc;
		font: 16px system-ui, sans-serif;
	}

	.volver {
		color: #e2b95e;
		justify-self: start;
	}

	.cargando {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.cargando span {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 3px solid #f4b81c55;
		border-top-color: #f4b81c;
		animation: girar 0.9s linear infinite;
	}

	@keyframes girar {
		to {
			transform: rotate(1turn);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cargando span {
			animation: none;
		}
	}
</style>
