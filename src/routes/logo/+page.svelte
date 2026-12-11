<script lang="ts">
	// Página temporal para elegir el logo. Se quita cuando haya uno elegido.
	const variantes = [
		{
			id: 'a',
			nombre: 'A · Prisma',
			idea: 'Un bloque con tres caras de color y una esfera en órbita: un mundo y todo lo que gira a su alrededor.'
		},
		{
			id: 'b',
			nombre: 'B · Constelación',
			idea: 'Un bloque, una esfera y un prisma juntos: cada mundo puede estar hecho de formas distintas.'
		},
		{
			id: 'c',
			nombre: 'C · Escalera infinita',
			idea: 'Bloques cada vez más pequeños que suben hacia una esfera: mundos dentro de mundos, sin final.'
		}
	];
</script>

<svelte:head>
	<title>Variantes de logo · Myria</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<a class="volver" href="/">← Volver a la portada</a>
	<h1>Variantes de logo</h1>
	<p class="nota">
		Tres propuestas originales para elegir. Todas usan el mismo nombre «myria» con letras redondas y un
		pequeño bloque dorado como punto de la i. Esta página es temporal.
	</p>

	{#each variantes as v (v.id)}
		<section aria-labelledby="v-{v.id}">
			<h2 id="v-{v.id}">{v.nombre}</h2>
			<p>{v.idea}</p>
			<div class="muestras">
				<img class="completo" src="/marca/logo-{v.id}.svg" alt="Logo {v.nombre} con el nombre" width="262" height="74" />
				<div class="iconos">
					<img src="/marca/simbolo-{v.id}.svg" alt="Símbolo {v.nombre} grande" width="96" height="96" />
					<img src="/marca/simbolo-{v.id}.svg" alt="Símbolo {v.nombre} mediano" width="48" height="48" />
					<img src="/marca/simbolo-{v.id}.svg" alt="Símbolo {v.nombre} como ícono de pestaña" width="24" height="24" />
				</div>
			</div>
		</section>
	{/each}
</main>

<style>
	main {
		max-width: 860px;
		margin-inline: auto;
		padding: clamp(1.5rem, 5vw, 3rem) 1.25rem 4rem;
	}

	.volver {
		color: var(--menta);
	}

	h1 {
		margin-top: 1.25rem;
		font-size: clamp(2rem, 6vw, 2.8rem);
		font-weight: 850;
	}

	.nota {
		color: var(--texto-2);
		margin-top: 0.5rem;
	}

	section {
		margin-top: 2rem;
		padding: clamp(1.25rem, 4vw, 2rem);
		border: 1px solid var(--borde);
		border-radius: 20px;
		background: var(--panel);
	}

	h2 {
		font-size: 1.3rem;
	}

	section p {
		color: var(--texto-2);
		margin-top: 0.35rem;
	}

	.muestras {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1.5rem 2.5rem;
		margin-top: 1.25rem;
	}

	.completo {
		width: min(100%, 360px);
		height: auto;
	}

	.iconos {
		display: flex;
		align-items: end;
		gap: 1.25rem;
	}
</style>
