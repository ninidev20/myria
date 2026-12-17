<script lang="ts">
	// «Mis variantes»: copias de los juegos del catálogo con nombre, tema y tiempo propios, sin
	// código. Se guardan en este dispositivo (aparte de los mundos) y se prueban o comparten como el
	// juego original: el link de invitación lleva la revisión de esa variante.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		EDITABLES,
		borrarVariante,
		datosIniciales,
		guardarVariante,
		leerVariantes,
		type Variante
	} from '#lib/partida/variantes.ts';

	const JUEGOS = Object.entries(EDITABLES).map(([id, e]) => ({ id, nombre: e.nombre }));

	let variantes = $state<Variante[]>([]);
	let aviso = $state('');
	let dialogo = $state<HTMLDialogElement>();
	let dialogoBorrar = $state<HTMLDialogElement>();
	/** Lo que se está editando: el juego, los datos y, si ya existía, su id. */
	let edicion = $state<{ juego: string; datos: Record<string, unknown>; id?: string }>({ juego: 'construye', datos: {} });
	let porBorrar = $state<Variante>();

	const editable = $derived(EDITABLES[edicion.juego]);

	function recargar() {
		try {
			variantes = leerVariantes(localStorage);
		} catch {
			variantes = [];
		}
	}

	onMount(recargar);

	function crear() {
		const juego = JUEGOS[0].id;
		edicion = { juego, datos: datosIniciales(juego, EDITABLES[juego].nombre) ?? {} };
		dialogo?.showModal();
	}

	function cambiarJuego(juego: string) {
		edicion = { juego, datos: datosIniciales(juego, EDITABLES[juego].nombre) ?? {} };
	}

	function editar(v: Variante) {
		edicion = { juego: v.juego, datos: { ...v.datos }, id: v.id };
		dialogo?.showModal();
	}

	function guardar(e: SubmitEvent) {
		e.preventDefault();
		try {
			const v = guardarVariante(localStorage, edicion.juego, edicion.datos, edicion.id);
			aviso = v ? `Guardaste «${v.datos.titulo}».` : 'No se pudo guardar la variante.';
		} catch {
			aviso = 'No se pudo guardar la variante: el navegador no deja guardar en este dispositivo.';
		}
		dialogo?.close();
		recargar();
	}

	function duplicar(v: Variante) {
		const titulo = `${v.datos.titulo} (copia)`.slice(0, 40);
		try {
			guardarVariante(localStorage, v.juego, { ...v.datos, titulo });
			aviso = `Duplicaste «${v.datos.titulo}».`;
		} catch {
			aviso = 'No se pudo duplicar la variante.';
		}
		recargar();
	}

	function pedirBorrar(v: Variante) {
		porBorrar = v;
		dialogoBorrar?.showModal();
	}

	function borrar() {
		if (!porBorrar) return;
		borrarVariante(localStorage, porBorrar.id);
		aviso = `Borraste «${porBorrar.datos.titulo}». El juego original sigue igual.`;
		porBorrar = undefined;
		recargar();
	}

	function probar(v: Variante) {
		goto(`${resolve('/partida')}?j=${encodeURIComponent(v.juego)}&v=${encodeURIComponent(v.id)}`);
	}
</script>

<section class="variantes" aria-labelledby="variantes-titulo">
	<div class="titulo-fila">
		<div>
			<h2 id="variantes-titulo">Mis variantes de juegos</h2>
			<p class="nota">Copia un juego del catálogo y cámbiale el nombre, el tema o el tiempo. Sin código.</p>
		</div>
		<button type="button" class="boton primario" onclick={crear}>Crear variante</button>
	</div>
	<p class="estado" role="status">{aviso}</p>
	{#if variantes.length === 0}
		<p class="vacio">Todavía no tienes variantes. Prueba con «Puente en un minuto»: Construye con tu tema y 1 minuto.</p>
	{:else}
		<ul class="lista">
			{#each variantes as v (v.id)}
				<li class="fila">
					<div class="nombre">
						<h3>{v.datos.titulo}</h3>
						<p class="nota">Variante de {EDITABLES[v.juego].nombre} · {EDITABLES[v.juego].resumen(v.datos)}</p>
					</div>
					<div class="acciones">
						<button type="button" class="boton primario chico" onclick={() => probar(v)}>Probar</button>
						<button type="button" class="boton chico" onclick={() => editar(v)}>Editar</button>
						<button type="button" class="boton chico" onclick={() => duplicar(v)}>Duplicar</button>
						<button type="button" class="boton chico" onclick={() => pedirBorrar(v)} aria-label="Borrar {v.datos.titulo}">Borrar</button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<dialog bind:this={dialogo} closedby="any" aria-labelledby="variante-titulo">
	<form class="cuerpo" onsubmit={guardar}>
		<h1 id="variante-titulo">{edicion.id ? 'Editar variante' : 'Crear variante'}</h1>
		{#if !edicion.id}
			<label class="campo">
				Juego de base
				<select value={edicion.juego} onchange={(e) => cambiarJuego(e.currentTarget.value)}>
					{#each JUEGOS as j (j.id)}
						<option value={j.id}>{j.nombre}</option>
					{/each}
				</select>
			</label>
		{/if}
		{#each editable.campos as c (c.clave)}
			<label class="campo">
				{c.etiqueta}
				{#if c.tipo === 'texto'}
					<input
						value={(edicion.datos[c.clave] as string) ?? ''}
						oninput={(e) => (edicion.datos[c.clave] = e.currentTarget.value)}
						maxlength={c.max}
						placeholder={c.vacio}
						required={c.clave === 'titulo'}
						autocomplete="off"
					/>
				{:else}
					<select
						value={String(edicion.datos[c.clave])}
						onchange={(e) => (edicion.datos[c.clave] = Number(e.currentTarget.value))}
					>
						{#each c.opciones as o (o.valor)}
							<option value={String(o.valor)}>{o.texto}</option>
						{/each}
					</select>
				{/if}
				{#if c.ayuda}<small>{c.ayuda}</small>{/if}
			</label>
		{/each}
		<p class="nota">Se guarda solo en este dispositivo. El juego original no cambia.</p>
		<div class="acciones">
			<button type="button" class="boton" onclick={() => dialogo?.close()}>Cancelar</button>
			<button class="boton primario">Guardar</button>
		</div>
	</form>
</dialog>

<dialog bind:this={dialogoBorrar} closedby="any" aria-labelledby="borrar-variante-titulo">
	<form class="cuerpo" method="dialog">
		<h1 id="borrar-variante-titulo">¿Borrar «{porBorrar?.datos.titulo}»?</h1>
		<p>Solo se borra esta variante. El juego original y tus mundos no cambian.</p>
		<div class="acciones">
			<button class="boton">Cancelar</button>
			<button type="button" class="boton peligro" onclick={() => (dialogoBorrar?.close(), borrar())}>Borrar</button>
		</div>
	</form>
</dialog>

<style>
	.variantes {
		display: grid;
		gap: 1rem;
		margin-top: 2.5rem;
	}

	.titulo-fila {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 1rem;
	}

	h2 {
		padding-left: 1rem;
		border-left: 5px solid var(--mostaza);
		font-size: 1.6rem;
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
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.fila {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1.5rem;
		padding: 0.9rem 1rem;
		border-radius: 18px;
		border: 1.5px solid var(--borde);
		background: linear-gradient(180deg, var(--panel-2), var(--panel));
	}

	h3 {
		font-size: 1.2rem;
	}

	.acciones {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.campo select {
		min-height: 48px;
		padding: 0.5rem 0.9rem;
		border-radius: 12px;
		border: 2px solid var(--verde-claro);
		background: var(--noche);
		color: var(--crema);
		font: inherit;
	}

	.boton.peligro {
		border-color: var(--coral);
		color: #ff8a73;
	}

	.campo small {
		color: var(--texto-2);
		font-weight: 400;
	}
</style>
