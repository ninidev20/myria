<script lang="ts">
	// Ayuda grande de controles: sale al entrar (la primera vez que el juego está listo) y se vuelve a
	// abrir con el botón «Controles». Mientras está abierta, el juego no recibe teclas ni clics.
	import { onMount } from 'svelte';
	import { lineasAyuda, mostrarAlEntrar, recordarAlEntrar, type DatosAyuda } from './ayuda';

	type Props = {
		datos: DatosAyuda;
		/** El juego ya se puede jugar (y no hay sala ni resultado encima): es el momento de enseñarla. */
		listo: boolean;
		abierta?: boolean;
	};

	let { datos, listo, abierta = $bindable(false) }: Props = $props();

	let dialogo = $state<HTMLDialogElement>();
	let alEntrar = $state(true);
	let yaSalio = false;
	const lineas = $derived(lineasAyuda(datos));

	onMount(() => {
		alEntrar = mostrarAlEntrar(localStorage);
	});

	$effect(() => {
		if (listo && !yaSalio) {
			yaSalio = true;
			if (alEntrar) abierta = true;
		}
	});

	$effect(() => {
		if (!dialogo) return;
		if (abierta && !dialogo.open) {
			if (document.pointerLockElement) document.exitPointerLock();
			dialogo.showModal();
		} else if (!abierta && dialogo.open) dialogo.close();
	});

	function cerrar() {
		abierta = false;
	}
</script>

<dialog bind:this={dialogo} class="ayuda-controles" aria-labelledby="ayuda-titulo" onclose={() => (abierta = false)}>
	<h1 id="ayuda-titulo">Controles</h1>
	<ul>
		{#each lineas as l (l.teclas + l.texto)}
			<li><kbd>{l.teclas}</kbd><span>{l.texto}</span></li>
		{/each}
	</ul>
	<label class="al-entrar">
		<input type="checkbox" bind:checked={alEntrar} onchange={() => recordarAlEntrar(localStorage, alEntrar)} />
		Mostrar al entrar
	</label>
	<!-- svelte-ignore a11y_autofocus -->
	<button type="button" class="entendido" autofocus onclick={cerrar}>¡A jugar!</button>
</dialog>

<style>
	.ayuda-controles {
		border: 1px solid #a5b1bb;
		border-radius: 18px;
		background: #0b1422;
		color: #f8f0dc;
		padding: 22px 24px;
		width: min(440px, calc(100vw - 28px));
		max-height: calc(100dvh - 28px);
		overflow: auto;
		box-shadow: 0 10px 38px #0007;
		font: 15px/1.3 system-ui, sans-serif;
	}
	.ayuda-controles::backdrop {
		background: #0b14227a;
	}
	h1 {
		font-size: 25px;
		margin: 0 0 12px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	li {
		display: grid;
		grid-template-columns: minmax(96px, 42%) 1fr;
		gap: 10px;
		align-items: center;
	}
	kbd {
		justify-self: start;
		padding: 4px 8px;
		border: 1px solid #e2b95e;
		border-radius: 7px;
		color: #e2b95e;
		font: 700 13px/1.2 system-ui, sans-serif;
	}
	.al-entrar {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 44px;
		margin-top: 12px;
		font-size: 14px;
	}
	.al-entrar input {
		width: 20px;
		height: 20px;
	}
	.entendido {
		width: 100%;
		min-height: 48px;
		border: 0;
		border-radius: 12px;
		background: #f4b81c;
		color: #0b1422;
		font: 700 17px/1 system-ui, sans-serif;
		cursor: pointer;
	}
</style>
