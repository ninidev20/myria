<script lang="ts">
	// Un bloque dibujado como se ve puesto (cubo.ts), para la barra y los botones de material. Siempre a
	// su tamaño: encogerlo borraría las juntas.
	import { ALTO_CUBO, ANCHO_CUBO, cubo } from './cubo';

	let { id }: { id: number } = $props();
	let lienzo: HTMLCanvasElement;

	$effect(() => {
		const { d } = cubo(id);
		const fila = ANCHO_CUBO * 4;
		const datos = new ImageData(ANCHO_CUBO, ALTO_CUBO);
		// El dibujo guarda la fila de abajo primero; el canvas, la de arriba.
		for (let y = 0; y < ALTO_CUBO; y++) datos.data.set(d.subarray(y * fila, (y + 1) * fila), (ALTO_CUBO - 1 - y) * fila);
		lienzo.getContext('2d')?.putImageData(datos, 0, 0);
	});
</script>

<canvas bind:this={lienzo} width={ANCHO_CUBO} height={ALTO_CUBO} style:width="{ANCHO_CUBO}px" style:height="{ALTO_CUBO}px" aria-hidden="true"></canvas>

<style>
	canvas {
		display: block;
		flex: none;
		pointer-events: none;
	}

	/* Un píxel del dibujo son uno, dos, tres o cuatro de pantalla: nítido. Con escalas a medias, que
	   el navegador suavice; si no, unos píxeles saldrían más gordos que otros. */
	@media (resolution: 1x), (resolution: 2x), (resolution: 3x), (resolution: 4x) {
		canvas {
			image-rendering: pixelated;
		}
	}
</style>
