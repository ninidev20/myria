<script lang="ts">
	import { archivo, pagina, srcset } from '#lib/rutas.ts';
	import Logo from '#lib/Logo.svelte';
	import LogoAnimado from '#lib/LogoAnimado.svelte';
	import { GENEROS, MUNDOS_DE_EJEMPLO } from '#lib/catalogo/ejemplos.ts';
	import { arteDe } from '#lib/catalogo/arte.ts';

	const REPO = 'https://github.com/ninidev20/myria';
	const SITIO = 'https://myria.ninidev20.dev/';
	const ALT_COMPARTIR =
		'Logo de Myria, una puerta en arco rodeada de pétalos de colores, sobre una ilustración de islas flotantes hechas de bloques al atardecer, con el lema Infinitos mundos. Infinitas posibilidades.';
	const NINIDEV20 = 'https://ninidev20.dev';
	const DISCORD = 'https://discord.gg/rSGZqsykDk';

	// Tres mundos de ejemplo como «Conceptos de mundos»: el nombre y el género salen del catálogo de
	// ejemplo; el lema corto y el texto alternativo son de la propuesta de portada de Arais.
	const conceptos = [
		{
			id: 'circuito-celeste',
			lema: 'De isla en isla, a toda velocidad.',
			alt: 'Un kart recorre una pista suspendida entre nubes.'
		},
		{
			id: 'ruinas-de-cobalto',
			lema: 'Arcos antiguos y una puerta que nadie ha abierto.',
			alt: 'Una puerta luminosa bajo arcos cubiertos de enredaderas.'
		},
		{
			id: 'puerto-boreal',
			lema: 'Un muelle a medio hacer, listo para que lo termines.',
			alt: 'Un velero junto a un muelle iluminado entre acantilados de hielo.'
		}
	].map((c) => {
		const mundo = MUNDOS_DE_EJEMPLO.find((m) => m.id === c.id)!;
		return { ...c, nombre: mundo.nombre, genero: GENEROS[mundo.categoria], arte: arteDe(c.id)! };
	});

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

<div class="landing">
	<a class="saltar" href="#contenido">Saltar al contenido</a>

	<header class="barra">
		<nav class="contenedor barra-interna" aria-label="Principal">
			<a class="marca" href={pagina('/')} aria-label="Myria, inicio">
				<Logo size={32} />
				<span>Myria</span>
			</a>
			<ul class="enlaces">
				<li><a href="#mundos">Mundos</a></li>
				<li><a href="#vision">Visión</a></li>
				<li><a href="#ruta">Hoja de ruta</a></li>
			</ul>
			<a class="boton boton-barra" href={pagina('/explorar')}>Vista previa</a>
		</nav>
	</header>

	<main id="contenido">
		<section class="hero" aria-labelledby="titulo">
			<picture class="hero-fondo">
				<source
					type="image/avif"
					srcset={srcset('/portada/myria', 'avif', [640, 1024, 1672])}
					sizes="100vw"
				/>
				<img
					src={archivo('/portada/myria-1024.webp')}
					srcset={srcset('/portada/myria', 'webp', [640, 1024, 1672])}
					sizes="100vw"
					width="1672"
					height="941"
					alt="Tres islas flotantes hechas de bloques sobre un mar de nubes al atardecer: una con una pista de carreras, otra con un faro y una casa, y otra con un templo de columnas, unidas por puentes y con cascadas."
					fetchpriority="high"
				/>
			</picture>
			<div class="contenedor hero-interno">
				<div class="hero-logo"><LogoAnimado ancho={84} hueco="#0b1422" /></div>
				<p class="etiqueta">Un proyecto abierto de NiniDev20</p>
				<h1 id="titulo">Infinitos mundos.<br /> Infinitas posibilidades.</h1>
				<p class="intro">
					Carreras entre nubes, ruinas por descubrir y mundos que tú creas. Una plataforma de código
					abierto para crear y jugar en tu navegador.
				</p>
				<div class="acciones">
					<a class="boton" href={pagina('/explorar')}>Abrir vista previa</a>
					<a class="boton boton-sec" href={REPO} rel="noopener">Ver en GitHub</a>
				</div>
				<p class="estado">
					En construcción · Ya puedes caminar y construir en la primera isla desde
					<a href={pagina('/mundos')}>Mis mundos</a>; lo demás es vista previa.
				</p>
			</div>
		</section>

		<section id="mundos" class="seccion contenedor" aria-labelledby="mundos-titulo">
			<div class="fila">
				<div>
					<p class="etiqueta">Conceptos de mundos</p>
					<h2 id="mundos-titulo">Un mundo, cualquier juego</h2>
					<p class="subtitulo">
						Tres ideas de lo que se podría construir en Myria. Son ilustraciones, no capturas del juego.
					</p>
				</div>
				<a class="ver" href={pagina('/explorar')}>Ver el catálogo de ejemplo <span aria-hidden="true">→</span></a>
			</div>
			<ul class="conceptos">
				{#each conceptos as c (c.id)}
					<li class="concepto">
						<img
							src={archivo(c.arte.src)}
							width={c.arte.ancho}
							height={c.arte.alto}
							alt={c.alt}
							loading="lazy"
							decoding="async"
						/>
						<div class="concepto-texto">
							<span class="genero">{c.genero}</span>
							<h3>{c.nombre}</h3>
							<p>{c.lema}</p>
						</div>
					</li>
				{/each}
			</ul>
		</section>

		<section id="principios" class="seccion contenedor borde-arriba" aria-labelledby="principios-titulo">
			<p class="etiqueta">Principios</p>
			<h2 id="principios-titulo">Lo que no se negocia</h2>
			<ol class="principios">
				{#each principios as p, i (p.titulo)}
					<li class="caja">
						<span class="numero" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
						<h3>{p.titulo}</h3>
						<p>{p.texto}</p>
					</li>
				{/each}
			</ol>
		</section>

		<section id="vision" class="seccion contenedor borde-arriba" aria-labelledby="vision-titulo">
			<p class="etiqueta">Visión</p>
			<h2 id="vision-titulo">Los bloques son el material, no el límite</h2>
			<p class="subtitulo">
				Tendrán cualquier forma y tamaño, y cada mundo podrá cambiar por completo cómo se juega.
			</p>
			<ul class="generos">
				{#each generos as g (g.titulo)}
					<li class="caja" data-color={g.color}>
						<h3>{g.titulo}</h3>
						<p>{g.texto}</p>
					</li>
				{/each}
			</ul>
			<div class="dos">
				<article class="caja grande">
					<h3>Si juegas</h3>
					<ul class="lista">
						<li>Entras con un enlace, sin crear cuenta.</li>
						<li>Juegas solo y sin internet, o con amigos de navegador a navegador.</li>
						<li>Descubres experiencias que hizo la comunidad.</li>
					</ul>
				</article>
				<article class="caja grande">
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

		<section id="privacidad" class="seccion contenedor" aria-labelledby="privacidad-titulo">
			<div class="privacidad caja grande">
				<div>
					<p class="etiqueta">Privacidad</p>
					<h2 id="privacidad-titulo">Lo que mediremos, y lo que no</h2>
				</div>
				<dl class="datos">
					<div>
						<dt>Contador de jugadores</dt>
						<dd>
							Un número anónimo de cuántas personas juegan ahora y cuántas partidas hubo. Viene activado, no
							te identifica ni dice a qué mundo entras, y <a href="https://ninidev20.dev/privacidad">puedes apagarlo</a>.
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

		<section id="ruta" class="seccion contenedor borde-arriba" aria-labelledby="ruta-titulo">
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
				<a href="{REPO}/issues" rel="noopener">Ver el progreso del proyecto</a> · Código bajo
				<a href="{REPO}/blob/main/LICENSE" rel="noopener">AGPL-3.0-or-later</a> ·
				<a href={REPO} rel="noopener">Código fuente</a>
			</p>
		</div>
	</footer>
</div>

<style>
	/* Portada con la propuesta de Arais: azul noche, texto crema, mostaza para la acción principal,
	   verde azulado de acento y coral solo en detalles. Misma paleta que la vista previa. */
	.landing {
		--noche: #0b1422;
		--noche-2: #101c2b;
		--panel: #122031;
		--borde: #2a3b4d;
		--crema: #faf5ef;
		--texto: #e1ebf1;
		--texto-2: #b8c7d3;
		--mostaza: #f4b81c;
		--mostaza-clara: #ffda76;
		--verde: #1e7c6f;
		--verde-claro: #5cc4b2;
		--coral: #e9573f;
		--ancho: 1240px;

		min-height: 100dvh;
		background: var(--noche);
		color: var(--texto);
	}

	.landing :focus-visible {
		outline: 3px solid var(--mostaza);
		outline-offset: 4px;
		border-radius: 6px;
	}

	.landing a {
		color: var(--mostaza-clara);
	}

	.contenedor {
		width: min(100% - 2.5rem, var(--ancho));
		margin-inline: auto;
	}

	.saltar {
		position: absolute;
		left: 1rem;
		top: -4rem;
		padding: 0.6rem 1rem;
		background: var(--mostaza);
		color: #111b24 !important;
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
		background: rgb(11 20 34 / 0.92);
		backdrop-filter: blur(12px);
		border-bottom: 1px solid rgb(167 199 236 / 0.17);
	}

	.barra-interna {
		display: flex;
		align-items: center;
		gap: 1.5rem;
		min-height: 4.5rem;
	}

	.marca {
		display: inline-flex;
		align-items: center;
		gap: 0.7rem;
		margin-right: auto;
		color: var(--crema) !important;
		text-decoration: none;
		font-weight: 760;
		font-size: 1.45rem;
		letter-spacing: -0.04em;
	}

	.enlaces {
		display: flex;
		gap: 1.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.enlaces a {
		color: #d4e1ec;
		text-decoration: none;
		font-size: 0.9rem;
		font-weight: 650;
	}

	.enlaces a:hover {
		color: var(--crema);
	}

	/* Botones */
	.boton {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 3.2rem;
		padding: 0 1.4rem;
		border-radius: 12px;
		background: var(--mostaza);
		color: #111b24 !important;
		font-weight: 800;
		font-size: 0.95rem;
		text-decoration: none;
		text-align: center;
		white-space: nowrap;
		transition: background-color 0.15s ease;
	}

	.boton:hover {
		background: #ffc93a;
	}

	.boton-sec {
		background: #172a39;
		color: var(--crema) !important;
		border: 1px solid #536575;
	}

	.boton-sec:hover {
		background: #1f3648;
	}

	.boton-barra {
		min-height: 2.8rem;
		padding-inline: 1rem;
		font-size: 0.9rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.boton {
			transition: none;
		}
	}

	/* Hero: la ilustración llena el fondo y el texto va sobre un degradado del lado izquierdo. */
	.hero {
		position: relative;
		isolation: isolate;
		display: grid;
		align-items: center;
		min-height: clamp(560px, 78vh, 720px);
		overflow: hidden;
	}

	.hero-fondo {
		position: absolute;
		inset: 0;
		z-index: -1;
	}

	.hero-fondo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 66% 48%;
	}

	.hero-fondo::after {
		content: '';
		position: absolute;
		inset: 0;
		background:
			linear-gradient(0deg, var(--noche) 0%, transparent 36%),
			linear-gradient(
				90deg,
				var(--noche) 1%,
				rgb(11 20 34 / 0.94) 30%,
				rgb(11 20 34 / 0.55) 52%,
				transparent 76%
			);
	}

	.hero-interno {
		padding-block: 3rem 4rem;
	}

	.hero-logo {
		width: 84px;
		margin-bottom: 1.1rem;
	}

	.hero-logo :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}

	.etiqueta {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		margin-bottom: 0.8rem;
		color: var(--mostaza-clara);
		font-size: 0.78rem;
		font-weight: 790;
		letter-spacing: 0.13em;
		text-transform: uppercase;
	}

	.etiqueta::before {
		content: '';
		flex: none;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--coral);
	}

	h1 {
		max-width: 52rem;
		color: var(--crema);
		font-size: clamp(2.6rem, 5.15vw, 4.6rem);
		font-weight: 820;
		line-height: 1;
		letter-spacing: -0.055em;
	}

	.intro {
		max-width: 51ch;
		margin: 1.25rem 0 1.5rem;
		color: var(--texto);
		font-size: 1.12rem;
		line-height: 1.52;
	}

	.acciones {
		display: flex;
		flex-wrap: wrap;
		gap: 0.7rem;
	}

	.acciones.centro {
		justify-content: center;
		margin-top: 1.75rem;
	}

	.estado {
		margin-top: 1.1rem;
		color: var(--texto-2);
		font-size: 0.85rem;
	}

	/* Secciones */
	.seccion {
		padding-block: clamp(2.5rem, 5vw, 3.75rem);
	}

	.borde-arriba {
		border-top: 1px solid var(--borde);
	}

	h2 {
		color: var(--crema);
		font-size: clamp(1.8rem, 4vw, 2.75rem);
		font-weight: 800;
		line-height: 1.08;
		letter-spacing: -0.045em;
	}

	.subtitulo {
		max-width: 46rem;
		margin-top: 0.7rem;
		color: var(--texto-2);
		font-size: 1.05rem;
	}

	.caja {
		border: 1px solid var(--borde);
		border-radius: 12px;
		padding: 1rem 1.1rem 1.15rem;
	}

	.caja h3 {
		color: var(--crema);
		font-size: 1.05rem;
		margin-bottom: 0.35rem;
	}

	.caja p,
	.lista {
		color: var(--texto-2);
		font-size: 0.92rem;
		line-height: 1.45;
	}

	/* Conceptos de mundos */
	.fila {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 1.5rem;
		margin-bottom: 1.4rem;
	}

	.ver {
		font-size: 0.9rem;
		font-weight: 750;
		text-decoration: none;
		white-space: nowrap;
	}

	.ver:hover {
		text-decoration: underline;
	}

	.conceptos,
	.principios,
	.generos {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.9rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.concepto {
		overflow: hidden;
		border: 1px solid var(--borde);
		border-radius: 16px;
		background: var(--panel);
	}

	.concepto img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 8.5;
		object-fit: cover;
	}

	.concepto-texto {
		padding: 0.95rem 1.05rem 1.2rem;
	}

	.genero {
		display: inline-block;
		padding: 0.25rem 0.45rem;
		border-radius: 6px;
		background: #1e524c;
		color: #bfe9d9;
		font-size: 0.7rem;
		font-weight: 760;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.concepto h3 {
		margin: 0.5rem 0 0.25rem;
		color: var(--crema);
		font-size: 1.35rem;
		letter-spacing: -0.03em;
	}

	.concepto p {
		color: var(--texto-2);
		font-size: 0.9rem;
		line-height: 1.35;
	}

	/* Principios */
	.principios {
		margin-top: 1.25rem;
	}

	.numero {
		display: block;
		margin-bottom: 0.6rem;
		color: var(--mostaza-clara);
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}

	/* Visión */
	.generos {
		grid-template-columns: repeat(4, minmax(0, 1fr));
		margin-top: 1.5rem;
	}

	.generos .caja {
		border-top: 3px solid var(--c);
	}

	.caja[data-color='coral'] {
		--c: var(--coral);
	}
	.caja[data-color='menta'] {
		--c: var(--verde-claro);
	}
	.caja[data-color='violeta'] {
		--c: #7fa6d6;
	}
	.caja[data-color='oro'] {
		--c: var(--mostaza);
	}

	.dos {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.9rem;
		margin-top: 0.9rem;
	}

	.grande {
		padding: clamp(1.2rem, 3vw, 1.75rem);
	}

	.lista {
		display: grid;
		gap: 0.45rem;
		margin: 0.4rem 0 0;
		padding-left: 1.2rem;
	}

	.lista li::marker {
		color: var(--verde-claro);
	}

	/* Privacidad */
	.privacidad {
		display: grid;
		gap: 1.5rem;
		background: linear-gradient(180deg, var(--panel), var(--noche-2));
	}

	.datos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: 1.25rem;
		margin: 0;
	}

	dt {
		color: var(--mostaza-clara);
		font-weight: 750;
	}

	dd {
		margin: 0.3rem 0 0;
		color: var(--texto-2);
		font-size: 0.95rem;
	}

	.nota {
		color: var(--texto-2);
		font-size: 0.88rem;
	}

	/* Hoja de ruta */
	.ruta {
		display: grid;
		margin: 1.75rem 0 0;
		padding: 0;
		list-style: none;
	}

	.ruta li {
		position: relative;
		margin-left: 0.6rem;
		padding: 0 0 1.6rem 2.1rem;
		border-left: 2px solid var(--borde);
	}

	.ruta li:last-child {
		padding-bottom: 0;
		border-left-color: transparent;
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
		background: var(--noche);
		border: 2px solid var(--verde-claro);
	}

	.ruta li.actual::before {
		background: var(--mostaza);
		border-color: var(--mostaza);
		box-shadow: 0 0 0 6px rgb(244 184 28 / 0.18);
	}

	.etapa {
		color: var(--texto-2);
		font-size: 0.75rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.actual .etapa {
		color: var(--mostaza-clara);
	}

	.ruta h3 {
		margin: 0.15rem 0 0.2rem;
		color: var(--crema);
		font-size: 1.1rem;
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
		padding-block: 1.6rem;
		border-top: 1px solid var(--borde);
		background: var(--noche-2);
		color: var(--texto-2);
		font-size: 0.85rem;
	}

	.pie-interno {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
	}

	@media (max-width: 900px) {
		.generos {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 800px) {
		.hero-fondo::after {
			background:
				linear-gradient(0deg, var(--noche) 1%, transparent 40%),
				linear-gradient(90deg, rgb(11 20 34 / 0.96) 12%, rgb(11 20 34 / 0.77) 60%, rgb(11 20 34 / 0.3));
		}

		.conceptos,
		.principios {
			gap: 0.6rem;
		}

		.concepto h3 {
			font-size: 1.2rem;
		}
	}

	/* Móvil: imagen arriba, texto debajo sobre el azul noche, tarjetas en una columna. */
	@media (max-width: 640px) {
		.contenedor {
			width: calc(100% - 2.25rem);
		}

		.barra-interna {
			min-height: 3.9rem;
			gap: 0.75rem;
		}

		.enlaces {
			display: none;
		}

		.marca {
			font-size: 1.3rem;
		}

		.hero {
			display: block;
			min-height: 0;
		}

		.hero-fondo {
			bottom: auto;
			height: 285px;
		}

		.hero-fondo img {
			object-position: 62% center;
		}

		.hero-fondo::after {
			background: linear-gradient(0deg, var(--noche) 0%, rgb(11 20 34 / 0.04) 65%);
		}

		.hero-interno {
			padding: 204px 0 1.75rem;
		}

		.hero-logo {
			width: 60px;
			margin-bottom: 0.75rem;
		}

		.etiqueta {
			font-size: 0.66rem;
		}

		h1 {
			font-size: clamp(2.2rem, 11.2vw, 3.25rem);
			line-height: 1.02;
		}

		.intro {
			margin: 0.8rem 0 1.05rem;
			font-size: 1rem;
		}

		.boton {
			min-height: 2.9rem;
			padding-inline: 0.9rem;
			font-size: 0.85rem;
		}

		.estado {
			font-size: 0.78rem;
			line-height: 1.35;
		}

		.fila {
			display: block;
		}

		.ver {
			display: inline-block;
			margin-top: 0.8rem;
			padding-block: 0.5rem;
		}

		.conceptos,
		.principios,
		.generos,
		.dos {
			grid-template-columns: 1fr;
			gap: 0.75rem;
		}

		.concepto img {
			aspect-ratio: 16 / 8;
		}
	}
</style>
