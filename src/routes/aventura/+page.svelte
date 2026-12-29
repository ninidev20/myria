<script lang="ts">
	// Abrir un mundo de aventura de Mis mundos. Aquí solo se busca, se revisa y se aparta para esta
	// pestaña; el juego está en src/lib/aventura/Aventura.svelte.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { empezoPartida } from '#lib/latido.ts';
	import { pagina } from '#lib/rutas.ts';
	import { leerAventura } from '@myria/nucleo';
	import Aventura from '#lib/aventura/Aventura.svelte';
	import { almacenIndexedDB, type Almacen } from '#lib/mundos/almacen.ts';
	import { conAventura, esAventura, type MundoGuardado } from '#lib/mundos/mundo.ts';

	let abierto = $state.raw<{ almacen: Almacen; mundo: MundoGuardado; bloques?: Uint8Array } | null>(null);
	let error = $state('');

	/**
	 * Un mundo se juega en una sola pestaña: con dos, la última en guardar borraría lo que se ganó en
	 * la otra. Devuelve cómo soltarlo, o null si ya está abierto. (Sin Web Locks se juega igual.)
	 */
	function apartar(id: string): Promise<(() => void) | null> {
		if (!navigator.locks) return Promise.resolve(() => {});
		return new Promise((listo, fallar) => {
			navigator.locks
				.request(`myria.aventura.${id}`, { ifAvailable: true }, (candado) => {
					if (!candado) return listo(null);
					return new Promise<void>((soltar) => listo(soltar));
				})
				.catch(fallar);
		});
	}

	onMount(() => {
		let cerrado = false;
		let soltar: (() => void) | null = null;
		(async () => {
			const id = new URLSearchParams(location.search).get('mundo') ?? '';
			try {
				const almacen = almacenIndexedDB();
				const mundo = (await almacen.listar()).find((m) => m.id === id);
				if (!mundo) return void (error = 'No encontramos ese mundo en este dispositivo.');
				if (!esAventura(mundo)) return void goto(pagina('/jugar', { mundo: id }), { replaceState: true });
				const leida = leerAventura(mundo.aventura);
				if (!leida.ok)
					return void (error =
						leida.motivo === 'nueva'
							? 'Este mundo se guardó con una versión de Myria más nueva. Recarga la página para actualizarla.'
							: 'Los datos de esta aventura están dañados. No los tocamos: siguen guardados como estaban.');
				soltar = await apartar(id);
				if (!soltar) return void (error = 'Este mundo ya está abierto en otra pestaña. Ciérrala y recarga esta.');
				if (cerrado) return soltar();
				// Se lee otra vez ya con el mundo apartado: otra pestaña pudo guardar justo antes.
				const actual = (await almacen.listar()).find((m) => m.id === id) ?? mundo;
				const bloques = await almacen.leerBloques(id);
				const otra = leerAventura(actual.aventura);
				if (cerrado) return;
				empezoPartida();
				abierto = { almacen, mundo: conAventura(actual, otra.ok ? otra.aventura : leida.aventura), bloques };
			} catch {
				error = 'No se pudo abrir este mundo. Sus datos pueden estar dañados.';
			}
		})();
		return () => {
			cerrado = true;
			soltar?.();
		};
	});
</script>

<svelte:head>
	<title>{abierto?.mundo.nombre ?? 'Aventura'} · Myria</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if abierto}
	<Aventura {...abierto} />
{:else}
	<main class="espera">
		{#if error}
			<h1>{error}</h1>
			<a class="boton-claro" href={pagina('/mundos')}>Volver a Mis mundos</a>
		{:else}
			<p>Abriendo tu mundo…</p>
		{/if}
	</main>
{/if}

<style>
	.espera {
		min-height: 100dvh;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 16px;
		padding: 24px;
		text-align: center;
		color: #f8f0dc;
		background: #0b1422;
		font: 16px/1.4 system-ui, sans-serif;
	}

	h1 {
		margin: 0;
		max-width: 26em;
		font-size: 20px;
	}

	.boton-claro {
		display: inline-grid;
		place-items: center;
		min-height: 44px;
		padding: 0 18px;
		border-radius: 13px;
		background: #f4b81c;
		color: #0b1422;
		font-weight: 700;
		text-decoration: none;
	}
</style>
