<script lang="ts">
	// La aventura a solas, en pantalla. Este navegador tiene la autoridad: aquí se crea el
	// `MundoAventura` del núcleo, se le pasan las intenciones del jugador y se guarda lo que diga.
	// La pantalla nunca suma una moneda ni pone un bloque por su cuenta.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		cercano,
		CLARO,
		ESQUIVA,
		LARGO_CRONICA,
		MAPA_AVENTURA as MAPA,
		MATERIALES,
		MundoAventura,
		objetivoDe,
		obstaculosAventura,
		Partida,
		PELEA,
		ponerAlDia,
		puedeConstruir,
		type Cercano,
		type EstadoAventura,
		type Intencion,
		type Motivo,
		type Suceso,
		type SucesoPelea
	} from '@myria/nucleo';
	import { pagina } from '#lib/rutas.ts';
	import type { Escena } from '#lib/juego/escena.ts';
	import type { EscenaAventura } from '#lib/juego/escena-aventura.ts';
	import { crearSonido, type Sonido } from '#lib/juego/sonido-castillo.ts';
	import type { Almacen } from '#lib/mundos/almacen.ts';
	import { descargarMundo } from '#lib/mundos/descargar.ts';
	import { colaDeGuardado } from '#lib/mundos/guardado.ts';
	import { conAventura, type MundoGuardado } from '#lib/mundos/mundo.ts';
	import Explorador from '#lib/partida/vista/Explorador.svelte';
	import '#lib/partida/vista/panel.css';
	import { accionDe, cristales, fechaLarga, fraseHecho, fraseObjetivo, hechoDelPuente, lineasCartel, lineasPlaca, monedas, nombres, razon } from './textos';

	type Props = { almacen: Almacen; mundo: MundoGuardado; bloques?: Uint8Array };
	let { almacen, mundo, bloques }: Props = $props();

	// Esta pantalla vive lo que dura el mundo abierto: otro mundo es otra pantalla.
	// svelte-ignore state_referenced_locally
	const [guardadoEn, original, yo] = [almacen, mundo, mundo.aventura!.personaje];
	const solar = MAPA.solares[0];
	const RANURAS = MATERIALES.slice(0, 6);

	// svelte-ignore state_referenced_locally
	const partida: Partida = new Partida({
		plantilla: mundo.plantilla,
		bloques,
		permiso: (x, y, z) => puedeConstruir(m.estado, MAPA, yo, x, y, z)
	});
	const m: MundoAventura = new MundoAventura(MAPA, partida.terreno, ponerAlDia(original.aventura!.estado, MAPA, Date.now()), partida.plantilla.inicio);
	m.entrar(yo, original.aventura!.estado.personajes[yo]?.apodo ?? 'Jugador', Date.now());
	partida.plantilla.obstaculos = obstaculosAventura(m.estado);

	/** Copia del estado para la pantalla; cambia de objeto con cada cambio, así que comparar basta. */
	let e = $state.raw<EstadoAventura>(m.estado);
	let ahora = $state(Date.now());
	let foco = $state.raw<Cercano | null>(null);
	let guia = $state({ frase: '', metros: 0, giro: 0 });
	let panel = $state<'comerciante' | 'placa' | 'libro' | 'logro' | null>(null);
	let aviso = $state('');
	let ranura = $state(0);
	let enSolar = $state(false);
	let enClaro = $state(false);
	let vida = $state<number>(PELEA.vidaJugador);
	let enemigo = $state<{ vida: number; max: number; estado: string } | null>(null);
	let dolor = $state(0);
	let silencio = $state(false);
	let texto = $state('');
	let dialogo = $state<HTMLDialogElement>();

	const mio = $derived(e.personajes[yo]);
	const dueno = $derived(e.solares[solar.id]);
	const accion = $derived(accionDe(foco, e));
	const puente = $derived(hechoDelPuente(e));
	const puedoContar = $derived(!!puente?.participantes.some((p) => p.id === yo));
	const peleando = $derived(enClaro && e.pieza === 'guardian');
	const acciones = $derived(
		peleando ? { primario: 'Atacar', secundario: 'Esquivar' } : enSolar ? { primario: 'Quitar', secundario: 'Poner' } : { primario: 'Usar', secundario: '' }
	);

	let escena: Escena | undefined;
	let extra: EscenaAventura | undefined;
	let sonido: Sonido | undefined;

	// --- Guardar: el estado y los bloques en una sola escritura. ---------------------------------
	let bytes: Uint8Array | undefined;
	let reloj: ReturnType<typeof setTimeout> | undefined;
	const comoVa = () => conAventura(original, { estado: m.estado, personaje: yo });
	/** Pasar el terreno a bytes cuesta unos milisegundos: solo si cambió algún bloque. */
	const enBytes = () => (bytes ??= partida.guardar());
	const cola = colaDeGuardado(
		async () => {
			await guardadoEn.guardarBloques(comoVa(), enBytes(), Date.now());
		},
		() => avisar('No se pudo guardar. Revisa si el navegador tiene espacio.')
	);

	function guardarPronto() {
		clearTimeout(reloj);
		reloj = setTimeout(() => ((reloj = undefined), cola.pedir()), 700);
	}

	function guardarAhora() {
		if (reloj === undefined) return cola.reintentar();
		clearTimeout(reloj);
		reloj = undefined;
		return cola.pedir();
	}

	onMount(() => {
		// La primera vez queda guardado que ya se entró, aunque se cierre enseguida.
		void cola.pedir();
		silencio = localStorage.getItem(CLAVE_SILENCIO) === '1';
		sonido = crearSonido(silencio);
		const despertar = () => sonido?.despertar();
		const alOcultar = () => document.visibilityState === 'hidden' && void guardarAhora();
		addEventListener('pointerdown', despertar);
		addEventListener('keydown', despertar);
		addEventListener('pagehide', guardarAhora);
		document.addEventListener('visibilitychange', alOcultar);
		return () => {
			removeEventListener('pointerdown', despertar);
			removeEventListener('keydown', despertar);
			removeEventListener('pagehide', guardarAhora);
			document.removeEventListener('visibilitychange', alOcultar);
			void guardarAhora();
			clearTimeout(relojAviso);
			sonido?.dispose();
		};
	});

	const CLAVE_SILENCIO = 'myria.castillo.silencio';
	function cambiarSilencio() {
		silencio = !silencio;
		sonido?.silencio(silencio);
		try {
			localStorage.setItem(CLAVE_SILENCIO, silencio ? '1' : '0');
		} catch {
			// Vale solo esta vez.
		}
	}
	const sonar = (...s: Suceso[]) => sonido?.tocar(s);

	let relojAviso: ReturnType<typeof setTimeout> | undefined;
	function avisar(t: string, ms = 2600) {
		if (!t) return;
		aviso = t;
		clearTimeout(relojAviso);
		relojAviso = setTimeout(() => (aviso = ''), ms);
	}

	// --- Intenciones -----------------------------------------------------------------------------
	/** Pide algo a la autoridad. El número nunca se repite, así que un doble clic no cobra dos veces. */
	function pedir(que: Intencion): boolean {
		const r = m.pedir(yo, m.estado.personajes[yo].ultima + 1, que, Date.now());
		if (!r.ok) {
			avisar(razon(r.motivo));
			return false;
		}
		alCambiar();
		void cola.pedir();
		return true;
	}

	/** Lo que cambió en el estado se refleja en la pantalla y en lo que se pisa. */
	function alCambiar() {
		if (m.estado.pieza !== e.pieza) partida.plantilla.obstaculos = obstaculosAventura(m.estado);
		if (m.estado.solares !== e.solares) marcar(m.estado);
		e = m.estado;
		extra?.refrescar(e, Date.now());
	}

	function marcar(estado: EstadoAventura) {
		const { min, max } = solar.caja;
		const suyo = estado.solares[solar.id] === yo;
		escena?.marcas([{ x0: min.x, z0: min.z, ancho: max.x - min.x, fondo: max.z - min.z, y: 0, color: 0, tono: suyo ? '#7df8dc' : '#f4b81c', grueso: true }]);
	}

	let cerrado = 0;
	function usar() {
		// El segundo clic de un doble clic que cerró un panel no debe volver a abrirlo.
		if (!foco || performance.now() - cerrado < 350) return;
		switch (foco.t) {
			case 'recurso':
				if (pedir({ t: 'recoger', recurso: foco.id })) {
					sonar({ t: 'sello', quedan: 1 });
					avisar(`Llevas ${cristales(m.estado.personajes[yo].recursos)}.`, 1500);
				}
				break;
			case 'comerciante':
				abrir('comerciante');
				break;
			case 'cartel':
				avisar(dueno === yo ? 'Este es tu solar: entra y construye.' : `Solar en venta: ${monedas(solar.precio)}. Se compra con el comerciante de la plaza.`, 3600);
				break;
			case 'puente':
				if (pedir({ t: 'reparar' })) {
					extra?.repararPuente();
					sonar({ t: 'te-levantas' }, { t: 'fin' });
					avisar('El rombo encaja… ¡las tablas vuelven a su sitio!', 3200);
					setTimeout(() => panel === null && abrir('logro'), 3000);
				}
				break;
			case 'placa':
				abrir('placa');
				break;
			case 'libro':
				abrir('libro');
		}
	}

	function abrir(cual: NonNullable<typeof panel>) {
		if (cual === 'libro') texto = e.cronicas.find((c) => c.hecho === puente?.id && c.autor.id === yo)?.texto ?? '';
		panel = cual;
	}

	$effect(() => {
		if (panel && dialogo && !dialogo.open) dialogo.showModal();
	});

	function cerrar() {
		dialogo?.close();
		alCerrar();
	}

	/** También llega por Esc, que cierra el diálogo por su cuenta. */
	function alCerrar() {
		panel = null;
		cerrado = performance.now();
	}

	function vender() {
		const n = m.estado.personajes[yo].recursos;
		if (pedir({ t: 'vender' })) {
			sonar({ t: 'oleada', n: 1 });
			avisar(`Vendiste ${cristales(n)} por ${monedas(n * MAPA.precioRecurso)}.`);
		}
	}

	function comprar() {
		if (!pedir({ t: 'comprar', solar: solar.id })) return;
		sonar({ t: 'te-levantas' });
		cerrar();
		avisar('¡El solar es tuyo! Está al sur de la plaza, con el marco menta.', 4200);
	}

	function contar() {
		if (!puente || !texto.trim()) return;
		if (pedir({ t: 'escribir', hecho: puente.id, texto })) {
			avisar('Quedó escrito en el libro.');
			cerrar();
		}
	}

	// --- Construir en el solar -------------------------------------------------------------------
	const POR_QUE: Partial<Record<Motivo, string>> = {
		jugador: 'Ahí estás tú: no cabe un bloque.',
		obstaculo: 'Ahí ya hay algo.',
		ocupado: 'Ese lugar ya tiene un bloque.',
		fuera: 'Eso queda demasiado alto.'
	};

	/** Fuera del solar, eso es lo primero que hay que saber: antes que si ahí cabe o no. */
	function porQue(motivo: Motivo, [x, y, z]: readonly [number, number, number]): string {
		if (motivo !== 'bloqueado' && puedeConstruir(m.estado, MAPA, yo, x, y, z)) return POR_QUE[motivo] ?? '';
		if (dueno !== yo) return `Para construir necesitas tu solar: cuesta ${monedas(solar.precio)}.`;
		return enSolar && y < solar.caja.min.y ? 'El suelo del solar no se quita.' : 'Solo puedes construir dentro de tu solar.';
	}

	function editar(x: number, y: number, z: number, valor: number) {
		const r = m.editar(yo, x, y, z, valor);
		if (!r.ok) return avisar(razon(r.motivo));
		partida.ensuciar(x, y, z);
		bytes = undefined;
		guardarPronto();
	}

	function poner() {
		const p = partida.previa();
		if (!p) return avisar(enSolar ? 'Eso queda lejos. Apunta más cerca.' : porQue('bloqueado', [0, 0, 0]));
		if (!p.valido) return avisar(porQue(p.motivo!, p.celda));
		const [x, y, z] = p.celda;
		editar(x, y, z, RANURAS[ranura].id);
	}

	function quitar() {
		const obj = partida.objetivo();
		const r = partida.probarQuitar();
		if (!r.ok) return obj && avisar(porQue(r.motivo, obj.celda));
		const [x, y, z] = r.celda;
		editar(x, y, z, 0);
	}

	// --- La pelea --------------------------------------------------------------------------------
	function atacar() {
		m.combatir(yo, 'tajo');
	}

	function esquivar() {
		if (!m.combatir(yo, 'esquiva')) return;
		// Hacia donde se camina; parado, hacia atrás.
		const { x, z } = partida.jugador.vel;
		const v = Math.hypot(x, z);
		const [dx, dz] = v > 0.5 ? [x / v, z / v] : [Math.sin(partida.giro), Math.cos(partida.giro)];
		partida.impulsar(dx * ESQUIVA.velocidad, dz * ESQUIVA.velocidad, ESQUIVA.dura);
	}

	function alPelear(lista: SucesoPelea[]) {
		if (!lista.length) return;
		extra?.sucesos(lista);
		for (const s of lista) {
			switch (s.t) {
				case 'despierta':
					sonar({ t: 'despierta' });
					avisar('Sal del anillo antes de que se llene. Ataca cuando se repone.', 5000);
					break;
				case 'aviso':
					sonar({ t: 'aviso-guardian', ataque: s.ataque });
					break;
				case 'impacto':
					sonar({ t: 'impacto-guardian', ataque: s.ataque, x: s.x, z: s.z });
					break;
				case 'tajo':
					sonar({ t: 'tajo', cadena: s.cadena });
					break;
				case 'acierto':
					sonar({ t: 'golpe-guardian', x: 0, z: 0, abierto: s.abierto });
					break;
				case 'esquivo':
					sonar({ t: 'esquivaste' });
					avisar('¡Bien esquivado!', 1000);
					break;
				case 'te-pegan': {
					sonar({ t: 'te-pegan' });
					dolor++;
					const { x, z } = partida.jugador.pos;
					const d = Math.hypot(x - s.x, z - s.z) || 1;
					partida.impulsar(((x - s.x) / d) * 6, ((z - s.z) / d) * 6, 0.3);
					break;
				}
				case 'caes':
					sonar({ t: 'caes' });
					avisar('Caíste. Te llevan al pueblo con todo lo tuyo…', 3000);
					break;
				case 'al-pueblo':
					alPueblo();
					avisar('Estás en la plaza y no perdiste nada. El guardián sigue herido: vuelve cuando quieras.', 5000);
					break;
				case 'vencido':
					sonar({ t: 'sello-estalla', final: true }, { t: 'fin' });
					avisar('¡Cayó el guardián! Ahora llevas el rombo dorado del puente.', 6000);
					alCambiar();
					void cola.pedir();
			}
		}
	}

	function alPueblo() {
		partida.volverAlInicio();
		m.alPueblo(yo, Date.now());
		caidas = partida.caidas;
	}

	// --- Cada cuadro -----------------------------------------------------------------------------
	let caidas = 0;
	let revisar = 0;

	function alCuadro(dt: number, _escena: Escena, detenido: boolean) {
		const hora = Date.now();
		if (partida.caidas !== caidas) {
			// Cayó al río.
			alPueblo();
			avisar('El río te devolvió al pueblo, con todo lo tuyo.', 3200);
		}
		const { pos } = partida.jugador;
		m.mover(yo, pos, hora, partida.giro);
		// A solas, una pausa detiene al guardián.
		if (!detenido) for (let resto = dt; resto > 1e-4; resto -= 0.05) alPelear(m.avanzar(Math.min(resto, 0.05), hora));

		const l = m.pelea?.luchadores.get(yo);
		if (l && l.vida !== vida) vida = l.vida;
		if ((revisar -= dt) > 0) return;
		revisar = 0.12;

		ahora = hora;
		const lejos = Math.hypot(pos.x - CLARO.x, pos.z - CLARO.z);
		enClaro = lejos < CLARO.radio + 3.5 && m.estado.pieza === 'guardian';
		extra?.armar(enClaro);
		const g = m.pelea?.guardian;
		enemigo = enClaro && g && g.estado !== 'cae' ? { vida: g.vida, max: g.max, estado: g.estado } : null;
		const { min, max } = solar.caja;
		enSolar = dueno === yo && pos.x > min.x - 3 && pos.x < max.x + 3 && pos.z > min.z - 3 && pos.z < max.z + 3;

		const c = detenido || enClaro ? null : cercano(m.estado, MAPA, pos, partida.giro, hora);
		if (JSON.stringify(c) !== JSON.stringify(foco)) {
			foco = c;
			extra?.enfocar(c);
		}
		const o = objetivoDe(m.estado, MAPA, yo, pos, hora);
		// En el claro la flecha sigue al guardián, que se mueve; no al centro.
		const destino = enClaro && g ? g : o.destino;
		const dx = destino.x - pos.x;
		const dz = destino.z - pos.z;
		guia = { frase: fraseObjetivo(o, m.estado, yo), metros: Math.round(Math.hypot(dx, dz)), giro: partida.giro - Math.atan2(-dx, -dz) };
		extra?.guiar(enClaro ? null : o.destino);
		extra?.refrescar(m.estado, hora);
	}

	function alEscena(nueva: Escena) {
		escena = nueva;
		marcar(m.estado);
		void import('#lib/juego/escena-aventura.ts').then(({ crearEscenaAventura }) => {
			if (escena !== nueva) return;
			nueva.montar((padre, camara) => {
				extra = crearEscenaAventura(padre, camara, {
					mundo: m,
					mapa: MAPA,
					yo,
					reducido: matchMedia('(prefers-reduced-motion: reduce)').matches,
					jugador: () => ({ pos: partida.jugador.pos, giro: partida.giro }),
					placa: lineasPlaca,
					cartel: lineasCartel
				});
				extra.refrescar(m.estado, Date.now());
				return extra;
			});
			performance.mark('myria:aventura');
		});
	}

	// --- Controles -------------------------------------------------------------------------------
	const primario = () => (peleando ? atacar() : enSolar ? quitar() : usar());
	const secundario = () => (peleando ? esquivar() : poner());

	function alTecla(ev: KeyboardEvent) {
		if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
		if (ev.code === 'KeyE') {
			if (!ev.repeat) usar();
			return true;
		}
		if (ev.code === 'KeyQ') {
			if (!ev.repeat && peleando) esquivar();
			return true;
		}
		if (/^[1-6]$/.test(ev.key)) {
			ranura = Number(ev.key) - 1;
			return true;
		}
		return false;
	}

	let avisado = false;
	async function salir() {
		guardarPronto();
		await guardarAhora();
		// Si no se pudo guardar, irse sería perderlo: se avisa una vez y la segunda sí sale.
		if (cola.fallando && !avisado) {
			avisado = true;
			return avisar('No se pudo guardar. Descarga una copia desde la pausa antes de salir.', 6000);
		}
		await goto(pagina('/mundos'));
	}

	const cerrarPausa = (ev: Event) => (ev.currentTarget as HTMLElement).closest('dialog')?.close();

	function exportar() {
		avisar(`Se descargó «${descargarMundo(comoVa(), enBytes())}» con todo lo tuyo.`, 4000);
	}
</script>

{#snippet moneda()}<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#f4b81c" stroke="#a86b0a" stroke-width="2" /><path d="M12 7l4 5-4 5-4-5z" fill="#a86b0a" /></svg>{/snippet}
{#snippet cristal()}<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l5 7-5 13L7 9z" fill="#c3a0ff" stroke="#7d4df0" stroke-width="1.6" stroke-linejoin="round" /></svg>{/snippet}

<Explorador
	{partida}
	titulo={mundo.nombre}
	etiqueta="AVENTURA · LOCAL"
	{acciones}
	accionesAyuda={{ primario: 'Usar · atacar en el claro · quitar en tu solar', secundario: 'Esquivar en el claro · poner en tu solar' }}
	construir={enSolar && !peleando}
	{primario}
	{secundario}
	{alTecla}
	extra={[
		{ teclas: 'E', texto: 'Usar: recoger, hablar, leer, reparar' },
		{ teclas: 'Q', texto: 'Esquivar en el claro' },
		{ teclas: '1–6', texto: 'Elegir material en tu solar' }
	]}
	extraTactil={[
		{ teclas: 'Botón amarillo', texto: 'Usar: recoger, hablar, leer, reparar' },
		{ teclas: 'En el claro', texto: 'Botones para atacar y esquivar' }
	]}
	{alEscena}
	{alCuadro}
	quieto={panel !== null}
>
	{#snippet hud()}
		<div class="arriba">
			<p class="objetivo" aria-live="polite">
				<svg class="flecha" viewBox="0 0 24 24" aria-hidden="true" style="transform: rotate({guia.giro}rad)"><path d="M12 3l7 17-7-4-7 4z" fill="#f4b81c" /></svg>
				<span>{guia.frase}</span>
				{#if guia.metros > 3}<b>{guia.metros} m</b>{/if}
			</p>
			<p class="bolsa">
				<span title="Cristales">{@render cristal()}<b>{mio.recursos}</b><i class="sr">cristales</i></span>
				<span title="Monedas">{@render moneda()}<b>{mio.saldo}</b><i class="sr">monedas</i></span>
				{#if e.pieza === 'disponible'}<span class="rombo" title="El rombo del puente">◆<i class="sr">Llevas el rombo del puente</i></span>{/if}
			</p>
		</div>

		{#if enemigo}
			<div class="duelo">
				<div class="barra" role="meter" aria-label="Vida del guardián" aria-valuemin="0" aria-valuemax={enemigo.max} aria-valuenow={enemigo.vida}>
					<i style="width: {(enemigo.vida / enemigo.max) * 100}%"></i>
					<span>
						{enemigo.estado === 'prepara' ? '¡Sal del anillo!' : enemigo.estado === 'golpe' ? '¡Cuidado!' : enemigo.estado === 'repone' ? '¡Ahora, ataca!' : 'Guardián del claro'}
					</span>
				</div>
				<p class="vida" aria-label="Tu vida: {vida} de {PELEA.vidaJugador}">
					{#each { length: PELEA.vidaJugador }, i (i)}<i class:lleno={i < vida}></i>{/each}
				</p>
			</div>
		{/if}

		{#key dolor}{#if dolor}<div class="golpe" aria-hidden="true"></div>{/if}{/key}

		<p class="aviso" role="status">{aviso}</p>

		{#if accion && !peleando && !panel}
			<p class="usar solo-pc" aria-hidden="true"><kbd>E</kbd> {accion}</p>
		{/if}
	{/snippet}

	{#snippet botones()}
		{#if peleando}
			<button type="button" class="ancho esquiva" onpointerdown={(ev) => (ev.preventDefault(), esquivar())}>Esquivar</button>
			<button type="button" class="ancho ataque" onpointerdown={(ev) => (ev.preventDefault(), atacar())}>Atacar</button>
		{:else}
			{#if enSolar}
				<button type="button" aria-label="Quitar bloque" onclick={quitar}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
				</button>
				<button type="button" aria-label="Poner bloque" onclick={poner}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
				</button>
				<button
					type="button"
					class="ancho material"
					style="--color: {RANURAS[ranura].color}"
					aria-label="Material: {RANURAS[ranura].nombre}. Tocar para cambiar"
					onclick={() => (ranura = (ranura + 1) % RANURAS.length)}
				>
					<i></i>{RANURAS[ranura].nombre.split(' ')[1]}
				</button>
			{/if}
			{#if accion || !enSolar}
				<button type="button" class="ancho principal" class:lista={!!accion} disabled={!accion} onclick={usar}>{accion ?? 'Usar'}</button>
			{/if}
		{/if}
	{/snippet}

	{#snippet barra()}
		{#if enSolar && !peleando}
			<div class="bandeja solo-pc" role="group" aria-label="Material para poner">
				{#each RANURAS as mat, i (mat.id)}
					<button
						type="button"
						class="ranura"
						class:activa={i === ranura}
						style="--color: {mat.color}"
						title={mat.nombre}
						aria-label={mat.nombre}
						aria-pressed={i === ranura}
						onclick={(ev) => ((ranura = i), ev.currentTarget.blur())}
					>
						<b>{i + 1}</b><i></i>
					</button>
				{/each}
			</div>
		{/if}
	{/snippet}

	{#snippet menu()}
		<button type="button" onclick={(ev) => (cerrarPausa(ev), alPueblo())}>Volver al pueblo</button>
		<button type="button" onclick={cambiarSilencio} aria-pressed={!silencio}>{silencio ? 'Activar sonido' : 'Silenciar'}</button>
		<button type="button" onclick={(ev) => (cerrarPausa(ev), exportar())}>Descargar una copia (.myria)</button>
		<button type="button" onclick={(ev) => (cerrarPausa(ev), salir())}>Guardar y salir</button>
	{/snippet}
</Explorador>

{#if panel}
	<dialog bind:this={dialogo} class="panel dialogo" aria-labelledby="panel-titulo" onclose={alCerrar}>
		{#if panel === 'comerciante'}
			<h2 id="panel-titulo">El comerciante</h2>
			<p class="fila cuentas">
				<span>{@render cristal()} {cristales(mio.recursos)}</span>
				<span>{@render moneda()} {monedas(mio.saldo)}</span>
			</p>
			<p>«Compro cristales lila a {monedas(MAPA.precioRecurso)} cada uno. {dueno === yo ? 'Tu solar está quedando bien.' : `Y tengo un solar en venta, de 12 × 12.`}»</p>
			<button type="button" class:principal={mio.recursos > 0} disabled={!mio.recursos} onclick={vender}>
				{mio.recursos ? `Vender ${mio.recursos} por ${monedas(mio.recursos * MAPA.precioRecurso)}` : 'No llevas cristales'}
			</button>
			{#if !dueno}
				<button type="button" class:principal={mio.saldo >= solar.precio} disabled={mio.saldo < solar.precio} onclick={comprar}>
					Comprar solar por {monedas(solar.precio)}
				</button>
				{#if mio.saldo < solar.precio}<p class="nota">Te faltan {monedas(solar.precio - mio.saldo)} para el solar. Los cristales vuelven a salir al minuto.</p>{/if}
			{/if}
		{:else if panel === 'logro' && puente}
			<h2 id="panel-titulo">El puente está entero</h2>
			<p>{fraseHecho(puente)}</p>
			<p class="nota">Quedó en la placa, junto al puente. Desde hoy se puede cruzar.</p>
			<button type="button" class="principal" onclick={cerrar}>Cruzar</button>
			{#if puedoContar}<button type="button" onclick={() => abrir('libro')}>Contar cómo fue</button>{/if}
		{:else if panel === 'placa' && puente}
			<h2 id="panel-titulo">Placa del puente</h2>
			<dl class="placa">
				<div><dt>Qué pasó</dt><dd>El puente fue reparado</dd></div>
				<div><dt>Cuándo</dt><dd>{fechaLarga(puente.cuando)}</dd></div>
				<div><dt>Quiénes</dt><dd>{nombres(puente.participantes)}</dd></div>
			</dl>
			<p class="nota">La placa no se puede cambiar. Lo que cada quien cuenta va en el libro de al lado.</p>
		{:else if panel === 'libro' && puente}
			<h2 id="panel-titulo">Libro de crónicas</h2>
			<p class="nota">{fraseHecho(puente)}</p>
			{#each e.cronicas.filter((c) => c.autor.id !== yo) as c (c.autor.id)}
				<blockquote>{c.texto}<footer>{c.autor.apodo}, {fechaLarga(c.cuando)}</footer></blockquote>
			{/each}
			{#if puedoContar}
				<label class="escribir">
					Tu crónica
					<textarea bind:value={texto} maxlength={LARGO_CRONICA} rows="5" placeholder="Cuenta cómo fue. Puedes cambiarla cuando quieras."></textarea>
				</label>
				<div class="fila entre">
					<span class="nota">{texto.length} / {LARGO_CRONICA}</span>
					<button type="button" class="principal" disabled={!texto.trim()} onclick={contar}>Guardar en el libro</button>
				</div>
			{/if}
		{/if}
		{#if panel !== 'logro'}<button type="button" onclick={cerrar}>Cerrar</button>{/if}
	</dialog>
{/if}

<style>
	.ico {
		width: 18px;
		height: 18px;
		vertical-align: -4px;
		fill: none;
		stroke: none;
	}

	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.arriba {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 56px);
		left: max(14px, env(safe-area-inset-left));
		right: max(14px, env(safe-area-inset-right));
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		pointer-events: none;
	}

	.arriba p {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		padding: 6px 11px;
		border-radius: 12px;
		background: #0b1422eb;
		border: 1px solid #d6e4f059;
		font-size: 14px;
	}

	.objetivo b {
		color: #c0cfdf;
		font-weight: 600;
		white-space: nowrap;
	}

	.flecha {
		flex: none;
		width: 18px;
		height: 18px;
		stroke: #6b4705;
		stroke-width: 1.4;
	}

	.bolsa span {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}

	.rombo {
		color: #f4b81c;
		font-size: 18px;
		line-height: 1;
	}

	.duelo {
		position: absolute;
		top: calc(max(13px, env(safe-area-inset-top)) + 98px);
		left: 50%;
		transform: translateX(-50%);
		width: min(380px, calc(100% - 28px));
		display: grid;
		gap: 6px;
		justify-items: center;
		pointer-events: none;
	}

	.barra {
		position: relative;
		width: 100%;
		height: 26px;
		overflow: hidden;
		border-radius: 13px;
		background: #0b1422eb;
		border: 1px solid #d6e4f059;
	}

	.barra i {
		position: absolute;
		inset: 0 auto 0 0;
		background: #8a4ad0;
		transition: width 0.15s;
	}

	.barra span {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: 13px;
		font-weight: 700;
		text-shadow: 0 1px 3px #000;
	}

	.vida {
		display: flex;
		gap: 5px;
		margin: 0;
	}

	.vida i {
		width: 20px;
		height: 18px;
		background: #3a4a63;
		clip-path: path('M10 18 L1.5 8.5 A5 5 0 0 1 10 3.2 A5 5 0 0 1 18.5 8.5 Z');
	}

	.vida i.lleno {
		background: #ff6b5a;
	}

	.golpe {
		position: absolute;
		inset: 0;
		pointer-events: none;
		opacity: 0;
		box-shadow: inset 0 0 90px 20px #ff4a3acc;
		animation: golpe 0.45s ease-out;
	}

	@keyframes golpe {
		from {
			opacity: 1;
		}
	}

	.aviso {
		position: absolute;
		top: 34%;
		left: 50%;
		transform: translateX(-50%);
		width: max-content;
		max-width: min(420px, calc(100% - 28px));
		margin: 0;
		padding: 8px 14px;
		border-radius: 12px;
		background: #0b1422eb;
		font-size: 15px;
		text-align: center;
		text-wrap: balance;
		pointer-events: none;
	}

	.aviso:empty {
		display: none;
	}

	/* El aviso de vista o puntero sale debajo de lo de arriba, no encima. Solo en la aventura. */
	:global(main.juego:has(.objetivo) .aviso-modo) {
		top: calc(max(13px, env(safe-area-inset-top)) + 160px);
	}

	.usar {
		position: absolute;
		top: calc(50% + 34px);
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		padding: 6px 12px;
		border-radius: 10px;
		background: #0b1422eb;
		border: 1px solid #f4b81c;
		font-weight: 600;
		white-space: nowrap;
		pointer-events: none;
	}

	kbd {
		display: inline-block;
		min-width: 22px;
		padding: 1px 6px;
		border-radius: 6px;
		background: #f4b81c;
		color: #0b1422;
		font: 700 14px system-ui, sans-serif;
		text-align: center;
	}

	.ancho {
		grid-column: span 2;
		font-weight: 700;
	}

	.ancho.principal.lista,
	.ataque.ataque {
		background: #f4b81c;
		border-color: #fff3c4;
		color: #0b1422;
	}

	.esquiva.esquiva {
		background: #17595a;
		border-color: #7df8dc;
	}

	.material.material {
		grid-auto-flow: column;
		gap: 8px;
		font-weight: 600;
	}

	.material i,
	.ranura i {
		width: 24px;
		height: 24px;
		border-radius: 6px;
		border: 1px solid #ffffff80;
		background: var(--color);
	}

	.bandeja {
		position: absolute;
		bottom: max(16px, env(safe-area-inset-bottom));
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		gap: 6px;
	}

	.ranura.ranura {
		position: relative;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		padding: 0;
	}

	.ranura b {
		position: absolute;
		top: 2px;
		left: 5px;
		font-size: 10px;
	}

	.ranura.activa {
		border: 2px solid #f4b81c;
	}

	.dialogo {
		width: min(420px, calc(100vw - 28px));
		max-height: calc(100dvh - 28px);
		overflow: auto;
	}

	.dialogo::backdrop {
		background: #0b142266;
	}

	.cuentas {
		gap: 18px;
		font-weight: 700;
	}

	.entre {
		justify-content: space-between;
	}

	.placa {
		display: grid;
		gap: 8px;
		margin: 0;
	}

	.placa div {
		display: grid;
		gap: 2px;
	}

	.placa dt {
		font-size: 12px;
		color: #9fb0c4;
	}

	.placa dd {
		margin: 0;
		font-size: 17px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	blockquote {
		margin: 0;
		padding: 10px 14px;
		border-left: 3px solid #f4b81c;
		background: #ffffff0d;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	blockquote footer {
		margin-top: 6px;
		font-size: 13px;
		color: #9fb0c4;
	}

	.escribir {
		display: grid;
		gap: 6px;
	}

	textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid #d6e4f059;
		background: #16243a;
		color: inherit;
		font: 16px/1.4 system-ui, sans-serif;
		resize: vertical;
	}

	@media (max-width: 750px), (pointer: coarse) {
		.arriba p {
			font-size: 13px;
			padding: 5px 9px;
		}
	}

	@media (max-height: 480px) {
		.duelo {
			top: 13px;
		}

		.aviso {
			top: 42%;
		}
	}
</style>
