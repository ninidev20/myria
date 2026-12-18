<script lang="ts">
	import { onMount } from 'svelte';
	import { archivo } from '#lib/rutas.ts';
	import {
		BASES,
		CATALOGO,
		correcaminos,
		guardarArmario,
		LARGO_NOMBRE,
		leerArmario,
		MAX_ATUENDOS,
		nombreDeOpcion,
		otraOpcion,
		PRENDAS,
		type Armario,
		type Atuendo,
		type Prenda
	} from '#lib/juego/armario.ts';
	import { LISTA_RECAMBIOS, OPCIONES_ORIGINALES, otroRecambio, RECAMBIOS, type OpcionesV2, type Recambio } from '#lib/juego/recambios-v2.ts';
	import type { VistaArmario } from '#lib/juego/vista-armario.ts';

	/** El avatar v2 no es un atuendo guardado: se elige con este id en la lista. */
	const V2 = 'avatar-v2';

	let armario = $state<Armario>({ v: 1, atuendos: [], activo: null, v2: { ...OPCIONES_ORIGINALES } });
	let elegido = $state(V2);
	let borradorV2 = $state<OpcionesV2>({ ...OPCIONES_ORIGINALES });
	let borrador = $state<Atuendo>(correcaminos());
	let listo = $state(false);
	let mensaje = $state('');
	let sinVista = $state('');
	let cargandoVista = $state(true);
	let lienzo = $state<HTMLCanvasElement>();
	let vista: VistaArmario | undefined;

	const enV2 = $derived(elegido === V2);
	const guardado = $derived(armario.atuendos.find((a) => a.id === elegido));
	const cambios = $derived(!guardado || JSON.stringify(guardado) !== JSON.stringify(borrador));
	const puesto = $derived(armario.activo === elegido && !!guardado);
	const cambiosV2 = $derived(LISTA_RECAMBIOS.some((r) => borradorV2[r] !== armario.v2[r]));
	const puestoV2 = $derived(armario.activo === null);
	const almacen = () => (typeof localStorage === 'undefined' ? undefined : localStorage);

	function elegirV2() {
		elegido = V2;
		borradorV2 = { ...armario.v2 };
		mensaje = '';
	}

	function elegir(a: Atuendo) {
		elegido = a.id;
		borrador = structuredClone($state.snapshot(a));
		mensaje = '';
	}

	function escribir(nuevo: Armario, aviso: string) {
		if (guardarArmario(almacen(), nuevo)) {
			armario = nuevo;
			mensaje = aviso;
		} else {
			armario = nuevo;
			mensaje = 'Este navegador no dejó guardar (puede estar en modo privado). El cambio vale solo mientras sigas aquí.';
		}
	}

	function conBorrador(): Armario {
		const copia = structuredClone($state.snapshot(borrador));
		copia.nombre = copia.nombre.replace(/\s+/g, ' ').trim().slice(0, LARGO_NOMBRE) || 'Atuendo';
		borrador = copia;
		const atuendos = armario.atuendos.some((a) => a.id === copia.id)
			? armario.atuendos.map((a) => (a.id === copia.id ? copia : a))
			: [...armario.atuendos, copia];
		return { ...armario, atuendos };
	}

	const guardar = () => escribir(conBorrador(), 'Atuendo guardado.');
	const ponerme = () => escribir({ ...conBorrador(), activo: borrador.id }, `Te pusiste «${borrador.nombre}».`);
	const quitarme = () => escribir({ ...armario, activo: null }, 'Vuelves al avatar v2.');
	const guardarV2 = () => escribir({ ...armario, v2: { ...$state.snapshot(borradorV2) } }, 'Avatar v2 guardado.');
	const ponermeV2 = () => escribir({ ...armario, activo: null, v2: { ...$state.snapshot(borradorV2) } }, 'Te pusiste el avatar v2.');
	const cambiarRecambio = (r: Recambio, paso: 1 | -1) => (borradorV2[r] = otroRecambio(r, borradorV2[r], paso));

	function nuevo() {
		if (armario.atuendos.length >= MAX_ATUENDOS) return;
		const a: Atuendo = {
			...structuredClone($state.snapshot(borrador)),
			id: crypto.randomUUID(),
			nombre: `Atuendo ${armario.atuendos.length + 1}`
		};
		escribir({ ...armario, atuendos: [...armario.atuendos, a] }, 'Atuendo nuevo, copiado del que estabas viendo.');
		elegir(a);
	}

	function borrar() {
		if (!guardado) return;
		const atuendos = armario.atuendos.filter((a) => a.id !== elegido);
		if (atuendos.length === 0) atuendos.push(correcaminos(crypto.randomUUID()));
		escribir({ ...armario, atuendos, activo: armario.activo === elegido ? null : armario.activo }, `Borraste «${guardado.nombre}».`);
		elegir(atuendos[0]);
	}

	const cambiarPieza = (p: Prenda, paso: 1 | -1) => (borrador.piezas[p] = otraOpcion(p, borrador.piezas[p], paso));

	onMount(() => {
		const leido = leerArmario(almacen());
		armario = leido;
		const activo = leido.atuendos.find((a) => a.id === leido.activo);
		if (activo) elegir(activo);
		else elegirV2();
		listo = true;

		let cerrada = false;
		const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
		import('#lib/juego/vista-armario.ts')
			.then(({ crearVistaArmario }) => {
				if (cerrada || !lienzo) return;
				vista = crearVistaArmario(lienzo, archivo, reducido);
				return enV2 ? vista.mostrarV2($state.snapshot(borradorV2)) : vista.mostrar($state.snapshot(borrador));
			})
			.catch(() => (sinVista = 'Este navegador no pudo mostrar la vista 3D. Igual puedes armar y guardar tus atuendos.'))
			.finally(() => (cargandoVista = false));
		return () => {
			cerrada = true;
			vista?.dispose();
		};
	});

	// La vista sigue al borrador; si bajar una pieza falla, se avisa sin perder lo elegido.
	$effect(() => {
		const v2 = enV2;
		const a = $state.snapshot(borrador);
		const o = $state.snapshot(borradorV2);
		if (!vista) return;
		cargandoVista = true;
		(v2 ? vista.mostrarV2(o) : vista.mostrar(a))
			.then(() => (sinVista = ''))
			.catch(() => (sinVista = 'No se pudo bajar una de las piezas. Revisa tu conexión e inténtalo otra vez.'))
			.finally(() => (cargandoVista = false));
	});
</script>

<svelte:head>
	<title>Armario · Myria</title>
</svelte:head>

<div class="contenedor pagina">
	<h1>Armario</h1>
	<p class="nota">
		Tu personaje es el avatar v2: respira, camina y saluda (tecla H). Cámbiale el pelo o la chaqueta, o ponte un atuendo
		clásico en su lugar. Se guarda solo en este equipo y no cambia tu tamaño en el juego. Lo ves en tercera persona (tecla
		V). En las salas los demás te ven con el avatar v2 y la chaqueta de tu color, sin tus cambios del armario.
	</p>

	{#if listo}
		<ul class="filtros" aria-label="Tus atuendos">
			<li>
				<button type="button" class="filtro" aria-pressed={enV2} onclick={elegirV2}>
					Avatar v2{puestoV2 ? ' · puesto' : ''}
				</button>
			</li>
			{#each armario.atuendos as a (a.id)}
				<li>
					<button type="button" class="filtro" aria-pressed={elegido === a.id} onclick={() => elegir(a)}>
						{a.nombre}{armario.activo === a.id ? ' · puesto' : ''}
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="taller">
		<div class="vitrina">
			<canvas bind:this={lienzo} aria-label={enV2 ? 'Vista del avatar v2' : `Vista del atuendo «${borrador.nombre}»`}></canvas>
			{#if cargandoVista}<span class="ejemplo esquina">Cargando piezas…</span>{/if}
			{#if enV2 && !cargandoVista && !sinVista}
				<button type="button" class="boton chico saludar" onclick={() => vista?.saludar()}>Saludar</button>
			{/if}
			{#if sinVista}<p class="aviso-vista">{sinVista}</p>{/if}
		</div>

		{#if enV2}
			<form class="editor" onsubmit={(e) => (e.preventDefault(), guardarV2())}>
				<ul class="prendas">
					{#each LISTA_RECAMBIOS as r (r)}
						<li>
							<span class="titulo">{RECAMBIOS[r].titulo}</span>
							<button type="button" class="boton chico flecha" aria-label="{RECAMBIOS[r].titulo} anterior" onclick={() => cambiarRecambio(r, -1)}>◀</button>
							<output aria-live="polite">{RECAMBIOS[r].opciones[borradorV2[r]].nombre}</output>
							<button type="button" class="boton chico flecha" aria-label="{RECAMBIOS[r].titulo} siguiente" onclick={() => cambiarRecambio(r, 1)}>▶</button>
						</li>
					{/each}
				</ul>
				<div class="acciones">
					{#if !puestoV2}
						<button type="button" class="boton primario" onclick={ponermeV2}>Ponérmelo</button>
					{/if}
					<button class="boton" class:primario={puestoV2} disabled={!cambiosV2}>Guardar</button>
				</div>
				<p class="nota" role="status">{mensaje}</p>
				<p class="nota">La melena y la chaqueta larga son recambios de prueba para comprobar el cambio de piezas; el arte final lo prepara Arais.</p>
			</form>
		{:else}
		<form class="editor" onsubmit={(e) => (e.preventDefault(), guardar())}>
			<label class="campo">
				Nombre
				<input bind:value={borrador.nombre} maxlength={LARGO_NOMBRE} autocomplete="off" required />
			</label>

			<fieldset class="bases">
				<legend>Base</legend>
				{#each BASES as b (b.id)}
					<button type="button" class="filtro" aria-pressed={borrador.base === b.id} onclick={() => (borrador.base = b.id)}>
						{b.nombre}
					</button>
				{/each}
			</fieldset>

			<ul class="prendas">
				{#each PRENDAS as p (p)}
					<li>
						<span class="titulo">{CATALOGO[p].titulo}</span>
						<button type="button" class="boton chico flecha" aria-label="{CATALOGO[p].titulo} anterior" onclick={() => cambiarPieza(p, -1)}>◀</button>
						<output aria-live="polite">{nombreDeOpcion(p, borrador.piezas[p])}</output>
						<button type="button" class="boton chico flecha" aria-label="{CATALOGO[p].titulo} siguiente" onclick={() => cambiarPieza(p, 1)}>▶</button>
					</li>
				{/each}
			</ul>

			<div class="acciones">
				{#if puesto && !cambios}
					<button type="button" class="boton" onclick={quitarme}>Quitármelo</button>
				{:else}
					<button type="button" class="boton primario" onclick={ponerme}>Ponérmelo</button>
				{/if}
				<button class="boton" disabled={!cambios}>Guardar</button>
				<button type="button" class="boton" onclick={nuevo} disabled={armario.atuendos.length >= MAX_ATUENDOS}>Copiar como nuevo</button>
				<button type="button" class="boton" onclick={borrar} disabled={!guardado}>Borrar</button>
			</div>
			<p class="nota" role="status">{mensaje}</p>
			<p class="nota">Hasta {MAX_ATUENDOS} atuendos. La capa y el pelo largo pueden atravesar la ropa en algunas combinaciones.</p>
		</form>
		{/if}
	</div>
</div>

<style>
	.pagina {
		display: grid;
		gap: 1.25rem;
		padding-top: 1.75rem;
	}
	.taller {
		display: grid;
		gap: 1.25rem;
	}
	@media (min-width: 860px) {
		.taller {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
			align-items: start;
		}
	}
	.vitrina {
		position: relative;
		aspect-ratio: 3 / 4;
		max-height: 62vh;
		width: 100%;
		border-radius: 18px;
		border: 1.5px solid var(--borde);
		background: radial-gradient(circle at 50% 35%, var(--panel-2), var(--noche) 75%);
		overflow: hidden;
		justify-self: center;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
	.esquina {
		position: absolute;
		top: 0.75rem;
		left: 0.75rem;
	}
	.saludar {
		position: absolute;
		right: 0.75rem;
		bottom: 0.75rem;
		min-height: 44px;
	}
	.aviso-vista {
		position: absolute;
		inset: auto 1rem 1rem;
		color: var(--texto);
	}
	.editor {
		display: grid;
		gap: 1rem;
	}
	.bases {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		border: 0;
		margin: 0;
		padding: 0;
	}
	.bases legend {
		font-weight: 600;
		margin-bottom: 0.4rem;
	}
	.prendas {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.prendas li {
		display: grid;
		grid-template-columns: 5.5rem 44px minmax(0, 1fr) 44px;
		align-items: center;
		gap: 0.5rem;
		padding: 0.35rem 0.5rem;
		border-radius: 12px;
		background: var(--panel);
	}
	.titulo {
		font-weight: 600;
		color: var(--texto-2);
	}
	output {
		text-align: center;
		color: var(--crema);
		overflow-wrap: anywhere;
	}
	.flecha {
		min-width: 44px;
		min-height: 44px;
		padding: 0;
	}
	.acciones {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>
