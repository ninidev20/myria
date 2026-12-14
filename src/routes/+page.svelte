<script lang="ts">
	import Logo from '#lib/Logo.svelte';
	import LogoAnimado from '#lib/LogoAnimado.svelte';

	const REPO = 'https://github.com/ninidev20/myria';
	const SITIO = 'https://myria.ninidev20.dev/';
	const ALT_COMPARTIR =
		'Logo de Myria, una puerta en arco rodeada de pétalos de colores, sobre una ilustración de islas flotantes hechas de bloques al atardecer, con el lema Infinitos mundos. Infinitas posibilidades.';
	const NINIDEV20 = 'https://ninidev20.dev';
	const DISCORD = 'https://discord.gg/rSGZqsykDk';

	const generos = [
		{ titulo: 'Carreras', texto: 'Pistas, vueltas y atajos que alguien construyó bloque a bloque.', color: 'coral' },
		{ titulo: 'Aventura', texto: 'Mazmorras, acertijos y mapas para explorar con calma.', color: 'menta' },
		{ titulo: 'Mundo abierto', texto: 'Ciudades enteras con sus propias reglas y su propia vida.', color: 'violeta' },
		{ titulo: 'Tu idea', texto: 'Un género que todavía no tiene nombre. Myria es para eso.', color: 'oro' }
	] as const;

	const principios = [
		{
			titulo: 'Libre de verdad',
			texto: 'Código abierto bajo AGPL-3.0-or-later. Cualquiera puede descargarlo, cambiarlo y alojarlo.'
		},
		{
			titulo: 'Sin registro',
			texto: 'Para jugar no hace falta crear una cuenta ni dar tu correo.'
		},
		{
			titulo: 'Funciona sin internet',
			texto: 'Myria se podrá jugar completo en tu computadora. En modo offline no se conecta a nada.'
		},
		{
			titulo: 'Con amigos, directo',
			texto: 'Partidas de navegador a navegador (P2P), sin depender de un servidor nuestro.'
		},
		{
			titulo: 'Tus mundos son tuyos',
			texto: 'Los guardas en tu equipo. Nadie te los quita, pagues o no algún servicio.'
		},
		{
			titulo: 'Mods abiertos y aislados',
			texto: 'Mucha libertad para crear, pero cada mod corre encerrado: sin acceso a tu equipo ni a datos de otros.'
		}
	];

	const ruta = [
		{ etapa: 'Ahora', titulo: 'Investigación y diseño', texto: 'Definir la arquitectura, los mods, la licencia y la privacidad.' },
		{ etapa: 'Siguiente', titulo: 'Pruebas técnicas', texto: 'Probar el motor de bloques, los mods aislados y las salas P2P.' },
		{ etapa: 'Después', titulo: 'Primer prototipo', texto: 'Un mundo compartido con un mod y chat de sala.' },
		{ etapa: 'Más adelante', titulo: 'Catálogo y comunidad', texto: 'Publicar y descubrir experiencias creadas por la gente.' },
		{ etapa: 'Más adelante', titulo: 'Servidores', texto: 'Servidores comunitarios, autoalojados y un alojamiento 24/7 opcional.' }
	];
</script>

<svelte:head>
	<title>Myria · Infinitos mundos. Infinitas posibilidades.</title>
	<meta
		name="description"
		content="Myria es una plataforma open source de NiniDev20 para crear y jugar mundos de bloques en el navegador, sin registro, offline y con amigos. En construcción."
	/>
	<meta property="og:title" content="Myria · Infinitos mundos. Infinitas posibilidades." />
	<meta
		property="og:description"
		content="Plataforma open source para crear y jugar mundos en el navegador. En construcción."
	/>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Myria" />
	<meta property="og:locale" content="es_LA" />
	<link rel="canonical" href={SITIO} />
	<meta property="og:url" content={SITIO} />
	<meta property="og:image" content="{SITIO}compartir.jpg" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={ALT_COMPARTIR} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Myria · Infinitos mundos. Infinitas posibilidades." />
	<meta
		name="twitter:description"
		content="Plataforma open source para crear y jugar mundos en el navegador. En construcción."
	/>
	<meta name="twitter:image" content="{SITIO}compartir.jpg" />
	<meta name="twitter:image:alt" content={ALT_COMPARTIR} />
</svelte:head>

<a class="saltar" href="#contenido">Saltar al contenido</a>

<header class="barra">
	<nav class="contenedor barra-interna" aria-label="Principal">
		<a class="marca" href="/" aria-label="Myria, inicio">
			<Logo />
			<span>Myria</span>
		</a>
		<ul class="enlaces">
			<li><a href="#vision">Visión</a></li>
			<li><a href="#principios">Principios</a></li>
			<li><a href="#ruta">Hoja de ruta</a></li>
			<li><a href="/explorar">Vista previa</a></li>
		</ul>
		<a class="boton boton-chico" href={REPO} rel="noopener">GitHub</a>
	</nav>
</header>

<main id="contenido">
	<section class="hero" aria-labelledby="titulo">
		<picture class="hero-fondo">
			<source
				type="image/avif"
				srcset="/portada/myria-640.avif 640w, /portada/myria-1024.avif 1024w, /portada/myria-1672.avif 1672w"
				sizes="100vw"
			/>
			<img
				src="/portada/myria-1024.webp"
				srcset="/portada/myria-640.webp 640w, /portada/myria-1024.webp 1024w, /portada/myria-1672.webp 1672w"
				sizes="100vw"
				width="1672"
				height="941"
				alt="Tres islas flotantes hechas de bloques sobre un mar de nubes al atardecer: una con una pista de carreras, otra con un faro y una casa, y otra con un templo de columnas, unidas por puentes y con cascadas."
				fetchpriority="high"
			/>
		</picture>
		<div class="contenedor hero-interno">
			<div class="hero-texto">
				<div class="hero-logo"><LogoAnimado /></div>
				<p class="etiqueta">Proyecto open source de NiniDev20 · en construcción</p>
				<h1 id="titulo">
					Myria
					<span class="lema">Infinitos mundos. Infinitas posibilidades.</span>
				</h1>
				<p class="intro">
					Una plataforma libre para crear y jugar mundos en el navegador. Cada mundo puede tener sus
					propias reglas: una carrera, una aventura, una ciudad entera o algo que nadie ha inventado
					todavía.
				</p>
				<div class="acciones">
					<a class="boton" href={REPO} rel="noopener">Sigue el proyecto en GitHub</a>
					<a class="boton boton-sec" href="/explorar">Mira la vista previa</a>
					<a class="boton boton-sec" href="#ruta">Ver la hoja de ruta</a>
				</div>
				<p class="aviso">
					Myria todavía no se puede jugar. Estamos diseñando y probando las piezas; aquí contamos hacia
					dónde vamos.
				</p>
			</div>
		</div>
	</section>

	<section id="vision" class="seccion contenedor" aria-labelledby="vision-titulo">
		<p class="etiqueta">Visión</p>
		<h2 id="vision-titulo">Un mundo, cualquier juego</h2>
		<p class="subtitulo">
			Los bloques son el material, no el límite. Tendrán cualquier forma y tamaño, y cada mundo podrá
			cambiar por completo cómo se juega.
		</p>
		<ul class="rejilla generos">
			{#each generos as g (g.titulo)}
				<li class="tarjeta" data-color={g.color}>
					<h3>{g.titulo}</h3>
					<p>{g.texto}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section class="seccion contenedor" aria-labelledby="quien-titulo">
		<p class="etiqueta">Para quién</p>
		<h2 id="quien-titulo">Para quien juega y para quien crea</h2>
		<div class="dos">
			<article class="tarjeta grande">
				<h3>Si juegas</h3>
				<ul class="lista">
					<li>Entras con un enlace, sin crear cuenta.</li>
					<li>Juegas solo y sin internet, o con amigos de navegador a navegador.</li>
					<li>Descubres experiencias que hizo la comunidad.</li>
				</ul>
			</article>
			<article class="tarjeta grande">
				<h3>Si creas</h3>
				<ul class="lista">
					<li>Construyes dentro del mismo juego, sin instalar nada.</li>
					<li>Programas mods abiertos que corren aislados en el navegador.</li>
					<li>
						Queremos que quien use solo la API pública pueda elegir la licencia de sus mods (la
						redacción legal está pendiente).
					</li>
				</ul>
			</article>
		</div>
	</section>

	<section id="principios" class="seccion contenedor" aria-labelledby="principios-titulo">
		<p class="etiqueta">Principios</p>
		<h2 id="principios-titulo">Lo que no se negocia</h2>
		<ul class="rejilla principios">
			{#each principios as p (p.titulo)}
				<li class="tarjeta">
					<h3>{p.titulo}</h3>
					<p>{p.texto}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section class="seccion contenedor" aria-labelledby="privacidad-titulo">
		<div class="privacidad tarjeta grande">
			<div>
				<p class="etiqueta">Privacidad</p>
				<h2 id="privacidad-titulo">Lo que mediremos, y lo que no</h2>
			</div>
			<dl class="datos">
				<div>
					<dt>Contador de jugadores</dt>
					<dd>
						Un número anónimo de cuántas personas juegan ahora. Viene activado, no te identifica ni
						dice qué juegas, y puedes apagarlo.
					</dd>
				</div>
				<div>
					<dt>Telemetría para mejorar Myria</dt>
					<dd>Apagada por defecto. Solo se activa si tú decides activarla.</dd>
				</div>
				<div>
					<dt>Modo offline</dt>
					<dd>No envía nada ni depende de ningún servicio.</dd>
				</div>
				<div>
					<dt>El juego primero</dt>
					<dd>Si las métricas fallan, el juego sigue igual. Nunca lo frenan.</dd>
				</div>
			</dl>
			<p class="nota">Esta página no usa cookies, rastreadores ni fuentes externas.</p>
		</div>
	</section>

	<section class="seccion contenedor" aria-labelledby="sostiene-titulo">
		<p class="etiqueta">Cómo se sostiene</p>
		<h2 id="sostiene-titulo">Lo esencial, libre y gratis</h2>
		<p class="subtitulo">
			La idea es cobrar solo por servicios opcionales, como mantener tu mundo encendido las 24 horas
			en servidores de Myria. Nada esencial queda detrás de un pago, y siempre podrás alojarlo tú.
		</p>
	</section>

	<section id="ruta" class="seccion contenedor" aria-labelledby="ruta-titulo">
		<p class="etiqueta">Hoja de ruta</p>
		<h2 id="ruta-titulo">Por dónde vamos</h2>
		<p class="subtitulo">Plan tentativo: puede cambiar con lo que aprendamos en las pruebas.</p>
		<ol class="ruta">
			{#each ruta as paso, i (paso.titulo)}
				<li class:actual={i === 0}>
					<span class="etapa">{paso.etapa}</span>
					<h3>{paso.titulo}</h3>
					<p>{paso.texto}</p>
				</li>
			{/each}
		</ol>
	</section>

	<section class="seccion contenedor cierre" aria-labelledby="cierre-titulo">
		<h2 id="cierre-titulo">¿Te gusta la idea?</h2>
		<p class="subtitulo">
			Sigue el repositorio para ver cada avance, propón ideas en GitHub o pásate por el Discord de
			NiniDev20.
		</p>
		<div class="acciones centro">
			<a class="boton" href={REPO} rel="noopener">Sigue el proyecto en GitHub</a>
			<a class="boton boton-sec" href={DISCORD} rel="noopener">Únete al Discord</a>
		</div>
	</section>
</main>

<footer class="pie">
	<div class="contenedor pie-interno">
		<p>
			Myria es un proyecto de <a href={NINIDEV20} rel="noopener">NiniDev20</a>.
		</p>
		<p>
			Código bajo <a href="{REPO}/blob/main/LICENSE" rel="noopener">AGPL-3.0-or-later</a> ·
			<a href={REPO} rel="noopener">Código fuente</a>
		</p>
	</div>
</footer>

<style>
	.contenedor {
		width: min(100% - 2.5rem, var(--ancho));
		margin-inline: auto;
	}

	.saltar {
		position: absolute;
		left: 1rem;
		top: -4rem;
		padding: 0.6rem 1rem;
		background: var(--oro);
		color: #1a1400;
		border-radius: 10px;
		font-weight: 700;
		z-index: 10;
	}

	.saltar:focus {
		top: 1rem;
	}

	/* Barra */
	.barra {
		position: sticky;
		top: 0;
		z-index: 5;
		background: color-mix(in srgb, var(--fondo) 82%, transparent);
		backdrop-filter: blur(12px);
		border-bottom: 1px solid color-mix(in srgb, var(--borde) 60%, transparent);
	}

	.barra-interna {
		display: flex;
		align-items: center;
		gap: 1rem;
		min-height: 4rem;
	}

	.marca {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--texto);
		text-decoration: none;
		font-weight: 800;
		font-size: 1.2rem;
		letter-spacing: 0.02em;
	}

	.enlaces {
		display: flex;
		gap: 1.5rem;
		margin: 0 0 0 auto;
		padding: 0;
		list-style: none;
	}

	.enlaces a {
		color: var(--texto-2);
		text-decoration: none;
		font-weight: 600;
	}

	.enlaces a:hover {
		color: var(--texto);
	}

	@media (max-width: 720px) {
		.enlaces {
			display: none;
		}

		.barra-interna > .boton {
			margin-left: auto;
		}
	}

	/* Botones */
	.boton {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 3rem;
		padding: 0.7rem 1.4rem;
		border-radius: 999px;
		background: linear-gradient(135deg, var(--menta), var(--violeta));
		color: #0c0b1d;
		font-weight: 800;
		text-decoration: none;
		text-align: center;
		transition:
			transform 0.15s ease,
			box-shadow 0.15s ease;
		box-shadow: 0 10px 30px -12px color-mix(in srgb, var(--menta) 70%, transparent);
	}

	.boton:hover {
		transform: translateY(-2px);
	}

	.boton-sec {
		background: transparent;
		color: var(--texto);
		border: 1.5px solid var(--borde);
		box-shadow: none;
	}

	.boton-sec:hover {
		border-color: var(--violeta);
	}

	.boton-chico {
		min-height: 2.5rem;
		padding: 0.4rem 1.1rem;
		font-size: 0.95rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.boton {
			transition: none;
		}

		.boton:hover {
			transform: none;
		}
	}

	/* Hero: ilustración de fondo a todo el ancho, texto sobre un degradado oscuro. */
	.hero {
		position: relative;
		isolation: isolate;
		display: grid;
		align-items: center;
		min-height: clamp(560px, 86vh, 820px);
		padding-block: clamp(2.5rem, 7vw, 6rem);
		overflow: hidden;
	}

	.hero-fondo {
		position: absolute;
		inset: 0;
		z-index: -1;
	}

	.hero-fondo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 62% center;
	}

	.hero-fondo::after {
		content: '';
		position: absolute;
		inset: 0;
		background:
			linear-gradient(to bottom, transparent 65%, var(--fondo)),
			linear-gradient(
				90deg,
				rgb(12 11 29 / 0.92) 0%,
				rgb(12 11 29 / 0.8) 32%,
				rgb(12 11 29 / 0.25) 60%,
				transparent 80%
			);
	}

	.hero-interno {
		position: relative;
	}

	.hero-texto {
		max-width: 36rem;
		text-shadow: 0 2px 18px rgb(12 11 29 / 0.6);
	}

	.hero-logo {
		width: clamp(96px, 12vw, 132px);
		margin-bottom: 1.25rem;
		filter: drop-shadow(0 6px 24px rgb(12 11 29 / 0.55));
	}

	.hero-logo :global(svg) {
		width: 100%;
		height: auto;
	}

	.etiqueta {
		color: var(--menta);
		font-weight: 700;
		font-size: 0.85rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		margin-bottom: 0.75rem;
	}

	h1 {
		font-size: clamp(3.2rem, 11vw, 6.5rem);
		font-weight: 900;
		letter-spacing: -0.03em;
		background: linear-gradient(120deg, var(--texto) 30%, var(--violeta) 70%, var(--menta));
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}

	.lema {
		display: block;
		margin-top: 0.6rem;
		font-size: clamp(1.25rem, 3.6vw, 1.9rem);
		font-weight: 700;
		letter-spacing: -0.01em;
		color: var(--texto);
		-webkit-text-fill-color: var(--texto);
	}

	.intro {
		margin-top: 1.25rem;
		font-size: clamp(1.05rem, 2.2vw, 1.2rem);
		color: var(--texto-2);
		max-width: 38rem;
	}

	.acciones {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 1.75rem;
	}

	.acciones.centro {
		justify-content: center;
	}

	.aviso {
		margin-top: 1.25rem;
		font-size: 0.92rem;
		color: var(--texto-3);
		border-left: 3px solid var(--oro);
		padding-left: 0.8rem;
		max-width: 36rem;
	}

	@media (max-width: 900px) {
		.hero {
			min-height: 0;
			padding-block: 0 clamp(2rem, 6vw, 3rem);
			align-items: start;
		}

		.hero-fondo {
			position: relative;
			z-index: 0;
			aspect-ratio: 16 / 10;
			margin-bottom: -2.5rem;
		}

		.hero-fondo::after {
			background: linear-gradient(to bottom, transparent 55%, var(--fondo));
		}

		.hero-fondo img {
			object-position: center;
		}

		.hero-texto {
			max-width: none;
		}
	}

	@media (max-width: 480px) {
		.acciones .boton {
			width: 100%;
		}
	}

	/* Secciones */
	.seccion {
		padding-block: clamp(2.5rem, 6vw, 4.5rem);
	}

	h2 {
		font-size: clamp(1.8rem, 5vw, 2.7rem);
		font-weight: 850;
		letter-spacing: -0.02em;
	}

	.subtitulo {
		margin-top: 0.9rem;
		color: var(--texto-2);
		max-width: 44rem;
		font-size: 1.08rem;
	}

	.rejilla {
		display: grid;
		gap: 1rem;
		margin: 2rem 0 0;
		padding: 0;
		list-style: none;
	}

	.generos {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
	}

	.principios {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
	}

	.tarjeta {
		background: linear-gradient(180deg, var(--panel), var(--fondo-2));
		border: 1px solid var(--borde);
		border-radius: var(--radio);
		padding: 1.4rem;
	}

	.tarjeta h3 {
		font-size: 1.2rem;
		margin-bottom: 0.45rem;
	}

	.tarjeta p,
	.lista {
		color: var(--texto-2);
	}

	.tarjeta[data-color] {
		border-top: 4px solid var(--c);
	}

	.tarjeta[data-color='coral'] {
		--c: var(--coral);
	}
	.tarjeta[data-color='menta'] {
		--c: var(--menta);
	}
	.tarjeta[data-color='violeta'] {
		--c: var(--violeta);
	}
	.tarjeta[data-color='oro'] {
		--c: var(--oro);
	}

	.tarjeta[data-color] h3 {
		color: var(--c);
	}

	.grande {
		padding: clamp(1.4rem, 4vw, 2.2rem);
	}

	.dos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		gap: 1rem;
		margin-top: 2rem;
	}

	.lista {
		margin: 0.5rem 0 0;
		padding-left: 1.2rem;
		display: grid;
		gap: 0.5rem;
	}

	.lista li::marker {
		color: var(--menta);
	}

	/* Privacidad */
	.privacidad {
		display: grid;
		gap: 1.5rem;
		background:
			radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--violeta) 18%, transparent), transparent 55%),
			linear-gradient(180deg, var(--panel), var(--fondo-2));
	}

	.datos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: 1.25rem;
		margin: 0;
	}

	dt {
		font-weight: 800;
		color: var(--oro);
	}

	dd {
		margin: 0.3rem 0 0;
		color: var(--texto-2);
	}

	.nota {
		font-size: 0.92rem;
		color: var(--texto-3);
	}

	/* Hoja de ruta */
	.ruta {
		margin: 2rem 0 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0;
		counter-reset: paso;
	}

	.ruta li {
		position: relative;
		padding: 0 0 1.75rem 2.25rem;
		border-left: 2px solid var(--borde);
		margin-left: 0.6rem;
	}

	.ruta li:last-child {
		border-left-color: transparent;
		padding-bottom: 0;
	}

	.ruta li::before {
		content: '';
		position: absolute;
		left: -0.6rem;
		top: 0.15rem;
		width: 1.1rem;
		height: 1.1rem;
		border-radius: 4px;
		transform: rotate(45deg);
		background: var(--fondo);
		border: 2px solid var(--violeta);
	}

	.ruta li.actual::before {
		background: var(--menta);
		border-color: var(--menta);
		box-shadow: 0 0 0 6px color-mix(in srgb, var(--menta) 20%, transparent);
	}

	.etapa {
		display: inline-block;
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--texto-3);
	}

	.actual .etapa {
		color: var(--menta);
	}

	.ruta h3 {
		font-size: 1.15rem;
		margin: 0.15rem 0 0.25rem;
	}

	.ruta p {
		color: var(--texto-2);
	}

	/* Cierre */
	.cierre {
		text-align: center;
	}

	.cierre .subtitulo {
		margin-inline: auto;
	}

	/* Pie */
	.pie {
		border-top: 1px solid var(--borde);
		padding-block: 2rem;
		margin-top: 2rem;
		color: var(--texto-3);
		font-size: 0.95rem;
	}

	.pie-interno {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
	}
</style>
