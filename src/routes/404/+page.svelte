<script lang="ts">
	import { pagina } from '#lib/rutas.ts';
</script>

<svelte:head>
	<title>Página no encontrada · Myria</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<p class="codigo">404</p>
	<h1>Este mundo todavía no existe</h1>
	<p>La página que buscas no está aquí.</p>
	<a href={pagina('/')}>Volver al inicio de Myria</a>
</main>

<style>
	main {
		min-height: 100dvh;
		display: grid;
		place-content: center;
		gap: 0.75rem;
		padding: 2rem;
		text-align: center;
	}

	.codigo {
		font-size: 4rem;
		font-weight: 800;
		color: var(--violeta);
	}

	p {
		color: var(--texto-2);
	}
</style>
