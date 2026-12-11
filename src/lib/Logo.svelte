<script lang="ts">
	// Ícono de Myria para la barra: la puerta entre pétalos, versión simplificada y estática.
	import { ICONO, PUERTA_ICONO, COLORES } from './marca/piezas';

	let { size = 30 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true" focusable="false">
	<rect width="128" height="128" rx="28" fill={COLORES.crema} />
	{#each ICONO as p (p.id)}
		<path d={p.d} fill={p.fill} stroke={COLORES.crema} stroke-width="5" stroke-linejoin="round" />
	{/each}
	<path d={PUERTA_ICONO.marco} fill={COLORES.crema} />
	<path d={PUERTA_ICONO.hoja} fill={COLORES.verde} />
</svg>
