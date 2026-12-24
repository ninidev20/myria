// Lo que la aventura le dice a quien juega. Sin DOM, para probarlo.
import {
	MAPA_AVENTURA,
	type Cercano,
	type EstadoAventura,
	type Hecho,
	type MotivoAventura,
	type ObjetivoAventura,
	type Participante,
	type Respuesta
} from '@myria/nucleo';

type Motivo = Extract<Respuesta, { ok: false }>['motivo'];

const RAZONES: Partial<Record<Motivo | MotivoAventura, string>> = {
	lejos: 'Acércate un poco más.',
	agotado: 'Ese cristal ya se recogió. Vuelve a salir en un rato.',
	'sin-recursos': 'No llevas cristales para vender.',
	'sin-saldo': 'Te faltan monedas.',
	'con-dueno': 'Ese solar ya tiene dueño.',
	'sin-pieza': 'Al puente le falta el rombo dorado. Lo tiene el guardián del claro, al norte.',
	'ya-reparado': 'El puente ya está reparado.',
	'no-participo': 'Solo quien estuvo ahí puede contarlo.',
	ajeno: 'Solo puedes construir dentro de tu solar.',
	jugador: 'Ahí estás tú: no cabe un bloque.',
	ocupado: 'Ese lugar ya tiene un bloque.'
};

/** Por qué no se pudo, para mostrarlo. Lo repetido no se explica: ya se hizo. */
export const razon = (motivo: Motivo): string => (motivo === 'repetida' ? '' : (RAZONES[motivo] ?? 'No se pudo.'));

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export const monedas = (n: number) => plural(n, 'moneda', 'monedas');
export const cristales = (n: number) => plural(n, 'cristal', 'cristales');

/** Lo que dice el botón de usar (E). */
export function accionDe(c: Cercano | null, e: EstadoAventura): string | null {
	switch (c?.t) {
		case 'recurso':
			return 'Recoger cristal';
		case 'comerciante':
			return 'Hablar';
		case 'cartel':
			return 'Leer cartel';
		case 'puente':
			return e.pieza === 'disponible' ? 'Reparar el puente' : 'Mirar el puente';
		case 'placa':
			return 'Leer la placa';
		case 'libro':
			return 'Abrir el libro';
		default:
			return null;
	}
}

/** La frase de lo que sigue. */
export function fraseObjetivo(o: ObjetivoAventura, e: EstadoAventura, yo: string): string {
	const mio = e.personajes[yo];
	const solar = MAPA_AVENTURA.solares[0];
	switch (o.paso) {
		case 'recoger': {
			const faltan = Math.max(1, Math.ceil((solar.precio - (mio?.saldo ?? 0)) / MAPA_AVENTURA.precioRecurso) - (mio?.recursos ?? 0));
			return `Recoge ${cristales(faltan)} más para tu solar`;
		}
		case 'vender':
			return 'Véndele tus cristales al comerciante';
		case 'comprar':
			return 'Compra tu solar al comerciante';
		case 'guardian':
			return 'Vence al guardián del claro';
		case 'reparar':
			return 'Lleva el rombo al puente roto';
		case 'contar':
			return 'Cuenta en el libro cómo fue';
		case 'explorar':
			return 'Cruza el puente hasta el mirador';
	}
}

export const fechaLarga = (cuando: number, zona?: string) =>
	new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: zona }).format(cuando);

export function nombres(lista: readonly Participante[]): string {
	const n = lista.map((p) => p.apodo);
	return n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n.at(-1)}`;
}

/** El hecho con palabras fijas: nadie lo escribe, así que nadie lo puede cambiar. */
export const fraseHecho = (h: Hecho, zona?: string) =>
	`${h.tipo === 'puente-reparado' ? 'El puente fue reparado' : 'El guardián del claro fue vencido'} el ${fechaLarga(h.cuando, zona)} por ${nombres(h.participantes)}.`;

export const hechoDelPuente = (e: EstadoAventura): Hecho | undefined => e.hechos.findLast((h) => h.tipo === 'puente-reparado');

/** Las líneas de la placa junto al puente (nada mientras siga roto). */
export function lineasPlaca(e: EstadoAventura): string[] {
	const h = hechoDelPuente(e);
	return h ? ['PUENTE REPARADO', fechaLarga(h.cuando), `por ${nombres(h.participantes)}`] : [];
}

export function lineasCartel(e: EstadoAventura): string[] {
	const solar = MAPA_AVENTURA.solares[0];
	const dueno = e.personajes[e.solares[solar.id]];
	return dueno ? ['SOLAR', `de ${dueno.apodo}`] : ['SOLAR EN VENTA', monedas(solar.precio), 'Pregunta en la plaza'];
}
