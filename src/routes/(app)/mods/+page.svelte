<script lang="ts">
	import Escena from '#lib/app/Escena.svelte';
	import Icono from '#lib/app/Icono.svelte';
	import Portada from '#lib/app/Portada.svelte';
	import { filtrar } from '#lib/catalogo/filtrar.ts';
	import { CATEGORIAS_MOD, MODS_DE_EJEMPLO, type CategoriaMod, type ModDelCatalogo } from '#lib/catalogo/ejemplos.ts';

	let texto = $state('');
	let categoria = $state<CategoriaMod | null>(null);
	let elegido = $state<ModDelCatalogo | null>(null);
	let ficha = $state<HTMLDialogElement>();

	const resultado = $derived(filtrar(MODS_DE_EJEMPLO, { texto, categoria }));
	const categorias = Object.entries(CATEGORIAS_MOD) as [CategoriaMod, string][];

	// Tocar un filtro activo lo quita (en el boceto no hay «Todos»).
	const alternar = (c: CategoriaMod) => (categoria = categoria === c ? null : c);

	function verFicha(mod: ModDelCatalogo) {
		elegido = mod;
		ficha?.showModal();
	}
</script>

<svelte:head>
	<title>Catálogo de mods · Myria</title>
</svelte:head>

<Portada>
	<h1>Catálogo de mods</h1>
	<div class="controles">
		<search class="buscar-zona">
			<label class="buscar">
				<span class="sr-only">Buscar mods</span>
				<Icono nombre="buscar" tam={22} />
				<input type="search" bind:value={texto} placeholder="Buscar mods" autocomplete="off" />
			</label>
		</search>
		<ul class="filtros" aria-label="Filtrar por categoría">
			{#each categorias as [valor, nombre] (valor)}
				<li>
					<button type="button" class="filtro" aria-pressed={categoria === valor} onclick={() => alternar(valor)}>
						{nombre}
					</button>
				</li>
			{/each}
		</ul>
	</div>
</Portada>

<div class="contenedor pagina">
	<p class="nota">
		Mods de ejemplo, sin autor real. Cuando exista el SDK, aquí se verá qué añade cada mod, qué permisos pide y si es
		compatible con tu versión de Myria.
	</p>

	<p class="sr-only" aria-live="polite">{resultado.length === 1 ? '1 mod' : `${resultado.length} mods`}</p>

	{#if resultado.length === 0}
		<p class="vacio">No hay mods que coincidan{texto ? ` con «${texto}»` : ''}.</p>
	{:else}
		<ul class="rejilla">
			{#each resultado as mod (mod.id)}
				<li>
					<article class="tarjeta">
						<div class="miniatura">
							<Escena semilla={mod.id} tema={mod.categoria} />
							<span class="ejemplo esquina">Ejemplo</span>
						</div>
						<div class="datos">
							<span class="icono"><Icono nombre={mod.categoria} tam={34} /></span>
							<div>
								<h2>{mod.nombre}</h2>
								<p class="autor">Sin autor (ejemplo)</p>
							</div>
						</div>
						<div class="estado">
							{#if mod.compatibilidad === 'compatible'}
								<span class="etiqueta"><Icono nombre="compatible" tam={16} />Compatible</span>
							{:else}
								<span class="etiqueta aviso"><Icono nombre="revision" tam={16} />Requiere revisión</span>
							{/if}
							<span class="separador" aria-hidden="true"></span>
							<span>{CATEGORIAS_MOD[mod.categoria]}</span>
						</div>
						<button type="button" class="boton primario ancho" onclick={() => verFicha(mod)}>
							Ver ficha<span class="sr-only"> de {mod.nombre}</span>
						</button>
					</article>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<dialog bind:this={ficha} closedby="any" aria-labelledby="ficha-titulo">
	{#if elegido}
		<div class="ficha-imagen"><Escena semilla={elegido.id} tema={elegido.categoria} /></div>
		<div class="cuerpo">
			<span class="ejemplo">Ejemplo</span>
			<h1 id="ficha-titulo">{elegido.nombre}</h1>
			<p>{elegido.descripcion}</p>
			<dl class="detalles">
				<div>
					<dt>Categoría</dt>
					<dd>{CATEGORIAS_MOD[elegido.categoria]}</dd>
				</div>
				<div>
					<dt>API del SDK que pide</dt>
					<dd>{elegido.api}</dd>
				</div>
				<div>
					<dt>Compatibilidad</dt>
					<dd>
						{#if elegido.compatibilidad === 'compatible'}
							Compatible: esta versión de Myria entiende la API que pide.
						{:else}
							Requiere revisión: pide una API más nueva que la que entiende esta versión de Myria.
						{/if}
					</dd>
				</div>
				<div>
					<dt>Permisos</dt>
					<dd>
						<ul>
							{#each elegido.permisos as p (p)}<li>{p}</li>{/each}
						</ul>
					</dd>
				</div>
			</dl>
			<p class="nota" id="nota-instalar">Instalar mods en un mundo llega con la versión jugable.</p>
			<form method="dialog" class="acciones">
				<button type="button" class="boton" disabled aria-describedby="nota-instalar">Instalar en un mundo</button>
				<!-- svelte-ignore a11y_autofocus -->
				<button class="boton primario" autofocus>Cerrar</button>
			</form>
		</div>
	{/if}
</dialog>

<style>
	.controles {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
	}

	.buscar-zona {
		flex: 1 1 18rem;
		max-width: 34rem;
	}

	.pagina {
		display: grid;
		gap: 1.25rem;
		padding-top: 0.5rem;
	}

	.rejilla {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 1.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tarjeta {
		display: grid;
		gap: 1rem;
		height: 100%;
		padding: 0 0 1.25rem;
		border-radius: 18px;
		overflow: hidden;
		border: 1.5px solid var(--borde);
		background: linear-gradient(180deg, var(--panel-2), var(--panel));
	}

	.miniatura {
		position: relative;
		aspect-ratio: 16 / 9;
	}

	.esquina {
		position: absolute;
		top: 0.75rem;
		left: 0.75rem;
	}

	.datos,
	.estado,
	.ancho {
		margin-inline: 1.25rem;
	}

	.datos {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.icono {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		color: var(--crema);
	}

	h2 {
		color: var(--crema);
		font-size: 1.35rem;
	}

	.autor {
		color: var(--texto-2);
	}

	.estado {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}

	.separador {
		width: 1.5px;
		height: 1.3rem;
		background: var(--borde);
	}

	.ancho {
		align-self: end;
	}

	.ficha-imagen {
		aspect-ratio: 16 / 7;
	}

	.detalles {
		display: grid;
		gap: 0.75rem;
		margin: 0;
	}

	.detalles dt {
		color: var(--texto-2);
		font-size: 0.85rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.detalles dd {
		margin: 0.15rem 0 0;
	}

	.detalles ul {
		margin: 0;
		padding-left: 1.2rem;
	}
</style>
