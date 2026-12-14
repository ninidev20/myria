<script lang="ts">
	import Escena from '#lib/app/Escena.svelte';
	import { OBRAS_DE_EJEMPLO, TIPOS_OBRA, type Obra, type TipoObra } from '#lib/catalogo/ejemplos.ts';

	let tipo = $state<TipoObra>('construcciones');
	let elegida = $state<Obra | null>(null);
	let visor = $state<HTMLDialogElement>();

	const obras = $derived(OBRAS_DE_EJEMPLO.filter((o) => o.categoria === tipo));
	const tipos = Object.entries(TIPOS_OBRA) as [TipoObra, string][];
	const tema = (o: Obra) => (o.categoria === 'capturas' ? 'captura' : 'aventura');

	function verObra(obra: Obra) {
		elegida = obra;
		visor?.showModal();
	}
</script>

<svelte:head>
	<title>Galería de la comunidad · Myria</title>
</svelte:head>

<div class="contenedor pagina">
	<h1>Galería de la comunidad</h1>

	<ul class="filtros" aria-label="Qué mostrar">
		{#each tipos as [valor, nombre] (valor)}
			<li>
				<button type="button" class="filtro" aria-pressed={tipo === valor} onclick={() => (tipo = valor)}>
					{nombre}
				</button>
			</li>
		{/each}
	</ul>

	<p class="nota">
		Obras de ejemplo dibujadas por Myria. La galería real mostrará construcciones y capturas que comparta la
		comunidad.
	</p>

	<ul class="mosaico">
		{#each obras as obra, i (obra.id)}
			<li class:grande={i === 0}>
				<article class="obra">
					<div class="fondo"><Escena semilla={obra.id} tema={tema(obra)} /></div>
					<span class="ejemplo esquina">Ejemplo</span>
					<div class="pie-obra">
						<h2>{obra.nombre}</h2>
						<p class="credito">Sin autor (ejemplo)</p>
						<button type="button" class="boton primario chico" onclick={() => verObra(obra)}>
							Ver obra<span class="sr-only"> «{obra.nombre}»</span>
						</button>
					</div>
				</article>
			</li>
		{/each}
	</ul>
</div>

<dialog bind:this={visor} closedby="any" aria-labelledby="obra-titulo" class="visor">
	{#if elegida}
		<div class="visor-imagen"><Escena semilla={elegida.id} tema={tema(elegida)} /></div>
		<div class="cuerpo">
			<span class="ejemplo">Ejemplo</span>
			<h1 id="obra-titulo">{elegida.nombre}</h1>
			<p>{elegida.descripcion}</p>
			<form method="dialog" class="acciones">
				<!-- svelte-ignore a11y_autofocus -->
				<button class="boton primario" autofocus>Cerrar</button>
			</form>
		</div>
	{/if}
</dialog>

<style>
	.pagina {
		display: grid;
		gap: 1.25rem;
		padding-top: 1.75rem;
	}

	.mosaico {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 900px) {
		.mosaico {
			grid-template-columns: 3fr 2fr;
			grid-auto-rows: minmax(15rem, auto);
		}

		.grande {
			grid-row: span 2;
		}
	}

	.obra {
		position: relative;
		display: grid;
		align-content: end;
		height: 100%;
		min-height: 14rem;
		border-radius: 18px;
		overflow: hidden;
		border: 1.5px solid var(--borde);
	}

	.grande .obra {
		min-height: 20rem;
	}

	.fondo {
		position: absolute;
		inset: 0;
	}

	.esquina {
		position: absolute;
		top: 0.75rem;
		left: 0.75rem;
	}

	.pie-obra {
		position: relative;
		display: grid;
		justify-items: start;
		gap: 0.25rem;
		padding: 3rem 1.25rem 1.25rem;
		background: linear-gradient(0deg, rgb(11 20 34 / 0.92) 20%, transparent);
	}

	.pie-obra h2 {
		color: var(--crema);
		font-size: 1.3rem;
	}

	.grande .pie-obra h2 {
		font-size: clamp(1.6rem, 3vw, 2.4rem);
	}

	.credito {
		color: var(--texto);
		font-style: italic;
		margin-bottom: 0.6rem;
	}

	.visor {
		width: min(100% - 2rem, 56rem);
	}

	.visor-imagen {
		aspect-ratio: 16 / 9;
	}
</style>
