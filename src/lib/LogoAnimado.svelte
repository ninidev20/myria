<script lang="ts">
	// Símbolo completo de Myria. Al cargar, los pétalos se abren desde la puerta y la puerta se
	// enciende; después la luz respira despacio. Solo anima transform y opacity, y se queda quieto
	// si la persona pidió menos movimiento.
	import { SIMBOLO, PUERTA, COLORES } from './marca/piezas';

	let { hueco = COLORES.noche, ancho = 132 }: { hueco?: string; ancho?: number } = $props();
	const total = SIMBOLO.length;
</script>

<svg
	class="logo-animado"
	width={ancho}
	height={(ancho * 200) / 240}
	viewBox="0 0 240 200"
	role="img"
	aria-label="Logo de Myria: una puerta en arco rodeada de pétalos de colores"
>
	<defs>
		<radialGradient id="myria-luz" cx="50%" cy="72%" r="70%">
			<stop offset="0" stop-color="#fff4c9" />
			<stop offset="0.55" stop-color={COLORES.amarillo} />
			<stop offset="1" stop-color={COLORES.verde} stop-opacity="0" />
		</radialGradient>
	</defs>
	<g class="petalos">
		{#each SIMBOLO as p (p.id)}
			<path
				id="myria-{p.id}"
				class="pieza {p.tipo}"
				style="--i:{p.i};--de:{total - p.i};--giro:{p.giro}"
				d={p.d}
				fill={p.fill}
				stroke={hueco}
				stroke-width="2.6"
				stroke-linejoin="round"
			/>
		{/each}
	</g>
	<g class="puerta">
		<path class="marco" d={PUERTA.marco} fill={hueco} />
		<path class="hoja" d={PUERTA.hoja} fill={COLORES.verde} />
		<path class="luz" d={PUERTA.luz} fill="url(#myria-luz)" />
	</g>
</svg>

<style>
	.logo-animado {
		display: block;
		overflow: visible;
	}

	.pieza {
		transform-box: view-box;
		transform-origin: 120px 150px;
	}

	.luz {
		opacity: 0;
	}

	@media (prefers-reduced-motion: no-preference) {
		.pieza {
			animation: abrir 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
			/* Las piezas de adelante salen primero y las de atrás las siguen, como una flor que se abre. */
			animation-delay: calc(var(--de) * 22ms);
		}

		.luz {
			animation:
				encender 1.1s ease-out 0.7s both,
				respirar 5s ease-in-out 1.8s infinite;
		}
	}

	@keyframes abrir {
		from {
			opacity: 0;
			transform: rotate(calc(var(--giro) * 28deg)) scale(0.35);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes encender {
		0% {
			opacity: 0;
		}
		55% {
			opacity: 0.85;
		}
		100% {
			opacity: 0.35;
		}
	}

	@keyframes respirar {
		0%,
		100% {
			opacity: 0.35;
		}
		50% {
			opacity: 0.6;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.luz {
			opacity: 0.35;
		}
	}
</style>
