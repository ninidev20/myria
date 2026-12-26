<script lang="ts">
	// Un bloque dibujado como se ve puesto (cubo.ts), para la barra y los botones de material.
	import { cubo, LADO_CUBO } from './cubo';

	let { id, lado = 40 }: { id: number; lado?: number } = $props();
	let lienzo: HTMLCanvasElement;

	$effect(() => {
		const { d } = cubo(id);
		const fila = LADO_CUBO * 4;
		const datos = new ImageData(LADO_CUBO, LADO_CUBO);
		// El dibujo guarda la fila de abajo primero; el canvas, la de arriba.
		for (let y = 0; y < LADO_CUBO; y++) datos.data.set(d.subarray(y * fila, (y + 1) * fila), (LADO_CUBO - 1 - y) * fila);
		lienzo.getContext('2d')?.putImageData(datos, 0, 0);
	});
</script>

<canvas bind:this={lienzo} width={LADO_CUBO} height={LADO_CUBO} style:width="{lado}px" style:height="{lado}px" aria-hidden="true"></canvas>

<style>
	canvas {
		display: block;
		pointer-events: none;
	}
</style>
