<script lang="ts">
	// Un bloque dibujado como se ve puesto (cubo.ts), para la barra y los botones de material.
	import { ALTO_CUBO, ANCHO_CUBO, cubo } from './cubo';

	let { id, ancho = 38 }: { id: number; ancho?: number } = $props();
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

<canvas bind:this={lienzo} width={ANCHO_CUBO} height={ALTO_CUBO} style:width="{ancho}px" style:height="{(ancho * ALTO_CUBO) / ANCHO_CUBO}px" aria-hidden="true"></canvas>

<style>
	canvas {
		display: block;
		flex: none;
		pointer-events: none;
	}
</style>
