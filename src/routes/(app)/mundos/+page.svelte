<script lang="ts">
	import { pagina } from '#lib/rutas.ts';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Escena, { type Tema } from '#lib/app/Escena.svelte';
	import Icono from '#lib/app/Icono.svelte';
	import Portada from '#lib/app/Portada.svelte';
	import { almacenIndexedDB, type Almacen } from '#lib/mundos/almacen.ts';
	import { cuandoSeEdito } from '#lib/mundos/fechas.ts';
	import { descargarMundo } from '#lib/mundos/descargar.ts';
	import { guardarApodo, idDeJugador, leerApodo } from '#lib/mundos/jugador.ts';
	import {
		crearAventura,
		crearMundo,
		desdeArchivo,
		ErrorDeArchivo,
		esAventura,
		LARGO_MAXIMO,
		renombrarMundo,
		type MundoGuardado
	} from '#lib/mundos/mundo.ts';
	import Variantes from '#lib/partida/vista/Variantes.svelte';

	let almacen: Almacen | undefined;
	// $state.raw: los mundos se reemplazan enteros, así se guardan como objetos simples.
	let mundos = $state.raw<MundoGuardado[]>([]);
	let cargando = $state(true);
	let error = $state('');
	let mensaje = $state('');
	let ahora = $state(Date.now());

	let dialogoCrear = $state<HTMLDialogElement>();
	let dialogoRenombrar = $state<HTMLDialogElement>();
	let dialogoBorrar = $state<HTMLDialogElement>();
	let archivoInput = $state<HTMLInputElement>();

	let nombreNuevo = $state('');
	let tipoNuevo = $state<'aventura' | 'isla'>('aventura');
	let apodo = $state('');
	const LARGO_APODO = 20;
	let enEdicion = $state<MundoGuardado | null>(null);
	let nombreEditado = $state('');

	const TEMAS: Tema[] = ['aventura', 'construccion', 'carreras', 'objetos'];
	const temaDe = (id: string) => TEMAS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % TEMAS.length];
	const nuevoId = () => crypto.randomUUID();

	onMount(() => {
		try {
			almacen = almacenIndexedDB();
		} catch {
			error = 'Este navegador no deja guardar mundos (puede estar en modo privado).';
			cargando = false;
			return;
		}
		recargar().finally(() => (cargando = false));
		const reloj = setInterval(() => (ahora = Date.now()), 60_000);
		return () => clearInterval(reloj);
	});

	async function recargar() {
		try {
			mundos = (await almacen?.listar()) ?? [];
			ahora = Date.now();
		} catch {
			error = 'No se pudieron leer los mundos guardados en este navegador.';
		}
	}

	async function guardar(mundo: MundoGuardado, aviso: string) {
		if (!almacen) return;
		try {
			await almacen.guardar(mundo);
			await recargar();
			mensaje = aviso;
		} catch {
			mensaje = 'No se pudo guardar. Revisa si el navegador tiene espacio o permite guardar datos.';
		}
	}

	async function probarIsla() {
		if (!almacen) return;
		const mundo = crearMundo('Isla Umbral', { ahora: Date.now(), id: nuevoId() });
		try {
			await almacen.guardar(mundo);
			await goto(pagina('/jugar', { mundo: mundo.id }));
		} catch {
			mensaje = 'No se pudo guardar. Revisa si el navegador tiene espacio o permite guardar datos.';
		}
	}

	const NOMBRE = { aventura: 'Mi aventura', isla: 'Mundo nuevo' };
	/** Cada clase de mundo se juega en su pantalla. */
	const enlaceDe = (mundo: MundoGuardado) => pagina(esAventura(mundo) ? '/aventura' : '/jugar', { mundo: mundo.id });

	function abrirCrear() {
		tipoNuevo = 'aventura';
		nombreNuevo = NOMBRE.aventura;
		apodo = leerApodo(localStorage);
		dialogoCrear?.showModal();
	}

	async function crear(e: SubmitEvent) {
		e.preventDefault();
		if (!nombreNuevo.trim()) return;
		const opciones = { ahora: Date.now(), id: nuevoId() };
		if (tipoNuevo === 'aventura') return empezarAventura(opciones);
		const mundo = crearMundo(nombreNuevo, opciones);
		dialogoCrear?.close();
		await guardar(mundo, `Creaste «${mundo.nombre}».`);
	}

	/** Una aventura se crea y se abre de una vez: para eso se crea. */
	async function empezarAventura(opciones: { ahora: number; id: string }) {
		if (!almacen || !apodo.trim()) return;
		const mundo = crearAventura(nombreNuevo, { id: idDeJugador(localStorage), apodo }, opciones);
		guardarApodo(localStorage, apodo.trim());
		dialogoCrear?.close();
		try {
			await almacen.guardar(mundo);
			await goto(enlaceDe(mundo));
		} catch {
			mensaje = 'No se pudo guardar. Revisa si el navegador tiene espacio o permite guardar datos.';
		}
	}

	/** Cambia de clase de mundo sin pisar un nombre que ya se escribió. */
	function elegirTipo(tipo: 'aventura' | 'isla') {
		if (nombreNuevo === NOMBRE[tipoNuevo]) nombreNuevo = NOMBRE[tipo];
		tipoNuevo = tipo;
	}

	function pedirRenombrar(mundo: MundoGuardado) {
		enEdicion = mundo;
		nombreEditado = mundo.nombre;
		dialogoRenombrar?.showModal();
	}

	async function renombrar(e: SubmitEvent) {
		e.preventDefault();
		if (!enEdicion || !nombreEditado.trim()) return;
		const mundo = renombrarMundo(await alDia(enEdicion), nombreEditado, Date.now());
		dialogoRenombrar?.close();
		await guardar(mundo, `Ahora se llama «${mundo.nombre}».`);
	}

	/** El mundo como está guardado ahora: pudo jugarse en otra pestaña después de abrir esta lista. */
	async function alDia(mundo: MundoGuardado): Promise<MundoGuardado> {
		return (await almacen?.listar().catch(() => []))?.find((m) => m.id === mundo.id) ?? mundo;
	}

	async function exportar(mundo: MundoGuardado) {
		let bloques: Uint8Array | undefined;
		try {
			mundo = await alDia(mundo);
			bloques = await almacen?.leerBloques(mundo.id);
		} catch {
			mensaje = `No se pudieron leer los bloques de «${mundo.nombre}».`;
			return;
		}
		mensaje = `Se descargó «${descargarMundo(mundo, bloques)}». Puedes pasarlo a otro equipo e importarlo allí.`;
	}

	function pedirBorrar(mundo: MundoGuardado) {
		enEdicion = mundo;
		dialogoBorrar?.showModal();
	}

	async function borrar() {
		if (!enEdicion || !almacen) return;
		const nombre = enEdicion.nombre;
		try {
			await almacen.borrar(enEdicion.id);
			await recargar();
			mensaje = `Borraste «${nombre}» de este dispositivo.`;
		} catch {
			mensaje = `No se pudo borrar «${nombre}». Prueba otra vez.`;
		}
	}

	async function importar() {
		const archivo = archivoInput?.files?.[0];
		if (!archivo || !archivoInput) return;
		archivoInput.value = '';
		// La isla con sus bloques pesa unos pocos kB; más de 4 MB no es un mundo de Myria.
		if (archivo.size > 4_000_000) {
			mensaje = 'Ese archivo es demasiado grande para ser un mundo de Myria.';
			return;
		}
		try {
			const { mundo, bloques } = desdeArchivo(await archivo.text(), { ahora: Date.now(), id: nuevoId() });
			if (bloques && almacen) {
				await almacen.guardar(mundo);
				await almacen.guardarBloques(mundo, bloques, mundo.editado);
			}
			await guardar(mundo, `Importaste «${mundo.nombre}» como una copia tuya.`);
		} catch (e) {
			mensaje = e instanceof ErrorDeArchivo ? e.message : 'No se pudo leer ese archivo.';
		}
	}

	// Menú de cada mundo: al abrirlo con teclado se enfoca la primera opción; las flechas se mueven.
	let abiertoConTeclado = false;

	function alAbrirMenu(e: ToggleEvent) {
		if (e.newState !== 'open' || !abiertoConTeclado) return;
		const primero = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[role="menuitem"]');
		primero?.focus();
	}

	function moverEnMenu(e: KeyboardEvent) {
		const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]')];
		const i = items.indexOf(document.activeElement as HTMLElement);
		const ir = (n: number) => {
			e.preventDefault();
			items[(n + items.length) % items.length]?.focus();
		};
		if (e.key === 'ArrowDown') ir(i + 1);
		else if (e.key === 'ArrowUp') ir(i - 1);
		else if (e.key === 'Home') ir(0);
		else if (e.key === 'End') ir(items.length - 1);
	}

	function cerrarMenu(id: string, accion: () => void) {
		document.getElementById(id)?.hidePopover();
		accion();
	}
</script>

<svelte:head>
	<title>Mis mundos · Myria</title>
</svelte:head>

<Portada>
	<div class="titulo-fila">
		<h1>Mis mundos</h1>
		<div class="botones">
			<button type="button" class="boton primario" onclick={abrirCrear} disabled={!!error}>Crear mundo</button>
			<button type="button" class="boton" onclick={() => archivoInput?.click()} disabled={!!error}>Importar</button>
			<input
				bind:this={archivoInput}
				class="sr-only"
				type="file"
				accept=".myria,application/json"
				tabindex="-1"
				aria-hidden="true"
				onchange={importar}
			/>
		</div>
	</div>
</Portada>

<div class="contenedor pagina">
	<p class="subtitulo">Guardados en este dispositivo</p>

	<p class="estado" role="status">{mensaje}</p>

	{#if error}
		<p class="vacio">{error}</p>
	{:else if cargando}
		<p class="vacio">Buscando tus mundos…</p>
	{:else if mundos.length === 0}
		<div class="vacio">
			<p>Todavía no tienes mundos en este dispositivo.</p>
			<p>Empieza una aventura, importa un archivo <code>.myria</code> o construye libre en la primera isla.</p>
			<div class="opciones-vacio">
				<button type="button" class="boton primario" onclick={abrirCrear}>Empezar una aventura</button>
				<button type="button" class="boton" onclick={probarIsla}>Probar Isla Umbral</button>
			</div>
		</div>
	{:else}
		<p class="nota">Tus cambios se guardan solos en este dispositivo. Exporta un mundo para llevártelo a otro equipo.</p>
		<ul class="lista">
			{#each mundos as mundo (mundo.id)}
				{@const menuId = `menu-${mundo.id}`}
				{@const botonId = `boton-${mundo.id}`}
				<li class="fila">
					<div class="miniatura"><Escena semilla={mundo.id} tema={temaDe(mundo.id)} /></div>
					<div class="nombre">
						<h2>{mundo.nombre}</h2>
						<p class="credito">{esAventura(mundo) ? 'Aventura' : 'Isla para construir'}</p>
						{#if mundo.origen}
							<p class="credito">
								Copia de «{mundo.origen.nombre}»{#if mundo.origen.autor}, de {mundo.origen.autor}{/if}
							</p>
						{/if}
					</div>
					<div class="meta">
						<span class="etiqueta"><Icono nombre="lugar" tam={16} />Local</span>
						<span class="separador" aria-hidden="true"></span>
						<span class="editado">{cuandoSeEdito(mundo.editado, ahora)}</span>
					</div>
					<div class="acciones-fila">
						<a class="boton primario chico" href={enlaceDe(mundo)} aria-label="Abrir {mundo.nombre}">Abrir</a>
						<button
							id={botonId}
							type="button"
							class="boton chico mas"
							aria-haspopup="menu"
							aria-label="Más acciones para {mundo.nombre}"
							commandfor={menuId}
							command="toggle-popover"
							onpointerdown={() => (abiertoConTeclado = false)}
							onkeydown={(e) => {
								abiertoConTeclado = true;
								if (e.key === 'ArrowDown') {
									e.preventDefault();
									const menu = document.getElementById(menuId);
									if (menu && !menu.matches(':popover-open')) menu.showPopover({ source: e.currentTarget });
									menu?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
								}
							}}
						>
							<Icono nombre="mas" />
						</button>
						<div id={menuId} popover="auto" class="menu" ontoggle={alAbrirMenu}>
							<!-- svelte-ignore a11y_interactive_supports_focus -->
							<div role="menu" aria-labelledby={botonId} onkeydown={moverEnMenu}>
								<button type="button" role="menuitem" onclick={() => cerrarMenu(menuId, () => pedirRenombrar(mundo))}>
									<Icono nombre="lapiz" />Renombrar
								</button>
								<button type="button" role="menuitem" onclick={() => cerrarMenu(menuId, () => exportar(mundo))}>
									<Icono nombre="exportar" />Exportar
								</button>
								<button type="button" role="menuitem" aria-disabled="true" aria-describedby="nota-enlace-{mundo.id}">
									<Icono nombre="enlace" />
									<span>
										Compartir por enlace
										<small id="nota-enlace-{mundo.id}">Llega con las partidas P2P</small>
									</span>
								</button>
								<button
									type="button"
									role="menuitem"
									class="peligro"
									onclick={() => cerrarMenu(menuId, () => pedirBorrar(mundo))}
								>
									<Icono nombre="borrar" />Borrar
								</button>
							</div>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
	<Variantes />
</div>

<dialog bind:this={dialogoCrear} closedby="any" aria-labelledby="crear-titulo">
	<form class="cuerpo" onsubmit={crear}>
		<h1 id="crear-titulo">Crear mundo</h1>
		<fieldset class="tipos">
			<legend class="sr-only">Qué clase de mundo</legend>
			<label>
				<input type="radio" name="tipo" checked={tipoNuevo === 'aventura'} onchange={() => elegirTipo('aventura')} />
				<span><b>Aventura</b> Un pueblo, un guardián y un puente roto.</span>
			</label>
			<label>
				<input type="radio" name="tipo" checked={tipoNuevo === 'isla'} onchange={() => elegirTipo('isla')} />
				<span><b>Isla para construir</b> Vuela y pon bloques donde quieras.</span>
			</label>
		</fieldset>
		<label class="campo">
			Nombre del mundo
			<input bind:value={nombreNuevo} required maxlength={LARGO_MAXIMO} autocomplete="off" />
		</label>
		{#if tipoNuevo === 'aventura'}
			<label class="campo">
				Tu apodo
				<!-- svelte-ignore a11y_autofocus -->
				<input bind:value={apodo} required maxlength={LARGO_APODO} autocomplete="nickname" placeholder="Así saldrás en la placa" autofocus />
			</label>
		{/if}
		<p class="nota">Se guarda solo en este dispositivo. Nada sale de tu navegador.</p>
		<div class="acciones">
			<button type="button" class="boton" onclick={() => dialogoCrear?.close()}>Cancelar</button>
			<button class="boton primario">{tipoNuevo === 'aventura' ? 'Empezar' : 'Crear'}</button>
		</div>
	</form>
</dialog>

<dialog bind:this={dialogoRenombrar} closedby="any" aria-labelledby="renombrar-titulo">
	<form class="cuerpo" onsubmit={renombrar}>
		<h1 id="renombrar-titulo">Renombrar mundo</h1>
		<label class="campo">
			Nombre nuevo
			<!-- svelte-ignore a11y_autofocus -->
			<input bind:value={nombreEditado} required maxlength={LARGO_MAXIMO} autocomplete="off" autofocus />
		</label>
		<div class="acciones">
			<button type="button" class="boton" onclick={() => dialogoRenombrar?.close()}>Cancelar</button>
			<button class="boton primario">Guardar</button>
		</div>
	</form>
</dialog>

<dialog bind:this={dialogoBorrar} closedby="any" aria-labelledby="borrar-titulo">
	<form class="cuerpo" method="dialog">
		<h1 id="borrar-titulo">¿Borrar «{enEdicion?.nombre}»?</h1>
		<p>Se borra de este dispositivo y no se puede deshacer. Si quieres conservarlo, expórtalo antes.</p>
		<div class="acciones">
			<!-- svelte-ignore a11y_autofocus -->
			<button class="boton" autofocus>Cancelar</button>
			<button type="button" class="boton peligro" onclick={() => (dialogoBorrar?.close(), borrar())}>Borrar</button>
		</div>
	</form>
</dialog>

<style>
	.titulo-fila {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 1rem 1.5rem;
	}

	h1 {
		padding-left: 1rem;
		border-left: 5px solid var(--verde-claro);
	}

	.botones {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}

	.botones .boton {
		min-width: 9rem;
		font-size: 1.1rem;
	}

	.pagina {
		display: grid;
		gap: 1rem;
	}

	.subtitulo {
		color: var(--texto);
		font-size: 1.15rem;
	}

	.estado:empty {
		display: none;
	}

	.estado {
		padding: 0.6rem 1rem;
		border-radius: 12px;
		border: 1px solid var(--verde);
		background: rgb(30 124 111 / 0.15);
	}

	.lista {
		display: grid;
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.fila {
		display: grid;
		grid-template-columns: minmax(8rem, 13rem) minmax(0, 1fr) auto auto;
		align-items: center;
		gap: 1rem 1.5rem;
		padding: 0.75rem;
		border-radius: 18px;
		border: 1.5px solid var(--borde);
		background: linear-gradient(180deg, var(--panel-2), var(--panel));
	}

	.miniatura {
		aspect-ratio: 16 / 7;
		border-radius: 12px;
		overflow: hidden;
	}

	.nombre {
		min-width: 0;
	}

	h2 {
		color: var(--crema);
		font-size: 1.45rem;
		overflow-wrap: anywhere;
	}

	.credito {
		color: var(--texto-2);
		font-size: 0.9rem;
	}

	.meta {
		display: flex;
		align-items: center;
		gap: 1rem;
		white-space: nowrap;
	}

	.separador {
		width: 1.5px;
		height: 1.5rem;
		background: var(--borde);
	}

	.acciones-fila {
		display: flex;
		gap: 0.75rem;
	}

	.mas {
		padding-inline: 0.75rem;
	}

	.menu {
		min-width: 15rem;
		padding: 0.4rem;
		border: 1.5px solid var(--verde-claro);
		border-radius: 16px;
		background: var(--noche-2);
		color: var(--crema);
		box-shadow: 0 20px 50px rgb(0 0 0 / 0.5);
	}

	@supports (position-area: block-end) {
		.menu {
			inset: auto;
			margin: 0.4rem 0;
			position-area: block-end span-inline-start;
			position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
		}
	}

	/* Sin anclaje CSS: el menú sale como hoja desde abajo, nunca suelto en medio de la pantalla. */
	@supports not (position-area: block-end) {
		.menu {
			position: fixed;
			inset: auto 0.5rem 0.5rem;
			width: auto;
			margin: 0;
		}
	}

	[role='menu'] {
		display: grid;
	}

	[role='menuitem'] {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 44px;
		padding: 0.5rem 0.75rem;
		border: 0;
		border-radius: 10px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	[role='menuitem'] + [role='menuitem'] {
		border-top: 1px solid var(--borde);
		border-radius: 0 0 10px 10px;
	}

	[role='menuitem']:hover:not([aria-disabled='true']),
	[role='menuitem']:focus-visible {
		background: rgb(92 196 178 / 0.14);
	}

	[role='menuitem'][aria-disabled='true'] {
		cursor: not-allowed;
		opacity: 0.6;
	}

	[role='menuitem'] small {
		display: block;
		color: var(--texto-2);
		font-size: 0.8rem;
	}

	.peligro {
		color: #ff8a73 !important;
	}

	.boton.peligro {
		border-color: var(--coral);
	}

	code {
		color: var(--crema);
	}

	.opciones-vacio {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem;
		margin-top: 1rem;
	}

	.tipos {
		display: grid;
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.tipos label {
		display: flex;
		gap: 0.75rem;
		align-items: start;
		padding: 0.75rem 0.9rem;
		border-radius: 14px;
		border: 2px solid var(--borde);
		cursor: pointer;
	}

	.tipos label:has(:checked) {
		border-color: var(--mostaza);
		background: rgb(244 184 28 / 0.08);
	}

	.tipos input {
		flex: none;
		width: 1.2rem;
		height: 1.2rem;
		margin-top: 0.15rem;
		accent-color: var(--mostaza);
	}

	.tipos b {
		display: block;
		color: var(--crema);
	}

	@media (max-width: 860px) {
		.fila {
			grid-template-columns: 7.5rem minmax(0, 1fr);
		}

		.miniatura {
			grid-row: span 2;
			aspect-ratio: 1;
			align-self: stretch;
		}

		.meta {
			gap: 0.6rem;
			font-size: 0.9rem;
		}

		.acciones-fila {
			grid-column: 1 / -1;
		}

		.acciones-fila .boton:first-child {
			flex: 1;
		}
	}

	@media (max-width: 380px) {
		.fila {
			grid-template-columns: 5.5rem minmax(0, 1fr);
			gap: 0.75rem;
		}

		h2 {
			font-size: 1.2rem;
		}

		.meta .separador {
			display: none;
		}

		.meta {
			flex-wrap: wrap;
			white-space: normal;
		}
	}
</style>
