<script lang="ts">
	import { block, ramp, at, sortShapes, type Material, type Shape } from './iso';

	const tierra: Material = { top: '#5fe0c0', left: '#1f6f6a', right: '#2a8c83' };
	const piedra: Material = { top: '#a9a3ff', left: '#3d3592', right: '#5246c2' };
	const pista: Material = { top: '#ff9b7f', left: '#8f3b33', right: '#b8503f' };
	const cesped: Material = { top: '#7ef0d2', left: '#1f6f6a', right: '#2a8c83' };
	const torre: Material = { top: '#c9c4ff', left: '#2c2670', right: '#4338a8' };
	const torreAlta: Material = { top: '#ffd98a', left: '#6b4a12', right: '#9a6b1a' };

	// Isla de aventura: terreno, una torre y una rampa.
	const aventura: Shape[] = [];
	for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) aventura.push(block(x, y, 0, tierra));
	aventura.push(block(0, 0, 1, piedra), block(0, 0, 2, piedra), block(1, 0, 1, piedra));
	aventura.push(ramp(1, 1, 1, piedra));

	// Isla de carreras: una pista en anillo alrededor de un jardín.
	const carreras: Shape[] = [];
	for (let x = 0; x < 4; x++)
		for (let y = 0; y < 4; y++) {
			const borde = x === 0 || y === 0 || x === 3 || y === 3;
			carreras.push(block(x, y, 0, borde ? pista : cesped, borde ? 0.5 : 0.8));
		}

	// Isla de ciudad: edificios de alturas distintas.
	const ciudad: Shape[] = [
		block(0, 0, 0, torre, 3),
		block(1, 0, 0, torre, 1.5),
		block(0, 1, 0, torreAlta, 2),
		block(1, 1, 0, torre, 1)
	];

	const islas = [
		{ id: 'aventura', x: -175, y: 20, shapes: sortShapes(aventura), delay: '0s' },
		{ id: 'carreras', x: 140, y: 40, shapes: sortShapes(carreras), delay: '-2.4s' },
		{ id: 'ciudad', x: -10, y: -120, shapes: sortShapes(ciudad), delay: '-4.1s' }
	];

	const bola = at(1, 3.5, 0.9);
	const copa = at(2.5, 2.5, 1.9);
</script>

<svg
	class="escena"
	viewBox="-300 -220 600 400"
	role="img"
	aria-labelledby="escena-titulo"
>
	<title id="escena-titulo">
		Tres islas flotantes hechas de bloques de distintas formas: una aventura con torre y rampa,
		una pista de carreras y una pequeña ciudad.
	</title>
	<defs>
		<radialGradient id="g-oro" cx="35%" cy="30%" r="70%">
			<stop offset="0%" stop-color="#fff3c4" />
			<stop offset="60%" stop-color="#ffd166" />
			<stop offset="100%" stop-color="#b07a12" />
		</radialGradient>
		<radialGradient id="g-copa" cx="35%" cy="30%" r="70%">
			<stop offset="0%" stop-color="#d9fff4" />
			<stop offset="55%" stop-color="#7ef0d2" />
			<stop offset="100%" stop-color="#1f6f6a" />
		</radialGradient>
		<radialGradient id="g-brillo" cx="50%" cy="50%" r="50%">
			<stop offset="0%" stop-color="#8b7bff" stop-opacity="0.45" />
			<stop offset="100%" stop-color="#8b7bff" stop-opacity="0" />
		</radialGradient>
	</defs>

	<ellipse cx="0" cy="40" rx="290" ry="150" fill="url(#g-brillo)" />

	{#each islas as isla (isla.id)}
		<g transform="translate({isla.x} {isla.y})">
			<g class="flota" style="animation-delay: {isla.delay}">
				{#each isla.shapes as shape, i (i)}
					{#each shape.faces as face, j (j)}
						<polygon points={face.points} fill={face.fill} />
					{/each}
				{/each}
				{#if isla.id === 'carreras'}
					<circle class="corredor" cx={bola.cx} cy={bola.cy - 8} r="9" fill="url(#g-oro)" />
				{/if}
				{#if isla.id === 'aventura'}
					<rect x={copa.cx - 3} y={copa.cy - 2} width="6" height="14" fill="#6b4a12" />
					<circle cx={copa.cx} cy={copa.cy - 10} r="14" fill="url(#g-copa)" />
				{/if}
			</g>
		</g>
	{/each}

	<g class="chispas" aria-hidden="true">
		<rect x="-250" y="-150" width="8" height="8" fill="#7ef0d2" transform="rotate(45 -246 -146)" />
		<rect x="230" y="-130" width="10" height="10" fill="#ff9b7f" transform="rotate(45 235 -125)" />
		<circle cx="90" cy="-170" r="5" fill="#ffd166" />
		<rect x="200" y="150" width="7" height="7" fill="#a9a3ff" transform="rotate(45 203 153)" />
	</g>
</svg>

<style>
	.escena {
		width: 100%;
		height: auto;
		overflow: visible;
	}

	.flota {
		animation: flotar 7s ease-in-out infinite;
	}

	.corredor {
		animation: rebote 1.6s ease-in-out infinite;
	}

	.chispas {
		animation: titilar 5s ease-in-out infinite;
	}

	@keyframes flotar {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-10px);
		}
	}

	@keyframes rebote {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-5px);
		}
	}

	@keyframes titilar {
		0%,
		100% {
			opacity: 0.9;
		}
		50% {
			opacity: 0.4;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.flota,
		.corredor,
		.chispas {
			animation: none;
		}
	}
</style>
