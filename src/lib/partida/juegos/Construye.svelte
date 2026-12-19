<script lang="ts">
	// Construye en 3 minutos, en pantalla. Las reglas viven en el núcleo y las aplica el anfitrión:
	// aquí se pide poner o quitar, y se dibuja lo que la mesa confirma. La arena es nueva en cada
	// partida y no toca ningún mundo guardado.
	import { onMount } from 'svelte';
	import {
		arenaConstruye,
		frenteDeParcela,
		MATERIALES,
		parcela,
		PARCELA,
		Partida,
		puedeEditar,
		type ConfigConstruye,
		type EstadoConstruye,
		type Motivo,
		type VistaMesa
	} from '@myria/nucleo';
	import type { Escena } from '#lib/juego/escena.ts';
	import { COLORES_AVATAR } from '#lib/juego/avatar.ts';
	import Explorador from '../vista/Explorador.svelte';
	import Espera from '../vista/Espera.svelte';
	import type { PropsJuego } from '../juegos';
	import { reloj } from '../tiempo';
	import { crearPoses } from '../poses';

	let { sesion, enlace, modo, salir }: PropsJuego = $props();

	const RANURAS = MATERIALES.slice(0, 6);
	const MOTIVOS: Partial<Record<Motivo, string>> = {
		jugador: 'Ahí estás tú: no cabe un bloque.',
		ocupado: 'Ese lugar ya tiene un bloque.',
		fuera: 'Eso queda fuera de la arena.',
		protegido: 'El piso de la arena no se quita.',
		bloqueado: 'Solo puedes construir en tu parcela, mientras corre el reloj.'
	};

	// La sesión no cambia durante la vida de esta pantalla (otra partida = otra pantalla).
	// svelte-ignore state_referenced_locally
	const s = sesion;
	let mesa = $state<VistaMesa | null>(s.mesa());
	let ahora = $state(Date.now());
	let ranura = $state(0);
	let aviso = $state('');
	let votado = $state<string | null>(null);
	let escena: Escena | undefined;

	const estado = $derived(mesa?.fase === 'ronda' ? (mesa.estado as EstadoConstruye | null) : null);
	const config = $derived((mesa?.config ?? {}) as ConfigConstruye);
	const juego = $derived(!!estado && mesa!.enRonda.includes(sesion.yo));
	const espera = $derived(!mesa || mesa.fase === 'espera');
	const apodos = $derived(new Map(mesa?.jugadores.map((j) => [j.id, j]) ?? []));
	const quedan = $derived(estado && estado.fase !== 'fin' ? Math.max(0, Math.ceil((estado.hasta - ahora) / 1000)) : 0);
	const propios = $derived(
		estado ? Object.keys(estado.bloques).filter((k) => puedeEditarCelda(estado, k)).length : 0
	);

	// Lo que se puede editar lo decide el estado confirmado; el fantasma lo muestra igual.
	const partida = new Partida({
		armada: arenaConstruye(),
		// Volar (F, Espacio dos veces o ↑ dos veces en el celular) para construir alto.
		vuelo: true,
		permiso: (x, y, z) => puedeEditar(estado, sesion.yo, x, y, z, Date.now() + sesion.desfase())
	});

	function puedeEditarCelda(e: EstadoConstruye, clave: string) {
		const mia = e.parcelas[sesion.yo];
		if (mia === undefined) return false;
		const [x, y, z] = clave.split(',').map(Number);
		const p = parcela(mia);
		return x >= p.x0 && x < p.x0 + PARCELA && z >= p.z0 && z < p.z0 + PARCELA && y >= 1;
	}

	// --- La mesa manda: los bloques de la ronda se copian a la arena tal como llegan. ---
	let puestos = new Map<string, number>();
	let rondaVista = 0;
	let turnoVisto = '';

	function sincronizar() {
		const nuevos = new Map(Object.entries(estado?.bloques ?? {}));
		for (const [clave] of puestos)
			if (!nuevos.has(clave)) {
				const [x, y, z] = clave.split(',').map(Number);
				partida.aplicarCelda(x, y, z, 0);
			}
		for (const [clave, m] of nuevos)
			if (puestos.get(clave) !== m) {
				const [x, y, z] = clave.split(',').map(Number);
				partida.aplicarCelda(x, y, z, m);
			}
		puestos = nuevos;

		// Al empezar una ronda, cada quien aparece frente a su parcela, mirándola.
		if (estado && mesa && mesa.ronda !== rondaVista) {
			rondaVista = mesa.ronda;
			votado = null;
			const mia = estado.parcelas[sesion.yo];
			if (mia !== undefined) {
				const f = frenteDeParcela(mia);
				partida.jugador.pos = { x: f.x, y: f.y, z: f.z };
				partida.jugador.vel = { x: 0, y: 0, z: 0 };
				partida.aterrizar();
				partida.mirar(f.giro, -0.3);
			}
		}

		// En la visita, cada turno lleva a todos frente a la obra que toca, mirándola.
		if (estado?.fase === 'visita' && mesa) {
			const clave = `${mesa.ronda}-${estado.turno}`;
			const dueno = estado.jugadores[estado.turno];
			if (clave !== turnoVisto && dueno) {
				turnoVisto = clave;
				const f = frenteDeParcela(estado.parcelas[dueno.id]);
				partida.jugador.pos = { x: f.x, y: f.y, z: f.z };
				partida.jugador.vel = { x: 0, y: 0, z: 0 };
				partida.aterrizar();
				partida.mirar(f.giro, -0.35);
			}
		}
		marcar();
	}

	function marcar() {
		if (!escena) return;
		escena.marcas(
			(estado?.jugadores ?? []).map((j) => {
				const p = parcela(estado!.parcelas[j.id]);
				return { x0: p.x0, z0: p.z0, ancho: PARCELA, fondo: PARCELA, y: 1, color: j.color, grueso: j.id === sesion.yo };
			})
		);
	}

	onMount(() => {
		const quitar = sesion.alCambiar(() => {
			mesa = sesion.mesa();
			sincronizar();
		});
		sincronizar();
		const tic = reloj(() => (ahora = Date.now() + sesion.desfase()));
		return () => {
			quitar();
			tic();
		};
	});

	// --- Poses: la propia sale unas 10 veces por segundo; las de los demás se dibujan. ---
	const poses = crearPoses(s, partida);
	const alCuadro = (_dt: number, e: Escena) => poses(e, apodos);

	let avisoReloj: ReturnType<typeof setTimeout> | undefined;
	function avisar(texto: string) {
		aviso = texto;
		clearTimeout(avisoReloj);
		avisoReloj = setTimeout(() => (aviso = ''), 2200);
	}

	function poner() {
		const p = partida.previa();
		if (!p) return;
		if (!p.valido) return p.motivo && MOTIVOS[p.motivo] && avisar(MOTIVOS[p.motivo]!);
		const [x, y, z] = p.celda;
		sesion.accion({ t: 'poner', x, y, z, m: RANURAS[ranura].id });
	}

	function quitar() {
		const r = partida.probarQuitar();
		if (!r.ok) return MOTIVOS[r.motivo] && avisar(MOTIVOS[r.motivo]!);
		const [x, y, z] = r.celda;
		sesion.accion({ t: 'quitar', x, y, z });
	}

	function alTecla(e: KeyboardEvent) {
		if (/^[1-6]$/.test(e.key)) {
			ranura = Number(e.key) - 1;
			return true;
		}
		if ((e.key === 'l' || e.key === 'L') && !e.repeat && estado?.fase === 'juego' && juego) {
			cambiarListo();
			return true;
		}
		return false;
	}

	const estoyListo = $derived(!!estado?.listos?.[sesion.yo]);
	const cuantosListos = $derived(estado ? estado.jugadores.filter((j) => estado.listos?.[j.id] && !estado.fuera?.[j.id]).length : 0);
	const cuantosActivos = $derived(estado ? estado.jugadores.filter((j) => !estado.fuera?.[j.id]).length : 0);

	function cambiarListo() {
		sesion.accion({ t: 'listo', si: !estoyListo });
	}

	function votar(por: string) {
		if (votado) return;
		votado = por;
		sesion.accion({ t: 'votar', por });
	}

	const reloj2 = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	const nombre = (id: string) => apodos.get(id)?.apodo ?? 'alguien';
	const color = (id: string) => COLORES_AVATAR[(apodos.get(id)?.color ?? 0) % COLORES_AVATAR.length];
	const titulo = $derived(config.titulo || 'Construye en 3 minutos');
</script>

<Explorador
	{partida}
	{titulo}
	etiqueta={modo === 'solo' ? 'CREATIVIDAD · SOLO' : 'CREATIVIDAD · PARTIDA POR ENLACE'}
	acciones={{ primario: 'Quitar', secundario: 'Poner' }}
	construir={estado?.fase === 'juego' && juego}
	primario={quitar}
	secundario={poner}
	{alTecla}
	extra={[
		{ teclas: '1–6', texto: 'Elegir material' },
		{ teclas: 'L', texto: 'Listo (y otra vez para seguir)' }
	]}
	alEscena={(e) => ((escena = e), marcar())}
	{alCuadro}
	quieto={espera}
>
	{#snippet botones()}
		{#if estado?.fase === 'juego' && juego}
			<button type="button" aria-label="Quitar bloque" onclick={quitar}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
			</button>
			<button type="button" aria-label="Poner bloque" onclick={poner}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
			</button>
			<button
				type="button"
				class="material"
				style="--color: {RANURAS[ranura].color}"
				aria-label="Material: {RANURAS[ranura].nombre}. Tocar para cambiar"
				onclick={() => (ranura = (ranura + 1) % RANURAS.length)}
			>
				<i></i>
			</button>
			<button type="button" class="grande listo" class:marcado={estoyListo} aria-pressed={estoyListo} onclick={cambiarListo}>
				{estoyListo ? 'Listo ✓' : 'Listo'}
			</button>
		{/if}
	{/snippet}

	{#snippet barra()}
		{#if estado?.fase === 'juego' && juego}
			<div class="bandeja solo-pc" role="group" aria-label="Material para poner">
				{#each RANURAS as m, i (m.id)}
					<button
						type="button"
						class="ranura"
						class:activa={i === ranura}
						style="--color: {m.color}"
						title={m.nombre}
						aria-label={m.nombre}
						aria-pressed={i === ranura}
						onclick={() => (ranura = i)}
					>
						<b>{i + 1}</b><i></i>
					</button>
				{/each}
			</div>
		{/if}
	{/snippet}

	{#snippet menu()}
		<button type="button" class="salir" onclick={salir}>Salir de la partida</button>
	{/snippet}

	{#snippet hud()}
		<p class="aviso" role="status">{aviso}</p>

		{#if espera && mesa}
			<div class="capa">
				<Espera {sesion} {mesa} {enlace} {modo} {titulo} {salir}>
					{#snippet detalles()}
						<dl class="datos">
							<div><dt>Tema</dt><dd>{config.tema || 'Sorpresa: sale al empezar'}</dd></div>
							<div><dt>Tiempo</dt><dd>{reloj2(config.duracion)} min</dd></div>
							<div><dt>Jugadores</dt><dd>hasta {mesa?.max ?? 4}, cada quien en su parcela de 12 × 12 × 12</dd></div>
							<div><dt>Sorpresa</dt><dd>nadie ve las otras obras hasta la visita</dd></div>
						</dl>
					{/snippet}
				</Espera>
			</div>
		{:else if estado}
			{#if !juego}
				<p class="cinta">La ronda ya empezó: entras en la revancha. Mientras, puedes mirar.</p>
			{/if}

			{#if estado.fase === 'cuenta'}
				<div class="cuenta" aria-live="assertive">
					<p class="tema">{estado.tema}</p>
					<p class="numero">{quedan || '¡Ya!'}</p>
					{#if juego}<p>Tu parcela tiene el marco de tu color, y es la más gruesa.</p>{/if}
				</div>
			{:else if estado.fase === 'juego'}
				<div class="cinta reloj" class:apurado={quedan <= 10} role="timer" aria-label="Quedan {quedan} segundos">
					<span>{estado.tema}</span>
					<strong>{reloj2(quedan)}</strong>
				</div>
				{#if juego}
					<div class="estado-listo" aria-live="polite">
						<button type="button" class="boton-listo solo-pc" class:marcado={estoyListo} aria-pressed={estoyListo} onclick={cambiarListo}>
							{estoyListo ? 'Listo ✓ · L para seguir' : 'Marcar Listo · L'}
						</button>
						<p>
							{#if estoyListo}
								Puedes seguir construyendo hasta el cierre. {cuantosListos} de {cuantosActivos} listos.
							{:else if cuantosActivos > 1}
								{cuantosListos} de {cuantosActivos} listos. Las otras obras se ven al final.
							{:else}
								Cuando termines, marca Listo para revisar tu obra.
							{/if}
						</p>
					</div>
				{/if}
			{:else if estado.fase === 'visita'}
				{@const dueno = estado.jugadores[estado.turno]}
				<div class="cinta reloj" role="timer" aria-label="Obra de {dueno?.apodo}. Quedan {quedan} segundos">
					<span><i class="punto" style="background: {color(dueno?.id ?? '')}" aria-hidden="true"></i>Obra de {dueno?.id === sesion.yo ? 'ti' : dueno?.apodo} · {estado.turno + 1} de {estado.jugadores.length}</span>
					<strong>{reloj2(quedan)}</strong>
				</div>
			{:else if estado.fase === 'voto'}
				<section class="panel lateral" aria-labelledby="visita-titulo">
					<h2 id="visita-titulo">¡A votar!</h2>
					<p class="nota">Elige tu obra favorita (no la tuya). Quedan {reloj2(quedan)}.</p>
					{#if juego}
						{#if votado}
							<p>Votaste por la obra de {nombre(votado)}.</p>
						{:else}
							<div class="votos">
								{#each estado.jugadores.filter((j) => j.id !== sesion.yo) as j (j.id)}
									<button type="button" onclick={() => votar(j.id)}>
										<i style="background: {color(j.id)}" aria-hidden="true"></i>Votar por la obra de {j.apodo}
									</button>
								{/each}
							</div>
						{/if}
					{/if}
				</section>
			{:else if estado.fase === 'fin' && estado.resultado}
				{@const r = estado.resultado}
				<section class="panel lateral" aria-labelledby="fin-titulo" aria-live="polite">
					<h2 id="fin-titulo">
						{#if estado.jugadores.length < 2}
							Ensayo terminado
						{:else if r.masVotadas.length === 1}
							La más votada: la obra de {nombre(r.masVotadas[0])}
						{:else if r.masVotadas.length > 1}
							Empate entre {r.masVotadas.map(nombre).join(' y ')}
						{:else}
							Nadie votó esta vez
						{/if}
					</h2>
					<p class="nota">Tema: {estado.tema}</p>
					{#if estado.jugadores.length < 2}
						<p>Pusiste {propios} {propios === 1 ? 'bloque' : 'bloques'}. Puedes caminar alrededor para verla.</p>
					{:else}
						<ul class="resultado">
							{#each estado.jugadores as j (j.id)}
								<li><i style="background: {color(j.id)}" aria-hidden="true"></i>{j.apodo}: {r.votos[j.id] ?? 0} {r.votos[j.id] === 1 ? 'voto' : 'votos'}</li>
							{/each}
						</ul>
					{/if}
					<div class="fila">
						{#if sesion.esAnfitrion}
							<button type="button" class="principal" onclick={() => sesion.revancha()}>Revancha</button>
							{#if modo !== 'solo'}<button type="button" onclick={() => sesion.aLaEspera()}>Volver a esperar</button>{/if}
						{:else}
							<p class="nota">Esperando a que {nombre(mesa?.anfitrion ?? '')} elija la revancha.</p>
						{/if}
						<button type="button" onclick={salir}>Salir</button>
					</div>
				</section>
			{/if}
		{/if}
	{/snippet}
</Explorador>

<style>
	.estado-listo {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 140px);
		left: 50%;
		transform: translateX(-50%);
		display: grid;
		justify-items: center;
		gap: 6px;
		max-width: calc(100% - 28px);
		text-align: center;
	}

	.estado-listo p {
		margin: 0;
		padding: 4px 10px;
		border-radius: 8px;
		background: #0b1422d9;
		font-size: 13px;
	}

	.boton-listo {
		min-height: 44px;
		padding: 0 18px;
		border-radius: 12px;
		font-weight: 700;
	}

	.marcado {
		background: #2f8f5b;
		border-color: #bff0d2;
		color: #fff;
	}

	.listo.listo {
		grid-column: span 2;
		min-height: 56px;
		font-size: 17px;
		font-weight: 700;
	}

	.punto {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 6px;
		border-radius: 50%;
	}

	.aviso {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 104px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 28px);
		padding: 6px 12px;
		border-radius: 10px;
		background: #0b1422eb;
		font-size: 13px;
		text-align: center;
		pointer-events: none;
	}

	.aviso:empty {
		display: none;
	}

	.capa {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 70px 14px 14px;
		overflow: auto;
		background: #0b142266;
	}

	.datos {
		display: grid;
		gap: 4px;
		margin: 0;
	}

	.datos div {
		display: flex;
		gap: 8px;
	}

	.datos dt {
		min-width: 5.5em;
		color: #9fb0c4;
	}

	.datos dd {
		margin: 0;
	}

	.cinta {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		max-width: calc(100% - 28px);
		padding: 6px 14px;
		border-radius: 12px;
		background: #0b1422eb;
		border: 1px solid #d6e4f059;
		font-size: 13px;
		text-align: center;
		pointer-events: none;
	}

	.reloj {
		display: flex;
		gap: 12px;
		align-items: baseline;
		white-space: nowrap;
	}

	.reloj span {
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 50vw;
	}

	.reloj strong {
		font: 700 20px ui-monospace, monospace;
		color: #f4b81c;
	}

	.reloj.apurado strong {
		color: #ff8a7a;
	}

	.cuenta {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 4px;
		text-align: center;
		pointer-events: none;
		text-shadow: 0 2px 12px #0b1422;
	}

	.cuenta p {
		margin: 0;
	}

	.cuenta .tema {
		font-size: clamp(20px, 5vw, 32px);
		font-weight: 700;
	}

	.cuenta .numero {
		font: 800 clamp(64px, 18vw, 120px) / 1 system-ui, sans-serif;
		color: #f4b81c;
	}

	.lateral {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 58px);
		right: max(14px, env(safe-area-inset-right));
		width: min(340px, calc(100vw - 28px));
	}

	.votos {
		display: grid;
		gap: 6px;
	}

	.votos button {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 12px;
		text-align: left;
	}

	.votos i,
	.resultado i {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		flex: none;
	}

	.resultado {
		display: grid;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.resultado li {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.bandeja {
		position: absolute;
		left: 50%;
		bottom: max(16px, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		display: flex;
		gap: 4px;
		padding: 4px;
		background: #0b1422e8;
		border: 1px solid #fff5;
		border-radius: 16px;
	}

	.ranura {
		width: 49px;
		height: 49px;
		position: relative;
		display: grid;
		place-items: center;
		padding: 0;
		background: #203044;
		box-shadow: none;
	}

	.ranura.activa {
		border: 2px solid #f4b81c;
		background: #374658;
	}

	.ranura b {
		position: absolute;
		top: 2px;
		left: 5px;
		font-size: 9px;
	}

	.ranura i,
	.material i {
		display: block;
		background: var(--color);
		width: 20px;
		height: 20px;
		border-radius: 4px;
		box-shadow:
			inset 2px 2px 0 #fff4,
			inset -2px -2px 0 #0004;
	}

	@media (max-width: 750px), (pointer: coarse) {
		.lateral {
			top: auto;
			right: auto;
			left: 50%;
			transform: translateX(-50%);
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 136px);
			max-height: 45vh;
			overflow: auto;
		}
	}
</style>
