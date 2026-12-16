<script lang="ts">
	// Antes de cada ronda: el link de invitación, quiénes están y si están listos. Solo el
	// anfitrión empieza; un invitado marca que está listo. Es igual para todos los juegos.
	import type { Snippet } from 'svelte';
	import type { VistaMesa } from '@myria/nucleo';
	import type { Sesion } from '../sesion';
	import { COLORES_AVATAR } from '#lib/juego/avatar.ts';

	type Props = {
		sesion: Sesion;
		mesa: VistaMesa;
		enlace: string | null;
		modo: 'solo' | 'red' | 'local';
		titulo: string;
		detalles?: Snippet;
		salir: () => void;
	};

	let { sesion, mesa, enlace, modo, titulo, detalles, salir }: Props = $props();

	let copiado = $state(false);
	let empezando = $state(false);

	const yo = $derived(mesa.jugadores.find((j) => j.id === sesion.yo));
	const listos = $derived(mesa.jugadores.every((j) => j.listo));
	const suficientes = $derived(mesa.jugadores.length >= mesa.min);
	const puedeCompartir = typeof navigator !== 'undefined' && 'share' in navigator;

	async function copiar() {
		if (!enlace) return;
		try {
			await navigator.clipboard.writeText(enlace);
			copiado = true;
			setTimeout(() => (copiado = false), 2000);
		} catch {
			// Sin permiso de portapapeles: el texto queda a la vista para copiarlo a mano.
			(document.getElementById('enlace-partida') as HTMLInputElement | null)?.select();
		}
	}

	function compartir() {
		if (enlace) navigator.share?.({ title: `Juega conmigo: ${titulo}`, url: enlace }).catch(() => {});
	}

	function empezar() {
		// Un solo clic: repetirlo no abre dos rondas (la mesa también lo protege).
		if (empezando) return;
		empezando = true;
		sesion.iniciar();
		setTimeout(() => (empezando = false), 800);
	}
</script>

<section class="panel espera" aria-labelledby="espera-titulo">
	<h1 id="espera-titulo">{titulo}</h1>
	{@render detalles?.()}

	{#if sesion.esAnfitrion && enlace}
		<div class="enlace">
			<label for="enlace-partida">Link de invitación</label>
			<input id="enlace-partida" readonly value={enlace} onfocus={(e) => e.currentTarget.select()} />
			<div class="fila">
				<button type="button" onclick={copiar}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
				{#if puedeCompartir}<button type="button" onclick={compartir}>Compartir</button>{/if}
			</div>
			{#if modo === 'local'}
				<p class="nota">
					El servicio para jugar entre dispositivos todavía no está conectado. Este enlace solo abre la partida en otra pestaña de este mismo navegador.
				</p>
			{:else}
				<p class="nota">Quien lo abra entra a esta partida mientras la tengas abierta. Si la cierras, la partida termina.</p>
			{/if}
		</div>
	{:else if !sesion.esAnfitrion}
		<p class="nota">Estás en la partida de {mesa.jugadores[0]?.apodo ?? 'alguien'}. Empieza cuando esa persona lo decida.</p>
	{/if}

	<ul class="jugadores" aria-label="Jugadores ({mesa.jugadores.length} de {mesa.max})">
		{#each mesa.jugadores as j (j.id)}
			<li>
				<i style="background: {COLORES_AVATAR[j.color % COLORES_AVATAR.length]}" aria-hidden="true"></i>
				<span>{j.apodo}{j.id === sesion.yo ? ' (tú)' : ''}</span>
				<small class:listo={j.listo}>{j.id === mesa.anfitrion ? 'Anfitrión' : j.listo ? 'Listo' : 'Todavía no'}</small>
			</li>
		{/each}
	</ul>
	<p class="sr-only" aria-live="polite">{mesa.jugadores.length} de {mesa.max} jugadores</p>

	<div class="fila">
		{#if sesion.esAnfitrion}
			<button type="button" class="principal" disabled={!listos || !suficientes || empezando} onclick={empezar}>Empezar</button>
		{:else if yo}
			<button type="button" class="principal" aria-pressed={yo.listo} onclick={() => sesion.listo(!yo.listo)}>
				{yo.listo ? 'Listo ✓' : 'Estoy listo'}
			</button>
		{/if}
		<button type="button" onclick={salir}>Salir</button>
	</div>
	{#if sesion.esAnfitrion && !listos}
		<p class="nota" aria-live="polite">Esperando a que todos marquen «Estoy listo».</p>
	{/if}
</section>

<style>
	.espera {
		width: min(420px, calc(100vw - 28px));
	}

	.enlace {
		display: grid;
		gap: 6px;
	}

	.enlace label {
		font-size: 13px;
		color: #bdcadd;
	}

	.enlace input {
		min-height: 44px;
		padding: 0 10px;
		border-radius: 10px;
		border: 1px solid #3a4a63;
		background: #111c2d;
		color: #f8f0dc;
		font: 13px ui-monospace, monospace;
	}

	.jugadores {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.jugadores li {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 36px;
	}

	.jugadores i {
		width: 14px;
		height: 14px;
		border-radius: 4px;
		flex: none;
	}

	.jugadores span {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.jugadores small {
		color: #9fb0c4;
	}

	.jugadores small.listo {
		color: #8fd6a6;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
