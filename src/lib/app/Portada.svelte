<script lang="ts">
	// Banda superior con la ilustración de la portada de Myria (arte de Ricardo, ver README).
	// Es decoración de la página, no una captura de un mundo.
	let { children } = $props();
</script>

<section class="portada">
	<picture class="imagen">
		<source
			type="image/avif"
			srcset="/portada/myria-640.avif 640w, /portada/myria-1024.avif 1024w, /portada/myria-1672.avif 1672w"
			sizes="100vw"
		/>
		<img
			src="/portada/myria-1024.webp"
			srcset="/portada/myria-640.webp 640w, /portada/myria-1024.webp 1024w, /portada/myria-1672.webp 1672w"
			sizes="100vw"
			width="1672"
			height="941"
			alt=""
			fetchpriority="high"
		/>
	</picture>
	<div class="contenedor contenido">
		{@render children()}
	</div>
</section>

<style>
	.portada {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		padding-block: clamp(3.5rem, 12vw, 9rem) 1.75rem;
	}

	.imagen {
		position: absolute;
		inset: 0;
		z-index: -1;
	}

	.imagen img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 60% 40%;
	}

	.imagen::after {
		content: '';
		position: absolute;
		inset: 0;
		background:
			linear-gradient(90deg, rgb(11 20 34 / 0.85) 0%, rgb(11 20 34 / 0.35) 55%, rgb(11 20 34 / 0.15)),
			linear-gradient(0deg, var(--noche) 2%, rgb(11 20 34 / 0.2) 45%, transparent 70%);
	}

	.contenido {
		display: grid;
		gap: 1.25rem;
	}

	.contenido :global(h1) {
		text-shadow: 0 2px 20px rgb(0 0 0 / 0.5);
	}
</style>
