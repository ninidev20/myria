<script lang="ts">
	// Portada: muestra el render fijo del mundo de muestra y, en pantallas grandes con WebGL,
	// lo reemplaza por la misma escena en 3D en vivo. three.js solo se descarga en ese caso.
	// En celulares, con «reducir movimiento» o con ahorro de datos se queda la imagen fija.
	import { onMount } from 'svelte';

	let lienzo: HTMLCanvasElement;
	let vivo = $state(false);

	onMount(() => {
		const grande = matchMedia('(min-width: 900px) and (pointer: fine)').matches;
		const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const ahorro = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
			?.saveData;
		if (!grande || quieto || ahorro || !hayWebGL()) return;

		let detener = () => {};
		let cancelado = false;
		import('./escena')
			.then(({ montarEscena }) => {
				if (cancelado) return;
				detener = montarEscena(lienzo, () => (vivo = true));
			})
			.catch(() => {
				// Si algo falla, la imagen fija ya está en pantalla.
			});
		return () => {
			cancelado = true;
			detener();
		};
	});

	function hayWebGL() {
		try {
			return !!document.createElement('canvas').getContext('webgl2');
		} catch {
			return false;
		}
	}
</script>

<div class="escena" class:vivo>
	<img
		src="/mundos/portada-1300.webp"
		srcset="/mundos/portada-650.webp 650w, /mundos/portada-1300.webp 1300w"
		sizes="(max-width: 900px) min(100vw, 560px), 50vw"
		width="1300"
		height="1000"
		alt="Tres islas flotantes hechas de bloques: una con ruinas y una torre, otra con una pista de carreras y otra con una pequeña ciudad."
		fetchpriority="high"
	/>
	<canvas bind:this={lienzo} aria-hidden="true"></canvas>
</div>

<style>
	.escena {
		position: relative;
		aspect-ratio: 13 / 10;
		width: 100%;
	}

	.escena::before {
		content: '';
		position: absolute;
		inset: 8% 6%;
		background:
			radial-gradient(closest-side at 40% 45%, rgb(126 240 210 / 0.16), transparent),
			radial-gradient(closest-side at 65% 60%, rgb(169 163 255 / 0.2), transparent);
		filter: blur(20px);
		z-index: -1;
	}

	img,
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	img {
		object-fit: contain;
		animation: flotar 7s ease-in-out infinite alternate;
		transition: opacity 0.8s ease;
	}

	canvas {
		opacity: 0;
		transition: opacity 0.8s ease;
	}

	.vivo canvas {
		opacity: 1;
	}

	.vivo img {
		opacity: 0;
	}

	@keyframes flotar {
		to {
			transform: translateY(-8px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		img {
			animation: none;
		}
	}
</style>
