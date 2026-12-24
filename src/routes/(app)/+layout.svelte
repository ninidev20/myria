<script lang="ts">
	import '#lib/app/app.css';
	import { page } from '$app/state';
	import Logo from '#lib/Logo.svelte';
	import { pagina } from '#lib/rutas.ts';

	let { children } = $props();

	const secciones = [
		{ ruta: '/explorar', texto: 'Explorar' },
		{ ruta: '/mods', texto: 'Mods' },
		{ ruta: '/mundos', texto: 'Mis mundos' },
		{ ruta: '/galeria', texto: 'Galería' },
		{ ruta: '/armario', texto: 'Armario' }
	];

	// Se compara con la ruta (sin base), así funciona en la raíz y bajo /myria.
	const actual = (ruta: string) => {
		const id = page.route.id ?? '';
		return id === `/(app)${ruta}` || id.startsWith(`/(app)${ruta}/`);
	};
</script>

<svelte:head>
	<!-- Vista previa con datos de ejemplo: que los buscadores no la indexen todavía. -->
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app">
	<a class="saltar" href="#contenido">Saltar al contenido</a>

	<header class="barra">
		<div class="contenedor barra-interna">
			<a class="marca" href={pagina('/')} aria-label="Myria, ir a la portada">
				<Logo size={34} />
				<span class="divisor" aria-hidden="true"></span>
				<span class="palabra" aria-hidden="true">Myria</span>
			</a>
			<nav aria-label="Secciones">
				<ul>
					{#each secciones as s (s.ruta)}
						<li>
							<a href={pagina(s.ruta)} aria-current={actual(s.ruta) ? 'page' : undefined}>{s.texto}</a>
						</li>
					{/each}
				</ul>
			</nav>
		</div>
	</header>

	<p class="aviso-previa">
		<span class="contenedor">
			<strong>Vista previa.</strong> En Mis mundos ya puedes jugar la aventura y construir en Isla Umbral, la
			primera isla de prueba. Explorar, Mods y Galería muestran ejemplos.
		</span>
	</p>

	<main id="contenido">
		{@render children()}
	</main>

	<footer class="pie contenedor">
		<p>
			Myria es software libre (AGPL-3.0-or-later) de NiniDev20.
			<a href="https://github.com/ninidev20/myria" rel="noopener">Código en GitHub</a>
		</p>
	</footer>
</div>

<style>
	.saltar {
		position: absolute;
		left: 1rem;
		top: -4rem;
		z-index: 20;
		padding: 0.6rem 1rem;
		border-radius: 10px;
		background: var(--mostaza);
		color: #1d2330 !important;
		font-weight: 700;
	}

	.saltar:focus {
		top: 1rem;
	}

	.barra {
		position: sticky;
		top: 0;
		z-index: 10;
		background: rgb(11 20 34 / 0.88);
		backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--borde);
	}

	.barra-interna {
		display: flex;
		align-items: center;
		gap: 2.5rem;
		min-height: 68px;
	}

	.marca {
		display: inline-flex;
		align-items: center;
		gap: 0.8rem;
		text-decoration: none;
		flex-shrink: 0;
	}

	.divisor {
		width: 1.5px;
		height: 28px;
		background: var(--texto-2);
		opacity: 0.6;
	}

	.palabra {
		color: var(--crema);
		font-size: 1.45rem;
		font-weight: 600;
		letter-spacing: 0.22em;
		text-transform: uppercase;
	}

	nav ul {
		display: flex;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	nav a {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0.25rem 0.9rem;
		color: var(--crema);
		font-size: 1.1rem;
		font-weight: 550;
		text-decoration: none;
		white-space: nowrap;
	}

	nav a:hover {
		color: #ffd56a;
	}

	nav a[aria-current='page'] {
		color: #ffd56a;
	}

	nav a[aria-current='page']::after {
		content: '';
		position: absolute;
		left: 0.6rem;
		right: 0.6rem;
		bottom: 2px;
		height: 3px;
		border-radius: 3px;
		background: var(--mostaza);
		box-shadow: 0 0 10px rgb(244 184 28 / 0.6);
	}

	.aviso-previa {
		margin: 0;
		padding: 0.55rem 0;
		background: rgb(233 87 63 / 0.12);
		border-bottom: 1px solid rgb(233 87 63 / 0.35);
		color: var(--texto);
		font-size: 0.9rem;
	}

	.aviso-previa .contenedor {
		display: block;
	}

	.aviso-previa strong {
		color: #ff9a85;
	}

	main {
		padding-bottom: 3rem;
	}

	.pie {
		padding: 2rem 0 2.5rem;
		border-top: 1px solid var(--borde);
		color: var(--texto-2);
		font-size: 0.9rem;
	}

	.pie a {
		color: var(--verde-claro);
	}

	/* Celular: la marca arriba y las secciones debajo, en una fila que cabe desde 320 px. */
	@media (max-width: 720px) {
		.barra-interna {
			flex-direction: column;
			align-items: stretch;
			gap: 0;
			min-height: 0;
			padding-top: 0.6rem;
		}

		.palabra {
			font-size: 1.2rem;
		}

		nav ul {
			justify-content: space-between;
			gap: 0;
			/* Cinco secciones: si una pantalla muy angosta no las cabe, se deslizan en vez de cortarse. */
			overflow-x: auto;
			scrollbar-width: none;
		}

		nav a {
			padding-inline: 0.3rem;
			font-size: 0.98rem;
		}

		nav a[aria-current='page']::after {
			left: 0.3rem;
			right: 0.3rem;
		}
	}

	@media (max-width: 400px) {
		nav a {
			padding-inline: 0.2rem;
			font-size: 0.9rem;
		}
	}
</style>
