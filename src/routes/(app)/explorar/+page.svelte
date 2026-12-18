<script lang="ts">
	import { archivo, pagina } from '#lib/rutas.ts';
	import Escena from '#lib/app/Escena.svelte';
	import Icono from '#lib/app/Icono.svelte';
	import { filtrar } from '#lib/catalogo/filtrar.ts';
	import { GENEROS, MUNDOS_DE_EJEMPLO, type Genero } from '#lib/catalogo/ejemplos.ts';
	import { arteDe } from '#lib/catalogo/arte.ts';
	import { normalizar } from '#lib/catalogo/filtrar.ts';
	import { CATEGORIAS, JUEGOS, jugadoresDe, modosDe, type Categoria } from '#lib/partida/juegos.ts';

	/** Fondo de bloques de cada categoría de juego (dibujado en código, sin descargas). */
	const TEMA_JUEGO: Record<Categoria, 'construccion' | 'aventura' | 'carreras'> = {
		construccion: 'construccion',
		estrategia: 'aventura',
		carreras: 'carreras',
		aventura: 'aventura'
	};

	let texto = $state('');
	let genero = $state<Genero | null>(null);

	const resultado = $derived(filtrar(MUNDOS_DE_EJEMPLO, { texto, categoria: genero }));
	// Los juegos reales se filtran por texto; el filtro de género es de los ejemplos.
	const juegos = $derived(
		JUEGOS.filter((j) => !texto.trim() || normalizar(`${j.nombre} ${j.descripcion} ${CATEGORIAS[j.categoria]}`).includes(normalizar(texto)))
	);
	const destacado = $derived(resultado.find((m) => m.destacado));
	const resto = $derived(resultado.filter((m) => m !== destacado));

	const opciones: { valor: Genero | null; texto: string }[] = [
		{ valor: null, texto: 'Todos' },
		...(Object.entries(GENEROS) as [Genero, string][]).map(([valor, texto]) => ({ valor, texto }))
	];
</script>

<svelte:head>
	<title>Explorar mundos · Myria</title>
</svelte:head>

<div class="contenedor pagina">
	<header class="cabecera">
		<h1>Explorar mundos</h1>
		<search class="buscar-zona">
			<label class="buscar">
				<span class="sr-only">Buscar mundos</span>
				<Icono nombre="buscar" tam={22} />
				<input type="search" bind:value={texto} placeholder="Buscar mundos" autocomplete="off" />
			</label>
		</search>
	</header>

	<ul class="filtros" aria-label="Filtrar por género">
		{#each opciones as o (o.texto)}
			<li>
				<button type="button" class="filtro" aria-pressed={genero === o.valor} onclick={() => (genero = o.valor)}>
					{o.texto}
				</button>
			</li>
		{/each}
	</ul>

	{#if juegos.length}
		<section class="juegos" aria-labelledby="juegos-titulo">
			<h2 id="juegos-titulo">Para jugar ya</h2>
			<ul class="rejilla">
				{#each juegos as j (j.id)}
					<li>
						<article class="tarjeta juego">
							<div class="fondo">
								{#if arteDe(j.id)}
									{@const arte = arteDe(j.id)!}
									<img class="arte" src={archivo(arte.src)} width={arte.ancho} height={arte.alto} alt="" loading="lazy" decoding="async" />
								{:else}
									<Escena semilla={j.id} tema={TEMA_JUEGO[j.categoria]} />
								{/if}
							</div>
							<div class="pie-tarjeta">
								<div class="titulos">
									<h3>{j.nombre}</h3>
									<p class="descripcion">{j.descripcion}</p>
									<span class="etiqueta">{CATEGORIAS[j.categoria]} · {jugadoresDe(j)} {j.jugadores.max === 1 ? 'jugador' : 'jugadores'}</span>
									<span class="modos">{modosDe(j)}</span>
								</div>
								<a class="boton primario chico" href={pagina('/partida', { j: j.id })} aria-label="Jugar {j.nombre}">
									<Icono nombre="jugar" tam={16} />Jugar
								</a>
							</div>
						</article>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<h2 class="subtitulo">Ideas de mundos</h2>
	<p class="nota" id="nota-jugar">
		Estos mundos son ejemplos para ver cómo se verá Explorar: todavía no se pueden jugar. Para jugar ya, usa los juegos de arriba o abre un mundo desde Mis mundos.
	</p>

	<p class="sr-only" aria-live="polite">
		{resultado.length === 1 ? '1 mundo' : `${resultado.length} mundos`}
	</p>

	{#if resultado.length === 0}
		<p class="vacio">No hay mundos que coincidan{texto ? ` con «${texto}»` : ''}.</p>
	{/if}

	{#if destacado}
		<article class="destacado">
			<div class="fondo">
				{#if arteDe(destacado.id)}
					{@const arte = arteDe(destacado.id)!}
					<!-- Arte conceptual decorativo: el nombre y la etiqueta «Ejemplo» ya dicen qué es. -->
					<img class="arte destacado-arte" src={archivo(arte.src)} width={arte.ancho} height={arte.alto} alt="" fetchpriority="high" />
				{:else}
					<Escena semilla={destacado.id} tema={destacado.categoria} />
				{/if}
			</div>
			<div class="info">
				<span class="ejemplo">Ejemplo</span>
				<h2>{destacado.nombre}</h2>
				<p>{destacado.descripcion}</p>
				<span class="etiqueta"><Icono nombre={destacado.categoria} tam={18} />{GENEROS[destacado.categoria]}</span>
				<div>
					<button type="button" class="boton primario grande" disabled aria-describedby="nota-jugar">
						<Icono nombre="jugar" />Jugar
					</button>
				</div>
			</div>
		</article>
	{/if}

	{#if resto.length}
		<ul class="rejilla">
			{#each resto as m (m.id)}
				<li>
					<article class="tarjeta">
						<div class="fondo">
							{#if arteDe(m.id)}
								{@const arte = arteDe(m.id)!}
								<img class="arte" src={archivo(arte.src)} width={arte.ancho} height={arte.alto} alt="" loading="lazy" decoding="async" />
							{:else}
								<Escena semilla={m.id} tema={m.categoria} />
							{/if}
						</div>
						<span class="ejemplo esquina">Ejemplo</span>
						<div class="pie-tarjeta">
							<div class="titulos">
								<h2>{m.nombre}</h2>
								<span class="etiqueta"><Icono nombre={m.categoria} tam={16} />{GENEROS[m.categoria]}</span>
							</div>
							<button type="button" class="boton primario chico" disabled aria-describedby="nota-jugar">
								<Icono nombre="jugar" tam={16} />Jugar
							</button>
						</div>
					</article>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.pagina {
		display: grid;
		gap: 1.25rem;
		padding-top: 1.75rem;
	}

	.cabecera {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem 2rem;
	}

	.buscar-zona {
		flex: 1 1 18rem;
		max-width: 42rem;
	}

	.destacado {
		position: relative;
		display: grid;
		min-height: clamp(18rem, 36vw, 22rem);
		border-radius: 22px;
		overflow: hidden;
		border: 1.5px solid var(--borde);
	}

	.fondo {
		position: absolute;
		inset: 0;
	}

	.arte {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* Islas del Alba: el templo queda a la derecha y el texto encima del lado izquierdo. */
	.destacado-arte {
		object-position: 70% 45%;
	}

	.destacado .info {
		position: relative;
		display: grid;
		align-content: center;
		justify-items: start;
		gap: 0.8rem;
		max-width: 30rem;
		padding: clamp(1.25rem, 4vw, 3rem);
		background: linear-gradient(90deg, rgb(11 20 34 / 0.92) 0%, rgb(11 20 34 / 0.7) 70%, transparent);
	}

	.destacado h2 {
		color: var(--crema);
		font-size: clamp(2rem, 5vw, 3.4rem);
	}

	.destacado p {
		color: var(--texto);
	}

	.boton.grande {
		min-height: 52px;
		padding-inline: 2rem;
		font-size: 1.3rem;
	}

	.rejilla {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 1.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tarjeta {
		position: relative;
		display: grid;
		align-content: end;
		aspect-ratio: 16 / 10;
		min-height: 12rem;
		border-radius: 18px;
		overflow: hidden;
		border: 1.5px solid var(--borde);
	}

	.esquina {
		position: absolute;
		top: 0.75rem;
		left: 0.75rem;
	}

	.pie-tarjeta {
		position: relative;
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 2.5rem 1rem 1rem;
		background: linear-gradient(0deg, rgb(11 20 34 / 0.95) 15%, rgb(11 20 34 / 0.6) 65%, transparent);
	}

	.titulos {
		display: grid;
		justify-items: start;
		gap: 0.4rem;
		min-width: 0;
	}

	.juegos {
		display: grid;
		gap: 0.9rem;
	}

	.juegos h2,
	.subtitulo {
		font-size: 1.35rem;
		color: var(--crema);
	}

	.tarjeta.juego {
		aspect-ratio: auto;
		min-height: 15rem;
	}

	.tarjeta h3 {
		color: var(--crema);
		font-size: 1.35rem;
	}

	.descripcion {
		margin: 0;
		color: var(--texto);
		font-size: 0.95rem;
	}

	.modos {
		font-size: 0.85rem;
		color: var(--texto);
	}

	.tarjeta h2 {
		color: var(--crema);
		font-size: 1.35rem;
	}
</style>
