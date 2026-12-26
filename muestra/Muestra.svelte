<script lang="ts">
	// La pantalla de juego de Myria tal cual, con un interruptor encima para comparar.
	import Jugar from '../src/routes/jugar/+page.svelte';
	import Aventura from '../src/lib/aventura/Aventura.svelte';
	import { control, type Cual } from './doble';
	import { pueblo } from './pueblo';

	let cual = $state<Cual>('ahora');
	let donde = $state<'isla' | 'pueblo'>('isla');
	let mundo = $state.raw(pueblo());
	let fps = $state(0);
	control.alCambiar = (c) => (cual = c);
	const ver = (c: Cual) => control.partida && control.ver(c);

	$effect(() => {
		let cuadros = 0;
		let desde = performance.now();
		let id = requestAnimationFrame(function paso(t) {
			cuadros++;
			if (t - desde > 1000) {
				fps = Math.round((cuadros * 1000) / (t - desde));
				cuadros = 0;
				desde = t;
			}
			id = requestAnimationFrame(paso);
		});
		return () => cancelAnimationFrame(id);
	});
</script>

<svelte:window onkeydown={(e) => e.code === 'KeyT' && !e.repeat && ver(cual === 'antes' ? 'ahora' : 'antes')} />

{#if donde === 'isla'}
	<Jugar />
{:else}
	<Aventura {...mundo} />
{/if}
<div class="comparar" class:pueblo={donde === 'pueblo'} role="group" aria-label="Comparar las texturas">
	<button type="button" aria-pressed={cual === 'antes'} onclick={(e) => (ver('antes'), e.currentTarget.blur())}>Antes</button>
	<button type="button" aria-pressed={cual === 'ahora'} onclick={(e) => (ver('ahora'), e.currentTarget.blur())}>Pixel art</button>
	<button type="button" onclick={(e) => (e.currentTarget.blur(), (mundo = pueblo()), (donde = donde === 'isla' ? 'pueblo' : 'isla'))}>{donde === 'isla' ? 'Ir al pueblo' : 'Ir a la isla'}</button>
	<span>{fps} fps</span>
</div>

<style>
	.comparar {
		position: fixed;
		z-index: 5;
		top: calc(76px + env(safe-area-inset-top, 0px));
		left: 14px;
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px;
		border-radius: 12px;
		background: rgb(16 22 38 / 0.88);
		color: #f8f0dc;
		font: 600 14px/1 system-ui, sans-serif;
	}
	/* En el pueblo, debajo del objetivo y de la bolsa. */
	.comparar.pueblo {
		top: calc(142px + env(safe-area-inset-top, 0px));
	}
	@media (max-width: 380px) {
		.comparar > button {
			padding: 0 9px;
			font-size: 13px;
			white-space: nowrap;
		}
		.comparar span {
			display: none;
		}
	}
	button {
		min-height: 44px;
		padding: 0 14px;
		border: 0;
		border-radius: 9px;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		background: #f4b81c;
		color: #0b1422;
	}
	button:focus-visible {
		outline: 2px solid #f8f0dc;
		outline-offset: 2px;
	}
	span {
		min-width: 52px;
		padding: 0 8px;
		font-variant-numeric: tabular-nums;
		opacity: 0.8;
	}
</style>
