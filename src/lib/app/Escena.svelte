<script lang="ts" module>
	export type Tema = 'aventura' | 'carreras' | 'construccion' | 'interfaz' | 'objetos' | 'captura';

	// Generador pseudoaleatorio con semilla: el mismo texto dibuja siempre la misma escena.
	function generador(semilla: string) {
		let h = 1779033703 ^ semilla.length;
		for (let i = 0; i < semilla.length; i++) {
			h = Math.imul(h ^ semilla.charCodeAt(i), 3432918353);
			h = (h << 13) | (h >>> 19);
		}
		let a = h >>> 0;
		return () => {
			a = (a + 0x6d2b79f5) | 0;
			let t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	const CIELOS: Record<Tema, [string, string]> = {
		aventura: ['#24406a', '#f3c58a'],
		carreras: ['#2f6fa3', '#cfe8ef'],
		construccion: ['#1f5a63', '#cfe7d9'],
		interfaz: ['#1d3557', '#9fd3cf'],
		objetos: ['#2a5470', '#f6dca4'],
		captura: ['#3a2f5c', '#f2a97e']
	};

	const COPAS = ['#f4b81c', '#e9573f', '#f7d36b', '#b9a3e8'];
</script>

<script lang="ts">
	// Escena de bloques dibujada en código: una isla flotante con árboles redondos. Es una
	// ilustración de relleno honesta mientras no haya capturas reales de mundos de Myria.
	let { semilla, tema = 'aventura' }: { semilla: string; tema?: Tema } = $props();

	const uid = $props.id();
	const B = 14; // lado de un bloque

	const escena = $derived.by(() => {
		const azar = generador(`${tema}:${semilla}`);
		const entre = (a: number, b: number) => a + Math.floor(azar() * (b - a + 1));

		const columnas = entre(11, 15);
		const x0 = Math.round(160 - (columnas * B) / 2 + entre(-30, 30));
		const base = 112;
		const bloques: { x: number; y: number; tipo: 'pasto' | 'tierra' | 'piedra' }[] = [];
		const altos: number[] = [];
		for (let c = 0; c < columnas; c++) {
			const borde = Math.min(c, columnas - 1 - c);
			const alto = Math.max(1, Math.min(4, entre(1, 2) + (borde > 2 ? entre(0, 2) : 0)));
			const hondo = Math.max(1, Math.min(5, borde + entre(0, 1)));
			altos.push(alto);
			for (let f = 0; f < alto; f++) {
				bloques.push({ x: x0 + c * B, y: base - (f + 1) * B, tipo: f === alto - 1 ? 'pasto' : 'tierra' });
			}
			for (let f = 0; f < hondo; f++) bloques.push({ x: x0 + c * B, y: base + f * B, tipo: 'piedra' });
		}
		const cima = (c: number) => base - altos[c] * B;

		const arboles = Array.from({ length: entre(2, 3) }, () => {
			const c = entre(1, columnas - 2);
			const r = entre(9, 14);
			return { x: x0 + c * B + B / 2, y: cima(c), r, color: COPAS[entre(0, COPAS.length - 1)] };
		});

		const nubes = Array.from({ length: 3 }, () => ({ x: entre(0, 300), y: entre(18, 70), w: entre(40, 80) }));
		const islitas = Array.from({ length: 2 }, (_, i) => ({
			x: i === 0 ? entre(8, 60) : entre(250, 290),
			y: entre(40, 80),
			n: entre(2, 4)
		}));

		const cascada = tema !== 'carreras' && azar() > 0.3 ? { c: entre(2, columnas - 3) } : null;
		const arco = tema === 'aventura' || tema === 'captura' ? entre(2, columnas - 3) : null;
		const torre = tema === 'construccion' || tema === 'interfaz' ? entre(2, columnas - 3) : null;
		const sol = { x: entre(200, 290), y: entre(26, 50) };

		return { columnas, x0, base, bloques, altos, cima, arboles, nubes, islitas, cascada, arco, torre, sol };
	});

	const [cieloAlto, cieloBajo] = $derived(CIELOS[tema]);
</script>

<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
	<defs>
		<linearGradient id="{uid}-cielo" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color={cieloAlto} />
			<stop offset="1" stop-color={cieloBajo} />
		</linearGradient>
		<linearGradient id="{uid}-agua" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#7fd6c8" />
			<stop offset="1" stop-color="#7fd6c8" stop-opacity="0" />
		</linearGradient>
	</defs>

	<rect width="320" height="180" fill="url(#{uid}-cielo)" />
	<circle cx={escena.sol.x} cy={escena.sol.y} r="14" fill="#fff3cf" opacity="0.9" />

	{#each escena.nubes as n, i (i)}
		<rect x={n.x} y={n.y} width={n.w} height="12" rx="6" fill="#fff" opacity="0.55" />
	{/each}

	{#each escena.islitas as isla, i (i)}
		<g opacity="0.55">
			{#each Array.from({ length: isla.n }) as _, k (k)}
				<rect x={isla.x + k * 8} y={isla.y} width="8" height="8" fill="#e9dfcf" />
				<rect x={isla.x + k * 8} y={isla.y} width="8" height="2" fill="#5fbfa8" />
			{/each}
			<rect x={isla.x + 4} y={isla.y + 8} width={Math.max(8, isla.n * 8 - 8)} height="6" fill="#8c86a8" />
		</g>
	{/each}

	{#if escena.cascada}
		{@const c = escena.cascada.c}
		<rect
			x={escena.x0 + c * B + 3}
			y={escena.base}
			width={B - 6}
			height={180 - escena.base}
			fill="url(#{uid}-agua)"
		/>
	{/if}

	{#each escena.bloques as b, i (i)}
		{#if b.tipo === 'pasto'}
			<rect x={b.x} y={b.y} width={B} height={B} fill="#efe6d6" />
			<rect x={b.x} y={b.y} width={B} height="4" fill="#3aa58f" />
		{:else if b.tipo === 'tierra'}
			<rect x={b.x} y={b.y} width={B} height={B} fill="#e3d6c1" />
		{:else}
			<rect x={b.x} y={b.y} width={B} height={B} fill="#7f7a9e" />
		{/if}
		<rect x={b.x + 0.5} y={b.y + 0.5} width={B - 1} height={B - 1} fill="none" stroke="#000" stroke-opacity="0.12" />
	{/each}

	{#if escena.torre !== null}
		{@const t = escena.torre}
		{@const x = escena.x0 + t * B}
		{@const y = escena.cima(t)}
		{#each [1, 2, 3] as f (f)}
			<rect x={x} y={y - f * B} width={B} height={B} fill="#efe6d6" stroke="#000" stroke-opacity="0.12" />
		{/each}
		{#each [4, 5] as f (f)}
			<rect
				x={x + 0.5}
				y={y - f * B + 0.5}
				width={B - 1}
				height={B - 1}
				fill="none"
				stroke="#faf5ef"
				stroke-dasharray="3 2"
			/>
		{/each}
	{/if}

	{#if escena.arco !== null}
		{@const a = escena.arco}
		{@const x = escena.x0 + a * B - 4}
		{@const y = escena.cima(a)}
		<path d="M{x} {y}v-22a11 11 0 0 1 22 0v22Z" fill="#faf5ef" />
		<path d="M{x + 5} {y}v-19a6 6 0 0 1 12 0v19Z" fill="#1e7c6f" />
		<path d="M{x + 8} {y}v-16a3 3 0 0 1 6 0v16Z" fill="#f4b81c" opacity="0.7" />
	{/if}

	{#if tema === 'carreras'}
		<path
			d="M-10 150C60 120 90 {escena.base - 30} 160 {escena.base - 34}S280 120 330 96"
			fill="none"
			stroke="#f4b81c"
			stroke-width="7"
			stroke-linecap="round"
		/>
		<path
			d="M-10 150C60 120 90 {escena.base - 30} 160 {escena.base - 34}S280 120 330 96"
			fill="none"
			stroke="#fff"
			stroke-width="1.5"
			stroke-dasharray="6 6"
		/>
	{/if}

	{#each escena.arboles as a, i (i)}
		<rect x={a.x - 2} y={a.y - a.r} width="4" height={a.r} fill="#7a5233" />
		<circle cx={a.x} cy={a.y - a.r - a.r * 0.6} r={a.r} fill={a.color} />
		<circle cx={a.x - a.r * 0.7} cy={a.y - a.r - 2} r={a.r * 0.7} fill={a.color} />
		<circle cx={a.x + a.r * 0.7} cy={a.y - a.r - 2} r={a.r * 0.7} fill={a.color} />
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
